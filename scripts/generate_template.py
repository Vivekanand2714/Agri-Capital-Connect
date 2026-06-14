from docx import Document

def generate_template():
    doc = Document()
    
    # Title Section
    doc.add_heading('SOFTWARE REQUIREMENTS SPECIFICATION', 0)
    doc.add_heading('Project: AgriCapital Connect', 1)
    doc.add_paragraph('Team Members: Valluri Keerthi Ram, Abhay Gokavarapu, Ajay Nageswara Rao, Venkata Sai Vivekanand Tammana')
    doc.add_paragraph('Submission Date: March 2026')
    
    doc.add_page_break()
    
    # Table of Contents Placeholder
    doc.add_heading('Table of Contents', 1)
    doc.add_paragraph('[Insert Table of Contents Here]')
    
    doc.add_page_break()

    # Chapter 1
    doc.add_heading('Chapter 1: Product Planning (Team)', 1)
    doc.add_heading('1.1 Product Initial Wish List', 2)
    doc.add_heading('1.2 Sprint List', 2)
    doc.add_heading('1.3 Tasks per Sprint', 2)

    # Chapter 2
    doc.add_heading('Chapter 2: Daily Scrum (Individual Updates)', 1)
    for i in range(1, 7):
        doc.add_heading(f'2.{i} Sprint {i} - Daily Update', 2)

    # Chapter 3
    doc.add_heading('Chapter 3: Design & Workflow (Team)', 1)
    doc.add_heading('3.1 Level-1 Diagram', 2)
    doc.add_heading('3.2 Level-2: UML Diagrams', 2)
    doc.add_heading('3.2.1 Sequence Diagram', 3)
    doc.add_heading('3.2.2 Interaction Diagram', 3)
    doc.add_heading('3.2.3 Activity Diagram', 3)
    doc.add_heading('3.2.4 Class Diagram', 3)
    doc.add_heading('3.3 Level-3: Wireframes', 2)

    # Chapter 4
    doc.add_heading('Chapter 4: System Architecture & Requirements', 1)
    doc.add_heading('4.1 System Architecture', 2)
    doc.add_heading('4.2 System Requirements', 2)

    save_path = r'SRS\AgriCapital_Connect_SRS_Template.docx'
    doc.save(save_path)
    print(f"Template generated at: {save_path}")

if __name__ == "__main__":
    generate_template()
