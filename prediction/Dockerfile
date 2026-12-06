# Build from the repository root: docker build -f prediction/Dockerfile .
# The service reads ../shared/schemas relative to its source, so keep this layout.
FROM python:3.12-slim
WORKDIR /app
COPY shared/ shared/
COPY prediction/ prediction/
RUN pip install --no-cache-dir -e ./prediction
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1
# One worker: published snapshots live in memory and must be shared with execution.
CMD ["uvicorn", "gamesense_prediction.main:app", "--host", "0.0.0.0", "--port", "8000"]
