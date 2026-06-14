from datetime import datetime
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text

from database.base import Base


class LeasePost(Base):
    __tablename__ = "lease_posts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    land_id = Column(Integer, ForeignKey("lands.id", ondelete="CASCADE"), nullable=False, index=True)
    yield_details = Column(Text, nullable=False)
    crops_per_year = Column(Integer, nullable=False)
    requirement_details = Column(Text, nullable=False)
    price_per_year = Column(Float, nullable=True)
    assigned_acreage = Column(Float, nullable=False, default=0.0)
    description = Column(Text, nullable=True)
    status = Column(String(30), nullable=False, default="open")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
