# Architecture

```mermaid
flowchart LR
    Browser[Evaluator browser] --> Next[Next.js workspace]
    Next -->|same-origin API proxy| API[Express API and RBAC]
    API -->|Prisma and scoped transactions| DB[(RouteSphere PostgreSQL)]
    API -->|route estimates and telemetry checks| Opt[FastAPI]
    DB --> Outbox[(Transactional outbox)]
    Outbox --> Worker[BullMQ relay and worker]
    Worker <--> Redis[(RouteSphere Redis)]
```

The API owns identity checks, warehouse and dispatch state transitions, GPS ingestion and location projection. PostgreSQL owns durable business state. FastAPI estimates routes, validates authorized GPS payloads and summarizes freshness. The assistant persists user-scoped turns and references, with deterministic answers and an explicit approval step for warehouse loading. BullMQ uses outbox row IDs as job identities and acknowledges each event at most once in PostgreSQL. Third-party notification delivery remains pending.

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : includes
    USER ||--o{ SESSION : establishes
    USER ||--o{ ASSISTANT_TURN : saves
    ORGANIZATION ||--o{ SHIPMENT : owns
    CUSTOMER ||--o{ SHIPMENT : orders
    WAREHOUSE ||--o{ SHIPMENT : prepares
    SHIPMENT ||--o| ASSIGNMENT : has
    SHIPMENT ||--o{ STATUS_EVENT : records
    SHIPMENT ||--o| DELIVERY_PROOF : records
    DRIVER ||--o{ ASSIGNMENT : fulfills
    VEHICLE ||--o{ ASSIGNMENT : carries
    VEHICLE ||--o{ GPS_EVENT : emits
    VEHICLE ||--o| POSITION : projects
    VEHICLE ||--o{ MAINTENANCE : receives
```

Vehicle row locking serializes GPS writes for one vehicle. Event identity is unique within a tenant and vehicle. A newer timestamp, or a lexicographically higher event ID at equal timestamp, orders the position projection. A transaction records the positioned event and outbox entry together. The API applies role and tenant scope before shipment and GPS access.

The optimizer uses great-circle distance and nearest feasible stop selection. It checks load capacity, service duration, windows and prerequisites. Distance and time are estimates. A partial itinerary lists unserved stops, and the search can miss feasible itineraries.
