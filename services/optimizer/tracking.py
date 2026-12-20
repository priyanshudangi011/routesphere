from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


router = APIRouter(prefix="/tracking", tags=["tracking"])


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")
    eventId: Annotated[str, Field(min_length=8, max_length=100, pattern=r"^[a-zA-Z0-9_-]+$")]
    latitude: Annotated[float, Field(ge=-90, le=90, allow_inf_nan=False)]
    longitude: Annotated[float, Field(ge=-180, le=180, allow_inf_nan=False)]
    eventTime: AwareDatetime


class Snapshot(BaseModel):
    observations: Annotated[list[AwareDatetime | None], Field(max_length=100)]


@router.get("/readyz")
def ready():
    return {"status": "ready"}


@router.post("/validate")
def validate(event: Event):
    return event


@router.post("/freshness")
def freshness(snapshot: Snapshot):
    now = datetime.now(timezone.utc)
    ages = [(now - observation).total_seconds() if observation else None for observation in snapshot.observations]
    return {
        "current": sum(age is not None and -120 <= age <= 300 for age in ages),
        "stale": sum(age is not None and (age < -120 or age > 300) for age in ages),
        "noPosition": ages.count(None),
    }
