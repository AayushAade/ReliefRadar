// Clicks through the real product: the built site, served by the real API with its security headers.
//   npm run build && npm run e2e            all checks
//   npm run e2e -- assign report            only checks whose name contains a word
// It starts its own server with a throwaway database and no AI key, and uses the Google Chrome on this computer.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("../../", import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8011);
const BASE = `http://127.0.0.1:${PORT}`;
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
/** How long to wait for something to appear. A machine without a graphics card draws the maps slowly, so it needs more. */
const WAIT = 9000 * Number(process.env.PATIENCE ?? 1);
const only = process.argv.slice(2);

const data = mkdtempSync(join(tmpdir(), "reliefradar-e2e-"));
const venv = join(ROOT, "backend/.venv/bin/python");
const server = spawn(existsSync(venv) ? venv : "python3", ["-m", "uvicorn", "reliefradar.main:app", "--port", String(PORT), "--log-level", "warning"], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, DATA_DIR: data, GEMINI_API_KEY: "", GROQ_API_KEY: "", FRONTEND_DIR: join(ROOT, "frontend/dist") },
  stdio: ["ignore", "ignore", "pipe"],
});
let complaints = "";
server.stderr.on("data", (d) => (complaints += d));
const stopped = new Promise((r) => server.on("exit", r));

let visitor = 0;
const api = async (path, body, who = `10.9.0.${++visitor}`) => {
  const r = await fetch(`${BASE}/api${path}`, body ? { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": who }, body: JSON.stringify(body) } : {});
  assert.ok(r.ok, `${path} answered ${r.status}`);
  return r.json();
};
const board = async (dataset = "test", finish = true) => {
  const b = await api("/workspaces", { dataset });
  if (finish && dataset === "test") await api(`/workspaces/${b.id}/replay`, { action: "finish" });
  return b;
};
const state = (id) => api(`/workspaces/${id}`);

let browser;
/** A page of its own for each check. Any console error or uncaught exception fails the check. */
async function visit(path, { id, size = [1440, 900], quiet = [], ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, extraHTTPHeaders: {}, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT);
  const problems = [];
  const note = (text) => !quiet.some((q) => text.includes(q)) && problems.push(text);
  page.on("console", (m) => m.type() === "error" && note(m.text()));
  page.on("pageerror", (e) => note(String(e)));
  if (id) await page.addInitScript((v) => localStorage.setItem("reliefradar.board", v), id);
  // The site's own security policy blocks injected scripts, so the checker goes in before the page loads.
  if (options.axe) await page.addInitScript({ path: AXE });
  await page.goto(BASE + path);
  page.done = async () => {
    assert.deepEqual(problems, [], "console problems");
    await context.close();
  };
  return page;
}
const seen = (locator) => locator.first().waitFor({ state: "visible" });
const text = (page, t) => seen(page.getByText(t));
const until = async (what, check, ms = WAIT) => {
  const end = Date.now() + ms;
  for (;;) {
    if (await check()) return;
    assert.ok(Date.now() < end, `timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 80));
  }
};

const checks = {
  "assign a team, move it along, resolve and reopen": async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id });
    const panel = page.getByRole("region", { name: "Selected incident" });
    await panel.getByRole("button", { name: "Approve & Assign" }).click();
    const dialog = page.getByRole("dialog");
    await text(dialog, "demonstration roster");
    await dialog.getByRole("button", { name: /Show all \d+ teams/ }).click();
    await dialog.getByRole("button", { name: "Approve & Assign" }).click();
    await text(page, /assigned to RR-/);
    await seen(panel.getByText("Assigned team"));
    await seen(panel.getByText("Approved replies"));
    const [saved] = (await state(b.id)).incidents.filter((i) => i.status === "assigned");
    assert.ok(saved.team_id && saved.reply_approved);
    await panel.getByRole("button", { name: "Team is on the way" }).click();
    await seen(panel.getByText("In progress"));
    await panel.getByRole("button", { name: "Mark resolved" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mark resolved" }).click();
    await until("the incident to close", async () => (await state(b.id)).stats.resolved === 1);
    await page.goto(`${BASE}/dashboard/incidents?open=${saved.id}`);
    await page.getByRole("button", { name: "Reopen" }).click();
    await until("the incident to reopen", async () => (await state(b.id)).stats.resolved === 0);
    await page.done();
  },

  "a refused assignment is never shown as done": async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id, quiet: ["409"] });
    await page.route("**/assign", (r) => r.fulfill({ status: 409, contentType: "application/json", body: '{"detail":"This incident is already closed."}' }));
    const panel = page.getByRole("region", { name: "Selected incident" });
    await panel.getByRole("button", { name: "Approve & Assign" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Approve & Assign" }).click();
    await text(page, "This incident is already closed.");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await seen(panel.getByText("Pending review"));
    assert.equal(await panel.getByText("Assigned team").count(), 0);
    await page.done();
  },

  "dismiss from the queue": async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id });
    const panel = page.getByRole("region", { name: "Selected incident" });
    const first = await panel.getByRole("heading", { level: 2 }).innerText();
    await panel.getByRole("button", { name: "Dismiss" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Dismiss" }).click();
    // It stays on screen, marked as dismissed, so a slip can be undone.
    await seen(panel.getByRole("button", { name: "Reopen" }));
    assert.equal((await state(b.id)).stats.active, 18);
    assert.equal(
      await page
        .getByRole("region", { name: "Priority Queue" })
        .getByText(first.replace(/^.* in /, ""))
        .count(),
      0,
    );
    await page.done();
  },

  "edit a reply, then restore it": async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id });
    const panel = page.getByRole("region", { name: "Selected incident" });
    await panel.getByRole("button", { name: "Edit the English draft" }).click();
    await panel.getByRole("textbox", { name: "English reply" }).fill("Help is being arranged. Stay on the roof.");
    await panel.getByRole("button", { name: "Save reply" }).click();
    await seen(panel.getByText("Help is being arranged. Stay on the roof."));
    await seen(panel.getByText(", edited"));
    await panel.getByRole("button", { name: "Restore the original English draft" }).click();
    await until("the original draft", async () => (await panel.getByText(", edited").count()) === 0);
    await page.done();
  },

  "give a place to an incident that has none": async () => {
    const b = await board();
    const lost = (await state(b.id)).incidents.find((i) => i.location.lat === null);
    const page = await visit(`/dashboard/incidents?open=${lost.id}`, { id: b.id });
    await page.getByRole("button", { name: "Set place" }).click();
    await page.getByLabel("Town, village or area anywhere in India").fill("Chengannur");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Chengannur/ })
      .first()
      .click();
    await text(page, `${lost.id} moved to Chengannur`);
    await text(page, "Placed by an operator");
    const now = (await state(b.id)).incidents.find((i) => i.id === lost.id);
    assert.ok(now.location.set_by_operator && now.options.length > 0, "teams are ranked once there is a place");
    await page.done();
  },

  "a shared place name is asked about, not guessed": async () => {
    const b = await board();
    const lost = (await state(b.id)).incidents.find((i) => i.location.unsure === "Rampur");
    assert.equal(lost.location.lat, null);
    const page = await visit(`/dashboard/incidents?open=${lost.id}`, { id: b.id });
    await text(page, /places in India are called Rampur/);
    await page.getByRole("button", { name: "Set place" }).click();
    await page.getByLabel("Town, village or area anywhere in India").fill("Rampur, Himachal Pradesh");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Rampur.*Himachal Pradesh/ })
      .first()
      .click();
    await text(page, `${lost.id} moved to Rampur`);
    const now = (await state(b.id)).incidents.find((i) => i.id === lost.id);
    assert.equal(now.location.state, "Himachal Pradesh");
    await page.done();
  },

  "show one state, then all of India": async () => {
    const b = await board();
    const page = await visit("/dashboard/incidents", { id: b.id });
    const rows = () => page.locator("tbody tr").count();
    await text(page, "19 open, 0 closed");
    const area = page.getByRole("combobox", { name: "State" });
    await area.selectOption("Assam");
    const want = (await state(b.id)).incidents.filter((i) => i.location.state === "Assam").length;
    assert.ok(want > 1);
    await until("only Assam", async () => (await rows()) === want);
    await area.selectOption("");
    await until("the whole country", async () => (await rows()) > want);
    await page.done();
  },

  "download the incident list, as filtered and without phone numbers": async () => {
    const b = await board();
    const page = await visit("/dashboard/incidents?priority=critical", { id: b.id });
    const saving = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download list" }).click();
    const file = await saving;
    assert.match(file.suggestedFilename(), /^reliefradar-test-messages-.+\.csv$/);
    const lines = readFileSync(await file.path(), "utf8")
      .trimEnd()
      .split("\r\n");
    const critical = (await state(b.id)).incidents.filter((i) => i.priority === "critical");
    assert.equal(lines.length, critical.length + 1);
    for (const i of critical)
      assert.ok(
        lines.some((l) => l.startsWith(`"${i.id}"`)),
        `${i.id} is missing`,
      );
    assert.ok(!/90000 ?0/.test(lines.join()), "a phone number is in the file");
    await page.getByRole("searchbox", { name: "Search incidents" }).fill("nothing like this");
    await until("the button to switch off", () => page.getByRole("button", { name: "Download list" }).isDisabled());
    await page.done();
  },

  "every corner of India can be found and placed": async () => {
    for (const [q, name] of [
      ["Leh", "Ladakh"],
      ["Kanyakumari", "Tamil Nadu"],
      ["Tawang", "Arunachal Pradesh"],
      ["Bhuj", "Gujarat"],
      ["Port Blair", "Andaman and Nicobar"],
      ["Kavaratti", "Lakshadweep"],
      ["Jaisalmer", "Rajasthan"],
      ["Imphal", "Manipur"],
      ["Gangtok", "Sikkim"],
      ["Panaji", "Goa"],
    ]) {
      const [first] = await api(`/places?q=${encodeURIComponent(q)}`);
      assert.equal(first?.state, name, q);
    }
  },

  "a board can cover one state": async () => {
    const b = await board("live");
    const page = await visit("/dashboard/settings", { id: b.id });
    await page.getByRole("combobox", { name: "State this board covers" }).selectOption("Bihar");
    await until("the board to change", async () => (await state(b.id)).focus === "Bihar");
    await api(`/report/${b.code}`, { text: "9 people stuck on a rooftop in Rampur, no way out, please send a boat" });
    await until("the report", async () => (await state(b.id)).incidents.length === 1);
    const [i] = (await state(b.id)).incidents;
    assert.ok(i.location.lat === null || i.location.state === "Bihar", "never placed in another state");
    await page.done();
  },

  "pull a wrongly joined report out": async () => {
    const b = await board();
    const before = await state(b.id);
    const joined = before.incidents.find((i) => i.reports > 1);
    const page = await visit(`/dashboard/incidents?open=${joined.id}`, { id: b.id });
    await page
      .getByRole("button", { name: /different emergency/ })
      .last()
      .click();
    await text(page, "Report moved to its own incident");
    const after = await state(b.id);
    assert.equal(after.incidents.length, before.incidents.length + 1);
    assert.equal(
      after.incidents.reduce((s, i) => s + i.reports, 0),
      before.incidents.reduce((s, i) => s + i.reports, 0),
      "no report is lost",
    );
    await page.done();
  },

  "a first visit plays by itself, pauses, finishes and replays": async () => {
    const page = await visit("/dashboard");
    const bar = page.getByRole("group", { name: "Replay controls" });
    await bar.getByRole("button", { name: "Pause the replay" }).click();
    await bar.getByRole("button", { name: "Play the replay" }).waitFor();
    const id = await page.evaluate(() => localStorage.getItem("reliefradar.board"));
    const held = (await state(id)).stats.total;
    await new Promise((r) => setTimeout(r, 900));
    assert.equal((await state(id)).stats.total, held, "nothing arrives while paused");
    await api(`/workspaces/${id}/replay`, { action: "finish" });
    await text(bar, "40/40");
    await until("the figures to catch up", async () => (await page.getByText("Active incidents").locator("..").innerText()).startsWith("19"));
    await bar.getByRole("button", { name: "Play again from the start" }).click();
    await bar.getByRole("button", { name: "Pause the replay" }).waitFor();
    assert.ok((await state(id)).stats.total < 40);
    await page.done();
  },

  "add a message, with its phone number hidden": async () => {
    const b = await board("live");
    const page = await visit("/dashboard/live", { id: b.id });
    await page.getByRole("button", { name: "Add a message" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("We are 4 people stuck on the roof near the temple in Aranmula, water rising. Call 9847012345");
    await dialog.locator('button[type="submit"]').click();
    await until("the message", async () => (await state(b.id)).stats.total === 1);
    await dialog.waitFor({ state: "hidden" });
    await text(page, /stuck on the roof/);
    assert.ok(!(await page.content()).includes("9847012345"), "the number is not on the page");
    assert.ok(!JSON.stringify(await state(b.id)).includes("9847012345"), "the number is not in the data");
    await page.done();
  },

  "switch the message source": async () => {
    const b = await board();
    const page = await visit("/dashboard/settings", { id: b.id });
    await page.getByRole("radio", { name: /Live board/ }).click();
    const dialog = page.getByRole("dialog", { name: /Replace what is on this board/ });
    if (await dialog.isVisible().catch(() => false)) await dialog.getByRole("button").last().click();
    await until("an empty live board", async () => (await state(b.id)).replay.dataset === "live");
    await page.getByRole("link", { name: "Overview" }).first().click();
    await text(page, "No incoming messages yet.");
    await page.done();
  },

  "a public report reaches the dashboard by itself": async () => {
    const b = await board("live");
    const desk = await visit("/dashboard", { id: b.id });
    await text(desk, "No active incidents detected.");
    const phone = await visit(`/report/${b.code}`, { size: [390, 844], isMobile: true, hasTouch: true });
    await phone.getByLabel("Language").selectOption("ml");
    await phone.locator("#message").fill("ആലുവയിൽ ഞങ്ങൾ 8 പേർ ടെറസിൽ കുടുങ്ങി, വെള്ളം ഉയരുന്നു");
    await phone.locator('button[type="submit"]').click();
    await text(phone, "നിങ്ങളുടെ സന്ദേശം ലഭിച്ചു");
    await text(phone, "Aluva");
    await seen(desk.getByRole("region", { name: "Selected incident" }).getByText("Rescue needed in Aluva"));
    await phone.done();
    await desk.done();
  },

  "an expired report link says so": async () => {
    const page = await visit("/report/00000000", { size: [390, 844], quiet: ["404"] });
    await text(page, /not open/);
    await page.done();
  },

  "a lost connection is never shown as live, and heals": async () => {
    const b = await board();
    const page = await visit("/report/none", { id: b.id, quiet: ["404", "ERR_FAILED", "Failed to load"] });
    await page.route("**/events", (r) => r.abort());
    await page.goto(`${BASE}/dashboard`);
    await text(page, /Reconnecting|Connecting/i);
    assert.equal(await page.getByRole("button", { name: "Play again from the start" }).isDisabled(), true);
    await page.unroute("**/events");
    await seen(page.getByText("Replay", { exact: true }));
    await page.done();
  },

  "a server that cannot be reached gives a way back": async () => {
    const page = await visit("/report/none", { quiet: ["404", "ERR_FAILED", "Failed to load"] });
    await page.route("**/api/**", (r) => r.abort());
    await page.goto(`${BASE}/dashboard`);
    await text(page, "The board could not be loaded");
    await page.unroute("**/api/**");
    await page.getByRole("button", { name: /Try again/ }).click();
    await text(page, "Messages processed");
    await page.done();
  },

  "keyboard: skip link, dialog focus, Escape": async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id });
    await text(page, "Priority Queue");
    await page.keyboard.press("Tab");
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Skip/);
    const button = page.getByRole("region", { name: "Selected incident" }).getByRole("button", { name: "Approve & Assign" });
    await button.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    assert.equal(await page.evaluate(() => !!document.activeElement.closest("dialog")), true);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await until("focus to return", () => button.evaluate((el) => el === document.activeElement));
    await page.done();
  },

  "landing: try it reads every example": async () => {
    const page = await visit("/");
    await text(page, "Running now");
    for (const [name, want] of [
      ["English", "Majuli"],
      ["हिन्दी", "Darbhanga"],
      ["தமிழ்", "Velachery"],
      ["বাংলা", "Ghatal"],
      ["A shared name", "Rampur"],
      ["Not a plea", "Set aside."],
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
      await page.getByRole("button", { name: "Read this message" }).click();
      await seen(page.locator('[aria-live="polite"]').getByText(want));
    }
    // The message itself names the town, so look at what was understood, not at any mention of it.
    await page.getByRole("button", { name: "English", exact: true }).click();
    await page.getByRole("button", { name: "Read this message" }).click();
    await seen(page.locator('[aria-live="polite"]').getByText("Majuli district, Assam"));
    await seen(page.locator('[aria-live="polite"]').getByText("5 people"));
    await page.getByRole("link", { name: "Open the dashboard" }).first().click();
    await page.waitForURL("**/dashboard");
    await page.done();
  },

  "landing: calm for people who ask for less motion": async () => {
    const page = await visit("/", { reducedMotion: "reduce" });
    await text(page, "From Signals");
    assert.equal(await page.getByRole("button", { name: /moving picture/ }).count(), 0);
    await page.done();
  },
};

const PAGES = ["", "/live", "/incidents", "/map", "/teams", "/analytics", "/settings"];
for (const size of [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1600, 900],
  [1920, 1080],
  [820, 1180],
  [390, 844],
]) {
  checks[`layout and accessibility at ${size.join("×")}`] = async () => {
    const b = await board();
    const page = await visit("/dashboard", { id: b.id, size, axe: true });
    const found = [];
    const look = async (path) => {
      await page.waitForTimeout(700);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) found.push(`${path}: ${over}px too wide`);
      if ((await page.locator("h1").count()) !== 1) found.push(`${path}: ${await page.locator("h1").count()} main headings`);
      const bad = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })).violations.map(
          (v) => `${v.id}: ${v.nodes[0].html.slice(0, 140)} ${v.nodes[0].any[0]?.message ?? ""}`,
        ),
      );
      found.push(...bad.map((x) => `${path}: ${x}`));
    };
    for (const p of PAGES) {
      await page.goto(`${BASE}/dashboard${p}`);
      await seen(page.locator("h1").or(page.getByText("Messages processed")));
      await look(`/dashboard${p}`);
    }
    await page.goto(`${BASE}/`);
    await look("/");
    assert.deepEqual(found, []);
    await page.done();
  };
}

let failed = 0;
try {
  await until(
    "the server to start",
    () =>
      fetch(`${BASE}/api/health`).then(
        (r) => r.ok,
        () => false,
      ),
    20_000,
  );
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL ?? "chrome",
    headless: true,
    args: process.platform === "darwin" ? ["--use-angle=metal"] : ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const todo = Object.entries(checks).filter(([name]) => !only.length || only.some((w) => name.includes(w)));
  const began = Date.now();
  const total = todo.length;
  await Promise.all(
    Array.from({ length: Number(process.env.JOBS ?? 3) }, async () => {
      for (let next; (next = todo.shift());) {
        const [name, run] = next;
        const t = Date.now();
        try {
          await run();
          console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
        } catch (e) {
          failed++;
          console.log(
            `FAIL  ${name}\n      ${String(e.message ?? e)
              .split("\n")
              .slice(0, 26)
              .join("\n      ")}`,
          );
        }
      }
    }),
  );
  console.log(`\n${total - failed} of ${total} passed in ${((Date.now() - began) / 1000).toFixed(0)} s`);
} finally {
  await browser?.close();
  server.kill();
  await Promise.race([stopped, new Promise((r) => setTimeout(r, 6000))]);
  if (complaints.trim()) {
    failed++;
    console.log(`The server reported problems:\n${complaints.slice(-1800)}`);
  }
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
