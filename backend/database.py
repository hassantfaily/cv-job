from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text
from config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session


# Idempotent schema upgrades so existing databases pick up new columns/tables
# without a full migration tool. Safe to run on every boot.
_MIGRATIONS = [
    "ALTER TABLE jobs ADD COLUMN IF NOT EXISTS match_score INTEGER",
    "ALTER TABLE jobs ADD COLUMN IF NOT EXISTS match_verdict TEXT",
    "ALTER TABLE jobs ADD COLUMN IF NOT EXISTS match_summary TEXT",
    "ALTER TABLE jobs ADD COLUMN IF NOT EXISTS match_reasons JSONB",
    "ALTER TABLE jobs ADD COLUMN IF NOT EXISTS missing_skills JSONB",
    "ALTER TABLE applications ADD COLUMN IF NOT EXISTS autopilot_run_id UUID",
    "ALTER TABLE applications ADD COLUMN IF NOT EXISTS email_body TEXT",
    "CREATE INDEX IF NOT EXISTS idx_jobs_match_score ON jobs(match_score)",
]


async def init_db():
    """Create any missing tables (e.g. autopilot_runs) and apply column upgrades."""
    import models  # noqa: F401 — ensure models are registered on Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        for stmt in _MIGRATIONS:
            try:
                await conn.execute(text(stmt))
            except Exception as e:  # pragma: no cover
                print(f"[init_db] migration skipped: {stmt[:60]}… ({e})")
