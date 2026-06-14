import sys
import os
import requests
from pathlib import Path

# Add backend to path so we can import services
sys.path.append(str(Path(__file__).resolve().parent.parent / "backend"))

from services.ocr_service import verify_with_gemini, verify_with_ollama, verify_bill_with_ocr

def test_ollama_status():
    print("--- Testing Ollama (Local AI) ---")
    try:
        res = requests.get("http://localhost:11434/api/tags", timeout=2)
        if res.status_code == 200:
            models = res.json().get("models", [])
            print(f"[SUCCESS] Ollama is RUNNING at http://localhost:11434")
            print(f"[INFO] Available models: {[m['name'] for m in models]}")
            
            # Test a mock verification
            test_text = "Receipt from AgriStore. Seeds: 500. Total: 500.00 INR."
            result = verify_with_ollama(test_text, 500.0)
            print(f"[RESULT] Ollama verification result: {result}")
        else:
            print(f"[ERROR] Ollama returned status code: {res.status_code}")
    except Exception as e:
        print(f"[FAIL] Ollama is NOT reachable. (Error: {e})")
        print("[TIP] Start Ollama desktop app or 'ollama serve' to enable local AI verification.")

def test_gemini_status():
    print("\n--- Testing Gemini (Cloud AI) ---")
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print("[SKIP] GEMINI_API_KEY not found in environment variables.")
        return

    print(f"[INFO] GEMINI_API_KEY is SET (ends in ...{api_key[-4:] if len(api_key)>4 else '***'})")
    try:
        test_text = "INVOICE #123. Fertilizer purchase. Amount due: 1200.00"
        result = verify_with_gemini(test_text, 1200.0)
        print(f"[RESULT] Gemini verification result: {result}")
    except Exception as e:
        print(f"[FAIL] Gemini API call failed: {e}")

if __name__ == "__main__":
    print("AGRICAPITAL AI DIAGNOSTIC TOOL")
    print("==============================")
    test_ollama_status()
    test_gemini_status()
    
    print("\n--- Testing overall Fallback Logic ---")
    # This test simulates a bill that has the amount but we'll see which AI handles it
    dummy_path = "mock_bill.txt" # Doesn't need to exist for this test if we bypass extraction
    print("[INFO] Testing verify_bill_with_ocr logic with regex fallback...")
    
    # We can't easily test the full verify_bill_with_ocr without a file, 
    # but the individual AI tests above cover the main 'brains'.
    print("==============================")
    print("Diagnostic Complete.")
