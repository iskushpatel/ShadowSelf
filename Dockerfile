FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build


FROM python:3.13-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY pyproject.toml README.md ./
RUN pip install --no-cache-dir .
ARG INSTALL_BROWSER=true
RUN if [ "$INSTALL_BROWSER" = "true" ]; then \
      apt-get update && apt-get install -y --no-install-recommends libatomic1 && \
      python -m playwright install --with-deps chromium; \
    fi && rm -rf /var/lib/apt/lists/*

COPY main.py ./main.py
COPY backend ./backend
COPY db ./db
COPY infra ./infra
COPY --from=frontend-build /app/frontend_static ./frontend_static

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
