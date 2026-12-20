# Security

- The evaluator login is enabled locally through `ROUTESPHERE_DEMO_ENABLED=1` and only selects fixtures from the synthetic evaluator organization.
- Protected requests read current membership and session state from PostgreSQL. Refresh cookies are HttpOnly and same-site. Refresh and logout verify origin. Replay of a rotated refresh token revokes its family.
- Customer and driver shipment records are queried using the associated account. Warehouse access is scoped to its warehouse. Fleet access for drivers is scoped to an active assignment.
- GPS event identity and projected state use PostgreSQL uniqueness and locking. Invalid coordinates, stale or future timestamps, changed duplicate payloads and suspicious forward jumps are handled explicitly.
- Public operation requires isolated synthetic data, write-abuse controls and independently configured HTTPS. Shared demo role selection should remain disabled outside an isolated environment.
