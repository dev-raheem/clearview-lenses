import "server-only";
import { NextResponse } from "next/server";
import { manualPrescriptionSchema, prescriptionDetailsSchema, prescriptionInputFromForm, type PrescriptionDetails } from "@/lib/validation/prescription";
import { zodFieldErrors } from "@/lib/actions/result";
import type { UploadedFile } from "./prescriptions";

/** Parses and validates the multipart prescription form shared by create and update routes. */
export async function parsePrescriptionRequest(
  request: Request,
  opts: { fileRequired: boolean | "auto" },
): Promise<{ ok: true; details: PrescriptionDetails; file: UploadedFile | null } | { ok: false; response: NextResponse }> {
  const form = await request.formData().catch(() => null);
  if (!form) return { ok: false, response: NextResponse.json({ error: "Invalid form submission" }, { status: 400 }) };

  const mode = form.get("mode") === "upload" ? "upload" : "manual";
  const rawFile = form.get("file");
  const file = rawFile instanceof File && rawFile.size > 0 ? rawFile : null;

  const needsFile = opts.fileRequired === "auto" ? mode === "upload" : opts.fileRequired;
  if (needsFile && !file) {
    return { ok: false, response: NextResponse.json({ error: "Please choose a JPG, PNG or PDF file.", fieldErrors: { file: "Please choose a file" } }, { status: 422 }) };
  }

  const schema = mode === "manual" ? manualPrescriptionSchema : prescriptionDetailsSchema;
  const parsed = schema.safeParse(prescriptionInputFromForm(form));
  if (!parsed.success) {
    return { ok: false, response: NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) }, { status: 422 }) };
  }
  return { ok: true, details: parsed.data, file: file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null };
}
