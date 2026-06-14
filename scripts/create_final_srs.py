from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

def create_srs():
    doc = Document()
    
    # Set default style
    style = doc.styles['Normal']
    font = style.font
    font.name = 'Times New Roman'
    font.size = Pt(12)

    # Helper to add headings
    def add_styled_heading(text, level, size=16, bold=True, center=False):
        p = doc.add_heading('', level)
        run = p.add_run(text)
        run.font.name = 'Times New Roman'
        run.font.size = Pt(size)
        run.bold = bold
        if center:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        return p

    def add_styled_para(text, size=12, bold=False, center=False):
        p = doc.add_paragraph()
        run = p.add_run(text)
        run.font.name = 'Times New Roman'
        run.font.size = Pt(size)
        run.bold = bold
        if center:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        return p

    # --- COVER PAGE ---
    doc.add_paragraph('\n\n\n')
    add_styled_para('SRS Document', size=24, bold=True, center=True)
    add_styled_para('Project: AgriCapital Connect', size=18, bold=True, center=True)
    add_styled_para('Updated March 23, 2026', size=12, center=True)
    doc.add_paragraph('\n\n')
    
    add_styled_para('Team Members:', size=14, bold=True, center=True)
    add_styled_para('Valluri Keerthi Ram – BL.EN.U4CSE23061', center=True)
    add_styled_para('Gokavarapu Abhay – BL.EN.U4CSE23010', center=True)
    add_styled_para('K Ajay Nageswara Rao – BL.EN.U4CSE23021', center=True)
    add_styled_para('Venkata Sai Vivekanand Tammana – BL.EN.U4CSE23060', center=True)
    
    doc.add_page_break()

    # --- TABLE OF CONTENTS ---
    add_styled_heading('Table of Contents', 1, size=18, center=True)
    doc.add_paragraph('[TOC Placeholder]')
    doc.add_page_break()

    # --- INTRODUCTION ---
    add_styled_heading('1. Introduction', 1, size=16)
    add_styled_para('AgriCapital Connect is a comprehensive digital ecosystem designed to modernize agricultural land leasing and investment by bridging the gap between rural landowners, local farmers, and urban investors through a transparent, geospatial marketplace. The platform replaces fragmented, informal oral agreements with a verified infrastructure that utilizes GeoJSON-based land plotting, automated acreage allocation, and synchronous legal contract generation. By integrating end-to-end financial tracking for farming expenses and harvest yields, AgriCapital Connect establishes a reliable "trust layer" that empowers small-scale farmers with resource access while providing urban capital a data-driven gateway into the rural agricultural economy to maximize land utility.')

    add_styled_heading('1.1 Topic Decision', 2, size=14)
    add_styled_para('At the outset of the project, the team aimed to develop a Generic Agricultural Information Portal with a clear vision of providing farmers with basic crop prices and weather updates. However, after consulting with the mentor, the team encountered challenges in positioning it as a viable product. Given that the market is already saturated with well-integrated government and private agricultural applications, the likelihood of adoption for a new information-only system was minimal, raising concerns about its long-term marketability and real-world impact.')
    add_styled_para('During the discussions on identifying a more impactful project, the team drew deeply from their diverse personal backgrounds to uncover a critical gap in the agricultural sector. Keerthi Ram, coming from a family of farmers and landowners, pointed out the constant hesitation landholders feel when leasing their property due to a lack of formal documentation and the fear of land encroachment. Ajay, being the son of a lessee who actively takes land for cultivation, emphasized the immense struggle farmers face in discovering available land and the vulnerability of relying on unverified oral agreements. Vivek, whose father is a professional financial advisor, highlighted that urban investors are eager to enter the agricultural real estate market but are completely deterred by the absence of transparent ROI tracking and verifiable expense auditing. Abhay, with a family background in retail and shop management, stressed the need for a system that accurately logs and verifies the fluctuating costs of agricultural inputs like seeds and fertilizers.')
    add_styled_para('Through this collaborative brainstorming, the team realized that the industry did not need more information; it needed a "trust layer." This led to the proposal and development of AgriCapital Connect—a platform that digitizes land assets through GeoJSON mapping and automates the entire lease lifecycle through a verified geospatial marketplace. By combining these unique perspectives, the team identified a clear market need for a transparent digital infrastructure and pivoted the project toward building a comprehensive system for agricultural leasing and investment.')

    add_styled_heading('1.2 Goals & Purpose', 2, size=14)
    add_styled_para('The primary purpose of AgriCapital Connect is to establish a comprehensive "trust layer" for the agricultural real estate sector. By bridging the gap between rural landowners and local farmers, the system aims to formalize the lease lifecycle through technology, replacing unreliable oral agreements with verified geospatial data and automated legal documentation.')
    add_styled_para('Project Goals:', bold=True)
    goals = [
        "Asset Digitization & Security: To enable precise digitization of land parcels using GeoJSON-based polygon mapping.",
        "Efficient Discovery & Accessibility: To provide a proximity-based marketplace for farmers and lessees.",
        "Automated Legal Formalization: To automatically generate professional, legally sound PDF lease contracts.",
        "Financial Transparency & ROI Tracking: To implement a robust system for logging farming expenses and harvest yields.",
        "Verification & Risk Mitigation: To build a secure verification pipeline using OCR technology.",
        "Sustainability & Land Utility: To ensure maximum utility of arable land and contribute to global food security."
    ]
    for goal in goals:
        p = doc.add_paragraph(style='List Bullet')
        run = p.add_run(goal)
        run.font.name = 'Times New Roman'
        run.font.size = Pt(11)

    # --- ROLES AND RESPONSIBILITIES ---
    add_styled_heading('2. Roles and Responsibilities', 1, size=16)
    
    add_styled_heading('2.1 Internal Project Roles', 2, size=14)
    roles = {
        "Product Owner": "Defines the vision, prioritizes the backlog (MVP), and ensures the product meets the business 'trust layer' needs.",
        "Scrum Master": "Facilitates daily scrums, removes blockers, and ensures the team adheres to agile practices.",
        "Developers": "Technical implementation of frontend, backend, database, and geospatial services."
    }
    for role, desc in roles.items():
        p = add_styled_para(f'{role}: ', size=12, bold=True)
        p.add_run(desc)

    add_styled_heading('2.2 Individual Technical Responsibilities', 2, size=14)
    resp = [
        ("Valluri Keerthi Ram", "Product Visionary & Backend Lead. Developed the land management backend and structured lease agreement engine."),
        ("Ajay Nageswara Rao", "UX & Workflow Specialist. Designed the 'Apply' workflow and document upload functionality."),
        ("Vivekanand Tammana", "Financial & Geospatial Engineer. Implemented distance-based sorting and Leaflet map integration."),
        ("Abhay Gokavarapu", "Marketplace & Database Architect. Designed the initial relational model and marketplace APIs.")
    ]
    for name, detail in resp:
        p = add_styled_para(f'{name}: ', size=12, bold=True)
        p.add_run(detail)

    add_styled_heading('2.3 External End-Users', 2, size=14)
    users = {
        "Landowner (Asset Provider)": "Digitizes land assets, manages listings, and verifies settlement reports.",
        "Farmer / Lessee (Operator)": "Discovers resources, logs expenses/yields, and manages active leases.",
        "Investor (Capital Provider)": "Participates in fractional ownership and monitors ROI stats."
    }
    for user, desc in users.items():
        p = add_styled_para(f'{user}: ', size=12, bold=True)
        p.add_run(desc)

    # --- USER STORIES & REQUIREMENTS ---
    add_styled_heading('3. User Stories & Requirements', 1, size=16)
    stories = [
        ("User Identity & Access", "As a User, I want to register and login with my phone number so I can access a dashboard tailored to my role.", "Registration with OTP, RBAC middleware.", "User cannot login without 6-digit OTP verification."),
        ("Land Asset Digitization", "As a Landowner, I want to add land details and upload a PDF deed so I can list my property.", "GeoJSON boundary plotting, PDF upload support.", "Land record created and linked to User ID."),
        ("Proximity Marketplace", "As a Farmer, I want to browse land listings sorted by distance so I can find local opportunities.", "Haversine formula sorting, Leaflet map view.", "Distance sorting is accurate within 0.5km."),
        ("Lease Application", "As a Farmer, I want to submit a formal application so the owner can review my interest.", "Accept/Reject dashboard, status tracking.", "Land status transitions to 'Partially Assigned' upon acceptance."),
        ("Agreement Engine", "As a Landowner/Lessee, we want the system to generate a PDF agreement so we have a formal record.", "ReportLab PDF generation, secure storage.", "PDF reflects exact agreed terms and party details."),
        ("Financial Tracking", "As a Farmer, I want to log costs and view ROI stats so I can provide transparent reporting.", "Expense logging with bill uploads, ROI dashboard.", "Total expenses sum updates correctly when a new bill is added.")
    ]
    for title, story, func, ac in stories:
        add_styled_para(f'--- {title} ---', bold=True)
        add_styled_para(f'User Story: {story}')
        add_styled_para(f'Functional Requirements: {func}')
        add_styled_para(f'Acceptance Criteria: {ac}')
        doc.add_paragraph()

    # --- SPRINTS ---
    add_styled_heading('4. Sprints', 1, size=16)

    # Sprint 1
    add_styled_heading('4.1 Sprint 1: Foundation & Identity', 2, size=14)
    add_styled_para('Goal: Establish core technical infrastructure and role-based identity system.')
    add_styled_para('Challenges: Market viability pivot; Architectural complexity/Folder chaos.')
    add_styled_para('Solutions: Drew from personal backgrounds for pivot; Refactored into functional modules.')

    # Sprint 2
    add_styled_heading('4.2 Sprint 2: Land Management', 2, size=14)
    add_styled_para('Goal: Enable landowners to digitize assets and manage listings.')
    add_styled_para('Challenges: Fraud risk; Form abandonment/Friction.')
    add_styled_para('Solutions: Mandatory PDF deed upload; Multi-step wizard UI.')

    # Sprint 3
    add_styled_heading('4.3 Sprint 3: Marketplace Discovery', 2, size=14)
    add_styled_para('Goal: Build public marketplace with proximity-aware sorting.')
    add_styled_para('Challenges: Visual confusion between lease/sale; Performance lag.')
    add_styled_para('Solutions: High-contrast color-coded badges; Paginated API requests.')

    # Sprint 4
    add_styled_heading('4.4 Sprint 4: Application Workflows & Maps', 2, size=14)
    add_styled_para('Goal: Implement formal application workflows and Leaflet map integration.')
    add_styled_para('Challenges: Concurrency/Double-leasing; Legal standard complexity.')
    add_styled_para('Solutions: Lease Allocation Matrix logic; Core term-sheet PDF automation.')

    # --- CHALLENGES & SOLUTIONS CONSOLIDATED ---
    add_styled_heading('5. Consolidated Challenges & Solutions', 1, size=16)
    add_styled_para('Trust Gap & Pivot: Pivoted from a generic portal to a trust-layer infrastructure using team backgrounds.')
    add_styled_para('Verification & Security: Implemented mandatory PDF deed uploads and RBAC with "Principle of Least Privilege".')
    add_styled_para('Concurrency & Integrity: Built a Lease Allocation Matrix to prevent over-assigning acreage.')
    add_styled_para('Geospatial Performance: Optimized with Haversine formula centroids and paginated API requests.')
    add_styled_para('UI Friction: Solved through multi-step forms and color-coded badging for lease/sale differentiation.')
    add_styled_para('Legal Automation: Developed a dynamic Agreement Engine using ReportLab for non-editable contracts.')

    doc.save('AgriCapital_Connect_Final_SRS.docx')

if __name__ == '__main__':
    create_srs()
