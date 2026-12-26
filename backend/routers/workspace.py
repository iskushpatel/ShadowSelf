from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models import RawPost, User
from db.session import get_db

router = APIRouter(prefix="/workspace", tags=["workspace"])

SOURCE_GROUPS = {
    "github": ["github"], "reddit_live": ["reddit_post", "reddit_comment"],
    "manual": ["manual"], "gmail": ["gmail"], "linkedin": ["linkedin"],
    "meta": ["meta"],
}


@router.post("")
async def create_workspace(db: AsyncSession = Depends(get_db)):
    user = User()
    db.add(user)
    await db.flush()
    return {"user_id": user.id}


@router.get("/{user_id}/sources")
async def source_counts(user_id: UUID, db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(RawPost.source, func.count()).where(
        RawPost.user_id == user_id
    ).group_by(RawPost.source))).all()
    counts = {}
    for source, count in rows:
        group = next((key for key, values in SOURCE_GROUPS.items() if source in values), source)
        counts[group] = counts.get(group, 0) + count
    return counts


@router.delete("/{user_id}/sources/{source}")
async def disconnect_source(user_id: UUID, source: str, db: AsyncSession = Depends(get_db)):
    if source not in SOURCE_GROUPS:
        raise HTTPException(status_code=400, detail="Unknown source.")
    await db.execute(delete(RawPost).where(RawPost.user_id == user_id, RawPost.source.in_(SOURCE_GROUPS[source])))
    return {"disconnected": source}
