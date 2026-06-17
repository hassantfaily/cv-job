import asyncio
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import AutopilotRun, Profile
from tasks.runner import run_autopilot

router = APIRouter(prefix="/api/autopilot", tags=["autopilot"])


class EngageRequest(BaseModel):
    query: str
    location: Optional[str] = ""
    sources: List[str] = ["remoteok", "arbeitnow", "themuse"]
    profile_id: Optional[str] = None
    min_score: int = 65
    max_applications: int = 10
    auto_send: bool = False
    method: str = "email"


def _serialize(run: AutopilotRun) -> dict:
    return {
        "id": str(run.id),
        "query": run.query,
        "location": run.location,
        "sources": run.sources,
        "min_score": run.min_score,
        "max_applications": run.max_applications,
        "auto_send": run.auto_send,
        "method": run.method,
        "status": run.status,
        "stage": run.stage,
        "jobs_scanned": run.jobs_scanned,
        "jobs_matched": run.jobs_matched,
        "applications_sent": run.applications_sent,
        "applications_prepared": run.applications_prepared,
        "log": run.log or [],
        "error": run.error,
        "started_at": run.started_at,
        "finished_at": run.finished_at,
    }


@router.post("/engage")
async def engage(req: EngageRequest, db: AsyncSession = Depends(get_db)):
    profile_id = req.profile_id
    if not profile_id:
        latest = (await db.execute(
            select(Profile).order_by(desc(Profile.created_at)).limit(1)
        )).scalar_one_or_none()
        if not latest:
            raise HTTPException(400, "Upload a CV before engaging Autopilot.")
        profile_id = str(latest.id)

    run = AutopilotRun(
        profile_id=uuid.UUID(profile_id),
        query=req.query,
        location=req.location,
        sources=req.sources,
        min_score=req.min_score,
        max_applications=req.max_applications,
        auto_send=req.auto_send,
        method=req.method,
        status="running",
        stage="Starting…",
        log=[],
    )
    db.add(run)
    await db.commit()
    await db.refresh(run)

    asyncio.create_task(run_autopilot(str(run.id)))
    return {"run_id": str(run.id)}


@router.get("/runs")
async def list_runs(limit: int = 20, db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(
        select(AutopilotRun).order_by(desc(AutopilotRun.started_at)).limit(limit)
    )).scalars().all()
    return [_serialize(r) for r in rows]


@router.get("/runs/{run_id}")
async def get_run(run_id: str, db: AsyncSession = Depends(get_db)):
    run = (await db.execute(
        select(AutopilotRun).where(AutopilotRun.id == uuid.UUID(run_id))
    )).scalar_one_or_none()
    if not run:
        raise HTTPException(404, "Run not found")
    return _serialize(run)


@router.post("/runs/{run_id}/stop")
async def stop_run(run_id: str, db: AsyncSession = Depends(get_db)):
    run = (await db.execute(
        select(AutopilotRun).where(AutopilotRun.id == uuid.UUID(run_id))
    )).scalar_one_or_none()
    if not run:
        raise HTTPException(404, "Run not found")
    if run.status == "running":
        run.status = "stopped"
        await db.commit()
    return {"status": run.status}
