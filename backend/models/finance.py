from datetime import datetime
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from database.base import Base

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("lease_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(100), nullable=False) # seeds, fertilizer, labor, irrigation, etc.
    amount = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    bill_path = Column(String(1000), nullable=True)
    expense_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(50), nullable=False, default="pending_verification") # pending_verification, verified, rejected
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

class Yield(Base):
    __tablename__ = "yields"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("lease_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    crop_name = Column(String(200), nullable=False)
    quantity = Column(Float, nullable=False)
    unit = Column(String(50), nullable=False) # kg, tons, etc.
    total_revenue = Column(Float, nullable=False)
    sale_bill_path = Column(String(1000), nullable=True)
    sale_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(50), nullable=False, default="pending_verification") # pending_verification, verified, rejected
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

class Settlement(Base):
    __tablename__ = "settlements"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("lease_applications.id", ondelete="CASCADE"), nullable=False, index=True)
    landowner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    total_expenses = Column(Float, nullable=False)
    total_revenue = Column(Float, nullable=False)
    net_profit = Column(Float, nullable=False)
    landowner_share = Column(Float, nullable=False)
    farmer_share = Column(Float, nullable=False)
    amount_paid = Column(Float, nullable=True)
    assigned_lease_amount = Column(Float, nullable=True)
    proof_path = Column(String(1000), nullable=True)
    settlement_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(50), nullable=False, default="proposed") # proposed, finalized
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
