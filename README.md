# ERP Identity Card Generator

A CopilotKit + LangGraph + Groq prototype: chat with an assistant to generate
an ERP employee identity card. The assistant collects employee details via a
human-in-the-loop form, lets you confirm or edit them, then renders a
flippable two-sided ID card with a QR code on the back.

## Prerequisites

- Node.js 18+
- Python 3.11+
- A `GROQ_API_KEY` in the `.env` file at the repo root (already present)

## Running locally

Terminal 1 — backend:
```bash
cd backend
../.venv-backend/Scripts/uvicorn main:app --reload --port 8123
```

Terminal 2 — frontend:
```bash
cd frontend
npm run dev
```

Open http://localhost:3000 and type: "generate an ID card for a new employee".

## Project layout

- `backend/` — FastAPI + LangGraph agent (Groq via `langchain-groq`), exposed
  over the AG-UI protocol.
- `frontend/` — Next.js app. `src/app/api/copilotkit/route.ts` bridges the
  CopilotKit provider to the backend. `src/components/` holds the
  human-in-the-loop form/summary flow and the generated ID card.
