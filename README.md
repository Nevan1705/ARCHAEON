# ARCHAEON (Autonomous Software Archaeology, Research, and Debugging Agent)

ARCHAEON is a multi-agent software intelligence system designed to ingest, comprehend, and analyze unfamiliar software repositories, building a robust map of their architecture to assist with research, debugging, and verification tasks.

This project is built as a highly autonomous diagnostic platform, steering clear of standard chatbot designs and emphasizing visual control centers, structural insight grids, and real-time Server-Sent Events debugging logs.

---

## The Autonomous Debugging Lifecycle (Architecture Flow)

ARCHAEON executes diagnostics in a strictly controlled, deterministic-first order:

```mermaid
graph TD
    A["Repository Folder"] --> B["Deterministic Scanning & AST Parsing"]
    B --> C["Structured JSON Data Schema"]
    C --> D["Groq LLM Interpretation"]
    D --> E["Architecture & Dependency Memory"]
    E --> F["Incident Submitted (Logs / Stack Trace)"]
    F --> G["Incident Agent Tracing"]
    G --> H["Knowledge Gap Detector"]
    H --> I["Research Planner (Core Decision Flow)"]
    I --> J["Webcmd CLI Documentation Fetch"]
    J --> K["External Evidence Captured"]
    K --> L["Hypothesis Agent (Multiple Root Causes)"]
    L --> M["Root Cause Agent (Verdict state classification)"]
    M --> N["Fix Planning Agent (DRAFT patch preview)"]
    N --> O["Human Approval Required (REST approval)"]
    O --> P["Test Agent (pytest sandboxed validation)"]
    P --> Q["Memory / Resolution Cache Update"]
```

---

## Core Features (Phases 1 - 4)

1. **System Command Center Dashboard**:
   - Upgraded real-time checklist tracking scanner, analyzer, mapper, intent, gap detector, planner, webcmd, incident, hypothesis, root cause, and test agents.
   - Live bridge connection checks and local health tracking.

2. **Deterministic Scanning & Ingestion**:
   - Secure directory traversal locks with automated exclusions (`node_modules`, `.git`, `.venv`, `.next`, etc.).
   - Static AST code parsing for Python (import structures, classes, functions, entry scores) and Javascript (regex-based ES6/CommonJS tracking).

3. **Persistent Memory Layer**:
   - PostgreSQL / SQLite SQLAlchemy modeling for repositories, logical components, caller/callee relations, package dependencies, evidence, and workflows.

4. **External Knowledge Retrieval (Webcmd CLI)**:
   - Dynamic resolution of global `webcmd.cmd` installation on Windows.
   - Safe subprocess execution lists preventing shell injection arguments.
   - Webcmd adapters (`hackernews`, `web fetch`) execution caching.

5. **Autonomous Debugging Lifecycle**:
   - **Hypothesis Agent**: Generates evidence-based possibilities with confidence metrics.
   - **Root Cause Agent**: Classifies states (`VERIFIED`, `HIGH_CONFIDENCE`, `INSUFFICIENT_EVIDENCE`, `REJECTED`) and performs up to 2 documentation retrieval loops.
   - **Fix Planner**: Drafts non-destructive patches, expected outputs, and risks.
   - **Human Approval**: Implements REST `/approve-fix` and `/reject-fix` barriers.
   - **Test Agent**: Sandboxed pytest runner executing target verification suites.

6. **Real-time Server-Sent Events (SSE)**:
   - Streams live logging events (`/workflows/{id}/stream`) of agent states directly to the frontend timeline.

---

## Directory Layout

```
archaeon/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI entry point, routers, SSE, approvals
│   │   ├── core/
│   │   │   ├── config.py          # Pydantic Settings env loader
│   │   │   └── database.py        # SQLAlchemy configuration
│   │   ├── models/
│   │   │   └── db_models.py       # SQLAlchemy schemas for all tables
│   │   ├── services/
│   │   │   ├── repository_service.py # Scanner and AST parse services
│   │   │   ├── llm_service.py     # Groq LLM client wrapper
│   │   │   ├── webcmd_service.py  # Safe webcmd CLI subprocess executor
│   │   │   ├── evidence_service.py # Structured evidence logic
│   │   │   ├── memory_service.py  # React Flow graph adapter
│   │   │   └── workflow_stream_service.py # Real-time SSE streaming service
│   │   ├── agents/
│   │   │   ├── repository_explorer.py # Classifier agent
│   │   │   ├── dependency_analyzer.py # Deterministic package scanning
│   │   │   ├── architecture_mapper.py # High-level architecture grapher
│   │   │   ├── code_intent.py     # Component intent profiles
│   │   │   ├── knowledge_gap.py   # Gap questions detector
│   │   │   ├── research_planner.py # Decision flow planner
│   │   │   ├── incident_agent.py   # Telemetry incident investigator
│   │   │   ├── hypothesis_agent.py # Possibilities compiler
│   │   │   ├── root_cause_agent.py # Evaluation verdict compiler
│   │   │   ├── fix_planner.py     # Non-destructive patch designer
│   │   │   └── test_agent.py      # Verification test runner
│   ├── tests/
│   │   ├── test_repository.py     # Phase 1 tests
│   │   ├── test_phase2.py         # Phase 2 tests
│   │   ├── test_phase3.py         # Phase 3 tests
│   │   └── test_phase4.py         # Phase 4 tests
│   ├── requirements.txt           # Python packages
│   └── Dockerfile                 # Backend python container
│
├── frontend/
│   ├── app/
│   │   ├── layout.tsx             # Theme layout, font loaders, sidebars
│   │   ├── page.tsx               # Command Center dashboard
│   │   ├── architecture/          # React Flow components page
│   │   ├── knowledge/             # Structured persistent knowledge lists
│   │   ├── research/              # Planner decision gap logs
│   │   ├── debug-lab/             # Webcmd terminal console
│   │   ├── incidents/             # Interactive debugging board
│   │   └── repository/            # Scanner submission page
│   ├── components/
│   │   └── sidebar.tsx            # Left navigation panel
│   ├── lib/
│   │   └── api.ts                 # Backend api client interface
│   ├── package.json               # Next.js config
│   └── Dockerfile                 # Nextjs frontend container
│
├── docker-compose.yml             # Orchestrates full stack local containers
└── README.md                      # Documentation
```

---

## Setup & Configuration

### Environment Variables

Create a `.env` file in the `backend/` directory:

```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=llama3-70b-8192
DATABASE_URL=sqlite:///./archaeon.db
PORT=8000
HOST=127.0.0.1
```

---

## Running Locally

### 1. Run Backend Core
```bash
cd backend
# Create virtual environment and install packages
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Start backend
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Run test suites:
```bash
python -m pytest backend/tests
```

### 2. Run Frontend UI
```bash
cd frontend
npm install
npm run dev
```
The Command Center UI will be accessible at [http://localhost:3000](http://localhost:3000).

---

## Running in Docker Containers

Orchestrate the full production-ready environment (FastAPI backend, Next.js frontend, PostgreSQL with pgvector, and Redis) using Docker Compose:

```bash
# Build and boot container services
docker-compose up --build -d

# Verify containers health check statuses
docker-compose ps

# Monitor logs
docker-compose logs -f
```

---

## Example Troubleshooting Workflow

1. In the **Repository** page, ingest the path: `C:\Users\nevan\OneDrive\Desktop\WebCMD` and trigger **Analyze**.
2. Go to the **Incident Center** page and submit a simulated crash log:
   - **Title**: Stripe webhook signature verification fail
   - **Description**: webhook route returns 500
   - **Logs**: `stripe.error.SignatureVerificationError: Invalid signature`
3. Click **Investigate**. ARCHAEON will:
   - Map logs to affected components and retrieve dependencies.
   - Detect a knowledge gap and plan research.
   - Call `webcmd web fetch` to retrieve Stripe documentation.
   - Generate root cause hypotheses and mark `H1` as `VERIFIED`.
   - Draft a fix plan (shows affected files, risks, tests, diff preview).
4. Review the patch and click **Approve Fix**.
5. The **Test Agent** is triggered in the background. It executes verification tests, captures outputs, confirms resolution, and stores findings.
