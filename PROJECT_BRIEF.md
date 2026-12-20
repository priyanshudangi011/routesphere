# PROJECT 10 — RouteSphere

Build a complete, professional, submission-ready Fleet, Shipment, Dispatch & Real-Time Delivery Tracking Platform.

Developer: Priyanshu Dangi
Project: RouteSphere
Assessment: Orion LMS Project 10
Difficulty: Advanced / Very Difficult
Mandatory assessments: 15, including all AI and agentic extensions.
Total assessment points: 1500.

## 1. Execution instructions

Create an independent RouteSphere project on my Desktop and a new GitHub repository named routesphere under priyanshudangi011.

Do not modify any previous project, repository, database, deployment or cloud resource.

Work continuously from implementation through testing, deployment and submission. Parallelize independent work wherever safe.

Do not stop after creating a scaffold or individual commits.

Maintain PROGRESS.md and an assessment traceability report.

Prioritize a complete evaluator-facing website from the beginning. Successful compilation alone does not establish completion.

Strict hosting budget: ₹0. Never activate paid services.

## 2. Technology stack

Use:

- Next.js App Router, React, TypeScript and Tailwind CSS.
- TanStack Query, React Hook Form and Zod.
- Recharts and Lucide icons.
- Leaflet or MapLibre for interactive maps, with permitted map sources and a clearly labelled offline simulation fallback.
- Node.js, Express.js and TypeScript.
- PostgreSQL, Prisma and pgvector.
- Redis and BullMQ.
- Python, FastAPI, Pydantic and pytest.
- Vitest, React Testing Library, Supertest, HTTPX and Playwright.
- Docker, Docker Compose and GitHub Actions.
- OpenAPI, Swagger and Postman.

Use a modular monorepo:

apps/web
apps/api
packages/database
packages/shared
services/route-optimizer
services/tracking
services/ai
infra/docker
docs
tests

PostgreSQL is the authoritative business data store. Document service ownership and boundaries.

## 3. Premium frontend — mandatory priority

Build a complete enterprise logistics product inspired by professional fleet management platforms.

Design system:

- Premium navy, white, slate and electric blue.
- Green, amber and red operational status indicators.
- Professional RouteSphere branding.
- Light and dark modes.
- Responsive desktop, tablet and mobile layouts.
- Consistent typography, spacing, cards, charts, tables and forms.
- Accessible controls and keyboard navigation.
- Loading, empty, error and retry states.

Create a polished public landing page with product overview, interactive product preview, features, tracking entry, login and demo access.

Build a visible evaluator role picker from the beginning.

Support all five actual roles:

1. Dispatcher
2. Driver
3. Warehouse operator
4. Customer
5. Fleet administrator

Use real backend RBAC and a separate synthetic evaluator workspace with bounded sandbox actions. Do not assign every evaluator a restricted read-only role.

## 4. Complete application screens

Implement every required module with functional navigation and actual API integration.

### Logistics control center

- Total shipments.
- Active deliveries.
- Delivered shipments.
- Delayed shipments.
- Available vehicles.
- Active drivers.
- On-time delivery rate.
- Fleet utilization.
- Shipment activity charts.
- Live tracking map.
- Recent activity.
- Operational alerts.
- Quick actions.

### Shipments

- Create, edit, list and search shipment orders.
- Shipment detail page.
- Pickup and delivery addresses.
- Weight, volume and priority.
- Assigned vehicle and driver.
- Delivery windows.
- Shipment lifecycle timeline.
- Tracking number.
- Filters, pagination and exports.

### Live fleet tracking

- Interactive map with simulated vehicle markers.
- Vehicle status and last GPS update.
- Route polylines.
- Selected vehicle details.
- Latest location and ETA.
- Stale tracking warnings.
- GPS simulation controls for authorized demo users.

### Fleet management

- Vehicle registration and management.
- Vehicle type and capacity.
- Availability and utilization.
- Maintenance history.
- Odometer and service schedules.
- Vehicle assignment restrictions.

### Driver management

- Driver profiles.
- Availability.
- Assigned shipments and routes.
- Shift and assignment history.
- Delivery performance.
- Resource-level access restrictions.

### Dispatch center

- Unassigned shipment queue.
- Driver and vehicle availability.
- Assignment and reassignment.
- Capacity validation.
- Dispatch confirmation.
- Delay detection.
- Exception handling.
- Assignment conflict feedback.

### Route planning

- Interactive multi-stop route map.
- Pickup and delivery stops.
- Vehicle capacity.
- Delivery windows.
- Distance and estimated duration.
- Optimized stop sequence.
- Infeasible-route explanations.
- Compare original and optimized routes.
- Save and approve route plans.

### Driver mobile workspace

- Today's assigned tasks.
- Pickup confirmation.
- Start delivery.
- Shipment status updates.
- Stop completion.
- Simulated location updates.
- Proof-of-delivery upload.
- Failed delivery reporting.

### Warehouse dashboard

- Incoming and outgoing shipments.
- Shipment receiving.
- Loading and dispatch preparation.
- Warehouse assignment.
- Inventory movement visibility where relevant to shipment operations.
- Operational activity and exceptions.

### Customer tracking portal

- Authorized shipment tracking.
- Delivery status timeline.
- Estimated arrival.
- Privacy-safe shipment map.
- Delivery notifications.
- Proof-of-delivery visibility where authorized.

Never expose unrelated shipments or sensitive driver location history.

### Proof of delivery

- Synthetic delivery photos or documents.
- Delivery timestamp.
- Recipient confirmation.
- Secure file access.
- Duplicate submission prevention.
- Delivery completion validation.

### Maintenance

- Vehicle service schedules.
- Maintenance records.
- Due and overdue maintenance.
- Vehicle availability controls.

### Analytics and administration

- Shipment performance.
- Delivery success rates.
- Route efficiency.
- Fleet utilization.
- Delay trends.
- Notifications.
- Team and roles.
- Audit logs.
- Settings.
- AI usage and operational monitoring.

Every primary button must work. Do not create placeholder-only pages or hardcode dashboard metrics.

## 5. PostgreSQL architecture

Design a normalized relational database covering:

- Organizations and users.
- Roles and sessions.
- Customers and warehouses.
- Drivers and vehicles.
- Shipments and shipment stops.
- Route plans and route stops.
- Dispatch assignments.
- GPS events and latest-position projections.
- Shipment status history.
- Proof-of-delivery metadata.
- Maintenance records.
- Notifications.
- Audit events.
- Idempotency records.
- Outbox events and job executions.
- Knowledge documents, chunks and embeddings.
- AI conversations and feedback.
- Prompt versions.
- Agent executions, checkpoints, approvals and tool receipts.
- AI usage and evaluation records.

Implement tenant-scoped constraints, foreign keys, indexes, versioned migrations and transaction boundaries.

Use appropriate numeric precision, UTC timestamps and explicit state transitions.

Seed realistic synthetic data across at least two organizations, five roles, multiple warehouses, 25 vehicles, 30 drivers, 100 shipments and meaningful GPS history.

Make seeding idempotent. All demo records must be synthetic.

## 6. Authentication and location security

Implement secure authentication with short-lived access tokens, rotating hashed refresh tokens, session revocation, reuse detection and secure cookies.

Enforce:

- Tenant isolation.
- Server-side RBAC.
- Driver access only to assigned resources.
- Customer access only to authorized shipments.
- Dispatcher assignment permissions.
- Warehouse-specific access.
- Protection of sensitive location history.
- CSRF protection where applicable.
- CORS allowlists.
- Rate limits.
- Input validation.
- Safe error responses.
- Audit trails.

Never expose credentials or privileged production operations through public demo accounts.

## 7. Logistics REST APIs

Build versioned modular Express APIs under /api/v1 for all core modules.

Separate routes, controllers, services, repositories, validation and middleware.

Implement consistent response formats, pagination, filtering, request IDs and safe errors.

Use transactions, idempotency keys and optimistic concurrency or row locks where necessary.

Prevent concurrent double assignment of drivers or vehicles.

Validate vehicle capacity, availability, maintenance restrictions and shipment state transitions on the backend.

## 8. Critical GPS capstone

GPS events can arrive late, out of order or more than once.

Implement a reliable event ingestion pipeline that:

- Validates coordinates and timestamps.
- Authenticates the simulated device or event source.
- Rejects impossible coordinates and handles suspicious movement.
- Deduplicates events using stable event identifiers.
- Preserves valid historical events.
- Separates event time from ingestion time.
- Handles equal timestamps deterministically.
- Prevents late events from overwriting a newer position.
- Prevents invalid shipment status regression.
- Updates latest-position projections transactionally.
- Supports concurrent ingestion.
- Recovers safely after worker interruption.

Use simulated GPS only.

Add real PostgreSQL integration tests proving duplicate and out-of-order events do not corrupt latest location or shipment status.

Demonstrate this capstone through the UI and API.

## 9. Python route optimization

Build a typed Python route optimization service and reproducible CLI.

Support:

- Distance and travel-time estimation.
- Multiple stops.
- Vehicle weight and volume capacity.
- Delivery time windows.
- Pickup-before-delivery constraints.
- Service duration.
- Infeasible route detection.
- Deterministic route sequencing.
- Original versus optimized route comparison.

Use a documented algorithm appropriate for the project. Do not claim globally optimal routes unless proven.

Include sample inputs and outputs, validation, malformed-input handling, correctness tests and a measured performance benchmark.

Clearly distinguish estimated distance and travel time from live traffic information.

## 10. FastAPI tracking service

Implement:

- Authenticated GPS ingestion.
- Pydantic event validation.
- Latest-position projection.
- ETA calculation.
- Aggregated fleet reporting.
- Tracking freshness indicators.
- Health and readiness endpoints.
- Structured logging.
- Bounded concurrency and timeouts.

Express remains responsible for authoritative business authorization and state transitions. Avoid conflicting writes between services.

Connect tracking updates to the frontend using SSE, WebSockets or reliable polling.

## 11. Dispatch and event engine

Implement a shipment lifecycle such as:

CREATED → READY_FOR_DISPATCH → ASSIGNED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED.

Support valid exception, cancellation and failed-delivery paths.

Use explicit state transition rules.

Implement:

- Transactional assignment.
- Delayed shipment detection.
- Redis/BullMQ jobs.
- PostgreSQL transactional outbox.
- Idempotent event processing.
- Bounded retries.
- Failed-job handling.
- Worker restart recovery.
- Notification deduplication.
- Audit events.

Prove retries do not create duplicate assignments, delivery records or notifications.

## 12. Logistics integrations

Implement configurable adapters for:

- Maps and geocoding sandbox.
- Notification sandbox.
- Shipping label generation.
- Shipping API mock.
- Signed webhook verification.

Handle timeouts, provider limits, invalid responses, retries and idempotency.

Clearly label sandbox integrations.

Do not require paid map or notification APIs.

## 13. AI and agentic engineering

Implement every AI extension from the Project 10 handbook.

### Logistics AI assistant

Build a responsive assistant that can answer authorized questions about shipments, delays, fleet availability, route plans and maintenance.

Support progressive or streaming responses, cancellation, conversation history, feedback, citations and safe rendering.

### Provider integration

Implement a provider-agnostic OpenAI-compatible model interface with configurable provider/model, structured outputs, prompt versions, timeouts, bounded retries and token limits.

Use a clearly labelled deterministic mock provider by default if genuine free inference is unavailable.

Keep all provider credentials server-side.

### Knowledge and retrieval

Use PostgreSQL pgvector or a justified equivalent.

Implement document ingestion, normalization, deduplication, chunking, embedding versions, re-indexing, metadata filtering and authorized similarity retrieval.

Support resumable Python batch processing and observable failures.

Exclude revoked, deleted and unauthorized content.

Use synthetic logistics policies, route constraints and operational documents.

### Stateful dispatch assistant

Implement a persisted agent workflow for delayed shipment resolution:

1. Identify delayed shipment.
2. Retrieve authorized shipment and route records.
3. Inspect available drivers and vehicles.
4. Generate a feasible recovery plan.
5. Validate proposed actions.
6. Request human approval.
7. Execute approved sandbox reassignment.
8. Verify the result and record audit evidence.

Use explicit typed states, bounded iterations, checkpoints, conditional transitions and failure/escalation paths.

Prevent duplicate actions during retries and approval replay.

### MCP-compatible tools

Implement controlled tools such as:

- get_shipment_status
- get_latest_position
- list_available_vehicles
- calculate_eta
- optimize_route
- search_logistics_knowledge
- propose_dispatch_assignment

Define JSON schemas, authorization scopes, timeouts and error contracts.

Require explicit approval and idempotency for consequential write actions.

Never permit arbitrary SQL, shell commands, unrestricted URLs or unrestricted API execution.

### AI safety and evaluations

Test prompt injection, unauthorized retrieval, exfiltration, insecure rendering, invalid tool arguments, hallucination-prone questions, missing evidence and repeated requests.

Create a versioned golden evaluation dataset.

Measure task success, groundedness, structured-output validity, tool selection, refusal behavior, latency and usage.

Implement feature flags, kill switch, fallback, prompt rollback and cost/latency budgets.

Core logistics workflows must continue working during AI outages.

## 14. Docker infrastructure

Containerize:

- Next.js frontend.
- Express API.
- Python route optimizer.
- FastAPI tracking service.
- AI service.
- PostgreSQL.
- Redis.
- Background worker.

Use health checks, isolated networks, persistent volumes, non-root containers where practical and secure environment configuration.

Avoid conflicts with previous project containers and ports.

Verify complete Docker Compose startup and graceful shutdown.

## 15. Git collaboration and CI/CD

Use meaningful commits, feature branches, pull requests, CODEOWNERS, issue tracking and release tags.

Document route logic review and prompt/tool version governance.

Protect main where supported.

Never fabricate independent reviewer approval.

Create GitHub Actions workflows for:

- Lint and type checking.
- Frontend tests.
- Express API tests.
- Real PostgreSQL integration tests.
- Python tests.
- Playwright browser journeys.
- Migration verification.
- Security and dependency scans.
- Deterministic AI evaluations.
- Docker image builds and publishing.
- Staging and deployment verification.

Protect secrets and gate release on critical safety or authorization failures.

## 16. Comprehensive testing

Test all 15 assessment acceptance criteria.

Prioritize:

- Duplicate GPS events.
- Out-of-order GPS events.
- Impossible coordinates.
- Concurrent dispatch assignment.
- Route capacity and time windows.
- Invalid status transitions.
- Cross-tenant access.
- Unauthorized customer tracking.
- Driver resource restrictions.
- Duplicate proof of delivery.
- Notification retries.
- Worker interruption and recovery.
- AI prompt injection.
- Approval replay.
- Provider outage.
- Database restore.

Use real database integration tests for concurrency and data integrity.

Run browser journeys for all five roles on desktop and mobile.

Open every normal route in Chromium and verify all permitted primary actions.

Do not report frontend completion based only on builds.

## 17. API documentation

Provide complete OpenAPI/Swagger and Postman documentation covering:

- Shipment lifecycle.
- Fleet and driver management.
- Dispatch.
- GPS ingestion.
- Latest location.
- Route optimization.
- ETA.
- Proof of delivery.
- Webhooks.
- AI and agent tools.

Include payload schemas, authentication scopes, examples, error codes, rate limits and idempotency behavior.

Document AI provider settings, prompt versions, citations, retention, limitations and approval points.

## 18. Permanent deployment — ₹0 only

Check independent free hosting capacity early, in parallel with development.

Verify actual workspace quotas, database capacity, pgvector support and secure Redis availability.

Use a consolidated application container if appropriate to free hosting constraints, while preserving documented service boundaries.

Deploy with:

- Public HTTPS.
- Secure environment variables.
- Controlled network access.
- Database migrations.
- Synthetic demo seed.
- Health and readiness checks.
- Monitoring.
- Secure map configuration.
- Background processing.
- Database backups and verified restore.

Never modify previous project resources.

Never activate paid services or bypass provider quotas.

If equivalent hosting or architecture is needed, document it and identify evaluator approval requirements.

If permanent free hosting is genuinely unavailable, provide a secure temporary HTTPS evaluator demo and explicitly state that permanent deployment remains incomplete.

## 19. Incident simulations

Run controlled exercises for:

- Incorrect GPS position.
- Delayed tracking.
- Route calculation failure.
- Queue backlog.
- Notification outage.
- AI provider failure.
- Unsafe tool proposal.
- Repeated tool calls.

Capture actual logs, request IDs, metrics and audit events.

Demonstrate detection, containment, recovery and regression prevention.

Create incident reports containing root cause, impact, remediation and preventive tests.

## 20. Submission package

Create:

README.md
PROGRESS.md
ARCHITECTURE.md
docs/ASSESSMENT_TRACEABILITY_REPORT.md
docs/TEST_RESULTS.md
docs/DEPLOYMENT.md
docs/SECURITY.md
docs/INCIDENT_REPORTS.md
docs/AI_EVALUATION_REPORT.md
docs/openapi.yaml
docs/RouteSphere.postman_collection.json

Include architecture diagrams, ER diagrams, service/data-flow diagrams, setup instructions, migration and seed commands, backup/restore evidence and actual CI results.

Capture real Chromium screenshots of:

- Landing page.
- Role selection.
- Dispatcher dashboard.
- Fleet tracking map.
- Route optimization.
- Shipment management.
- Driver mobile workspace.
- Warehouse dashboard.
- Customer tracking.
- Fleet administration.
- AI assistant.
- Approval workflow.

Generate a professional submission PDF:

docs/RouteSphere_Submission_Priyanshu_Dangi.pdf

Include verified live links, GitHub links, screenshots, architecture, actual test results, all 15 assessment statuses and known limitations.

Include a concise technical viva guide so I can explain the implementation.

## Final completion gate

Do not claim completion until:

- All required screens are implemented and discoverable.
- All five roles are demonstrable.
- Actual logistics workflows work end to end.
- The GPS capstone is verified.
- Relevant tests pass.
- Hosted CI is verified.
- Deployment status is accurately documented.
- Submission PDF is generated and visually inspected.

Never fabricate results, assessment completion, screenshots, deployment evidence or independent reviews.

Continue without unnecessary intermediate reports. Ask only when a genuine authorization or infrastructure blocker requires my action.

Return the final website URL, API URL, Swagger URL, GitHub repository, final commit, CI link, PDF link, screenshots, test counts, 15-assessment status table, hosting cost and remaining blockers.

START NOW.