import os
from docx import Document
from pptx import Presentation

srs_path = r"C:\Users\keert\OneDrive - Amrita vishwa vidyapeetham\Sem 6 Proj\Software Engineering\SRS\final\SRS Final.docx"
ppt_path = r"C:\Users\keert\OneDrive - Amrita vishwa vidyapeetham\Sem 6 Proj\Software Engineering\ppts\AgriCapital Connect v1.pptx"
dump_path = r"C:\Users\keert\OneDrive - Amrita vishwa vidyapeetham\Sem 6 Proj\Software Engineering\AgriCapital_Connect_Master_System_Dump_Final.txt"

output_path = r"C:\Users\keert\OneDrive - Amrita vishwa vidyapeetham\Sem 6 Proj\Software Engineering\extracted_analysis.txt"

def extract_text():
    extracted = []
    
    # Extract from Dump
    extracted.append("="*80)
    extracted.append("SOURCE: SYSTEM DUMP")
    extracted.append("="*80)
    try:
        with open(dump_path, 'r', encoding='utf-8', errors='replace') as f:
            extracted.append(f.read())
    except Exception as e:
        extracted.append(f"Error reading dump: {e}")

    # Extract from SRS
    extracted.append("\n\n" + "="*80)
    extracted.append("SOURCE: SRS Final.docx")
    extracted.append("="*80)
    try:
        doc = Document(srs_path)
        for para in doc.paragraphs:
            if para.text.strip():
                extracted.append(para.text.strip())
        for table in doc.tables:
            for row in table.rows:
                row_data = [cell.text.strip().replace('\n', ' ') for cell in row.cells if cell.text.strip()]
                if row_data:
                    extracted.append(" | ".join(row_data))
    except Exception as e:
        extracted.append(f"Error reading SRS: {e}")

    # Extract from PPT
    extracted.append("\n\n" + "="*80)
    extracted.append("SOURCE: AgriCapital Connect v1.pptx")
    extracted.append("="*80)
    try:
        prs = Presentation(ppt_path)
        for i, slide in enumerate(prs.slides):
            extracted.append(f"\n--- Slide {i+1} ---")
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    extracted.append(shape.text.strip())
    except Exception as e:
        extracted.append(f"Error reading PPT: {e}")

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write("\n".join(extracted))

if __name__ == "__main__":
    extract_text()
