"""The HTTP surface, including what a stranger with a report link can and cannot see."""
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from reliefradar import ai, main
from reliefradar.config import settings


@pytest.fixture
def client():
    main._hits.clear()
    with TestClient(main.app) as c:
        yield c


def test_full_flow(client):
    s = client.post("/api/workspaces", json={"dataset": "test"}).json()
    base = f"/api/workspaces/{s['id']}"
    client.post(f"{base}/replay", json={"action": "finish"})
    s = client.get(base).json()
    assert s["stats"]["incidents"] == 19
    i = s["incidents"][0]
    r = client.post(f"{base}/incidents/{i['id']}/assign", json={"team_id": i["options"][0]["team_id"], "operator": "Asha"})
    assert r.json()["status"] == "assigned"
    r = client.post(f"{base}/incidents/{i['id']}/assign", json={"team_id": i["options"][0]["team_id"], "operator": "Asha"})
    assert r.status_code == 409 and "already" in r.json()["detail"]


def test_report_link_reveals_nothing_about_the_board(client):
    s = client.post("/api/workspaces", json={"dataset": "live"}).json()
    r = client.post(f"/api/report/{s['code']}", json={"text": "Family of 4 trapped in Aluva, send boat 9876543210"}).json()
    assert r["understood"] and r["place"] == "Aluva"
    assert "incident" not in json.dumps(r) and s["id"] not in json.dumps(r) and "9876543210" not in json.dumps(r)
    assert client.get(f"/api/workspaces/{s['code']}").status_code == 404
    assert client.get(f"/api/workspaces/{s['id']}").json()["stats"]["active"] == 1


def test_webhook_needs_the_token(client):
    code = client.post("/api/workspaces", json={"dataset": "live"}).json()["code"]
    body = {"text": "Family of 4 trapped in Aluva, send boat"}
    assert client.post(f"/api/hooks/{code}", json=body).status_code == 401
    assert client.post(f"/api/hooks/{code}", json=body, headers={"X-Webhook-Token": "test-token"}).json()["kept"]


def test_reports_are_rate_limited(client):
    code = client.post("/api/workspaces", json={"dataset": "live"}).json()["code"]
    codes = [client.post(f"/api/report/{code}", json={"text": "hello there"}).status_code for _ in range(10)]
    assert codes[:8] == [200] * 8 and codes[-1] == 429


def test_a_faked_address_cannot_flood_a_board(client):
    one, two = (client.post("/api/workspaces", json={"dataset": "live"}).json()["code"] for _ in range(2))

    def post(code: str, n: int) -> int:
        return client.post(f"/api/report/{code}", json={"text": "hello there"}, headers={"X-Forwarded-For": f"10.1.{n // 250}.{n % 250}"}).status_code

    codes = [post(one, n) for n in range(130)]
    assert codes.count(200) == 120 and codes[-1] == 429
    assert post(two, 999) == 200, "a flood on one board must not close another"


def test_only_a_trusted_proxy_is_believed(client, monkeypatch):
    def seen(header: str | None, hops: int | None) -> str:
        monkeypatch.setattr(settings(), "trusted_proxies", hops)
        headers = [(b"x-forwarded-for", header.encode())] if header else []
        return main.sender(main.Request({"type": "http", "headers": headers, "client": ("9.9.9.9", 1)}))

    assert seen("fake, 5.5.5.5", 1) == "5.5.5.5"
    assert seen("fake, 5.5.5.5, 7.7.7.7", 2) == "5.5.5.5"
    assert seen("fake", 0) == seen(None, 1) == "9.9.9.9"
    assert seen("5.5.5.5, 7.7.7.7", None) == "5.5.5.5"


def test_bad_input_is_refused(client):
    s = client.post("/api/workspaces", json={"dataset": "live"}).json()
    assert client.post(f"/api/report/{s['code']}", json={"text": "x" * 2000}).status_code == 422
    assert client.get("/api/workspaces/nope").status_code == 404


def test_only_the_built_site_is_served(client, monkeypatch, tmp_path):
    site = tmp_path / "dist"
    (site / "assets").mkdir(parents=True)
    (site / "index.html").write_text("<title>app</title>")
    (site / "assets/app.js").write_text("run()")
    (tmp_path / ".env").write_text("KEY=secret")
    monkeypatch.setattr(settings(), "frontend_dir", site)
    for path in ("/../.env", "/%2e%2e/.env", "/..%2f.env", "/assets/../../.env", "/assets/..%2f..%2f.env", "//etc/passwd"):
        assert "secret" not in client.get(path).text, path
    assert client.get("/dashboard/live").text == "<title>app</title>"
    good, gone = client.get("/assets/app.js"), client.get("/assets/old.js")
    assert "immutable" in good.headers["cache-control"] and good.headers["content-security-policy"]
    assert gone.status_code == 404 and "cache-control" not in gone.headers


def test_place_search(client):
    assert client.get("/api/places", params={"q": "chengan"}).json()[0]["name"] == "Chengannur"


ANSWER = {"asks_for_help": True, "reason": "Asks for help", "needs": ["rescue"], "people": 3, "danger": [], "vulnerable": ["Elderly"], "place": "Edathua", "district": "Alappuzha", "state": "Kerala", "landmark": "", "summary": "Three people need rescue in Edathua."}


@pytest.fixture
def gemini(monkeypatch):
    monkeypatch.setattr(settings(), "gemini_api_key", "fake")
    calls = []

    def use(handler):
        def record(request):
            calls.append(json.loads(request.content))
            return handler(request)
        real = httpx.AsyncClient
        monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(record), **kw))
        return calls

    return use


def reply(answer):
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(answer)}]}}]})


def test_gemini_answer_is_used_and_only_sees_masked_text(client, gemini):
    calls = gemini(lambda _: reply(ANSWER))
    s = client.post("/api/workspaces", json={"dataset": "live"}).json()
    r = client.post(f"/api/workspaces/{s['id']}/messages", json={"text": "Moonnu per ividey undu, achanum ammayum, 9876543210"}).json()
    assert r["message"]["extraction"]["method"] == "gemini" and r["incident"]["location"]["name"] == "Edathua"
    assert "9876543210" not in json.dumps(calls)


def test_gemini_cannot_drop_a_clear_plea(client, gemini):
    gemini(lambda _: reply({**ANSWER, "asks_for_help": False, "reason": "News or information"}))
    s = client.post("/api/workspaces", json={"dataset": "live"}).json()
    r = client.post(f"/api/workspaces/{s['id']}/messages", json={"text": "7 people trapped on the roof near St Mary church, Ranni. Water rising, please send a boat"}).json()
    assert r["message"]["decision"] == {**r["message"]["decision"], "keep": True, "method": "safety_rule"}


@pytest.mark.parametrize("handler", [lambda _: httpx.Response(429), lambda _: httpx.Response(500), lambda _: reply({"nonsense": 1}), lambda _: httpx.Response(200, json={})])
def test_gemini_failure_falls_back_to_rules(client, gemini, handler):
    gemini(handler)
    s = client.post("/api/workspaces", json={"dataset": "live"}).json()
    r = client.post(f"/api/workspaces/{s['id']}/messages", json={"text": f"Family of 8 trapped in Pandalam, send boat {id(handler) % 97} houses"}).json()
    assert r["message"]["extraction"]["method"] == "rules" and r["incident"]["location"]["name"] == "Pandalam"
