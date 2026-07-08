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
