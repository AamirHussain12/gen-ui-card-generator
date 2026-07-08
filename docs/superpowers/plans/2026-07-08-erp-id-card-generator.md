# ERP Identity Card Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a CopilotKit-powered chat app where a user asks the assistant to generate an employee ID card, confirms details through a human-in-the-loop form, and gets a flippable two-sided ID card rendered as generative UI.

**Architecture:** A Next.js (App Router) frontend hosts a `CopilotKit` provider whose `runtimeUrl` points at an internal `/api/copilotkit` route; that route bridges (server-to-server) to a standalone FastAPI process running a LangGraph agent over the AG-UI protocol. The agent is bound to Groq via `langchain-groq` and has no backend tools of its own — `collectEmployeeDetails` (a `useHumanInTheLoop` action) and `idCard` (a `useComponent` action) are both frontend-registered tools that the LLM calls; CopilotKit forwards their schemas to the agent automatically via `state["copilotkit"]["actions"]`.

**Tech Stack:** Next.js (latest, `create-next-app` default — currently v16 / React 19), TypeScript, Tailwind CSS, `@copilotkit/react-core@^1.62.2` (v2 API surface), `@copilotkit/runtime@^1.62.2`, `zod@^4`, `qrcode.react@^4.2.0` — FastAPI, `copilotkit==0.1.94` (Python), `langgraph`/`langchain`/`ag-ui-langgraph` (pulled in transitively by `copilotkit`), `langchain-groq==1.1.3`.

## Global Constraints

- `GROQ_API_KEY` comes only from the existing root `.env` file (`controlled-gen-ui/.env`) — never hardcode it, never require a second copy of it in `frontend/`.
- No backend photo storage or upload endpoint: the profile photo is read client-side into a base64 data URL and never sent to the LLM or the backend.
- The QR code on the back of the card must be a real, scannable QR (via `qrcode.react`), not a static placeholder graphic.
- `collectEmployeeDetails` must only resolve its tool call (call `respond(...)`) when the user clicks final **Confirm & Generate** — the form ↔ summary ↔ edit loop is local UI state and must not round-trip through the agent.
- Use CopilotKit's real, built-in `useHumanInTheLoop` and `useComponent` hooks (from `@copilotkit/react-core/v2`) — do not write custom-named wrapper hooks; these names already exist natively in the installed SDK version.
- No automated test suite for this prototype (agreed during design) — every task ends with a manual verification step (curl / browser) instead of pytest/Jest.
- FastAPI backend must fail fast at startup if `GROQ_API_KEY` is missing.
- Project structure must include `frontend/src/components/` and `frontend/src/app/` (per original request) inside the `controlled-gen-ui/` directory.
- `controlled-gen-ui/` is not a git repository and should not be turned into one as part of this work — do not run `git init` or `git commit`. Skip any commit step.

## Verified API Reference (checked against installed packages, not assumed)

These signatures were confirmed by installing the real packages into a scratch dir and reading their `.d.mts`/pydantic definitions — use them exactly as shown, they are not guesses:

- `@copilotkit/react-core/v2` exports (confirmed via package `exports` map + `.d.mts`): `CopilotKit`, `CopilotChat`, `useHumanInTheLoop`, `useComponent`, `useFrontendTool`.
- `useHumanInTheLoop<T>(tool: { name, description?, parameters?, render }, deps?)` — `render` receives a discriminated union over `status: "inProgress" | "executing" | "complete"`; `respond: (result: unknown) => Promise<void>` exists **only** while `status === "executing"`.
- `useComponent(config: { name, description?, parameters?: ZodSchema, render, agentId?, followUp? }, deps?)` — `render`'s props are the **parsed schema output directly** (not wrapped in `{args, status}`).
- `@copilotkit/runtime` (root import): `CopilotRuntime`, `ExperimentalEmptyAdapter`, `copilotRuntimeNextJSAppRouterEndpoint`. `CopilotRuntime`'s `agents` option takes `Record<string, AbstractAgent>`.
- `@copilotkit/runtime/langgraph`: `LangGraphHttpAgent` (constructor: `{ url: string }`) — for a self-hosted FastAPI agent. Importing `LangGraphHttpAgent` from the `@copilotkit/runtime` root is deprecated; must come from the `/langgraph` subpath.
- Python `copilotkit` package (`pip show` confirms v0.1.94): exports `CopilotKitState` (a `TypedDict`-like dict subclass with `messages` and `copilotkit` keys) and `LangGraphAGUIAgent(*, name: str, graph: CompiledStateGraph, description: str | None = None)`.
- `ag_ui_langgraph.add_langgraph_fastapi_endpoint(app: FastAPI, agent: LangGraphAgent, path: str = "/")` — mounts a POST route at `path` plus a GET `{path}/health`. `LangGraphAGUIAgent` is a verified subclass of `ag_ui_langgraph.LangGraphAgent`, so it's a valid `agent` argument.
- `langchain_groq.ChatGroq(model: str, temperature: float = 0.7, api_key: str | None = None, ...)` — `api_key` reads `GROQ_API_KEY` from the environment automatically if omitted.
- Groq's live `/openai/v1/models` (queried with the project's own key) confirms `openai/gpt-oss-120b` is currently available and supports tool calling — use this as the model.
- `qrcode.react@4.2.0` exports `{ QRCodeSVG, QRCodeCanvas }` (no default export); `QRCodeSVG` takes `{ value: string, size?: number, ... }`.

## Project Structure

```
controlled-gen-ui/
├── .env                                # existing, GROQ_API_KEY
├── spar-logo.jpg                       # existing, copied into frontend/public/
├── requirements.txt
├── backend/
│   ├── agent.py
│   └── main.py
└── frontend/                           # created by create-next-app
    ├── public/spar-logo.jpg
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   ├── page.tsx
        │   ├── providers.tsx
        │   └── api/copilotkit/route.ts
        └── components/
            ├── types.ts
            ├── photoStore.ts
            ├── EmployeeDetailsForm.tsx
            ├── EmployeeSummary.tsx
            ├── CollectEmployeeDetailsRenderer.tsx
            ├── IdCard.tsx
            └── CopilotActions.tsx
```

---

### Task 1: Backend — LangGraph agent + FastAPI AG-UI endpoint

**Files:**
- Create: `requirements.txt` (repo root, next to `.env`)
- Create: `backend/agent.py`
- Create: `backend/main.py`

**Interfaces:**
- Produces: `backend/agent.py` exports `graph` (a compiled `StateGraph`) — consumed by `backend/main.py`.
- Produces: a running FastAPI server on port 8123 with `GET /health` and `POST /` — consumed by Task 3's `route.ts`.

- [ ] **Step 1: Create `requirements.txt`**

```
copilotkit==0.1.94
langchain-groq==1.1.3
fastapi>=0.115.12
uvicorn[standard]>=0.30.0
python-dotenv>=1.0.0
```

- [ ] **Step 2: Create a virtual environment and install dependencies**

Run (from `controlled-gen-ui/`):
```bash
python -m venv .venv-backend
./.venv-backend/Scripts/pip install -r requirements.txt
```
Expected: install completes with no errors; `copilotkit`, `langgraph`, `ag-ui-langgraph`, `langchain-groq`, `fastapi`, `uvicorn` all present in `pip list`.

(Note: this repo already has an unrelated `.venv` at the root from earlier setup — creating `.venv-backend` avoids clobbering it. If `.venv` is already the intended backend environment, install into it instead and skip creating a new one.)

- [ ] **Step 3: Write `backend/agent.py`**

```python
from typing import Literal

from copilotkit import CopilotKitState
from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_groq import ChatGroq
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph
from langgraph.types import Command

SYSTEM_PROMPT = (
    "You are the ERP Identity Card assistant. When the user asks you to "
    "generate, create, or make an ID card for a new employee, call the "
    "`collectEmployeeDetails` tool to gather and confirm the employee's "
    "details through a human-in-the-loop form. Do not ask for the details "
    "yourself in chat text - always use the tool. Once `collectEmployeeDetails` "
    "returns confirmed details as a JSON string, immediately call the `idCard` "
    "tool, passing the exact same name, age, mobile, department, and employeeId "
    "values, to render the finished card. Never invent employee details."
)


class AgentState(CopilotKitState):
    pass


async def chat_node(state: AgentState, config: RunnableConfig) -> Command[Literal["__end__"]]:
    model = ChatGroq(model="openai/gpt-oss-120b", temperature=0)
    frontend_tools = state.get("copilotkit", {}).get("actions", [])
    model_with_tools = model.bind_tools(frontend_tools)

    messages = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
    response = await model_with_tools.ainvoke(messages, config)

    return Command(goto=END, update={"messages": response})


workflow = StateGraph(AgentState)
workflow.add_node("chat_node", chat_node)
workflow.set_entry_point("chat_node")

graph = workflow.compile(checkpointer=MemorySaver())
```

- [ ] **Step 4: Write `backend/main.py`**

```python
import os
from pathlib import Path

from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from copilotkit import LangGraphAGUIAgent
from dotenv import load_dotenv
from fastapi import FastAPI

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

if not os.environ.get("GROQ_API_KEY"):
    raise RuntimeError("GROQ_API_KEY is not set - check the .env file at the project root")

from agent import graph

app = FastAPI()

add_langgraph_fastapi_endpoint(
    app=app,
    agent=LangGraphAGUIAgent(
        name="employee_id_card_agent",
        description="Collects employee details via a human-in-the-loop form and generates an ERP identity card.",
        graph=graph,
    ),
    path="/",
)
```

- [ ] **Step 5: Run the server and verify**

Run (from `controlled-gen-ui/backend/`):
```bash
../.venv-backend/Scripts/uvicorn main:app --reload --port 8123
```
Then in another terminal:
```bash
curl http://localhost:8123//health
```
(Note the double slash: `ag-ui-langgraph==0.0.42`'s `add_langgraph_fastapi_endpoint` builds the health route as `f"{path}/health"` without normalizing the trailing slash, so with `path="/"` it actually serves at `//health`, not `/health`. `POST /` itself is unaffected and has no double slash.) Expected: `{"status":"ok","agent":{"name":"employee_id_card_agent"}}`. If `GROQ_API_KEY` is deliberately unset in the shell before running, expect the process to exit immediately with the `RuntimeError` message instead of starting — confirm this too, then restart normally.

---

### Task 2: Frontend — scaffold Next.js app and install dependencies

**Files:**
- Create: `frontend/` (via `create-next-app`)
- Create: `frontend/public/spar-logo.jpg` (copy of the root logo)

**Interfaces:**
- Produces: a runnable Next.js app at `frontend/` with `src/app` and `src/components` — consumed by every subsequent frontend task.

- [ ] **Step 1: Scaffold the app**

Run (from `controlled-gen-ui/`):
```bash
npx create-next-app@latest frontend --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --disable-git --yes
```
Expected: `frontend/` is created with `src/app/`, `package.json`, `tsconfig.json`, `tailwind` config already wired by the CLI.

- [ ] **Step 2: Install CopilotKit and card dependencies**

Run (from `controlled-gen-ui/frontend/`):
```bash
npm install @copilotkit/react-core@^1.62.2 @copilotkit/runtime@^1.62.2 zod@^4.4.3 qrcode.react@^4.2.0
```
Expected: installs cleanly, no peer-dependency errors (CopilotKit's peer range `react: "^18 || ^19"` covers the React 19 that `create-next-app` installs by default).

- [ ] **Step 3: Copy the logo into the public folder**

Run (from `controlled-gen-ui/`):
```bash
cp spar-logo.jpg frontend/public/spar-logo.jpg
```

- [ ] **Step 4: Verify the scaffold boots**

Run (from `controlled-gen-ui/frontend/`):
```bash
npm run dev
```
Open `http://localhost:3000` — expected: the default Next.js starter page loads with no console/terminal errors. Stop the server (Ctrl+C) once confirmed.

---

### Task 3: Frontend — CopilotKit provider wired to the backend

**Files:**
- Create: `frontend/src/app/providers.tsx`
- Create: `frontend/src/app/api/copilotkit/route.ts`
- Modify: `frontend/src/app/layout.tsx` (replace generated content)
- Modify: `frontend/src/app/page.tsx` (replace generated content)

**Interfaces:**
- Consumes: backend server from Task 1, running at `http://localhost:8123/`.
- Produces: a working chat UI at `/` that round-trips messages through `/api/copilotkit` to the backend agent — consumed visually by Tasks 4 and 5 (the chat is where the HITL form and ID card render).

- [ ] **Step 1: Write `frontend/src/app/api/copilotkit/route.ts`**

```ts
import { NextRequest } from "next/server";
import {
  CopilotRuntime,
  ExperimentalEmptyAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import { LangGraphHttpAgent } from "@copilotkit/runtime/langgraph";

const runtime = new CopilotRuntime({
  agents: {
    default: new LangGraphHttpAgent({
      url: process.env.AGENT_URL ?? "http://localhost:8123/",
    }),
  },
});

export async function POST(req: NextRequest) {
  const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
    runtime,
    serviceAdapter: new ExperimentalEmptyAdapter(),
    endpoint: "/api/copilotkit",
  });
  return handleRequest(req);
}
```

- [ ] **Step 2: Write `frontend/src/app/providers.tsx`**

```tsx
"use client";

import type { ReactNode } from "react";
import { CopilotKit } from "@copilotkit/react-core/v2";

export function Providers({ children }: { children: ReactNode }) {
  return <CopilotKit runtimeUrl="/api/copilotkit">{children}</CopilotKit>;
}
```

- [ ] **Step 3: Replace `frontend/src/app/layout.tsx`**

```tsx
import type { Metadata } from "next";
import "@copilotkit/react-core/v2/styles.css";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "ERP Identity Card Generator",
  description: "Generate ERP employee identity cards via a CopilotKit chat assistant.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

- [ ] **Step 4: Replace `frontend/src/app/page.tsx`**

```tsx
"use client";

import { CopilotChat } from "@copilotkit/react-core/v2";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col p-6">
      <h1 className="mb-4 text-2xl font-semibold text-slate-900">
        ERP Identity Card Generator
      </h1>
      <p className="mb-6 text-slate-600">
        Ask the assistant to generate an ID card for a new employee to get started.
      </p>
      <div className="flex-1 overflow-hidden rounded-lg border border-slate-200">
        <CopilotChat agentId="default" />
      </div>
    </main>
  );
}
```

- [ ] **Step 5: Run both servers and verify the round trip**

Terminal 1 (from `controlled-gen-ui/backend/`):
```bash
../.venv-backend/Scripts/uvicorn main:app --reload --port 8123
```
Terminal 2 (from `controlled-gen-ui/frontend/`):
```bash
npm run dev
```
Open `http://localhost:3000`, type `hello` into the chat input, and send it. Expected: the message appears in the chat, a response streams back (no tool calls yet since neither `collectEmployeeDetails` nor `idCard` is registered), and there are no red errors in the browser console or the two terminals. If the browser console shows a CORS or network error, confirm the backend is actually reachable at `http://localhost:8123/health` before debugging further — the Next.js route calls the backend server-to-server, so a browser-visible network error most likely means the Next.js route itself failed, not a cross-origin issue.

---

### Task 4: Frontend — photo store and the `collectEmployeeDetails` HITL flow

**Files:**
- Create: `frontend/src/components/types.ts`
- Create: `frontend/src/components/photoStore.ts`
- Create: `frontend/src/components/EmployeeDetailsForm.tsx`
- Create: `frontend/src/components/EmployeeSummary.tsx`
- Create: `frontend/src/components/CollectEmployeeDetailsRenderer.tsx`
- Create: `frontend/src/components/CopilotActions.tsx`
- Modify: `frontend/src/app/page.tsx` (mount `<CopilotActions />`)

**Interfaces:**
- Produces: `EmployeeData` type, `setEmployeePhoto`/`getEmployeePhoto` functions, and the registered `collectEmployeeDetails` action — consumed by Task 5's `IdCard` (via `getEmployeePhoto`) and by the agent (via the registered tool name/schema).

- [ ] **Step 1: Write `frontend/src/components/types.ts`**

```ts
export type EmployeeData = {
  name: string;
  age: number;
  mobile: string;
  department: string;
  employeeId: string;
};
```

- [ ] **Step 2: Write `frontend/src/components/photoStore.ts`**

```ts
const photosByEmployeeId = new Map<string, string>();

export function setEmployeePhoto(employeeId: string, dataUrl: string): void {
  photosByEmployeeId.set(employeeId, dataUrl);
}

export function getEmployeePhoto(employeeId: string): string | undefined {
  return photosByEmployeeId.get(employeeId);
}
```

- [ ] **Step 3: Write `frontend/src/components/EmployeeDetailsForm.tsx`**

```tsx
"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import type { EmployeeData } from "./types";

type FormErrors = Partial<Record<keyof EmployeeData, string>>;

export function EmployeeDetailsForm({
  initialValues,
  initialPhotoDataUrl,
  onSubmit,
}: {
  initialValues: Partial<EmployeeData>;
  initialPhotoDataUrl: string | null;
  onSubmit: (data: EmployeeData, photoDataUrl: string | null) => void;
}) {
  const [name, setName] = useState(initialValues.name ?? "");
  const [age, setAge] = useState(initialValues.age?.toString() ?? "");
  const [mobile, setMobile] = useState(initialValues.mobile ?? "");
  const [department, setDepartment] = useState(initialValues.department ?? "");
  const [employeeId, setEmployeeId] = useState(initialValues.employeeId ?? "");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(initialPhotoDataUrl);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please upload an image file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPhotoError("Image must be smaller than 2MB.");
      return;
    }
    setPhotoError(null);
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  }

  function validate(): FormErrors {
    const nextErrors: FormErrors = {};
    if (!name.trim()) nextErrors.name = "Name is required.";
    const ageNum = Number(age);
    if (!age.trim() || Number.isNaN(ageNum) || ageNum <= 0 || ageNum > 100) {
      nextErrors.age = "Enter a valid age.";
    }
    if (!/^\+?[0-9\s-]{7,15}$/.test(mobile.trim())) {
      nextErrors.mobile = "Enter a valid mobile number.";
    }
    if (!department.trim()) nextErrors.department = "Department is required.";
    if (!employeeId.trim()) nextErrors.employeeId = "Employee ID is required.";
    return nextErrors;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit(
      {
        name: name.trim(),
        age: Number(age),
        mobile: mobile.trim(),
        department: department.trim(),
        employeeId: employeeId.trim(),
      },
      photoDataUrl,
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h3 className="font-semibold text-slate-900">New employee details</h3>

      <div>
        <label className="block text-sm font-medium text-slate-700">Name</label>
        <input
          className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {errors.name && <p className="text-sm text-red-600">{errors.name}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Age</label>
        <input
          type="number"
          className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
          value={age}
          onChange={(e) => setAge(e.target.value)}
        />
        {errors.age && <p className="text-sm text-red-600">{errors.age}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Mobile</label>
        <input
          className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
        />
        {errors.mobile && <p className="text-sm text-red-600">{errors.mobile}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Department</label>
        <input
          className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        />
        {errors.department && <p className="text-sm text-red-600">{errors.department}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Employee ID</label>
        <input
          className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
        />
        {errors.employeeId && <p className="text-sm text-red-600">{errors.employeeId}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Profile picture</label>
        <input type="file" accept="image/*" onChange={handlePhotoChange} className="mt-1 block text-sm" />
        {photoError && <p className="text-sm text-red-600">{photoError}</p>}
        {photoDataUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoDataUrl} alt="Preview" className="mt-2 h-16 w-16 rounded-full object-cover" />
        )}
      </div>

      <button
        type="submit"
        className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        Continue
      </button>
    </form>
  );
}
```

- [ ] **Step 4: Write `frontend/src/components/EmployeeSummary.tsx`**

```tsx
"use client";

import type { EmployeeData } from "./types";

export function EmployeeSummary({
  data,
  photoDataUrl,
  onEdit,
  onConfirm,
}: {
  data: EmployeeData;
  photoDataUrl: string | null;
  onEdit: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="font-semibold text-slate-900">Confirm employee details</h3>
      <div className="flex items-center gap-3">
        {photoDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoDataUrl} alt={data.name} className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-500">
            No photo
          </div>
        )}
        <div className="text-sm text-slate-700">
          <p className="font-medium text-slate-900">{data.name}</p>
          <p>Age: {data.age}</p>
          <p>Mobile: {data.mobile}</p>
          <p>Department: {data.department}</p>
          <p>Employee ID: {data.employeeId}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="rounded border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
        >
          Confirm &amp; Generate
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Write `frontend/src/components/CollectEmployeeDetailsRenderer.tsx`**

```tsx
"use client";

import { useState } from "react";
import { EmployeeDetailsForm } from "./EmployeeDetailsForm";
import { EmployeeSummary } from "./EmployeeSummary";
import { setEmployeePhoto } from "./photoStore";
import type { EmployeeData } from "./types";

type Step = "form" | "summary";

export function CollectEmployeeDetailsRenderer({
  status,
  result,
  respond,
}: {
  status: "inProgress" | "executing" | "complete";
  result: string | undefined;
  respond: ((result: unknown) => Promise<void>) | undefined;
}) {
  const [step, setStep] = useState<Step>("form");
  const [data, setData] = useState<EmployeeData | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  if (status === "inProgress") {
    return <p className="text-sm text-slate-500">Preparing employee details form...</p>;
  }

  if (status === "complete") {
    let confirmedName = "the employee";
    if (result) {
      try {
        confirmedName = (JSON.parse(result) as EmployeeData).name;
      } catch {
        // result wasn't JSON for some reason - fall back to the generic label above.
      }
    }
    return <p className="text-sm text-emerald-700">Details confirmed for {confirmedName}.</p>;
  }

  if (step === "form") {
    return (
      <EmployeeDetailsForm
        initialValues={data ?? {}}
        initialPhotoDataUrl={photoDataUrl}
        onSubmit={(submittedData, submittedPhoto) => {
          setData(submittedData);
          setPhotoDataUrl(submittedPhoto);
          setStep("summary");
        }}
      />
    );
  }

  return (
    <EmployeeSummary
      data={data as EmployeeData}
      photoDataUrl={photoDataUrl}
      onEdit={() => setStep("form")}
      onConfirm={() => {
        const confirmedData = data as EmployeeData;
        if (photoDataUrl) {
          setEmployeePhoto(confirmedData.employeeId, photoDataUrl);
        }
        respond?.(JSON.stringify(confirmedData));
      }}
    />
  );
}
```

- [ ] **Step 6: Write `frontend/src/components/CopilotActions.tsx`**

```tsx
"use client";

import { useHumanInTheLoop } from "@copilotkit/react-core/v2";
import { CollectEmployeeDetailsRenderer } from "./CollectEmployeeDetailsRenderer";

export function CopilotActions() {
  useHumanInTheLoop(
    {
      name: "collectEmployeeDetails",
      description:
        "Collect and confirm a new employee's details (name, age, mobile, department, employee ID, and profile photo) via a form, before generating their ID card.",
      render: CollectEmployeeDetailsRenderer,
    },
    [],
  );

  return null;
}
```

- [ ] **Step 7: Mount `CopilotActions` in `frontend/src/app/page.tsx`**

```tsx
"use client";

import { CopilotChat } from "@copilotkit/react-core/v2";
import { CopilotActions } from "@/components/CopilotActions";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col p-6">
      <h1 className="mb-4 text-2xl font-semibold text-slate-900">
        ERP Identity Card Generator
      </h1>
      <p className="mb-6 text-slate-600">
        Ask the assistant to generate an ID card for a new employee to get started.
      </p>
      <CopilotActions />
      <div className="flex-1 overflow-hidden rounded-lg border border-slate-200">
        <CopilotChat agentId="default" />
      </div>
    </main>
  );
}
```

- [ ] **Step 8: Verify the full HITL loop in the browser**

With both servers running (backend on 8123, `npm run dev` on 3000), open `http://localhost:3000` and type: `generate an ID card for a new employee`. Expected, in order:
1. The assistant calls `collectEmployeeDetails` and `EmployeeDetailsForm` renders inline in the chat.
2. Fill in all fields and upload a small image; click **Continue** — the read-only `EmployeeSummary` appears with the correct values and a photo thumbnail.
3. Click **Edit** — the form reappears pre-filled with what you entered.
4. Click **Continue** again, then **Confirm & Generate** — the chat shows "Details confirmed for `<name>`." and the assistant's next turn attempts to call `idCard` (which isn't wired yet, so it may render as a generic/unhandled tool call or an error in this task — that's expected and resolved in Task 5).

If step 4's confirmation text shows an escaped/double-encoded JSON string instead of a clean name, switch `respond(JSON.stringify(confirmedData))` to `respond(confirmedData)` in `CollectEmployeeDetailsRenderer.tsx` (passing the plain object) and re-verify.

---

### Task 5: Frontend — `idCard` generative UI (flippable card + QR)

**Files:**
- Create: `frontend/src/components/IdCard.tsx`
- Modify: `frontend/src/components/CopilotActions.tsx` (register `idCard`)

**Interfaces:**
- Consumes: `getEmployeePhoto` from `frontend/src/components/photoStore.ts` (Task 4).
- Produces: the `idCard` action rendering a complete, flippable, QR-backed ID card — this is the final consumer-facing deliverable.

- [ ] **Step 1: Write `frontend/src/components/IdCard.tsx`**

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { getEmployeePhoto } from "./photoStore";

export function IdCard({
  name,
  age,
  mobile,
  department,
  employeeId,
}: {
  name: string;
  age: number;
  mobile: string;
  department: string;
  employeeId: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const photoDataUrl = getEmployeePhoto(employeeId);

  return (
    <div className="my-2 [perspective:1000px]">
      <div
        className="relative h-56 w-80 transition-transform duration-500 [transform-style:preserve-3d]"
        style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
      >
        {/* Front */}
        <div className="absolute inset-0 flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-4 shadow [backface-visibility:hidden]">
          <div className="flex items-center justify-between">
            <Image src="/spar-logo.jpg" alt="SPAR" width={40} height={40} className="rounded" />
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Employee ID
            </span>
          </div>
          <div className="flex items-center gap-3">
            {photoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoDataUrl} alt={name} className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 text-xs text-slate-500">
                No photo
              </div>
            )}
            <div className="text-sm text-slate-800">
              <p className="text-base font-semibold">{name}</p>
              <p>Age: {age}</p>
              <p>Mobile: {mobile}</p>
              <p>{department}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">ID: {employeeId}</p>
        </div>

        {/* Back */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white p-4 shadow [backface-visibility:hidden]"
          style={{ transform: "rotateY(180deg)" }}
        >
          <QRCodeSVG value={`EMP:${employeeId}|${name}`} size={120} />
          <p className="text-xs text-slate-500">Scan to verify employee ID: {employeeId}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((prev) => !prev)}
        className="mt-2 rounded border border-slate-300 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Flip card
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Register `idCard` in `frontend/src/components/CopilotActions.tsx`**

```tsx
"use client";

import { useComponent, useHumanInTheLoop } from "@copilotkit/react-core/v2";
import { z } from "zod";
import { CollectEmployeeDetailsRenderer } from "./CollectEmployeeDetailsRenderer";
import { IdCard } from "./IdCard";

export function CopilotActions() {
  useHumanInTheLoop(
    {
      name: "collectEmployeeDetails",
      description:
        "Collect and confirm a new employee's details (name, age, mobile, department, employee ID, and profile photo) via a form, before generating their ID card.",
      render: CollectEmployeeDetailsRenderer,
    },
    [],
  );

  useComponent(
    {
      name: "idCard",
      description:
        "Render the finished ERP employee ID card. Call this immediately after collectEmployeeDetails resolves, passing the exact confirmed name, age, mobile, department, and employeeId.",
      parameters: z.object({
        name: z.string(),
        age: z.number(),
        mobile: z.string(),
        department: z.string(),
        employeeId: z.string(),
      }),
      render: IdCard,
    },
    [],
  );

  return null;
}
```

- [ ] **Step 3: Verify the full end-to-end flow in the browser**

Repeat Task 4's Step 8 flow from the start (`generate an ID card for a new employee` → fill form → confirm). Expected: after clicking **Confirm & Generate**, the assistant calls `idCard` and the flippable card renders inline showing the SPAR logo, uploaded photo, name/age/mobile/department/employee ID on the front. Click **Flip card** — the back shows a QR code and the employee ID caption. Click again to flip back. Confirm there are no console errors and the photo shown on the card matches the one uploaded (proving `photoStore` correctly threaded the photo through by `employeeId` without it ever passing through the LLM).

---

### Task 6: README and final verification pass

**Files:**
- Create: `README.md` (repo root)

**Interfaces:**
- None — this task only documents and re-verifies existing behavior.

- [ ] **Step 1: Write `README.md`**

```markdown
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
```

- [ ] **Step 2: Full clean-run verification**

Stop any running servers. Start the backend and frontend fresh (as in the README), and run through the entire golden path once more end-to-end: request an ID card, fill the form with realistic data and a real image file, confirm via the summary screen, verify the card renders correctly front and back, and flip it. Also test one edge case: submit the form with no photo selected — confirm the summary and card both show the "No photo" placeholder instead of erroring.
