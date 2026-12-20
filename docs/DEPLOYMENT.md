# Deployment evidence

The supported evaluator route is [localhost:3310](http://localhost:3310). PostgreSQL and Redis use the dedicated `routesphere` Compose project. The application profile defines Next.js, Express and FastAPI. See the root README for the local commands.

The [temporary evaluator demo](https://spiritual-compute-filed-silence.trycloudflare.com/) opens on the public RouteSphere landing page. **Live demo** leads to the five-role sign-in and access-code form. The tunnel serves the product entry pages and their static assets before sign-in. Workspace pages require the evaluator cookie, and the API also checks the user token and role. The tunnel expires when its local process closes or after eight hours. The untracked Desktop file `.routesphere-demo-access` holds its access code. A fresh URL and code can be generated with `node infra/docker/evaluator-tunnel.mjs` while the Docker website is running on port 3311.

Permanent HTTPS is pending verified free capacity for the application, durable PostgreSQL and Redis. Render free instance hours are shared per workspace and its free databases expire after 30 days. The available Render workspace has existing services and the connector exposed no remaining quota figure. No Render services, databases, previous projects or billing settings were changed. [Render free plan limits](https://render.com/docs/free)

Chromium exercised the public landing and production assets, rejected an incorrect access code, signed in under each of the five roles, and followed a shipment timeline in each role. The dispatcher refreshed fleet positions and ran the route optimizer. Direct API access without the evaluator cookie returned HTTP 401, including a request with caller-supplied gate and routing headers.

The current deployment adds the redesigned five-role workspace, dedicated warehouse queues and BullMQ worker. Before images were captured against the prior container build. After images were captured against public HTTPS with separate evaluator sessions. The public warehouse workspace displayed shipment RS-C3C6CB0C-882 in Outgoing shipments and its saved assistant approval.
