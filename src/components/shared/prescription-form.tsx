"use client";

import * as React from "react";
import Link from "next/link";
import { FileUp, PencilLine, ShieldCheck, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldError, FormAlert, Input, Label, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type PrescriptionDefaults = { customerName?: string; phone?: string; email?: string };

export type ExistingPrescription = {
  id: string;
  customerName: string;
  phone: string;
  email: string;
  rightSph: number | null;
  rightCyl: number | null;
  rightAxis: number | null;
  rightAdd: number | null;
  leftSph: number | null;
  leftCyl: number | null;
  leftAxis: number | null;
  leftAdd: number | null;
  pd: number | null;
  pdRight: number | null;
  pdLeft: number | null;
  prescriptionDate: string | Date | null;
  notes: string | null;
  fileName: string | null;
};

type Mode = "manual" | "upload";

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPT = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";

function fmt(v: number | null | undefined, signed = true) {
  if (v === null || v === undefined) return "";
  if (!signed) return String(v);
  return v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
}

/**
 * Prescription entry: manual values or a JPG/PNG/PDF upload. Submits to /api/prescriptions.
 * We never interpret prescriptions automatically – every one is verified by a qualified optician.
 */
export function PrescriptionForm({
  defaults,
  existing,
  initialMode = "manual",
  modes = ["manual", "upload"],
  onSaved,
  submitLabel,
  className,
}: {
  defaults?: PrescriptionDefaults;
  existing?: ExistingPrescription;
  initialMode?: Mode;
  modes?: Mode[];
  onSaved?: (rx: { id: string; reference?: string }) => void;
  submitLabel?: string;
  className?: string;
}) {
  const [mode, setMode] = React.useState<Mode>(existing?.fileName ? "upload" : initialMode);
  const [file, setFile] = React.useState<File | null>(null);
  const [dualPd, setDualPd] = React.useState(Boolean(existing?.pdRight));
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [dragOver, setDragOver] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);

  const fe = (k: string) => fieldErrors[k];

  function chooseFile(f: File | null | undefined) {
    if (!f) return;
    if (!/\.(jpe?g|png|pdf)$/i.test(f.name)) {
      setFieldErrors((e) => ({ ...e, file: "Only JPG, PNG or PDF files are accepted" }));
      return;
    }
    if (f.size > MAX_BYTES) {
      setFieldErrors((e) => ({ ...e, file: "File is larger than 4 MB" }));
      return;
    }
    setFieldErrors((e) => ({ ...e, file: "" }));
    setFile(f);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const fd = new FormData(e.currentTarget);
    fd.set("mode", mode);
    if (file) fd.set("file", file);
    else fd.delete("file");
    if (!dualPd) {
      fd.delete("pdRight");
      fd.delete("pdLeft");
    } else fd.delete("pd");

    setPending(true);
    try {
      const res = await fetch(existing ? `/api/prescriptions/${existing.id}` : "/api/prescriptions", { method: existing ? "PUT" : "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { id?: string; reference?: string; error?: string; fieldErrors?: Record<string, string> };
      if (!res.ok || !json.id) {
        setError(json.error ?? "Something went wrong. Please try again.");
        setFieldErrors(json.fieldErrors ?? {});
        return;
      }
      toast.success(existing ? "Prescription updated – our optician will review it again." : `Prescription ${json.reference ?? ""} saved securely.`);
      onSaved?.({ id: json.id, reference: json.reference });
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const eyeRow = (eye: "right" | "left", label: string, sub: string) => (
    <div className="contents">
      <div className="flex flex-col justify-center pr-2">
        <span className="text-[13px] font-semibold text-ink">{label}</span>
        <span className="text-[11px] text-muted">{sub}</span>
      </div>
      {(["Sph", "Cyl", "Axis", "Add"] as const).map((k) => {
        const name = `${eye}${k}`;
        const errKey = `${eye}.${k.toLowerCase()}`;
        const value = existing ? (k === "Axis" ? fmt(existing[`${eye}Axis`], false) : fmt(existing[`${eye}${k}` as "rightSph"])) : "";
        return (
          <div key={name}>
            <Input
              name={name}
              aria-label={`${label} ${k.toUpperCase()}`}
              inputMode={k === "Axis" ? "numeric" : "decimal"}
              placeholder={k === "Sph" ? "−2.25" : k === "Cyl" ? "−0.50" : k === "Axis" ? "90" : "+2.00"}
              defaultValue={value}
              aria-invalid={fe(errKey) ? true : undefined}
              className="h-10 px-2.5 text-center text-sm tabular-nums"
            />
          </div>
        );
      })}
    </div>
  );

  const eyeErrors = ["right.sph", "right.cyl", "right.axis", "right.add", "left.sph", "left.cyl", "left.axis", "left.add"].map(fe).filter(Boolean);

  return (
    <form onSubmit={onSubmit} className={cn("space-y-6", className)} noValidate>
      {modes.length > 1 && (
        <div role="tablist" aria-label="How would you like to add your prescription?" className="grid grid-cols-2 gap-2 rounded-[var(--radius-lg)] bg-cream p-1.5">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-[var(--radius-md)] px-3 py-2.5 text-[13px] font-semibold transition",
                mode === m ? "bg-white text-ink shadow-soft" : "text-muted hover:text-ink",
              )}
            >
              {m === "manual" ? <PencilLine className="size-4" /> : <FileUp className="size-4" />}
              {m === "manual" ? "Enter manually" : "Upload image / PDF"}
            </button>
          ))}
        </div>
      )}

      <FormAlert>{error}</FormAlert>

      {mode === "upload" && (
        <div>
          <Label>Prescription file</Label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              chooseFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex flex-col items-center justify-center rounded-[var(--radius-lg)] border-2 border-dashed px-6 py-8 text-center transition",
              dragOver ? "border-gold bg-gold-soft" : "border-line-strong bg-cream/50",
              fe("file") && "border-danger",
            )}
          >
            {file ? (
              <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-white px-4 py-3 text-sm shadow-soft">
                <FileUp className="size-5 text-gold-deep" />
                <span className="max-w-[16rem] truncate font-medium text-ink">{file.name}</span>
                <span className="text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                <button type="button" onClick={() => setFile(null)} className="rounded-full p-1 text-muted hover:bg-cream hover:text-ink" aria-label="Remove file">
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <>
                <UploadCloud className="mb-3 size-8 text-gold-deep" />
                <p className="text-sm font-semibold text-ink">Drag & drop your prescription here</p>
                <p className="mt-1 text-[13px] text-muted">JPG, PNG or PDF · up to 4 MB{existing?.fileName ? ` · current file: ${existing.fileName}` : ""}</p>
                <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => fileInput.current?.click()}>
                  Choose file
                </Button>
              </>
            )}
            <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} onChange={(e) => chooseFile(e.target.files?.[0])} aria-label="Prescription file" />
          </div>
          <FieldError>{fe("file")}</FieldError>
          <p className="mt-2 text-[12.5px] text-muted">Make sure all values and the doctor&apos;s details are clearly readable. You can also type your power below to speed up verification.</p>
        </div>
      )}

      <fieldset>
        <legend className="mb-3 text-[13px] font-semibold text-ink">
          {mode === "manual" ? "Your power" : "Your power (optional)"}
        </legend>
        <div className="overflow-x-auto">
          <div className="grid min-w-[440px] grid-cols-[92px_repeat(4,minmax(0,1fr))] items-center gap-2">
            <span />
            {["SPH", "CYL", "AXIS", "ADD"].map((h) => (
              <span key={h} className="text-center text-[11px] font-semibold tracking-wider text-muted">
                {h}
              </span>
            ))}
            {eyeRow("right", "Right eye", "OD")}
            {eyeRow("left", "Left eye", "OS")}
          </div>
        </div>
        {eyeErrors.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-[13px] text-danger" role="alert">
            {Array.from(new Set(eyeErrors)).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[12px] text-muted">Use 0 or leave CYL blank if there is no cylinder. ADD applies to progressive and reading lenses.</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor={dualPd ? "f-pdRight" : "f-pd"}>Pupillary distance (PD, mm)</Label>
            <button type="button" className="mb-1.5 text-[12px] font-medium text-gold-deep underline-offset-2 hover:underline" onClick={() => setDualPd((v) => !v)}>
              {dualPd ? "Use single PD" : "I have two PD values"}
            </button>
          </div>
          {dualPd ? (
            <div className="grid grid-cols-2 gap-2">
              <Input id="f-pdRight" name="pdRight" inputMode="decimal" placeholder="Right 31.5" defaultValue={fmt(existing?.pdRight, false)} aria-invalid={fe("pdRight") ? true : undefined} />
              <Input name="pdLeft" inputMode="decimal" placeholder="Left 31.5" aria-label="Left PD" defaultValue={fmt(existing?.pdLeft, false)} aria-invalid={fe("pdLeft") ? true : undefined} />
            </div>
          ) : (
            <Input id="f-pd" name="pd" inputMode="decimal" placeholder="e.g. 63" defaultValue={fmt(existing?.pd, false)} aria-invalid={fe("pd") ? true : undefined} />
          )}
          <FieldError>{fe("pd") || fe("pdRight") || fe("pdLeft")}</FieldError>
        </div>
        <Field label="Prescription date" name="prescriptionDate" error={fe("prescriptionDate")}>
          {(p) => <Input {...p} type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={existing?.prescriptionDate ? new Date(existing.prescriptionDate).toISOString().slice(0, 10) : ""} />}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Patient name" name="customerName" error={fe("customerName")} required>
          {(p) => <Input {...p} autoComplete="name" defaultValue={existing?.customerName ?? defaults?.customerName ?? ""} />}
        </Field>
        <Field label="Mobile number" name="phone" error={fe("phone")} required>
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" defaultValue={existing?.phone ?? defaults?.phone ?? ""} />}
        </Field>
        <Field label="Email" name="email" error={fe("email")} required>
          {(p) => <Input {...p} type="email" autoComplete="email" defaultValue={existing?.email ?? defaults?.email ?? ""} />}
        </Field>
      </div>

      <Field label="Notes for our optician (optional)" name="notes" error={fe("notes")}>
        {(p) => <Textarea {...p} rows={2} maxLength={1000} placeholder="e.g. I use my glasses mostly for computer work" defaultValue={existing?.notes ?? ""} />}
      </Field>

      <div className="rounded-[var(--radius-lg)] border border-line bg-cream/60 p-4">
        <Checkbox
          name="consent"
          required
          label={
            <>
              I consent to ClearView Lenses securely storing and processing this prescription to verify and manufacture my lenses, as described in the{" "}
              <Link href="/legal/privacy-policy" target="_blank" className="font-medium text-gold-deep underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </>
          }
        />
        <FieldError>{fe("consent")}</FieldError>
        <p className="mt-3 flex items-start gap-2 text-[12.5px] text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-deep" />
          Stored privately and seen only by our verification team. We never interpret prescriptions automatically – a qualified optician checks every one before your lenses are made.
        </p>
      </div>

      <Button type="submit" size="lg" className="w-full sm:w-auto" loading={pending}>
        {submitLabel ?? (existing ? "Update prescription" : "Save prescription")}
      </Button>
    </form>
  );
}
