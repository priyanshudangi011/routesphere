# Verification results

| Check | Observed result |
| --- | --- |
| PostgreSQL and Redis | Both dedicated Compose containers healthy |
| Prisma | Schema validated, client generated, initial migration applied |
| Seed repeatability | Two runs each reported 2 organizations, 26 vehicles, 32 drivers, 100 shipments and 130 GPS events |
| Vitest and Supertest | 6 passed against real PostgreSQL, including concurrent assignment, duplicate proof and complete delivery history |
| pytest | 3 passed for FastAPI route planning |
| Playwright Chromium | 7 passed against the Docker stack, covering the styled evaluator entry, five role journeys, dispatcher route planning and live fleet positions |
| Full Docker stack | Next.js, Express, FastAPI, PostgreSQL and Redis started in the dedicated RouteSphere project. The containerized sign-in page responded on loopback port 3311. |
| Encrypted recovery drill | AES-256-GCM archive restored to an isolated temporary database. 100 shipments, 26 vehicles, 130 GPS events and the latest-position digest matched, with pgvector enabled. |
| npm dependency audit | 0 critical and 4 high entries in the Prisma CLI dependency chain |
| Public HTTPS smoke | Production landing CSS, rejected access code with retained role, protected API and spoofed-header denial, role navigation and shipment timelines for all five roles, mobile driver, GPS refresh, route optimization and logout verified |
| Hosted CI | GitHub Actions run 50636793991 passed on the initial published commit |
