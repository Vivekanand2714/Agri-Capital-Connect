from datetime import datetime
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text

from database.base import Base


class Land(Base):
    __tablename__ = "lands"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    location_name = Column(String(500), nullable=False)
    acreage = Column(Float, nullable=False)
    crop_type = Column(String(100), nullable=False)
    other_crop = Column(String(255), nullable=True)
    polygon_geojson = Column(Text, nullable=False)
    document_path = Column(String(1000), nullable=False)
    verification_status = Column(String(50), nullable=False, default="dummy_verified")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
