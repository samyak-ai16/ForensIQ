FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --system forensiq \
    && useradd --system --gid forensiq --create-home forensiq

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY __init__.py client.py server.py ./
RUN chown -R forensiq:forensiq /app

USER forensiq

CMD ["python", "server.py"]
