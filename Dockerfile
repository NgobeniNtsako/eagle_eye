# Eagle Mining Eye Projects: one container serving the public website and the API.
# Stage 1 builds the React site; stage 2 runs FastAPI, which serves that build and pre-renders pages for search engines.

FROM node:20-bookworm-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# No REACT_APP_BACKEND_URL: the site and API share one domain, so the app calls its own origin.
RUN GENERATE_SOURCEMAP=false npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000 FRONTEND_BUILD_DIR=/app/frontend/build
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/*.py ./
COPY --from=web /app/frontend/build /app/frontend/build
RUN useradd --create-home appuser
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
