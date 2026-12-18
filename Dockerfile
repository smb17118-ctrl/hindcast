FROM python:3.12-slim
ENV UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy PYTHONUNBUFFERED=1
WORKDIR /app
RUN python -m pip install --no-cache-dir uv==0.14.0
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project --no-dev
COPY src src
RUN uv sync --frozen --no-dev
COPY data data
COPY results results
COPY templates/language.json templates/language.json
COPY PREREGISTRATION.md ./
ENTRYPOINT ["/app/.venv/bin/hindcast"]
CMD ["reproduce", "--quick"]
