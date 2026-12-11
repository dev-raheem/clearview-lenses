import { z } from "zod";

/** Optical prescription validation. Ranges are deliberately wide – a qualified optician verifies every prescription. */

const quarterStep = (v: number) => Math.abs(Math.round(v * 100) % 25) === 0;

const optionalNumber = z.preprocess((v) => {
  if (v === "" || v === null || v === undefined) return null;
  if (typeof v === "string") {
    const cleaned = v.trim().replace(/^\+/, "").replace("−", "-");
    if (cleaned === "" || cleaned.toLowerCase() === "plano" || cleaned.toLowerCase() === "pl") return 0;
    return Number(cleaned);
  }
  return v;
}, z.number().finite().nullable());

export const sphSchema = optionalNumber.refine((v) => v === null || (v >= -20 && v <= 20 && quarterStep(v)), {
  message: "SPH must be between −20.00 and +20.00 in 0.25 steps",
});
export const cylSchema = optionalNumber.refine((v) => v === null || (v >= -8 && v <= 8 && quarterStep(v)), {
  message: "CYL must be between −8.00 and +8.00 in 0.25 steps",
});
export const addSchema = optionalNumber.refine((v) => v === null || v === 0 || (v >= 0.5 && v <= 4 && quarterStep(v)), {
  message: "ADD must be between +0.50 and +4.00 in 0.25 steps",
});
export const axisSchema = optionalNumber.refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 180), {
  message: "AXIS must be a whole number from 0 to 180",
});
const pdSchema = optionalNumber.refine((v) => v === null || (v >= 40 && v <= 85 && Math.abs(Math.round(v * 10) % 5) === 0), {
  message: "PD must be between 40 and 85 mm (0.5 mm steps)",
});
const monoPdSchema = optionalNumber.refine((v) => v === null || (v >= 20 && v <= 42 && Math.abs(Math.round(v * 10) % 5) === 0), {
  message: "Monocular PD must be between 20 and 42 mm",
});

export const eyeSchema = z
  .object({ sph: sphSchema, cyl: cylSchema, axis: axisSchema, add: addSchema })
  .superRefine((eye, ctx) => {
    if (eye.cyl !== null && eye.cyl !== 0 && eye.axis === null) {
      ctx.addIssue({ code: "custom", path: ["axis"], message: "AXIS is required when CYL is entered" });
    }
    if ((eye.cyl === null || eye.cyl === 0) && eye.axis !== null && eye.axis !== 0) {
      ctx.addIssue({ code: "custom", path: ["cyl"], message: "Enter CYL when an AXIS is given" });
    }
  });

const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^(\+91)?[6-9]\d{9}$/.test(v), { message: "Enter a valid 10-digit Indian mobile number" });

export const prescriptionDetailsSchema = z
  .object({
    customerName: z.string().trim().min(2, "Enter the patient's name").max(120),
    phone: phoneSchema,
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    right: eyeSchema,
    left: eyeSchema,
    pd: pdSchema,
    pdRight: monoPdSchema,
    pdLeft: monoPdSchema,
    prescriptionDate: z
      .preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date().nullable())
      .refine((d) => d === null || d <= new Date(Date.now() + 24 * 3600 * 1000), { message: "Prescription date cannot be in the future" }),
    notes: z.string().trim().max(1000).optional().nullable(),
    consent: z.literal(true, { error: "Please consent to us handling your prescription" }),
  })
  .superRefine((v, ctx) => {
    if ((v.pdRight === null) !== (v.pdLeft === null)) {
      ctx.addIssue({ code: "custom", path: ["pdLeft"], message: "Enter both monocular PD values, or use a single PD" });
    }
  });

/** Manual entry requires SPH for both eyes (0.00 / plano is allowed). */
export const manualPrescriptionSchema = prescriptionDetailsSchema.superRefine((v, ctx) => {
  if (v.right.sph === null) ctx.addIssue({ code: "custom", path: ["right", "sph"], message: "Enter SPH for the right eye (use 0 for plano)" });
  if (v.left.sph === null) ctx.addIssue({ code: "custom", path: ["left", "sph"], message: "Enter SPH for the left eye (use 0 for plano)" });
});

export type PrescriptionDetails = z.infer<typeof prescriptionDetailsSchema>;

export const PRESCRIPTION_MAX_BYTES = 4 * 1024 * 1024; // stays below the 4.5 MB serverless request limit
export const PRESCRIPTION_MIME_TYPES = ["image/jpeg", "image/png", "application/pdf"] as const;

/** Parses the flat FormData field names used by the prescription form. */
export function prescriptionInputFromForm(form: FormData) {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : null;
  };
  return {
    customerName: get("customerName") ?? "",
    phone: get("phone") ?? "",
    email: get("email") ?? "",
    right: { sph: get("rightSph"), cyl: get("rightCyl"), axis: get("rightAxis"), add: get("rightAdd") },
    left: { sph: get("leftSph"), cyl: get("leftCyl"), axis: get("leftAxis"), add: get("leftAdd") },
    pd: get("pd"),
    pdRight: get("pdRight"),
    pdLeft: get("pdLeft"),
    prescriptionDate: get("prescriptionDate"),
    notes: get("notes"),
    consent: get("consent") === "on" || get("consent") === "true",
  };
}
