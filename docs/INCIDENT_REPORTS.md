# Incident exercises

## Delayed and replayed vehicle telemetry

The PostgreSQL API integration test sent concurrent duplicate events, reordered events, equal timestamps, a changed duplicate payload, a future timestamp and an implausible jump. The final projection stayed on the expected event and the test verified the outbox count. This exercises recovery of correct projection under out-of-order arrival. GPS outage replay through a worker remains pending.

## Session replay

The API suite rotated a refresh token, replayed the original, and checked that the new access token was invalidated. This verifies family revocation after a replay. The provider-outage drill remains pending.

## Encrypted database recovery

`python tests/restore_drill.py` generated a PostgreSQL custom-format dump. It encrypted the dump with AES-256-GCM using a temporary key, decrypted it for restore into a uniquely named database and compared data against the source. Counts matched for 100 shipments, 26 vehicles and 130 GPS events. Both databases reported pgvector enabled and a matching latest-position digest of `21a1f3b8aa6b5a5117fb359a9b7e25c1`. The temporary database and archive were removed after verification.
