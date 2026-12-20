FROM node:22-bookworm-slim AS web-platform
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run db:generate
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
COPY services/optimizer/main.py services/optimizer/tracking.py ./
USER 10001
EXPOSE 8310
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8310"]
