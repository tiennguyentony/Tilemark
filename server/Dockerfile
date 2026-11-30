# Label_Server image (create-label design, "Dockerfile outline"; Requirements 9.4, 12.1, 12.2).
# Build context: /server. No secrets, keys or credentials; the only setting the app reads is
# ALLOWED_ORIGINS, passed at deploy time. Cloud Run sets PORT; 8080 is the fallback.
FROM python:3.12-slim
WORKDIR /srv

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# The model check is stdlib-only and imports nothing else from app/, so it runs before the
# rest of the code is copied. An LFS pointer or a wrong file fails the build here (12.2).
COPY app/model_check.py app/model_check.py
COPY models/ models/
RUN python -m app.model_check models/20261129-0c5d0ac

COPY samples/ samples/
COPY app/ app/

RUN useradd --uid 10001 --no-create-home tilemark
USER tilemark

EXPOSE 8080
# Shell form so ${PORT} is expanded; exec makes uvicorn PID 1 and receive SIGTERM.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1 --no-access-log"]
