"""
Merge Scrum Meeting Documents
=============================
Converts all .docx files in this folder to PDF (using MS Word),
merges them in sorted order into one PDF, and cleans up temp PDFs.

Double-click 'Merge_Scrum_Docs.bat' to run this script.
"""

import os
import sys
import glob
import tempfile
import shutil

def get_script_dir():
    """Get the directory where this script lives."""
    return os.path.dirname(os.path.abspath(__file__))

def install_and_import(package):
    """Install a package if not already available."""
    try:
        __import__(package)
    except ImportError:
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", package, "--quiet"])

def convert_docx_to_pdf(docx_paths, output_dir):
    """Convert .docx files to PDF using Microsoft Word COM automation."""
    import win32com.client

    word = win32com.client.Dispatch("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0  # Suppress dialogs

    pdf_paths = []
    try:
        for docx_path in docx_paths:
            basename = os.path.splitext(os.path.basename(docx_path))[0]
            pdf_path = os.path.join(output_dir, basename + ".pdf")
            
            print(f"  Converting: {os.path.basename(docx_path)}")
            
            doc = word.Documents.Open(docx_path)
            doc.SaveAs(pdf_path, FileFormat=17)  # 17 = wdFormatPDF
            doc.Close(0)
            
            pdf_paths.append(pdf_path)
    finally:
        word.Quit()

    return pdf_paths

def merge_pdfs(pdf_paths, output_path):
    """Merge multiple PDFs into one."""
    from PyPDF2 import PdfMerger

    merger = PdfMerger()
    for pdf in pdf_paths:
        print(f"  Adding: {os.path.basename(pdf)}")
        merger.append(pdf)
    
    merger.write(output_path)
    merger.close()

def main():
    script_dir = get_script_dir()
    
    print("=" * 55)
    print("   SCRUM MEETING DOCS → MERGED PDF")
    print("=" * 55)
    
    # Ensure dependencies are installed
    print("\n[1/4] Checking dependencies...")
    install_and_import("PyPDF2")
    install_and_import("pywin32")
    
    # Find all .docx files (exclude temp files starting with ~$)
    print("\n[2/4] Finding .docx files...")
    docx_files = sorted(glob.glob(os.path.join(script_dir, "VKR_ScrumMeeting_*.docx")))
    docx_files = [f for f in docx_files if not os.path.basename(f).startswith("~$")]
    
    if not docx_files:
        print("  No .docx files found! Nothing to do.")
        input("\nPress Enter to exit...")
        return
    
    print(f"  Found {len(docx_files)} document(s):")
    for f in docx_files:
        print(f"    • {os.path.basename(f)}")
    
    # Convert to PDF in a temp directory
    print(f"\n[3/4] Converting {len(docx_files)} docs to PDF (this may take a minute)...")
    temp_dir = tempfile.mkdtemp(prefix="scrum_merge_")
    
    try:
        pdf_paths = convert_docx_to_pdf(docx_files, temp_dir)
        
        # Sort PDFs by name to maintain order
        pdf_paths.sort(key=lambda p: os.path.basename(p))
        
        # Merge all PDFs
        output_file = os.path.join(script_dir, "VKR_ScrumMeetings_All_Merged.pdf")
        print(f"\n[4/4] Merging {len(pdf_paths)} PDFs...")
        merge_pdfs(pdf_paths, output_file)
        
        print("\n" + "=" * 55)
        print(f"  ✅ SUCCESS! Merged {len(pdf_paths)} documents")
        print(f"  📄 Output: {os.path.basename(output_file)}")
        print("=" * 55)
    
    finally:
        # Clean up temp PDFs
        shutil.rmtree(temp_dir, ignore_errors=True)
        print("\n  🧹 Temp files cleaned up.")
    
    input("\nPress Enter to exit...")

if __name__ == "__main__":
    main()
