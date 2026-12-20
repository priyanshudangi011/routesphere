# RouteSphere

RouteSphere is Priyanshu Dangi’s independent Project 10 logistics workspace. It includes dispatcher, driver, warehouse operator, customer and fleet administrator accounts with role-scoped shipment views.

## Local evaluator access

Run these commands in PowerShell from this folder. The first command creates local secrets if needed and starts the dedicated PostgreSQL and Redis containers.

```powershell
npm ci
. ./infra/docker/local.ps1 -Create -Start
npm run db:generate
npm run db:migrate
npm run db:seed
```

Open three terminals in the RouteSphere folder.

```powershell
# API
. ./infra/docker/local.ps1
npm run dev:api
```

```powershell
# Route optimizer
python -m pip install -r services/optimizer/requirements.txt
python -m uvicorn main:app --app-dir services/optimizer --host 127.0.0.1 --port 8310
```

```powershell
# Website
npm run dev:web
```

Open [the local evaluator role picker](http://localhost:3310/sign-in#demo). In this synthetic workspace, warehouse operators prepare shipments, dispatchers assign vehicles and drivers, assigned drivers record progress and proof, customers track owned shipments, and fleet administrators manage vehicle records.

For the containerized application, load the dedicated environment and run `docker compose -f infra/docker/compose.yml --profile application up -d --build --wait`. Free local port 3310 before starting the web container. Only the website and development data stores have loopback port mappings.

## Verification

```powershell
. ./infra/docker/local.ps1
npm test
python -m pip install pytest httpx
python -m pytest -q services/optimizer
npx playwright install chromium
npx playwright test
```

See [architecture](ARCHITECTURE.md), [progress](PROGRESS.md), [assessment evidence](docs/ASSESSMENT_TRACEABILITY_REPORT.md), [security](docs/SECURITY.md) and [OpenAPI](docs/openapi.yaml).
