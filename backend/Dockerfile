FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq-dev gcc curl tesseract-ocr libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

EXPOSE 8000

# Render (and similar PaaS Docker runtimes) assign the listen port via a PORT
# env var at container start rather than honoring EXPOSE; default to 8000 so
# `docker run`/docker-compose without PORT set still behaves as before.
ENV PORT=8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD sh -c "curl -f http://localhost:${PORT}/api/health || exit 1"

CMD ["sh", "-c", "alembic upgrade head && python -m scripts.seed_rbac && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
