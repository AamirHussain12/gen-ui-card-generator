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
