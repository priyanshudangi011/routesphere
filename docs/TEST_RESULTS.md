# Verification results

| Check | Observed result |
| --- | --- |
| PostgreSQL and Redis | Both dedicated Compose containers healthy |
| Prisma | Client generated and the warehouse and assistant migration applied to the dedicated PostgreSQL database |
| Seed repeatability | Two runs each reported 2 organizations, 26 vehicles, 32 drivers, 100 shipments and 130 GPS events |
| Vitest and Supertest | 8 passed against PostgreSQL and Redis, including warehouse isolation, concurrent approval protection and stalled-job recovery |
| pytest | 4 passed for FastAPI route planning and tracking validation/freshness |
| Playwright Chromium | 8 passed against the Docker stack, including all five roles, four warehouse queues, theme persistence, workspace search and role switching |
| Full Docker stack | Next.js, Express, FastAPI, PostgreSQL, Redis and the BullMQ worker started in the dedicated RouteSphere project |
| Encrypted recovery drill | AES-256-GCM archive restored to an isolated temporary database. 100 shipments, 26 vehicles, 130 GPS events and the latest-position digest matched, with pgvector enabled. |
| npm dependency audit | 0 critical and 4 high entries in the Prisma CLI dependency chain |
| Public HTTPS workspace | All five redesigned role dashboards rendered in independent Chromium sessions. Synthetic shipment RS-C3C6CB0C-882 had persisted receipt/loading checkpoints and was visible in the public outgoing queue with its approved assistant action. |
| Hosted CI | GitHub Actions run 50636793991 passed on the initial published commit |
