import sys
import os

# Add backend to path so we can import config and connection
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy import text
from database.connection import engine

def update_schema():
    commands = [
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS amount_paid FLOAT;",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS assigned_lease_amount FLOAT;"
    ]
    
    with engine.connect() as conn:
        for cmd in commands:
            print(f"Executing: {cmd}")
            conn.execute(text(cmd))
            conn.commit()
    print("Schema updated successfully.")

if __name__ == "__main__":
    update_schema()
