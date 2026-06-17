import asyncio
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import desc, nullslast, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Job, SearchRun
from tasks.runner import run_search_jobs

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


class SearchRequest(BaseModel):
    query: str
    location: Optional[str] = ""
    sources: List[str] = ["remoteok", "arbeitnow", "themuse"]


@router.post("/search")
async def start_search(req: SearchRequest, db: AsyncSession = Depends(get_db)):
    run = SearchRun(query=req.query, location=req.location, sources=req.sources)
    db.add(run)
    await db.commit()
    await db.refresh(run)

    task_id = uuid.uuid4().hex
    asyncio.create_task(run_search_jobs(req.query, req.location or "", req.sources, str(run.id)))
    return {"search_run_id": str(run.id), "task_id": task_id}


@router.get("/search/{run_id}")
async def get_search_status(run_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(SearchRun).where(SearchRun.id == uuid.UUID(run_id)))
    run = result.scalar_one_or_none()
    if not run:
        return {"status": "not_found"}
    return {"status": run.status, "jobs_found": run.jobs_found, "finished_at": run.finished_at}


@router.get("")
async def list_jobs(
    q: Optional[str] = None,
    source: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Job).order_by(nullslast(desc(Job.match_score)), desc(Job.created_at))
    if q:
        stmt = stmt.where(Job.title.ilike(f"%{q}%") | Job.company.ilike(f"%{q}%"))
    if source:
        stmt = stmt.where(Job.source == source)
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    jobs = result.scalars().all()
    return [
        {
            "id": str(j.id),
            "title": j.title,
            "company": j.company,
            "location": j.location,
            "source": j.source,
            "source_url": j.source_url,
            "salary_range": j.salary_range,
            "job_type": j.job_type,
            "hr_email": j.hr_email,
            "status": j.status,
            "match_score": j.match_score,
            "match_verdict": j.match_verdict,
            "match_summary": j.match_summary,
            "match_reasons": j.match_reasons,
            "missing_skills": j.missing_skills,
            "created_at": j.created_at,
        }
        for j in jobs
    ]


@router.get("/{job_id}")
async def get_job(job_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Job).where(Job.id == uuid.UUID(job_id)))
    job = result.scalar_one_or_none()
    if not job:
        return {"error": "Not found"}
    return {
        "id": str(job.id), "title": job.title, "company": job.company,
        "location": job.location, "description": job.description,
        "requirements": job.requirements, "source": job.source,
        "source_url": job.source_url, "hr_email": job.hr_email,
        "portal_url": job.portal_url, "salary_range": job.salary_range,
        "job_type": job.job_type, "status": job.status,
    }
