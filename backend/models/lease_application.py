from datetime import datetime
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text

from database.base import Base


class LeaseApplication(Base):
    __tablename__ = "lease_applications"

    id = Column(Integer, primary_key=True, index=True)
    lease_post_id = Column(Integer, ForeignKey("lease_posts.id", ondelete="CASCADE"), nullable=False, index=True)
    farmer_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    applicant_name = Column(String(200), nullable=False)
    applicant_phone = Column(String(20), nullable=False)
    applicant_email = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    offered_price_per_year = Column(Float, nullable=True)
    assigned_acreage = Column(Float, nullable=True)
    status = Column(String(30), nullable=False, default="submitted")
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
