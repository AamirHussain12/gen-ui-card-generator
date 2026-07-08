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
