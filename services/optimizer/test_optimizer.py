from fastapi.testclient import TestClient
from main import app

client = TestClient(app)
START = {"latitude": 22.72, "longitude": 75.86}


def test_nearest_route_is_deterministic_and_improves_distance():
    request = {"start": START, "stops": [
        {"id": "far", "latitude": 22.92, "longitude": 75.86},
        {"id": "near", "latitude": 22.75, "longitude": 75.86},
    ]}
    first = client.post("/optimize", json=request).json()
    assert first == client.post("/optimize", json=request).json()
    assert first["order"] == ["near", "far"]
    assert first["optimizedKm"] < first["baselineKm"]


def test_pickup_capacity_and_delivery_windows():
    request = {"start": START, "capacity_kg": 3, "stops": [
        {"id": "drop", **START, "weight_change": -2, "after": ["pick"], "earliest": 20},
        {"id": "pick", **START, "weight_change": 2, "service_minutes": 5},
        {"id": "oversized", **START, "weight_change": 9},
        {"id": "expired", "latitude": 23.8, "longitude": 76, "latest": 1},
    ]}
    result = client.post("/optimize", json=request).json()
    assert result["order"] == ["pick", "drop"]
    assert result["schedule"][1]["arrivalMinutes"] == 20
    assert result["unserved"] == ["expired", "oversized"]
    assert not result["complete"]


def test_reject_invalid_input():
    assert client.post("/optimize", json={"start": {"latitude": 100, "longitude": 0}, "stops": []}).status_code == 422
    assert client.post("/optimize", json={"start": START, "stops": [{"id": "a", **START}] * 2}).status_code == 422


def test_tracking_validation_and_freshness():
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    payload = {"eventId": "test-event", **START, "eventTime": now.isoformat()}
    assert client.get("/tracking/readyz").status_code == 200
    assert client.post("/tracking/validate", json=payload).status_code == 200
    assert client.post("/tracking/validate", json={**payload, "latitude": 100}).status_code == 422
    result = client.post("/tracking/freshness", json={
        "observations": [now.isoformat(), (now - timedelta(minutes=9)).isoformat(), None],
    })
    assert result.json() == {"current": 1, "stale": 1, "noPosition": 1}
