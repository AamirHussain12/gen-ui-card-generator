"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { getEmployeePhoto } from "./photoStore";

type EmployeeProps = {
  name: string;
  age: number;
  mobile: string;
  department: string;
  employeeId: string;
};

const watermark = {
  backgroundImage: "repeating-linear-gradient(45deg, #fff 0, #fff 1px, transparent 1px, transparent 12px)",
};

function CardFront({ name, age, mobile, department, employeeId }: EmployeeProps) {
  const photoDataUrl = getEmployeePhoto(employeeId);

  return (
    <div className="flex h-60 w-96 flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5">
      <div className="relative flex items-center justify-between overflow-hidden bg-linear-to-r from-blue-800 to-blue-950 px-4 py-2.5">
        <div className="pointer-events-none absolute inset-0 opacity-10" style={watermark} />
        <div className="relative flex h-8 w-8 items-center justify-center rounded-md bg-white p-1">
          <Image src="/spar-logo.jpg" alt="SPAR" width={24} height={16} className="object-contain" />
        </div>
        <span className="relative text-xs font-bold uppercase tracking-widest text-blue-100">
          Employee ID
        </span>
      </div>

      <div className="flex flex-1 items-center gap-4 px-4 py-3">
        {photoDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoDataUrl}
            alt={name}
            className="h-20 w-20 shrink-0 rounded-full object-cover ring-4 ring-blue-100"
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-400 ring-4 ring-blue-100">
            No photo
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-slate-900">{name}</p>
          <span className="mt-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
            {department}
          </span>
          <p className="mt-1.5 text-xs text-slate-500">
            Age {age} &middot; {mobile}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2">
        <span className="font-mono text-xs tracking-wide text-slate-600">ID: {employeeId}</span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Authorized</span>
      </div>
    </div>
  );
}

function CardBack({ name, employeeId }: Pick<EmployeeProps, "name" | "employeeId">) {
  return (
    <div className="flex h-60 w-96 flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5">
      <div className="relative flex items-center justify-center overflow-hidden bg-linear-to-r from-blue-800 to-blue-950 px-4 py-2.5">
        <div className="pointer-events-none absolute inset-0 opacity-10" style={watermark} />
        <span className="relative text-xs font-bold uppercase tracking-widest text-blue-100">
          Scan to Verify
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <QRCodeSVG value={`EMP:${employeeId}|${name}`} size={112} />
        </div>
        <p className="font-mono text-xs text-slate-500">{employeeId}</p>
      </div>

      <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-center text-[10px] font-medium uppercase tracking-wider text-slate-400">
        ERP Identity Card &middot; SPAR
      </div>
    </div>
  );
}

export function IdCard({ name, age, mobile, department, employeeId }: EmployeeProps) {
  const [flipped, setFlipped] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const printFrontRef = useRef<HTMLDivElement>(null);
  const printBackRef = useRef<HTMLDivElement>(null);

  async function handleDownloadPdf() {
    if (!printFrontRef.current || !printBackRef.current) return;
    setDownloading(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas-pro"),
        import("jspdf"),
      ]);

      const frontCanvas = await html2canvas(printFrontRef.current, { scale: 2, backgroundColor: "#ffffff" });
      const backCanvas = await html2canvas(printBackRef.current, { scale: 2, backgroundColor: "#ffffff" });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "px",
        format: [frontCanvas.width, frontCanvas.height],
      });
      pdf.addImage(frontCanvas, "PNG", 0, 0, frontCanvas.width, frontCanvas.height);
      pdf.addPage([backCanvas.width, backCanvas.height], "landscape");
      pdf.addImage(backCanvas, "PNG", 0, 0, backCanvas.width, backCanvas.height);

      pdf.save(`${name}-${employeeId}.pdf`);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="my-2 [perspective:1200px]">
      <div
        className="relative h-60 w-96 transition-transform duration-700 ease-out [transform-style:preserve-3d]"
        style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
      >
        <div className="absolute inset-0 [backface-visibility:hidden]">
          <CardFront name={name} age={age} mobile={mobile} department={department} employeeId={employeeId} />
        </div>
        <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
          <CardBack name={name} employeeId={employeeId} />
        </div>
      </div>

      {/* Off-screen, non-transformed copies for PDF capture: html2canvas can't reliably
          snapshot elements involved in a 3D rotateY/backface-visibility flip. */}
      <div className="pointer-events-none fixed top-0 -left-[9999px]" aria-hidden="true">
        <div ref={printFrontRef}>
          <CardFront name={name} age={age} mobile={mobile} department={department} employeeId={employeeId} />
        </div>
        <div ref={printBackRef}>
          <CardBack name={name} employeeId={employeeId} />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFlipped((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 hover:shadow"
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
            <path d="M3 21v-5h5" />
          </svg>
          Flip card
        </button>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-800 px-4 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M5 21h14" />
          </svg>
          {downloading ? "Preparing PDF..." : "Download as PDF"}
        </button>
      </div>
    </div>
  );
}
