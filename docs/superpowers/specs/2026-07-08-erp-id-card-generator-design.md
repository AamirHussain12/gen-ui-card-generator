# ERP Identity Card Generator — Design Spec

Date: 2026-07-08

## Purpose

A standalone prototype (separate from the `erpforce-ai-hub-v2` backend) demonstrating a
CopilotKit-driven chat experience that collects employee details through a
human-in-the-loop (HITL) form, lets the user confirm/edit the data, and then
generates a flippable two-sided ERP identity card as generative UI.

## Architecture

**Frontend:** Next.js 14 (App Router, TypeScript) + Tailwind CSS + CopilotKit
(`@copilotkit/react-core`, `@copilotkit/react-ui`) + `qrcode.react`.

**Backend:** FastAPI + CopilotKit Python SDK (`copilotkit`) exposing a
`/copilotkit` endpoint that wraps a LangGraph ReAct agent
(`langgraph.prebuilt.create_react_agent`) bound to `ChatGroq`
(`langchain-groq`), reading `GROQ_API_KEY` from `.env`. FastAPI fails fast at
startup if `GROQ_API_KEY` is missing.

**Bridge:** The Next.js app has an internal `/api/copilotkit` route running
`CopilotRuntime` with a `remoteEndpoint` pointing at the FastAPI server's
`/copilotkit`. This is CopilotKit's standard self-hosted LangGraph pattern —
frontend-registered actions (`collectEmployeeDetails`, `idCard`) are
automatically exposed to the agent's tool list; no manual schema duplication
on the backend.

## Components & Data Flow

1. User types something like *"generate an ID card for a new employee"* in
   `CopilotChat`.
2. The Groq-backed agent recognizes intent and calls the
   `collectEmployeeDetails` tool.
3. `useHumanInTheLoop` — a thin wrapper around CopilotKit's
   `useCopilotAction({ renderAndWaitForResponse: true })` — intercepts this
   and renders `EmployeeDetailsForm` inline in the chat. Fields: Name, Age,
   Mobile, Department, Employee ID, and a photo file input (read client-side
   into a base64 data URL — no upload endpoint, no backend storage). This is
   still the *same* unresolved tool call; nothing goes back to the agent yet.
4. User submits the form → the action's local view state switches to a
   read-only summary (`EmployeeSummary`) showing the entered values and photo
   thumbnail, with **Edit** and **Confirm & Generate** buttons.
   - **Edit** → switches local state back to the form, pre-filled with the
     current values; re-validates on next submit.
   - **Confirm & Generate** → resolves the `collectEmployeeDetails` tool call
     with the final validated data, handing control back to the agent.
5. Agent receives the confirmed employee data and calls the `idCard` tool.
6. `useComponent` — a thin wrapper around a plain render-only
   `useCopilotAction` — renders `IdCard` inline:
   - **Front side:** `spar-logo.jpg`, photo, name, age, mobile, department,
     employee ID.
   - **Back side:** a real QR code (via `qrcode.react`) encoding
     `EMP:<employeeId>|<name>`.
   - A flip button/click triggers a CSS 3D flip transition between sides.

The form↔summary loop is local UI state inside `collectEmployeeDetails`'s
render — it only resolves the agent's tool call once the human actually hits
final Confirm. This keeps it a single HITL round-trip from the agent's
perspective.

## Project Structure

```
controlled-gen-ui/
├── .env                          # GROQ_API_KEY (existing)
├── spar-logo.jpg                 # existing; copied into frontend/public/
├── requirements.txt              # Python backend deps
├── backend/
│   ├── main.py                   # FastAPI app, mounts /copilotkit
│   └── agent.py                  # LangGraph ReAct agent + ChatGroq setup
└── frontend/                     # Next.js app
    ├── public/spar-logo.jpg
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   ├── page.tsx           # CopilotKit provider + CopilotChat + page layout
        │   └── api/copilotkit/route.ts
        └── components/
            ├── hooks/
            │   ├── useHumanInTheLoop.ts
            │   └── useComponent.ts
            ├── EmployeeDetailsForm.tsx
            ├── EmployeeSummary.tsx
            └── IdCard.tsx
```

## Error Handling

- Form validation (required fields, numeric age, mobile format) happens
  client-side in `EmployeeDetailsForm` before the summary step is ever shown
  — the agent never sees invalid or unconfirmed data.
- Photo upload: client-side file-type/size check with an inline error
  message; the card renders a placeholder avatar if no photo was provided.
- Backend: FastAPI startup fails fast if `GROQ_API_KEY` is missing, matching
  the fail-fast tenant-config pattern used elsewhere in this org's backends.

## Testing

This is a prototype/demo scaffold. It will be verified manually end-to-end in
the browser (chat → form → summary/confirm → card renders and flips
correctly) rather than via an automated Jest/pytest suite.

## Out of Scope

- Persisting employee records or generated cards to a database.
- Authentication/authorization.
- Exporting the card as an image/PDF.
- Multi-tenant concerns (this is a standalone prototype, not part of the
  `erpforce-ai-hub-v2` multi-tenant backend).
