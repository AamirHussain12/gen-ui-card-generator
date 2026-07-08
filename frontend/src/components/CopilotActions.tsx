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
