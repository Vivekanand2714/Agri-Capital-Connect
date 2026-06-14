import requests
import json
import os
import sys

# Ensure UTF-8 output for Windows console
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

base_url = 'http://localhost:8000'

def test_farmer_workflow():
    # 1. Login
    login_data = {'identifier': 'farmer1@gmail.com', 'password': 'farmer1farmer1'}
    try:
        response = requests.post(f'{base_url}/auth/login', json=login_data)
        if response.status_code != 200:
            print(f'Login failed: {response.text}')
            return
        user = response.json()['user']
        user_id = user['id']
        print(f'Logged in as {user["first_name"]} (ID: {user_id})')
    except Exception as e:
        print(f'Error during login: {e}')
        return

    # 2. Get Leaseholds
    try:
        response = requests.get(f'{base_url}/lease-posts/farmer/{user_id}/leaseholds')
        data = response.json()
        leaseholds = data.get('leaseholds', [])
        if not leaseholds:
            print('No leaseholds found for this farmer.')
            return
        
        lh = leaseholds[0]
        app_id = lh['application_id']
        location = lh['land_location_name']
        print(f'Found leasehold: {location} (App ID: {app_id})')
    except Exception as e:
        print(f'Error getting leaseholds: {e}')
        return

    # 3. Record Expense
    with open('dummy_bill.txt', 'w') as f:
        f.write('Dummy expense bill content')

    try:
        with open('dummy_bill.txt', 'rb') as f:
            files = {'bill_file': ('dummy_bill.txt', f, 'text/plain')}
            data = {
                'application_id': app_id,
                'farmer_id': user_id,
                'category': 'Seeds',
                'amount': 5000.0,
                'description': 'Testing seeds expense'
            }
            response = requests.post(f'{base_url}/finance/expenses', data=data, files=files)
            print(f'Record Expense Status: {response.status_code}')
            print(f'Record Expense Response: {response.json().get("message")}')
    except Exception as e:
        print(f'Error recording expense: {e}')

    # 4. Record Yield
    try:
        with open('dummy_bill.txt', 'rb') as f:
            files = {'sale_bill_file': ('dummy_yield.txt', f, 'text/plain')}
            data = {
                'application_id': app_id,
                'farmer_id': user_id,
                'crop_name': 'Rice',
                'quantity': 1000.0,
                'unit': 'kg',
                'total_revenue': 25000.0
            }
            response = requests.post(f'{base_url}/finance/yields', data=data, files=files)
            print(f'Record Yield Status: {response.status_code}')
            print(f'Record Yield Response: {response.json().get("message")}')
    except Exception as e:
        print(f'Error recording yield: {e}')

    # 5. Get ROI
    try:
        response = requests.get(f'{base_url}/finance/lease/{app_id}/roi')
        print(f'ROI Data: {json.dumps(response.json(), indent=2)}')
    except Exception as e:
        print(f'Error getting ROI: {e}')

    # 6. Get History
    try:
        response = requests.get(f'{base_url}/finance/lease/{app_id}/history')
        hist = response.json()
        print(f'History: {len(hist.get("expenses", []))} expenses, {len(hist.get("yields", []))} yields found.')
    except Exception as e:
        print(f'Error getting history: {e}')

    # Cleanup
    if os.path.exists('dummy_bill.txt'):
        os.remove('dummy_bill.txt')

if __name__ == '__main__':
    test_farmer_workflow()
