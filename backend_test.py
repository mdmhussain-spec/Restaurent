#!/usr/bin/env python3
"""
Backend API Testing for Restaurant Inventory and Sales Management System
Tests authentication, items, inventory, sales, dashboard, and reports APIs
"""

import requests
import json
from datetime import datetime, timedelta
import sys

# Backend URL from environment
BACKEND_URL = "https://foodstock-tracker-6.preview.emergentagent.com/api"

# Test credentials
INVENTORY_USER = {"username": "inventory_user", "password": "inventory123"}
SALES_USER = {"username": "sales_user", "password": "sales123"}
INVALID_USER = {"username": "invalid_user", "password": "wrong_pass"}

# Global variables to store tokens
inventory_token = None
sales_token = None

def print_test_header(test_name):
    print(f"\n{'='*60}")
    print(f"TESTING: {test_name}")
    print(f"{'='*60}")

def print_result(test_name, success, message=""):
    status = "✅ PASS" if success else "❌ FAIL"
    print(f"{status} - {test_name}")
    if message:
        print(f"    {message}")

def make_request(method, endpoint, data=None, token=None, params=None):
    """Helper function to make HTTP requests"""
    url = f"{BACKEND_URL}{endpoint}"
    headers = {"Content-Type": "application/json"}
    
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=headers, params=params, timeout=60)
        elif method.upper() == "POST":
            response = requests.post(url, headers=headers, json=data, timeout=60)
        else:
            raise ValueError(f"Unsupported method: {method}")
        
        return response
    except requests.exceptions.Timeout:
        print(f"Request timed out for {method} {endpoint}")
        return None
    except requests.exceptions.RequestException as e:
        print(f"Request failed: {e}")
        return None

def test_authentication():
    """Test authentication endpoints"""
    global inventory_token, sales_token
    
    print_test_header("AUTHENTICATION TESTS")
    
    # Test 1: Initialize users
    print("\n1. Testing user initialization...")
    response = make_request("POST", "/auth/init")
    if response and response.status_code in [200, 201]:
        print_result("User initialization", True, "Default users created/already exist")
    else:
        print_result("User initialization", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Login with inventory user
    print("\n2. Testing inventory user login...")
    response = make_request("POST", "/auth/login", INVENTORY_USER)
    if response and response.status_code == 200:
        data = response.json()
        if "access_token" in data and data.get("role") == "inventory":
            inventory_token = data["access_token"]
            print_result("Inventory user login", True, f"Token received, role: {data['role']}")
        else:
            print_result("Inventory user login", False, "Invalid response format")
    else:
        print_result("Inventory user login", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Login with sales user
    print("\n3. Testing sales user login...")
    response = make_request("POST", "/auth/login", SALES_USER)
    if response and response.status_code == 200:
        data = response.json()
        if "access_token" in data and data.get("role") == "sales":
            sales_token = data["access_token"]
            print_result("Sales user login", True, f"Token received, role: {data['role']}")
        else:
            print_result("Sales user login", False, "Invalid response format")
    else:
        print_result("Sales user login", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 4: Invalid credentials
    print("\n4. Testing invalid credentials...")
    response = make_request("POST", "/auth/login", INVALID_USER)
    if response and response.status_code == 401:
        print_result("Invalid credentials rejection", True, "Correctly rejected invalid login")
    else:
        print_result("Invalid credentials rejection", False, f"Status: {response.status_code if response else 'No response'}")

def test_items_management():
    """Test items management endpoints"""
    print_test_header("ITEMS MANAGEMENT TESTS")
    
    # Test 1: Get items (should work with any authenticated user)
    print("\n1. Testing get items...")
    response = make_request("GET", "/items", token=inventory_token)
    if response and response.status_code == 200:
        items = response.json()
        print_result("Get items", True, f"Retrieved {len(items)} items")
    else:
        print_result("Get items", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Create new item
    print("\n2. Testing create item...")
    new_item = {
        "item_name": "Fresh Tomatoes",
        "unit": "kg",
        "current_quantity": 0
    }
    response = make_request("POST", "/items", new_item, token=inventory_token)
    if response and response.status_code == 200:
        print_result("Create item", True, "Item created successfully")
    else:
        print_result("Create item", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Try to create duplicate item
    print("\n3. Testing duplicate item creation...")
    response = make_request("POST", "/items", new_item, token=inventory_token)
    if response and response.status_code == 400:
        print_result("Duplicate item rejection", True, "Correctly rejected duplicate item")
    else:
        print_result("Duplicate item rejection", False, f"Status: {response.status_code if response else 'No response'}")

def test_inventory_transactions():
    """Test inventory transaction endpoints"""
    print_test_header("INVENTORY TRANSACTIONS TESTS")
    
    # Test 1: Add inventory as inventory user (should work)
    print("\n1. Testing add inventory as inventory user...")
    inventory_data = {
        "item_name": "Fresh Tomatoes",
        "quantity_added": 50.0,
        "cost_per_unit": 2.5,
        "unit": "kg"
    }
    response = make_request("POST", "/inventory/add", inventory_data, token=inventory_token)
    if response and response.status_code == 200:
        print_result("Add inventory (inventory user)", True, "Inventory added successfully")
    else:
        print_result("Add inventory (inventory user)", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Try to add inventory as sales user (should fail)
    print("\n2. Testing add inventory as sales user...")
    response = make_request("POST", "/inventory/add", inventory_data, token=sales_token)
    if response and response.status_code == 403:
        print_result("Add inventory (sales user blocked)", True, "Correctly blocked sales user from adding inventory")
    else:
        print_result("Add inventory (sales user blocked)", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Add inventory for multiple items
    print("\n3. Testing add inventory for multiple items...")
    items_to_add = [
        {"item_name": "Chicken Breast", "quantity_added": 20.0, "cost_per_unit": 8.0, "unit": "kg"},
        {"item_name": "Rice", "quantity_added": 100.0, "cost_per_unit": 1.2, "unit": "kg"},
        {"item_name": "Onions", "quantity_added": 30.0, "cost_per_unit": 1.5, "unit": "kg"}
    ]
    
    success_count = 0
    for item in items_to_add:
        response = make_request("POST", "/inventory/add", item, token=inventory_token)
        if response and response.status_code == 200:
            success_count += 1
    
    print_result("Add multiple inventory items", success_count == len(items_to_add), 
                f"Added {success_count}/{len(items_to_add)} items")
    
    # Test 4: Get inventory transactions
    print("\n4. Testing get inventory transactions...")
    response = make_request("GET", "/inventory/transactions", token=inventory_token)
    if response and response.status_code == 200:
        transactions = response.json()
        print_result("Get inventory transactions", True, f"Retrieved {len(transactions)} transactions")
    else:
        print_result("Get inventory transactions", False, f"Status: {response.status_code if response else 'No response'}")

def test_sales_transactions():
    """Test sales transaction endpoints"""
    print_test_header("SALES TRANSACTIONS TESTS")
    
    # Test 1: Record sale as sales user (should work)
    print("\n1. Testing record sale as sales user...")
    sale_data = {
        "item_name": "Fresh Tomatoes",
        "quantity_sold": 10.0,
        "price": 4.0
    }
    response = make_request("POST", "/sales/add", sale_data, token=sales_token)
    if response and response.status_code == 200:
        print_result("Record sale (sales user)", True, "Sale recorded successfully")
    else:
        print_result("Record sale (sales user)", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Try to record sale as inventory user (should fail)
    print("\n2. Testing record sale as inventory user...")
    response = make_request("POST", "/sales/add", sale_data, token=inventory_token)
    if response and response.status_code == 403:
        print_result("Record sale (inventory user blocked)", True, "Correctly blocked inventory user from recording sales")
    else:
        print_result("Record sale (inventory user blocked)", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Record sale with insufficient inventory (should fail)
    print("\n3. Testing sale with insufficient inventory...")
    insufficient_sale = {
        "item_name": "Fresh Tomatoes",
        "quantity_sold": 1000.0,  # More than available
        "price": 4.0
    }
    response = make_request("POST", "/sales/add", insufficient_sale, token=sales_token)
    if response and response.status_code == 400:
        print_result("Insufficient inventory check", True, "Correctly rejected sale with insufficient stock")
    else:
        print_result("Insufficient inventory check", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 4: Record multiple sales
    print("\n4. Testing multiple sales...")
    sales_to_record = [
        {"item_name": "Chicken Breast", "quantity_sold": 5.0, "price": 12.0},
        {"item_name": "Rice", "quantity_sold": 15.0, "price": 2.0},
        {"item_name": "Onions", "quantity_sold": 8.0, "price": 2.5}
    ]
    
    success_count = 0
    for sale in sales_to_record:
        response = make_request("POST", "/sales/add", sale, token=sales_token)
        if response and response.status_code == 200:
            success_count += 1
    
    print_result("Record multiple sales", success_count == len(sales_to_record), 
                f"Recorded {success_count}/{len(sales_to_record)} sales")
    
    # Test 5: Get sales transactions
    print("\n5. Testing get sales transactions...")
    response = make_request("GET", "/sales/transactions", token=sales_token)
    if response and response.status_code == 200:
        transactions = response.json()
        print_result("Get sales transactions", True, f"Retrieved {len(transactions)} transactions")
    else:
        print_result("Get sales transactions", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 6: Test date filtering for sales
    print("\n6. Testing sales date filtering...")
    today = datetime.utcnow().isoformat()
    yesterday = (datetime.utcnow() - timedelta(days=1)).isoformat()
    
    params = {"start_date": yesterday, "end_date": today}
    response = make_request("GET", "/sales/transactions", token=sales_token, params=params)
    if response and response.status_code == 200:
        filtered_transactions = response.json()
        print_result("Sales date filtering", True, f"Retrieved {len(filtered_transactions)} filtered transactions")
    else:
        print_result("Sales date filtering", False, f"Status: {response.status_code if response else 'No response'}")

def test_dashboard_stats():
    """Test dashboard statistics endpoint"""
    print_test_header("DASHBOARD STATS TESTS")
    
    print("\n1. Testing dashboard stats...")
    response = make_request("GET", "/dashboard/stats", token=inventory_token)
    if response and response.status_code == 200:
        stats = response.json()
        required_fields = ["total_inventory_items", "total_sales_from_start", "today_sales", 
                          "total_profit_from_start", "today_profit"]
        
        all_fields_present = all(field in stats for field in required_fields)
        if all_fields_present:
            print_result("Dashboard stats structure", True, "All required fields present")
            print(f"    Total inventory items: {stats['total_inventory_items']}")
            print(f"    Total sales: ${stats['total_sales_from_start']}")
            print(f"    Today's sales: ${stats['today_sales']}")
            print(f"    Total profit: ${stats['total_profit_from_start']}")
            print(f"    Today's profit: ${stats['today_profit']}")
        else:
            missing_fields = [field for field in required_fields if field not in stats]
            print_result("Dashboard stats structure", False, f"Missing fields: {missing_fields}")
    else:
        print_result("Dashboard stats", False, f"Status: {response.status_code if response else 'No response'}")

def test_reports():
    """Test reports endpoints"""
    print_test_header("REPORTS TESTS")
    
    # Test 1: Get inventory report
    print("\n1. Testing inventory report...")
    response = make_request("GET", "/reports/inventory", token=inventory_token)
    if response and response.status_code == 200:
        inventory_report = response.json()
        print_result("Inventory report", True, f"Retrieved report for {len(inventory_report)} items")
        
        # Check report structure
        if inventory_report and all("item_name" in item and "current_quantity" in item for item in inventory_report):
            print_result("Inventory report structure", True, "Report has correct structure")
        else:
            print_result("Inventory report structure", False, "Report missing required fields")
    else:
        print_result("Inventory report", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 2: Get profit report
    print("\n2. Testing profit report...")
    response = make_request("GET", "/reports/profit", token=sales_token)
    if response and response.status_code == 200:
        profit_report = response.json()
        required_fields = ["total_revenue", "total_cost", "total_profit", "profit_margin"]
        
        all_fields_present = all(field in profit_report for field in required_fields)
        if all_fields_present:
            print_result("Profit report", True, "Profit report generated successfully")
            print(f"    Total revenue: ${profit_report['total_revenue']}")
            print(f"    Total cost: ${profit_report['total_cost']}")
            print(f"    Total profit: ${profit_report['total_profit']}")
            print(f"    Profit margin: {profit_report['profit_margin']}%")
        else:
            missing_fields = [field for field in required_fields if field not in profit_report]
            print_result("Profit report", False, f"Missing fields: {missing_fields}")
    else:
        print_result("Profit report", False, f"Status: {response.status_code if response else 'No response'}")
    
    # Test 3: Test profit report with date range
    print("\n3. Testing profit report with date range...")
    today = datetime.utcnow().isoformat()
    yesterday = (datetime.utcnow() - timedelta(days=1)).isoformat()
    
    params = {"start_date": yesterday, "end_date": today}
    response = make_request("GET", "/reports/profit", token=sales_token, params=params)
    if response and response.status_code == 200:
        filtered_profit_report = response.json()
        print_result("Profit report with date range", True, "Date-filtered profit report generated")
    else:
        print_result("Profit report with date range", False, f"Status: {response.status_code if response else 'No response'}")

def main():
    """Run all tests"""
    print("Starting Backend API Tests for Restaurant Inventory & Sales Management")
    print(f"Backend URL: {BACKEND_URL}")
    
    try:
        # Run tests in order
        test_authentication()
        
        if not inventory_token or not sales_token:
            print("\n❌ CRITICAL: Authentication failed - cannot proceed with other tests")
            return False
        
        test_items_management()
        test_inventory_transactions()
        test_sales_transactions()
        test_dashboard_stats()
        test_reports()
        
        print(f"\n{'='*60}")
        print("BACKEND API TESTING COMPLETED")
        print(f"{'='*60}")
        
        return True
        
    except Exception as e:
        print(f"\n❌ CRITICAL ERROR: {e}")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)