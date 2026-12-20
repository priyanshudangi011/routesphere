FROM node:22-bookworm-slim AS web-platform
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY . .
RUN npm ci && npm run db:generate
ARG ROUTESPHERE_INTERNAL_API=http://api:4310
ENV ROUTESPHERE_INTERNAL_API=${ROUTESPHERE_INTERNAL_API}
RUN npm run build
USER node
EXPOSE 3310 4310
CMD ["npm", "run", "start", "-w", "@routesphere/web"]

FROM python:3.11-slim AS optimizer
WORKDIR /app
COPY services/optimizer/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY services/optimizer/main.py .
USER 10001
EXPOSE 8310
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8310"]
