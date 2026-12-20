"""Deterministic nearest-feasible-stop planner using great-circle distance."""
import json
import math
import sys
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, model_validator
from tracking import router as tracking_router


class Point(BaseModel):
    model_config = ConfigDict(extra="forbid")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class Stop(Point):
    id: str = Field(min_length=1, max_length=80)
    earliest: int = Field(default=0, ge=0, le=10080)
    latest: int = Field(default=1440, ge=0, le=10080)
    service_minutes: int = Field(default=0, ge=0, le=720)
    weight_change: float = Field(default=0, allow_inf_nan=False)
    volume_change: float = Field(default=0, allow_inf_nan=False)
    after: list[str] = Field(default_factory=list, max_length=20)


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start: Point
    stops: list[Stop] = Field(min_length=1, max_length=100)
    speed_kph: float = Field(default=35, gt=0, le=150)
    capacity_kg: float = Field(default=1000, gt=0, le=50000)
    capacity_m3: float = Field(default=5, gt=0, le=200)

    @model_validator(mode="after")
    def validate_stops(self):
        ids = {stop.id for stop in self.stops}
        if len(ids) != len(self.stops):
            raise ValueError("stop identifiers must be unique")
        for stop in self.stops:
            if stop.earliest > stop.latest or stop.id in stop.after or not set(stop.after) <= ids:
                raise ValueError(f"invalid window or prerequisites for {stop.id}")
        return self


def distance(a: Point, b: Point) -> float:
    first, second = math.radians(a.latitude), math.radians(b.latitude)
    longitude = math.radians(b.longitude - a.longitude)
    arc = math.sin((second - first) / 2) ** 2 + math.cos(first) * math.cos(second) * math.sin(longitude / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, arc)))


def optimize(plan: Plan) -> dict:
    pending = {stop.id: stop for stop in plan.stops}
    order, timing = [], []
    arrived = set()
    point = plan.start
    clock = weight = volume = km = 0.0
    while pending:
        candidates = []
        for stop_id, stop in pending.items():
            if not set(stop.after) <= arrived:
                continue
            if not (0 <= weight + stop.weight_change <= plan.capacity_kg and
                    0 <= volume + stop.volume_change <= plan.capacity_m3):
                continue
            leg = distance(point, stop)
            arrival = max(stop.earliest, clock + 60 * leg / plan.speed_kph)
            finish = arrival + stop.service_minutes
            if finish <= stop.latest:
                candidates.append((leg, finish, stop_id, arrival))
        if not candidates:
            break
        leg, clock, chosen, arrival = min(candidates)
        stop = pending.pop(chosen)
        arrived.add(chosen)
        order.append(chosen)
        weight += stop.weight_change
        volume += stop.volume_change
        km += leg
        point = stop
        timing.append({"stop": chosen, "arrivalMinutes": round(arrival, 2), "departureMinutes": round(clock, 2)})
    initial = [plan.start, *plan.stops]
    baseline = sum(distance(first, second) for first, second in zip(initial, initial[1:]))
    return {"algorithm": "nearest-feasible-stop", "order": order, "unserved": sorted(pending),
            "baselineKm": round(baseline, 2), "optimizedKm": round(km, 2),
            "durationMinutes": round(clock, 2), "schedule": timing, "complete": not pending}


app = FastAPI(title="RouteSphere route optimizer", version="0.1.0")
app.include_router(tracking_router)


@app.get("/healthz")
def health():
    return {"status": "ok", "service": "routesphere-optimizer"}


@app.post("/optimize")
def plan_route(plan: Plan):
    return optimize(plan)


if __name__ == "__main__":
    try:
        output = optimize(Plan.model_validate_json(sys.stdin.read()))
    except ValueError as error:
        print(str(error), file=sys.stderr)
        sys.exit(2)
    print(json.dumps(output))
