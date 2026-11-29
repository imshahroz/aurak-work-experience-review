FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
# Demo data lives inside the container and is rebuilt from fixtures/starting.sqlite on every start.
CMD ["sh","-c","uvicorn review_server:app --host 0.0.0.0 --port ${PORT:-10000}"]
