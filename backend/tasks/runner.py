"""Async background task runner — CV parsing, job search, scoring, and the Autopilot engine."""
import uuid
from datetime import datetime, timezone

import httpx
from sqlalchemy import select

from config import settings as cfg
from database import AsyncSessionLocal
from models import Application, AutopilotRun, Job, Profile, SearchRun


# ──────────────────────────────────────────────────────────────────────────
# CV parsing
# ──────────────────────────────────────────────────────────────────────────
async def run_parse_cv(file_path: str, profile_id: str) -> None:
    try:
        from agents.cv_parser import parse_cv
        result = await parse_cv(file_path)
        async with AsyncSessionLocal() as db:
            row = (await db.execute(
                select(Profile).where(Profile.id == uuid.UUID(profile_id))
            )).scalar_one_or_none()
            if row:
                row.raw_text = result["raw_text"]
                row.structured = result["structured"]
                await db.commit()
    except Exception as e:
        print(f"[parse_cv] profile={profile_id} error: {e}")


# ──────────────────────────────────────────────────────────────────────────
# Job search
# ──────────────────────────────────────────────────────────────────────────
async def _combined_search(query: str, location: str, sources: list) -> list:
    """Fan out across every selected source and return a flat list of job dicts."""
    from agents.job_searcher import (
        search_arbeitnow, search_github_jobs_workaround, search_remoteok,
    )

    all_jobs: list = []
    if "remoteok" in sources:
        all_jobs += await search_remoteok(query)
    if "arbeitnow" in sources:
        all_jobs += await search_arbeitnow(query, location)
    if "themuse" in sources:
        all_jobs += await search_github_jobs_workaround(query)
    if "linkedin" in sources:
        try:
            async with httpx.AsyncClient(timeout=90) as hc:
                r = await hc.post(
                    f"{cfg.BROWSER_SERVICE_URL}/linkedin/search",
                    json={"query": query, "location": location},
                )
                all_jobs += r.json().get("jobs", [])
        except Exception as e:
            print(f"[search] linkedin error: {e}")
    return all_jobs


async def _save_jobs(db, jobs: list) -> list:
    """Upsert job dicts into the DB. Returns the persisted Job rows."""
    from agents.job_searcher import extract_hr_email

    saved: list = []
    for j in jobs:
        if not j.get("source_url"):
            continue
        existing = (await db.execute(
            select(Job).where(Job.source_url == j["source_url"])
        )).scalar_one_or_none()
        if existing:
            saved.append(existing)
            continue
        row = Job(
            title=j["title"],
            company=j["company"],
            location=j.get("location", ""),
            description=j.get("description", ""),
            source=j["source"],
            source_url=j["source_url"],
            source_id=j.get("source_id"),
            job_type=j.get("job_type"),
            salary_range=j.get("salary_range"),
            hr_email=extract_hr_email(j.get("description", "")),
            raw_data=j.get("raw_data"),
        )
        db.add(row)
        saved.append(row)
    await db.commit()
    for row in saved:
        await db.refresh(row)
    return saved


async def run_search_jobs(query: str, location: str, sources: list, search_run_id: str) -> None:
    try:
        async with AsyncSessionLocal() as db:
            jobs = await _combined_search(query, location, sources)
            saved = await _save_jobs(db, jobs)
            run = (await db.execute(
                select(SearchRun).where(SearchRun.id == uuid.UUID(search_run_id))
            )).scalar_one_or_none()
            if run:
                run.jobs_found = len(saved)
                run.status = "completed"
                run.finished_at = datetime.now(timezone.utc)
            await db.commit()
    except Exception as e:
        print(f"[search_jobs] run={search_run_id} error: {e}")
        async with AsyncSessionLocal() as db:
            run = (await db.execute(
                select(SearchRun).where(SearchRun.id == uuid.UUID(search_run_id))
            )).scalar_one_or_none()
            if run:
                run.status = "error"
                run.finished_at = datetime.now(timezone.utc)
                await db.commit()


# ──────────────────────────────────────────────────────────────────────────
# Application execution (shared by manual apply + autopilot)
# ──────────────────────────────────────────────────────────────────────────
def _user_info(structured: dict) -> dict:
    s = structured or {}
    name = s.get("name", "")
    parts = name.split()
    return {
        "first_name": s.get("first_name") or (parts[0] if parts else ""),
        "last_name": s.get("last_name") or (" ".join(parts[1:]) if len(parts) > 1 else ""),
        "email": s.get("email", ""),
        "phone": s.get("phone", ""),
        "location": s.get("location", ""),
        "linkedin": s.get("linkedin", ""),
        "github": s.get("github", ""),
        "website": s.get("website", ""),
    }


async def _execute_application(db, app: Application, send: bool = True) -> Application:
    """Customize CV + letter, build PDFs, then send or leave prepared for review."""
    from agents.customizer import customize_for_job, generate_cover_letter_pdf, generate_cv_pdf
    from agents.email_sender import send_application_email

    job = (await db.execute(select(Job).where(Job.id == app.job_id))).scalar_one_or_none()
    profile = (await db.execute(select(Profile).where(Profile.id == app.profile_id))).scalar_one_or_none()
    if not job or not profile:
        app.status = "error"
        app.error = "Missing job or profile"
        await db.commit()
        return app

    app.status = "customizing"
    await db.commit()

    customization = await customize_for_job(
        {"structured": profile.structured, "raw_text": profile.raw_text},
        {
            "title": job.title, "company": job.company, "location": job.location,
            "description": job.description, "requirements": job.requirements,
        },
    )

    cv_path = generate_cv_pdf({"structured": profile.structured}, customization)
    cl_path = generate_cover_letter_pdf(
        customization.get("cover_letter", ""),
        {"structured": profile.structured},
        {"company": job.company, "title": job.title},
    )

    app.custom_cv_path = cv_path
    app.cover_letter_path = cl_path
    app.custom_cv_text = customization.get("cover_letter", "")
    app.cover_letter_text = customization.get("cover_letter", "")
    app.email_body = customization.get("email_body", "")
    app.subject = customization.get("email_subject", f"Application – {job.title}")
    await db.commit()

    if send and app.method == "email" and app.email_to:
        app.status = "sending"
        await db.commit()
        await send_application_email(
            to_email=app.email_to,
            subject=app.subject,
            body=app.email_body,
            cv_path=cv_path,
            cover_letter_path=cl_path,
        )
        app.email_sent_at = datetime.now(timezone.utc)
        app.status = "sent"

    elif send and app.method == "portal" and job.portal_url:
        async with httpx.AsyncClient(timeout=120) as hc:
            await hc.post(
                f"{cfg.BROWSER_SERVICE_URL}/portal/apply",
                json={
                    "portal_url": job.portal_url,
                    "cv_path": cv_path,
                    "cover_letter_path": cl_path,
                    "cover_letter_text": customization.get("cover_letter", ""),
                    "job_title": job.title,
                    "create_account": True,
                    "user_info": _user_info(profile.structured),
                },
            )
        app.portal_applied_at = datetime.now(timezone.utc)
        app.status = "portal_pending"

    else:
        # Prepared and waiting for a human to hit "send" in the review queue.
        app.status = "ready"

    await db.commit()
    return app


async def run_apply_job(application_id: str) -> None:
    async with AsyncSessionLocal() as db:
        app = (await db.execute(
            select(Application).where(Application.id == uuid.UUID(application_id))
        )).scalar_one_or_none()
        if not app:
            return
        try:
            await _execute_application(db, app, send=True)
        except Exception as e:
            app.status = "error"
            app.error = str(e)
            await db.commit()
            print(f"[apply_job] application={application_id} error: {e}")


async def send_prepared_application(application_id: str) -> None:
    """Send an application that was prepared by Autopilot (review-queue → out the door)."""
    import os

    from agents.email_sender import send_application_email

    async with AsyncSessionLocal() as db:
        app = (await db.execute(
            select(Application).where(Application.id == uuid.UUID(application_id))
        )).scalar_one_or_none()
        if not app:
            return
        try:
            if app.method == "email" and app.email_to and app.custom_cv_path and os.path.exists(app.custom_cv_path):
                app.status = "sending"
                await db.commit()
                await send_application_email(
                    to_email=app.email_to,
                    subject=app.subject or "Application",
                    body=app.email_body or "",
                    cv_path=app.custom_cv_path,
                    cover_letter_path=app.cover_letter_path or "",
                )
                app.email_sent_at = datetime.now(timezone.utc)
                app.status = "sent"
            else:
                # Not prepared yet (or portal) — run the full pipeline.
                await _execute_application(db, app, send=True)
            await db.commit()
        except Exception as e:
            app.status = "error"
            app.error = str(e)
            await db.commit()
            print(f"[send_prepared] application={application_id} error: {e}")


# ──────────────────────────────────────────────────────────────────────────
# Autopilot — the autonomous loop
# ──────────────────────────────────────────────────────────────────────────
async def _stop_requested(db, run: AutopilotRun) -> bool:
    """Re-read status from the DB so an external /stop is seen mid-run."""
    status = (await db.execute(
        select(AutopilotRun.status).where(AutopilotRun.id == run.id)
    )).scalar_one_or_none()
    return status == "stopped"


async def _log(db, run: AutopilotRun, message: str, level: str = "info", **extra) -> None:
    entry = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "level": level,
        "message": message,
        **extra,
    }
    run.log = (run.log or []) + [entry]
    await db.commit()


async def run_autopilot(run_id: str) -> None:
    from agents.matcher import score_match

    async with AsyncSessionLocal() as db:
        run = (await db.execute(
            select(AutopilotRun).where(AutopilotRun.id == uuid.UUID(run_id))
        )).scalar_one_or_none()
        if not run:
            return

        profile = (await db.execute(
            select(Profile).where(Profile.id == run.profile_id)
        )).scalar_one_or_none()
        if not profile or not profile.structured:
            run.status = "error"
            run.error = "No parsed CV available. Upload and parse a CV first."
            run.finished_at = datetime.now(timezone.utc)
            await db.commit()
            return

        try:
            run.status = "running"
            run.stage = "Searching the job market"
            await _log(db, run, f"Autopilot engaged for “{run.query}”.", "start")

            # 1. Search
            jobs = await _combined_search(run.query, run.location or "", run.sources or [])
            await _log(db, run, f"Pulled {len(jobs)} listings from {len(run.sources or [])} sources.")
            candidates = await _save_jobs(db, jobs)

            if not candidates:
                run.stage = "No jobs found"
                run.status = "completed"
                run.finished_at = datetime.now(timezone.utc)
                await _log(db, run, "No matching listings found. Try broader keywords.", "warn")
                await db.commit()
                return

            # 2. Score every candidate against the CV
            run.stage = "Scoring matches against your CV"
            await db.commit()
            scored = []
            for job in candidates:
                if await _stop_requested(db, run):
                    run.status = "stopped"
                    await _log(db, run, "Stopped by user.", "warn")
                    run.finished_at = datetime.now(timezone.utc)
                    await db.commit()
                    return
                match = await score_match(profile.structured, {
                    "title": job.title, "company": job.company, "location": job.location,
                    "description": job.description, "requirements": job.requirements,
                })
                job.match_score = match["score"]
                job.match_verdict = match.get("verdict")
                job.match_summary = match.get("one_liner")
                job.match_reasons = {"strengths": match.get("strengths", []), "gaps": match.get("gaps", [])}
                job.missing_skills = match.get("missing_skills", [])
                run.jobs_scanned = (run.jobs_scanned or 0) + 1
                scored.append((job, match["score"]))
                await _log(
                    db, run,
                    f"{match['score']}/100 · {job.title} @ {job.company}",
                    "score", score=match["score"], company=job.company,
                    title=job.title, note=match.get("one_liner", ""),
                )

            # 3. Pick the best fits above threshold
            scored.sort(key=lambda x: x[1], reverse=True)
            matches = [job for job, score in scored if score >= (run.min_score or 65)]
            run.jobs_matched = len(matches)
            await _log(
                db, run,
                f"{len(matches)} role(s) scored ≥ {run.min_score}. Preparing top {min(len(matches), run.max_applications or 10)}.",
                "milestone",
            )

            # 4. Customize + apply to the top N (skip ones already applied to)
            run.stage = "Tailoring CVs & motivational letters"
            await db.commit()
            applied = 0
            for job in matches:
                if applied >= (run.max_applications or 10):
                    break
                if await _stop_requested(db, run):
                    run.status = "stopped"
                    await _log(db, run, "Stopped by user.", "warn")
                    break

                dup = (await db.execute(
                    select(Application).where(
                        Application.job_id == job.id,
                        Application.profile_id == profile.id,
                    )
                )).scalar_one_or_none()
                if dup:
                    continue

                app = Application(
                    job_id=job.id,
                    profile_id=profile.id,
                    autopilot_run_id=run.id,
                    method=run.method or "email",
                    email_to=job.hr_email,
                    status="pending",
                    task_id=uuid.uuid4().hex,
                )
                db.add(app)
                await db.commit()
                await db.refresh(app)

                try:
                    await _execute_application(db, app, send=bool(run.auto_send))
                except Exception as e:
                    app.status = "error"
                    app.error = str(e)
                    await db.commit()
                    await _log(db, run, f"Failed on {job.title} @ {job.company}: {e}", "error")
                    continue

                if app.status == "sent":
                    run.applications_sent = (run.applications_sent or 0) + 1
                    await _log(db, run, f"✉ Applied to {job.title} @ {job.company} → {job.hr_email}",
                               "applied", title=job.title, company=job.company, score=job.match_score)
                else:
                    run.applications_prepared = (run.applications_prepared or 0) + 1
                    reason = "no HR email found" if not job.hr_email else "awaiting your approval"
                    await _log(db, run, f"📋 Prepared {job.title} @ {job.company} ({reason})",
                               "prepared", title=job.title, company=job.company, score=job.match_score)
                applied += 1
                await db.commit()

            if run.status != "stopped":
                run.stage = "Done"
                run.status = "completed"
                await _log(
                    db, run,
                    f"Autopilot complete — {run.applications_sent} sent, {run.applications_prepared} prepared.",
                    "done",
                )
            run.finished_at = datetime.now(timezone.utc)
            await db.commit()

        except Exception as e:
            run.status = "error"
            run.error = str(e)
            run.finished_at = datetime.now(timezone.utc)
            await db.commit()
            print(f"[autopilot] run={run_id} error: {e}")
