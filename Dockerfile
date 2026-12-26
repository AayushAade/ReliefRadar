# One image: the built dashboard and the API that serves it.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/data FRONTEND_DIR=/app/frontend/dist PORT=8000
WORKDIR /app/backend
COPY backend/pyproject.toml ./
COPY backend/reliefradar ./reliefradar
RUN pip install --no-cache-dir -e .
COPY backend/data ./data
COPY --from=web /web/dist /app/frontend/dist
# Unpack the village list now, so a small server wakes in seconds.
RUN useradd --create-home app && mkdir -p /data && python -c "from reliefradar.geo import gazetteer; gazetteer()" && chown -R app /data
USER app
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn reliefradar.main:app --host 0.0.0.0 --port $PORT --log-level warning"]
