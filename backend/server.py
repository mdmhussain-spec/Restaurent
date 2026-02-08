from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timedelta
import bcrypt
import jwt
from bson import ObjectId

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
SECRET_KEY = "your-secret-key-change-in-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30

# Create the main app
app = FastAPI()
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# ==================== MODELS ====================

class User(BaseModel):
    username: str
    password: str
    role: str  # "inventory" or "sales"

class UserLogin(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    username: str

class Item(BaseModel):
    item_name: str
    unit: str  # "pieces", "box", etc.
    current_quantity: float = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)

class InventoryTransaction(BaseModel):
    item_name: str
    quantity_added: float
    cost_per_unit: float
    date_time: datetime = Field(default_factory=datetime.utcnow)
    added_by: str

class SalesTransaction(BaseModel):
    item_name: str
    quantity_sold: float
    price: float  # selling price per unit
    total_amount: float
    date_time: datetime = Field(default_factory=datetime.utcnow)
    recorded_by: str

class AddInventoryRequest(BaseModel):
    item_name: str
    quantity_added: float
    cost_per_unit: float
    unit: str

class AddSalesRequest(BaseModel):
    item_name: str
    quantity_sold: float
    price: float

class PaymentQRCode(BaseModel):
    qr_code_base64: str
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    updated_by: str

class EditInventoryRequest(BaseModel):
    transaction_id: str
    quantity_added: float
    cost_per_unit: float
    reason_code: str  # "incorrect quantity", "duplicate entry", "refund"
    reason_note: str = ""

class DeleteInventoryRequest(BaseModel):
    transaction_id: str
    reason_code: str
    reason_note: str = ""

class EditSalesRequest(BaseModel):
    transaction_id: str
    quantity_sold: float
    price: float
    reason_code: str
    reason_note: str = ""

class DeleteSalesRequest(BaseModel):
    transaction_id: str
    reason_code: str
    reason_note: str = ""

# ==================== AUTH HELPERS ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Invalid authentication")
        user = await db.users.find_one({"username": username})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(user_login: UserLogin):
    user = await db.users.find_one({"username": user_login.username})
    if not user or not verify_password(user_login.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    
    access_token = create_access_token(data={"sub": user["username"]})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user["role"],
        "username": user["username"]
    }

@api_router.post("/auth/init")
async def init_users():
    """Initialize default users if they don't exist"""
    existing_users = await db.users.count_documents({})
    if existing_users > 0:
        return {"message": "Users already initialized"}
    
    users = [
        {
            "username": "inventory_user",
            "password": hash_password("inventory123"),
            "role": "inventory"
        },
        {
            "username": "sales_user",
            "password": hash_password("sales123"),
            "role": "sales"
        },
        {
            "username": "admin",
            "password": hash_password("admin123"),
            "role": "admin"
        }
    ]
    
    await db.users.insert_many(users)
    return {"message": "Users initialized successfully", "users": [
        {"username": "inventory_user", "password": "inventory123", "role": "inventory"},
        {"username": "sales_user", "password": "sales123", "role": "sales"},
        {"username": "admin", "password": "admin123", "role": "admin"}
    ]}

# ==================== ITEM ROUTES ====================

@api_router.post("/items")
async def create_item(item: Item, user: dict = Depends(get_current_user)):
    existing_item = await db.items.find_one({"item_name": item.item_name})
    if existing_item:
        raise HTTPException(status_code=400, detail="Item already exists")
    
    item_dict = item.dict()
    result = await db.items.insert_one(item_dict)
    item_dict["_id"] = str(result.inserted_id)
    return {"message": "Item created successfully", "item": item_dict}

@api_router.get("/items")
async def get_items(user: dict = Depends(get_current_user)):
    items = await db.items.find().to_list(1000)
    
    # Calculate current quantity for each item
    for item in items:
        item["_id"] = str(item["_id"])
        
        # Sum all inventory additions
        inventory_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
        ]
        inventory_result = await db.inventory_transactions.aggregate(inventory_pipeline).to_list(1)
        total_added = inventory_result[0]["total"] if inventory_result else 0
        
        # Sum all sales
        sales_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_sold"}}}
        ]
        sales_result = await db.sales_transactions.aggregate(sales_pipeline).to_list(1)
        total_sold = sales_result[0]["total"] if sales_result else 0
        
        item["current_quantity"] = total_added - total_sold
    
    return items

# ==================== INVENTORY ROUTES ====================

@api_router.post("/inventory/add")
async def add_inventory(request: AddInventoryRequest, user: dict = Depends(get_current_user)):
    if user["role"] != "inventory":
        raise HTTPException(status_code=403, detail="Only inventory users can add inventory")
    
    # Check if item exists, create if not
    item = await db.items.find_one({"item_name": request.item_name})
    if not item:
        new_item = Item(
            item_name=request.item_name,
            unit=request.unit,
            current_quantity=0
        )
        await db.items.insert_one(new_item.dict())
    
    # Add inventory transaction
    transaction = InventoryTransaction(
        item_name=request.item_name,
        quantity_added=request.quantity_added,
        cost_per_unit=request.cost_per_unit,
        added_by=user["username"]
    )
    
    result = await db.inventory_transactions.insert_one(transaction.dict())
    transaction_dict = transaction.dict()
    transaction_dict["_id"] = str(result.inserted_id)
    return {"message": "Inventory added successfully", "transaction": transaction_dict}

@api_router.get("/inventory/transactions")
async def get_inventory_transactions(user: dict = Depends(get_current_user)):
    transactions = await db.inventory_transactions.find().sort("date_time", -1).to_list(1000)
    for t in transactions:
        t["_id"] = str(t["_id"])
    return transactions

# ==================== SALES ROUTES ====================

@api_router.post("/sales/add")
async def add_sales(request: AddSalesRequest, user: dict = Depends(get_current_user)):
    if user["role"] != "sales":
        raise HTTPException(status_code=403, detail="Only sales users can add sales")
    
    # Check if item exists
    item = await db.items.find_one({"item_name": request.item_name})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found. Please add to inventory first.")
    
    # Calculate current quantity
    inventory_pipeline = [
        {"$match": {"item_name": request.item_name}},
        {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
    ]
    inventory_result = await db.inventory_transactions.aggregate(inventory_pipeline).to_list(1)
    total_added = inventory_result[0]["total"] if inventory_result else 0
    
    sales_pipeline = [
        {"$match": {"item_name": request.item_name}},
        {"$group": {"_id": None, "total": {"$sum": "$quantity_sold"}}}
    ]
    sales_result = await db.sales_transactions.aggregate(sales_pipeline).to_list(1)
    total_sold = sales_result[0]["total"] if sales_result else 0
    
    current_quantity = total_added - total_sold
    
    # Check if sufficient quantity
    if current_quantity < request.quantity_sold:
        raise HTTPException(status_code=400, detail=f"Insufficient inventory. Available: {current_quantity}")
    
    # Add sales transaction
    total_amount = request.price * request.quantity_sold
    transaction = SalesTransaction(
        item_name=request.item_name,
        quantity_sold=request.quantity_sold,
        price=request.price,
        total_amount=total_amount,
        recorded_by=user["username"]
    )
    
    result = await db.sales_transactions.insert_one(transaction.dict())
    transaction_dict = transaction.dict()
    transaction_dict["_id"] = str(result.inserted_id)
    return {"message": "Sale recorded successfully", "transaction": transaction_dict}

@api_router.get("/sales/transactions")
async def get_sales_transactions(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    
    if start_date or end_date:
        date_filter = {}
        if start_date:
            date_filter["$gte"] = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
        if end_date:
            date_filter["$lte"] = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
        query["date_time"] = date_filter
    
    transactions = await db.sales_transactions.find(query).sort("date_time", -1).to_list(1000)
    for t in transactions:
        t["_id"] = str(t["_id"])
    return transactions

@api_router.get("/items/{item_name}/average-cost")
async def get_item_average_cost(item_name: str, user: dict = Depends(get_current_user)):
    """Get the average cost per unit for an item"""
    # Get average cost from inventory transactions
    avg_cost_pipeline = [
        {"$match": {"item_name": item_name}},
        {"$group": {"_id": None, "avg_cost": {"$avg": "$cost_per_unit"}}}
    ]
    avg_cost_result = await db.inventory_transactions.aggregate(avg_cost_pipeline).to_list(1)
    avg_cost = avg_cost_result[0]["avg_cost"] if avg_cost_result else 0
    
    return {"item_name": item_name, "average_cost": round(avg_cost, 2)}

# ==================== PAYMENT QR CODE ROUTES ====================

@api_router.post("/payment/qr-code")
async def upload_payment_qr_code(request: dict, user: dict = Depends(get_current_user)):
    """Upload or update payment QR code"""
    if "qr_code_base64" not in request:
        raise HTTPException(status_code=400, detail="qr_code_base64 field is required")
    
    # Delete existing QR code
    await db.payment_qr_codes.delete_many({})
    
    # Insert new QR code
    qr_code_data = {
        "qr_code_base64": request["qr_code_base64"],
        "updated_at": datetime.utcnow(),
        "updated_by": user["username"]
    }
    
    result = await db.payment_qr_codes.insert_one(qr_code_data)
    qr_code_data["_id"] = str(result.inserted_id)
    
    return {"message": "Payment QR code uploaded successfully", "data": qr_code_data}

@api_router.get("/payment/qr-code")
async def get_payment_qr_code(user: dict = Depends(get_current_user)):
    """Get the current payment QR code"""
    qr_code = await db.payment_qr_codes.find_one()
    
    if not qr_code:
        raise HTTPException(status_code=404, detail="No payment QR code found. Please upload one.")
    
    qr_code["_id"] = str(qr_code["_id"])
    return qr_code

# ==================== ADMIN ROUTES ====================

@api_router.put("/admin/inventory/edit")
async def edit_inventory_transaction(request: EditInventoryRequest, user: dict = Depends(get_current_user)):
    """Edit inventory transaction (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can edit transactions")
    
    # Get the transaction
    transaction = await db.inventory_transactions.find_one({"_id": ObjectId(request.transaction_id)})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Store audit trail
    audit_entry = {
        "transaction_id": request.transaction_id,
        "transaction_type": "inventory",
        "action": "edit",
        "old_values": {
            "quantity_added": transaction["quantity_added"],
            "cost_per_unit": transaction["cost_per_unit"]
        },
        "new_values": {
            "quantity_added": request.quantity_added,
            "cost_per_unit": request.cost_per_unit
        },
        "reason_code": request.reason_code,
        "reason_note": request.reason_note,
        "performed_by": user["username"],
        "performed_at": datetime.utcnow()
    }
    await db.audit_trail.insert_one(audit_entry)
    
    # Update transaction
    await db.inventory_transactions.update_one(
        {"_id": ObjectId(request.transaction_id)},
        {"$set": {
            "quantity_added": request.quantity_added,
            "cost_per_unit": request.cost_per_unit,
            "edited_at": datetime.utcnow(),
            "edited_by": user["username"],
            "edit_reason": request.reason_code
        }}
    )
    
    return {"message": "Transaction updated successfully"}

@api_router.delete("/admin/inventory/delete")
async def delete_inventory_transaction(request: DeleteInventoryRequest, user: dict = Depends(get_current_user)):
    """Delete inventory transaction (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can delete transactions")
    
    # Get the transaction
    transaction = await db.inventory_transactions.find_one({"_id": ObjectId(request.transaction_id)})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Store audit trail
    audit_entry = {
        "transaction_id": request.transaction_id,
        "transaction_type": "inventory",
        "action": "delete",
        "deleted_data": {
            "item_name": transaction["item_name"],
            "quantity_added": transaction["quantity_added"],
            "cost_per_unit": transaction["cost_per_unit"],
            "date_time": transaction["date_time"]
        },
        "reason_code": request.reason_code,
        "reason_note": request.reason_note,
        "performed_by": user["username"],
        "performed_at": datetime.utcnow()
    }
    await db.audit_trail.insert_one(audit_entry)
    
    # Delete transaction
    await db.inventory_transactions.delete_one({"_id": ObjectId(request.transaction_id)})
    
    return {"message": "Transaction deleted successfully"}

@api_router.put("/admin/sales/edit")
async def edit_sales_transaction(request: EditSalesRequest, user: dict = Depends(get_current_user)):
    """Edit sales transaction (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can edit transactions")
    
    # Get the transaction
    transaction = await db.sales_transactions.find_one({"_id": ObjectId(request.transaction_id)})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Store audit trail
    audit_entry = {
        "transaction_id": request.transaction_id,
        "transaction_type": "sales",
        "action": "edit",
        "old_values": {
            "quantity_sold": transaction["quantity_sold"],
            "price": transaction["price"],
            "total_amount": transaction["total_amount"]
        },
        "new_values": {
            "quantity_sold": request.quantity_sold,
            "price": request.price,
            "total_amount": request.quantity_sold * request.price
        },
        "reason_code": request.reason_code,
        "reason_note": request.reason_note,
        "performed_by": user["username"],
        "performed_at": datetime.utcnow()
    }
    await db.audit_trail.insert_one(audit_entry)
    
    # Update transaction
    new_total = request.quantity_sold * request.price
    await db.sales_transactions.update_one(
        {"_id": ObjectId(request.transaction_id)},
        {"$set": {
            "quantity_sold": request.quantity_sold,
            "price": request.price,
            "total_amount": new_total,
            "edited_at": datetime.utcnow(),
            "edited_by": user["username"],
            "edit_reason": request.reason_code
        }}
    )
    
    return {"message": "Transaction updated successfully"}

@api_router.delete("/admin/sales/delete")
async def delete_sales_transaction(request: DeleteSalesRequest, user: dict = Depends(get_current_user)):
    """Delete sales transaction (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can delete transactions")
    
    # Get the transaction
    transaction = await db.sales_transactions.find_one({"_id": ObjectId(request.transaction_id)})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # Store audit trail
    audit_entry = {
        "transaction_id": request.transaction_id,
        "transaction_type": "sales",
        "action": "delete",
        "deleted_data": {
            "item_name": transaction["item_name"],
            "quantity_sold": transaction["quantity_sold"],
            "price": transaction["price"],
            "total_amount": transaction["total_amount"],
            "date_time": transaction["date_time"]
        },
        "reason_code": request.reason_code,
        "reason_note": request.reason_note,
        "performed_by": user["username"],
        "performed_at": datetime.utcnow()
    }
    await db.audit_trail.insert_one(audit_entry)
    
    # Delete transaction
    await db.sales_transactions.delete_one({"_id": ObjectId(request.transaction_id)})
    
    return {"message": "Transaction deleted successfully"}

@api_router.get("/admin/audit-trail")
async def get_audit_trail(user: dict = Depends(get_current_user)):
    """Get audit trail (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can view audit trail")
    
    audit_entries = await db.audit_trail.find().sort("performed_at", -1).limit(100).to_list(100)
    for entry in audit_entries:
        entry["_id"] = str(entry["_id"])
    
    return audit_entries

# ==================== DASHBOARD & REPORTS ====================

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(user: dict = Depends(get_current_user)):
    # Get today's date range
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = datetime.utcnow().replace(hour=23, minute=59, second=59, microsecond=999999)
    
    # Total inventory value (sum of all current stock * average cost)
    items = await db.items.find().to_list(1000)
    total_inventory_items = 0
    
    for item in items:
        # Calculate current quantity
        inventory_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
        ]
        inventory_result = await db.inventory_transactions.aggregate(inventory_pipeline).to_list(1)
        total_added = inventory_result[0]["total"] if inventory_result else 0
        
        sales_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_sold"}}}
        ]
        sales_result = await db.sales_transactions.aggregate(sales_pipeline).to_list(1)
        total_sold = sales_result[0]["total"] if sales_result else 0
        
        current_qty = total_added - total_sold
        if current_qty > 0:
            total_inventory_items += 1
    
    # Total sales from start
    total_sales_pipeline = [
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}}}
    ]
    total_sales_result = await db.sales_transactions.aggregate(total_sales_pipeline).to_list(1)
    total_sales_from_start = total_sales_result[0]["total"] if total_sales_result else 0
    
    # Today's sales
    today_sales_pipeline = [
        {"$match": {"date_time": {"$gte": today_start, "$lte": today_end}}},
        {"$group": {"_id": None, "total": {"$sum": "$total_amount"}}}
    ]
    today_sales_result = await db.sales_transactions.aggregate(today_sales_pipeline).to_list(1)
    today_sales = today_sales_result[0]["total"] if today_sales_result else 0
    
    # Calculate profit (need to match sales with inventory costs)
    # Get all sales transactions
    all_sales = await db.sales_transactions.find().to_list(10000)
    total_profit_from_start = 0
    today_profit = 0
    
    for sale in all_sales:
        # Get average cost for this item
        avg_cost_pipeline = [
            {"$match": {"item_name": sale["item_name"]}},
            {"$group": {"_id": None, "avg_cost": {"$avg": "$cost_per_unit"}}}
        ]
        avg_cost_result = await db.inventory_transactions.aggregate(avg_cost_pipeline).to_list(1)
        avg_cost = avg_cost_result[0]["avg_cost"] if avg_cost_result else 0
        
        profit = (sale["price"] - avg_cost) * sale["quantity_sold"]
        total_profit_from_start += profit
        
        # Check if sale is today
        if today_start <= sale["date_time"] <= today_end:
            today_profit += profit
    
    return {
        "total_inventory_items": total_inventory_items,
        "total_sales_from_start": round(total_sales_from_start, 2),
        "today_sales": round(today_sales, 2),
        "total_profit_from_start": round(total_profit_from_start, 2),
        "today_profit": round(today_profit, 2)
    }

@api_router.get("/reports/inventory")
async def get_inventory_report(user: dict = Depends(get_current_user)):
    items = await db.items.find().to_list(1000)
    
    report = []
    for item in items:
        # Calculate current quantity
        inventory_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
        ]
        inventory_result = await db.inventory_transactions.aggregate(inventory_pipeline).to_list(1)
        total_added = inventory_result[0]["total"] if inventory_result else 0
        
        sales_pipeline = [
            {"$match": {"item_name": item["item_name"]}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_sold"}}}
        ]
        sales_result = await db.sales_transactions.aggregate(sales_pipeline).to_list(1)
        total_sold = sales_result[0]["total"] if sales_result else 0
        
        current_qty = total_added - total_sold
        
        report.append({
            "item_name": item["item_name"],
            "unit": item["unit"],
            "current_quantity": current_qty,
            "total_added": total_added,
            "total_sold": total_sold
        })
    
    return report

@api_router.get("/reports/profit")
async def get_profit_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    
    if start_date or end_date:
        date_filter = {}
        if start_date:
            date_filter["$gte"] = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
        if end_date:
            date_filter["$lte"] = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
        query["date_time"] = date_filter
    
    sales = await db.sales_transactions.find(query).to_list(10000)
    
    total_revenue = 0
    total_cost = 0
    total_profit = 0
    
    for sale in sales:
        # Get average cost for this item
        avg_cost_pipeline = [
            {"$match": {"item_name": sale["item_name"]}},
            {"$group": {"_id": None, "avg_cost": {"$avg": "$cost_per_unit"}}}
        ]
        avg_cost_result = await db.inventory_transactions.aggregate(avg_cost_pipeline).to_list(1)
        avg_cost = avg_cost_result[0]["avg_cost"] if avg_cost_result else 0
        
        cost = avg_cost * sale["quantity_sold"]
        revenue = sale["total_amount"]
        profit = revenue - cost
        
        total_revenue += revenue
        total_cost += cost
        total_profit += profit
    
    return {
        "total_revenue": round(total_revenue, 2),
        "total_cost": round(total_cost, 2),
        "total_profit": round(total_profit, 2),
        "profit_margin": round((total_profit / total_revenue * 100) if total_revenue > 0 else 0, 2)
    }

@api_router.get("/admin/daily-summary")
async def get_daily_summary(user: dict = Depends(get_current_user)):
    """Get daily summary with opening inventory comparison (admin only)"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admin users can view daily summary")
    
    # Get today's date range
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = datetime.utcnow().replace(hour=23, minute=59, second=59, microsecond=999999)
    
    # Get all items
    items = await db.items.find().to_list(1000)
    
    summary = []
    total_sales_value = 0
    
    for item in items:
        item_name = item["item_name"]
        unit = item["unit"]
        
        # Calculate opening inventory (inventory at start of day)
        # Sum all inventory additions before today
        opening_inv_pipeline = [
            {"$match": {"item_name": item_name, "date_time": {"$lt": today_start}}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
        ]
        opening_inv_result = await db.inventory_transactions.aggregate(opening_inv_pipeline).to_list(1)
        opening_added = opening_inv_result[0]["total"] if opening_inv_result else 0
        
        # Sum all sales before today
        opening_sales_pipeline = [
            {"$match": {"item_name": item_name, "date_time": {"$lt": today_start}}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_sold"}}}
        ]
        opening_sales_result = await db.sales_transactions.aggregate(opening_sales_pipeline).to_list(1)
        opening_sold = opening_sales_result[0]["total"] if opening_sales_result else 0
        
        opening_inventory = opening_added - opening_sold
        
        # Inventory added today
        today_inv_pipeline = [
            {"$match": {"item_name": item_name, "date_time": {"$gte": today_start, "$lte": today_end}}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity_added"}}}
        ]
        today_inv_result = await db.inventory_transactions.aggregate(today_inv_pipeline).to_list(1)
        today_added = today_inv_result[0]["total"] if today_inv_result else 0
        
        # Sales today
        today_sales_pipeline = [
            {"$match": {"item_name": item_name, "date_time": {"$gte": today_start, "$lte": today_end}}},
            {"$group": {"_id": None, "total_qty": {"$sum": "$quantity_sold"}, "total_value": {"$sum": "$total_amount"}}}
        ]
        today_sales_result = await db.sales_transactions.aggregate(today_sales_pipeline).to_list(1)
        today_sold = today_sales_result[0]["total_qty"] if today_sales_result else 0
        today_sales_value = today_sales_result[0]["total_value"] if today_sales_result else 0
        
        # Current remaining inventory
        remaining_inventory = opening_inventory + today_added - today_sold
        
        total_sales_value += today_sales_value
        
        summary.append({
            "item_name": item_name,
            "unit": unit,
            "opening_inventory": round(opening_inventory, 2),
            "added_today": round(today_added, 2),
            "quantity_sold": round(today_sold, 2),
            "sales_value": round(today_sales_value, 2),
            "remaining_inventory": round(remaining_inventory, 2)
        })
    
    return {
        "date": today_start.strftime("%Y-%m-%d"),
        "summary": summary,
        "total_sales_value": round(total_sales_value, 2)
    }

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
