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
