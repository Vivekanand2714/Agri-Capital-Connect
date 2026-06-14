import os
from datetime import datetime
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from database.connection import SessionLocal
from models.finance import Expense, Yield, Settlement
from models.lease_application import LeaseApplication
from models.lease_post import LeasePost
from models.land import Land
from models.user import User
from services.ocr_service import verify_bill_with_ocr

router = APIRouter(prefix="/finance", tags=["finance"])

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads" / "finance_bills"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

async def store_bill(document: UploadFile) -> str:
    if not document.filename:
        return None
    suffix = Path(document.filename).suffix.lower()[:10]
    if not suffix:
        suffix = ".bin"
    file_name = f"{uuid.uuid4().hex}{suffix}"
    target_path = UPLOAD_DIR / file_name

    content = await document.read()
    with target_path.open("wb") as output_file:
        output_file.write(content)

    return str(target_path)

@router.post("/expenses")
async def create_expense(
    application_id: int = Form(...),
    farmer_id: int = Form(...),
    category: str = Form(...),
    amount: float = Form(...),
    description: str = Form(None),
    bill_file: UploadFile = File(...), # Mandatory
    db: Session = Depends(get_db)
):
    # Verify lease application exists and belongs to farmer
    app = db.query(LeaseApplication).filter(LeaseApplication.id == application_id, LeaseApplication.farmer_user_id == farmer_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Active lease application not found.")

    bill_path = await store_bill(bill_file)
    
    status = "pending_verification"
    if bill_path and verify_bill_with_ocr(bill_path, amount):
        status = "system_verified"
    
    expense = Expense(
        application_id=application_id,
        farmer_id=farmer_id,
        category=category,
        amount=amount,
        description=description,
        bill_path=bill_path,
        status=status
    )
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return {"message": "Expense recorded successfully", "expense": expense}

@router.post("/yields")
async def create_yield(
    application_id: int = Form(...),
    farmer_id: int = Form(...),
    crop_name: str = Form(...),
    quantity: float = Form(...),
    unit: str = Form(...),
    total_revenue: float = Form(...),
    sale_bill_file: UploadFile = File(...), # Mandatory
    db: Session = Depends(get_db)
):
    app = db.query(LeaseApplication).filter(LeaseApplication.id == application_id, LeaseApplication.farmer_user_id == farmer_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Active lease application not found.")

    bill_path = await store_bill(sale_bill_file)
    
    status = "pending_verification"
    if bill_path and verify_bill_with_ocr(bill_path, total_revenue):
        status = "system_verified"
    
    yield_record = Yield(
        application_id=application_id,
        farmer_id=farmer_id,
        crop_name=crop_name,
        quantity=quantity,
        unit=unit,
        total_revenue=total_revenue,
        sale_bill_path=bill_path,
        status=status
    )
    db.add(yield_record)
    db.commit()
    db.refresh(yield_record)
    return {"message": "Yield recorded successfully", "yield": yield_record}

@router.get("/lease/{application_id}/history")
def get_lease_finance_history(application_id: int, db: Session = Depends(get_db)):
    expenses = db.query(Expense).filter(Expense.application_id == application_id).order_by(Expense.expense_date.desc()).all()
    yields = db.query(Yield).filter(Yield.application_id == application_id).order_by(Yield.sale_date.desc()).all()
    settlements = db.query(Settlement).filter(Settlement.application_id == application_id).order_by(Settlement.settlement_date.desc()).all()
    
    return {
        "expenses": expenses,
        "yields": yields,
        "settlements": settlements
    }

@router.post("/lease/{application_id}/settle")
async def propose_settlement(
    application_id: int, 
    user_id: int = Form(...),
    amount_paid: float = Form(...),
    landowner_share_pct: float = Form(0.0), # Optional profit share
    proof_file: UploadFile = File(None), # Optional proof of settlement
    db: Session = Depends(get_db)
):
    # Verify lease
    app = db.query(LeaseApplication).filter(LeaseApplication.id == application_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Lease application not found.")
    
    post = db.query(LeasePost).filter(LeasePost.id == app.lease_post_id).first()
    land = db.query(Land).filter(Land.id == post.land_id).first()
    
    # Verify user is either the landowner or the farmer
    if user_id != post.user_id and user_id != app.farmer_user_id:
        raise HTTPException(status_code=403, detail="Only the landowner or the farmer can propose a settlement.")

    # Calculate assigned lease amount based on acreage proportion
    # formula: (assigned_acreage / land_acreage) * post_total_price
    assigned_lease_amount = 0
    if land.acreage > 0 and post.price_per_year:
        proportion = (app.assigned_acreage or 0) / land.acreage
        assigned_lease_amount = proportion * post.price_per_year

    # Calculate verified totals for profit sharing
    total_expenses = db.query(func.sum(Expense.amount)).filter(Expense.application_id == application_id, Expense.status.in_(["verified", "landowner_verified", "system_verified"])).scalar() or 0
    total_revenue = db.query(func.sum(Yield.total_revenue)).filter(Yield.application_id == application_id, Yield.status.in_(["verified", "landowner_verified", "system_verified"])).scalar() or 0
    
    net_profit = total_revenue - total_expenses
    landowner_profit_share = (net_profit * (landowner_share_pct / 100)) if net_profit > 0 else 0
    
    # Total landowner share = lease amount + optional profit share
    landowner_share = assigned_lease_amount + landowner_profit_share
    farmer_share = net_profit - landowner_profit_share

    proof_path = None
    status = "proposed"
    if proof_file:
        proof_path = await store_bill(proof_file)
        if proof_path and verify_bill_with_ocr(proof_path, amount_paid):
            status = "system_verified"

    settlement = Settlement(
        application_id=application_id,
        landowner_id=post.user_id,
        farmer_id=app.farmer_user_id,
        total_expenses=total_expenses,
        total_revenue=total_revenue,
        net_profit=net_profit,
        landowner_share=landowner_share,
        farmer_share=farmer_share,
        amount_paid=amount_paid,
        assigned_lease_amount=assigned_lease_amount,
        proof_path=proof_path,
        status=status
    )
    db.add(settlement)
    db.commit()
    db.refresh(settlement)
    return {"message": "Settlement recorded successfully", "settlement": settlement}

@router.get("/landowner/{user_id}/pending-verifications")
def get_pending_verifications(user_id: int, db: Session = Depends(get_db)):
    # Find all lease posts by this landowner
    posts = db.query(LeasePost).filter(LeasePost.user_id == user_id).all()
    post_ids = [p.id for p in posts]
    
    # Find all accepted lease applications for these posts
    apps = db.query(LeaseApplication).filter(LeaseApplication.lease_post_id.in_(post_ids), LeaseApplication.status == "accepted").all()
    app_ids = [a.id for a in apps]
    
    expenses = db.query(Expense).filter(Expense.application_id.in_(app_ids)).order_by(Expense.expense_date.desc()).all()
    yields = db.query(Yield).filter(Yield.application_id.in_(app_ids)).order_by(Yield.sale_date.desc()).all()
    settlements = db.query(Settlement).filter(Settlement.application_id.in_(app_ids)).order_by(Settlement.settlement_date.desc()).all()
    
    return {
        "expenses": expenses,
        "yields": yields,
        "settlements": settlements
    }

def handle_verification_status(current_status: str, action: str) -> str:
    if action == "verified":
        return "landowner_verified"
    elif action == "rejected":
        if current_status == "system_verified":
            return "sys_verified_owner_rejected"
        return "rejected"
    return action

@router.post("/verify/expense/{expense_id}")
def verify_expense(expense_id: int, status: str = Form(...), db: Session = Depends(get_db)):
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found.")
    
    expense.status = handle_verification_status(expense.status, status)
    db.commit()
    return {"message": f"Expense updated to {expense.status}"}

@router.post("/verify/yield/{yield_id}")
def verify_yield(yield_id: int, status: str = Form(...), db: Session = Depends(get_db)):
    yield_record = db.query(Yield).filter(Yield.id == yield_id).first()
    if not yield_record:
        raise HTTPException(status_code=404, detail="Yield not found.")
    
    yield_record.status = handle_verification_status(yield_record.status, status)
    db.commit()
    return {"message": f"Yield updated to {yield_record.status}"}

@router.post("/verify/settlement/{settlement_id}")
def verify_settlement(settlement_id: int, status: str = Form(...), db: Session = Depends(get_db)):
    settlement = db.query(Settlement).filter(Settlement.id == settlement_id).first()
    if not settlement:
        raise HTTPException(status_code=404, detail="Settlement not found.")
    
    settlement.status = handle_verification_status(settlement.status, status)
    db.commit()
    return {"message": f"Settlement updated to {settlement.status}"}

def calculate_lease_roi_data(application_id: int, db: Session):
    total_expenses = db.query(func.sum(Expense.amount)).filter(Expense.application_id == application_id, Expense.status == "verified").scalar() or 0
    total_revenue = db.query(func.sum(Yield.total_revenue)).filter(Yield.application_id == application_id, Yield.status == "verified").scalar() or 0
    
    net_profit = total_revenue - total_expenses
    roi_score = (net_profit / total_expenses * 100) if total_expenses > 0 else 0
    
    # In a real scenario, we'd look at settlement shares. For now, we'll use a 50/50 dummy split if no settlement exists.
    settlement = db.query(Settlement).filter(Settlement.application_id == application_id).order_by(Settlement.settlement_date.desc()).first()
    
    if settlement:
        landowner_roi_amount = settlement.landowner_share
        farmer_roi_amount = settlement.farmer_share
    else:
        # Default split: 40% to landowner, 60% to farmer after expenses
        landowner_roi_amount = net_profit * 0.4 if net_profit > 0 else 0
        farmer_roi_amount = net_profit * 0.6 if net_profit > 0 else 0

    return {
        "total_expenses": total_expenses,
        "total_revenue": total_revenue,
        "net_profit": net_profit,
        "roi_score": roi_score,
        "landowner_roi_amount": landowner_roi_amount,
        "farmer_roi_amount": farmer_roi_amount
    }

@router.get("/lease/{application_id}/roi")
def get_lease_roi(application_id: int, db: Session = Depends(get_db)):
    return calculate_lease_roi_data(application_id, db)

from fastapi.responses import FileResponse

@router.get("/bill")
def get_bill_file(path: str):
    # Ensure the path is within the UPLOAD_DIR for security
    file_path = Path(path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Bill file not found.")
    
    # Check if the file is actually inside UPLOAD_DIR
    if not str(file_path.resolve()).startswith(str(UPLOAD_DIR.resolve())):
        raise HTTPException(status_code=403, detail="Unauthorized access to file.")
        
    return FileResponse(path)

def get_land_historical_roi(land_id: int, db: Session):
    # Find all lease posts for this land
    post_ids = [p.id for p in db.query(LeasePost).filter(LeasePost.land_id == land_id).all()]
    if not post_ids:
        return 0.0
        
    # Find all accepted applications
    app_ids = [a.id for a in db.query(LeaseApplication).filter(LeaseApplication.lease_post_id.in_(post_ids), LeaseApplication.status == "accepted").all()]
    if not app_ids:
        return 0.0
        
    total_roi = 0.0
    count = 0
    for aid in app_ids:
        data = calculate_lease_roi_data(aid, db)
        if data["total_expenses"] > 0:
            total_roi += data["roi_score"]
            count += 1
            
    return total_roi / count if count > 0 else 0.0

def get_farmer_historical_roi(farmer_id: int, db: Session):
    app_ids = [a.id for a in db.query(LeaseApplication).filter(LeaseApplication.farmer_user_id == farmer_id, LeaseApplication.status == "accepted").all()]
    if not app_ids:
        return 0.0
        
    total_roi = 0.0
    count = 0
    for aid in app_ids:
        data = calculate_lease_roi_data(aid, db)
        if data["total_expenses"] > 0:
            total_roi += data["roi_score"]
            count += 1
            
    return total_roi / count if count > 0 else 0.0
