import { z } from "zod";
import { EnquiryStatus, OrderStatus } from "@/generated/prisma/enums";

const id = z.string().trim().min(1, "Missing record id").max(64);

export const orderStatusChangeSchema = z.object({
  orderId: id,
  to: z.enum(OrderStatus, { message: "Choose a valid status" }),
  note: z.string().trim().max(500, "Keep the note under 500 characters").optional().transform((v) => (v ? v : null)),
});

export const orderNoteSchema = z.object({
  orderId: id,
  body: z.string().trim().min(2, "Write a short note").max(2000, "Keep the note under 2000 characters"),
});

/** z.url() accepts javascript: and other schemes, so tracking links are restricted to http(s). */
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), "Use a full link starting with https://")
  .refine((v) => {
    try {
      new URL(v);
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid link");

export const trackingSchema = z
  .object({
    orderId: id,
    carrier: z.string().trim().max(80).optional().transform((v) => v || null),
    trackingNumber: z.string().trim().max(80).optional().transform((v) => v || null),
    trackingUrl: z.union([z.literal(""), httpUrl]).optional().transform((v) => v || null),
  })
  .refine((v) => v.carrier || v.trackingNumber || v.trackingUrl, { message: "Enter at least a carrier or tracking number", path: ["carrier"] });

export const customerNoteSchema = z.object({
  customerId: id,
  body: z.string().trim().min(2, "Write a short note").max(2000, "Keep the note under 2000 characters"),
});

export const enquiryStatusSchema = z.object({
  enquiryId: id,
  status: z.enum(EnquiryStatus, { message: "Choose a valid status" }),
});

export const REPORT_RANGES = ["7d", "30d", "90d", "12m"] as const;
export type ReportRange = (typeof REPORT_RANGES)[number];

export function parseRange(value: unknown, fallback: ReportRange = "30d"): ReportRange {
  return typeof value === "string" && (REPORT_RANGES as readonly string[]).includes(value) ? (value as ReportRange) : fallback;
}
