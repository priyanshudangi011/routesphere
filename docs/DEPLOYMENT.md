# Deployment evidence

The supported evaluator route is [localhost:3310](http://localhost:3310). PostgreSQL and Redis use the dedicated `routesphere` Compose project. The application profile defines Next.js, Express and FastAPI. See the root README for the local commands.

The password-gated [temporary evaluator demo](https://herb-shadows-art-additionally.trycloudflare.com/) was verified in Chromium. The check exercised the HTTPS access screen, dispatcher login, a PostgreSQL-backed shipment timeline, the FastAPI optimizer and logout. An unauthenticated API request returned HTTP 401. The tunnel expires when its local process closes or after eight hours. The untracked Desktop file `.routesphere-demo-access` holds its access code. A fresh URL and code can be generated with `node infra/docker/evaluator-tunnel.mjs` while the Docker website is running on port 3311.

Permanent HTTPS is pending verified free capacity for the application, durable PostgreSQL and Redis. Render free instance hours are shared per workspace and its free databases expire after 30 days. The available Render workspace has existing services and the connector exposed no remaining quota figure. No Render services, databases, previous projects or billing settings were changed. [Render free plan limits](https://render.com/docs/free)
