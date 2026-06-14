import os
import re
import json
from pathlib import Path
import pytesseract
from PIL import Image
import requests

def extract_text_from_file(file_path: str) -> str:
    if not file_path or not os.path.exists(file_path):
        return ""
        
    ext = Path(file_path).suffix.lower()
    text = ""
    try:
        if ext in ['.png', '.jpg', '.jpeg', '.bmp']:
            img = Image.open(file_path)
            text = pytesseract.image_to_string(img)
        elif ext == '.pdf':
            import pdfplumber
            with pdfplumber.open(file_path) as pdf:
                text = " ".join(page.extract_text() or "" for page in pdf.pages)
        elif ext in ['.doc', '.docx']:
            import docx2txt
            text = docx2txt.process(file_path)
    except Exception as e:
        print(f"Error extracting text from {file_path}: {e}")
    return text

def verify_with_gemini(text: str, expected_amount: float) -> bool:
    try:
        from google import genai
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            return None # Proceed to fallback
            
        client = genai.Client(api_key=api_key)
        prompt = f"""You are an expert financial AI assistant. I am going to provide you with the text extracted from a document (like a bill, receipt, or settlement proof).
Your task is to determine if this document is a valid bill/receipt AND if it contains a total amount that matches exactly or is very close to the expected amount of {expected_amount}.

Reply with EXACTLY the word "YES" if the document appears to be a valid bill containing the expected amount.
Reply with EXACTLY the word "NO" otherwise.

Extracted Text:
{text}
"""
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        result = response.text.strip().upper()
        return "YES" in result
    except Exception as e:
        print(f"Gemini API error: {e}")
        return None

def verify_with_ollama(text: str, expected_amount: float) -> bool:
    try:
        prompt = f"""You are an expert financial AI assistant. I am going to provide you with the text extracted from a document (like a bill, receipt, or settlement proof).
Your task is to determine if this document is a valid bill/receipt AND if it contains a total amount that matches exactly or is very close to the expected amount of {expected_amount}.

Reply with EXACTLY the word "YES" if the document appears to be a valid bill containing the expected amount.
Reply with EXACTLY the word "NO" otherwise. Do not include any other text.

Extracted Text:
{text}
"""
        # Try a few common model names the user might have (e.g. gemma2, llama3, gemma)
        # First, query local models
        try:
            tags_res = requests.get("http://localhost:11434/api/tags", timeout=2)
            if tags_res.status_code == 200:
                models = [m["name"] for m in tags_res.json().get("models", [])]
                if not models:
                    return False
                
                # Pick the best available model, preferring gemma
                model_to_use = models[0]
                for m in models:
                    if "gemma" in m.lower():
                        model_to_use = m
                        break
                        
                res = requests.post("http://localhost:11434/api/generate", json={
                    "model": model_to_use,
                    "prompt": prompt,
                    "stream": False
                }, timeout=30)
                
                if res.status_code == 200:
                    result = res.json().get("response", "").strip().upper()
                    return "YES" in result
        except requests.exceptions.RequestException as re:
            pass # Ollama might not be running
            
    except Exception as e:
        pass
    
    return None

def verify_bill_with_ocr(file_path: str, expected_amount: float) -> bool:
    """
    Verifies a bill by extracting text and using an LLM (Gemini or local Ollama) 
    to intelligently determine if the expected amount exists and the context makes sense.
    If LLM verification fails or is unavailable, falls back to robust regex.
    """
    text = extract_text_from_file(file_path)
    if not text.strip():
        return False
        
    # 1. Try Gemini
    gemini_result = verify_with_gemini(text, expected_amount)
    if gemini_result is not None:
        return gemini_result
        
    # 2. Try Local Open Source LLM (Ollama)
    ollama_result = verify_with_ollama(text, expected_amount)
    if ollama_result is not None:
        return ollama_result
        
    # 3. Fallback to Regex if no AI is available
    amounts_strs = re.findall(r'\b\d{1,3}(?:,\d{3})*(?:\.\d{2})?\b', text)
    amounts = []
    for a in amounts_strs:
        try:
            amounts.append(float(a.replace(',', '')))
        except ValueError:
            pass
            
    return expected_amount in amounts or any(abs(a - expected_amount) < 0.01 for a in amounts)
