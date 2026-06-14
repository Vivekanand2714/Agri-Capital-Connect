# AgriCapital Connect Architecture

This document provides a professional current-state architecture view for the codebase in `agriCapital_Connect`, aligned with the provided SRS and the implemented repository structure.

## 0. Deliverable Files

- `docs/architecture/agricapital-container.mmd`: Editable Mermaid source for the main container architecture diagram.
- `docs/architecture/agricapital-container.drawio`: Native diagrams.net / draw.io editable source for the main architecture diagram.
- `docs/architecture/agricapital-container.svg`: Vector export of the main architecture diagram.
- `docs/architecture/agricapital-container.png`: Presentation-ready raster export of the main architecture diagram.
- `docs/architecture/agricapital-architecture.md`: This supporting architecture note with diagrams and explanation.

## 1. Container Architecture Diagram

```mermaid
%%{init: {
  'theme': 'base',
  'themeVariables': {
    'fontFamily': 'Segoe UI, Arial, sans-serif',
    'primaryColor': '#EAF4EA',
    'primaryTextColor': '#163020',
    'primaryBorderColor': '#2D6A4F',
    'lineColor': '#355070',
    'secondaryColor': '#F7FBFF',
    'tertiaryColor': '#FFF8E8',
    'clusterBkg': '#FFFFFF',
    'clusterBorder': '#B9C8D6'
  }
}}%%
flowchart TB
    classDef person fill:#FFF4D6,stroke:#C48A00,color:#4A3300,stroke-width:1.4px;
    classDef frontend fill:#EAF4EA,stroke:#2D6A4F,color:#163020,stroke-width:1.5px;
    classDef backend fill:#EAF1FB,stroke:#355070,color:#12263A,stroke-width:1.5px;
    classDef data fill:#FFF7F2,stroke:#BC6C25,color:#5C3B00,stroke-width:1.5px;
    classDef external fill:#F6F7FB,stroke:#6C757D,color:#2B2D42,stroke-width:1.2px,stroke-dasharray: 5 3;
    classDef note fill:#F7FBFF,stroke:#8AA1B4,color:#334E68,stroke-width:1px;

    U["Landowner / Farmer / Investor<br/>Web Browser"]:::person

    subgraph CLIENT["Presentation Layer"]
        direction TB
        FE["Next.js 16 + React 19 Frontend<br/>App Router, Tailwind CSS, Axios"]:::frontend
        FE_AUTH["Auth + Profile Pages<br/>Register, OTP verify, login,<br/>forgot password, profile"]:::frontend
        FE_LANDOWNER["Landowner Workspace<br/>My Lands, Post Lease, Applications,<br/>Current Leases, Agreement Download"]:::frontend
        FE_FARMER["Farmer Workspace<br/>Lease Feed, Search, Distance Sort,<br/>Apply for Lease, Leaseholds"]:::frontend
        FE_MAP["Map UI Components<br/>Leaflet + react-leaflet"]:::frontend
        FE_SESSION["Browser Session Store<br/>localStorage-based auth user state"]:::note
    end

    subgraph PLATFORM["Application Layer"]
        direction TB
        API["FastAPI Monolith<br/>Routing, CORS, schema bootstrap"]:::backend
        AUTH["Auth Router<br/>OTP registration, login,<br/>forgot-password, profile update"]:::backend
        LANDS["Lands Router<br/>Land CRUD, GeoJSON polygon validation,<br/>password confirmation, document upload"]:::backend
        LEASES["Lease Posts Router<br/>Lease feed, distance sorting,<br/>acceptance workflow, PDF agreement"]:::backend
        APPLICATIONS["Lease Applications Router<br/>Farmer lease applications"]:::backend
        SERVICES["Supporting Services<br/>ReportLab PDF generation<br/>OCR helper service placeholder"]:::backend
        ORM["SQLAlchemy ORM + Session Layer<br/>User, Land, LeasePost, LeaseApplication"]:::backend
        FILES["Local File Storage<br/>backend/uploads/land_documents"]:::data
    end

    DB[("PostgreSQL Database<br/>users<br/>lands<br/>lease_posts<br/>lease_applications")]:::data

    subgraph EXTERNAL["External Services"]
        direction TB
        NOM["Nominatim Search API<br/>Location lookup for land creation"]:::external
        OSM["OpenStreetMap Tile Service<br/>Basemap rendering"]:::external
        GEO["Browser Geolocation API<br/>Used for distance-based lease sorting"]:::external
        OCR["Tesseract OCR Runtime<br/>Available in service layer, not yet wired end-to-end"]:::external
    end

    U --> FE
    FE --> FE_AUTH
    FE --> FE_LANDOWNER
    FE --> FE_FARMER
    FE --> FE_MAP
    FE --> FE_SESSION

    FE_AUTH -->|"REST/JSON"| AUTH
    FE_LANDOWNER -->|"REST/JSON + multipart/form-data"| LANDS
    FE_LANDOWNER -->|"REST/JSON + file download"| LEASES
    FE_FARMER -->|"REST/JSON"| LEASES
    FE_FARMER -->|"REST/JSON"| APPLICATIONS

    FE_LANDOWNER -->|"Location search"| NOM
    FE_MAP -->|"Map tiles"| OSM
    FE_FARMER -->|"Get current coordinates"| GEO

    API --> AUTH
    API --> LANDS
    API --> LEASES
    API --> APPLICATIONS

    AUTH --> ORM
    LANDS --> ORM
    LEASES --> ORM
    APPLICATIONS --> ORM
    ORM --> DB

    LANDS --> FILES
    LEASES --> SERVICES
    SERVICES -. optional future verification .-> OCR
```

## 2. Core Business Flow

```mermaid
sequenceDiagram
    actor Landowner
    actor Farmer
    participant FE as Next.js Frontend
    participant API as FastAPI Backend
    participant FS as Local File Storage
    participant DB as PostgreSQL
    participant PDF as Agreement Generator

    Landowner->>FE: Add land with polygon and verification document
    FE->>API: POST /lands (multipart form)
    API->>FS: Store land document
    API->>DB: Save land record + GeoJSON polygon
    API-->>FE: Land created

    Landowner->>FE: Create lease post for owned land
    FE->>API: POST /lease-posts
    API->>DB: Save lease post
    API-->>FE: Lease post created

    Farmer->>FE: Search lease feed / request distance sort
    FE->>API: GET /lease-posts/feed
    API->>DB: Fetch open and partially assigned posts
    API-->>FE: Lease feed with land details and computed distance

    Farmer->>FE: Submit lease application
    FE->>API: POST /lease-applications
    API->>DB: Save application
    API-->>FE: Application submitted

    Landowner->>FE: Review applications and assign acreage
    FE->>API: POST /lease-posts/{postId}/applications/{applicationId}/accept
    API->>DB: Update accepted application and remaining acreage
    API-->>FE: Application accepted

    Landowner->>FE: Download legal lease agreement
    FE->>API: GET /lease-posts/user/{userId}/current-leases/{applicationId}/agreement
    API->>PDF: Generate PDF from accepted lease data
    PDF-->>API: Agreement document
    API-->>FE: PDF download
```

## 3. Architecture Summary

- Frontend: A client-heavy Next.js App Router application handles dashboards, forms, map interaction, and routing for landowners, farmers, and investors.
- Session model: Authentication state is currently stored in browser `localStorage`, and the frontend uses that state to route users by role.
- Backend: A FastAPI monolith exposes functional routers for authentication, lands, lease posts, and lease applications.
- Data layer: SQLAlchemy persists the core business entities in PostgreSQL: `users`, `lands`, `lease_posts`, and `lease_applications`.
- Spatial flow: Land geometry is stored as GeoJSON polygons in the database; the frontend renders those polygons through Leaflet and uses browser geolocation for distance-based sorting.
- Document flow: Land verification files are stored on the local filesystem, and accepted lease records can be transformed into PDF agreements through ReportLab.
- OCR status: An OCR helper exists in the service layer, but it is not yet integrated into the land verification or bill verification API workflow.

## 4. Code-to-Diagram Mapping

- FastAPI bootstrap and router composition: `backend/main.py`
- Database connection and ORM base: `backend/database/connection.py`, `backend/database/base.py`
- Domain models: `backend/models/user.py`, `backend/models/land.py`, `backend/models/lease_post.py`, `backend/models/lease_application.py`
- Authentication and OTP flow: `backend/api/auth.py`
- Land management and upload pipeline: `backend/api/lands.py`
- Lease feed, agreement generation, and acceptance workflow: `backend/api/lease_posts.py`
- Farmer lease application workflow: `backend/api/lease_applications.py`
- OCR helper: `backend/services/ocr_service.py`
- Frontend API base/session state: `frontend/lib/auth.ts`, `frontend/lib/session.ts`
- Farmer dashboard and lease feed UX: `frontend/app/dashboard/farmer/page.tsx`
- Landowner land management UX: `frontend/app/dashboard/landowner/my-lands/page.tsx`
- Landowner lease operations UX: `frontend/app/dashboard/landowner/leases/page.tsx`, `frontend/app/dashboard/landowner/leases/post/page.tsx`, `frontend/app/dashboard/landowner/leases/applications/[postId]/page.tsx`
- Map components: `frontend/components/MapComponent.tsx`, `frontend/components/lease/LeaseFeedMap.tsx`, `frontend/components/lands/LandPolygonMap.tsx`

## 5. Current-State Gaps Against the SRS

- Investor purchase workflow and sale marketplace are described in the SRS, but the current repository does not yet expose sale or purchase APIs.
- Expense management, yield reporting, ROI dashboards, and settlement workflows appear in the SRS but are not yet implemented in this codebase.
- OCR verification is present only as a helper service and is not yet part of the end-to-end backend workflow.
- Storage is local filesystem storage, not cloud object storage.
- Authentication is role-aware, but it is not yet token-based or gateway-enforced; role handling is driven mainly by frontend session state plus backend route checks.

## 6. Recommended Caption for Reports or Viva

Use this caption if you want to place the diagram in your report:

> AgriCapital Connect follows a web-based multi-tier architecture with a Next.js frontend, a FastAPI backend, a PostgreSQL persistence layer, GeoJSON-driven map visualization, and local document storage for land verification and lease agreement generation.
