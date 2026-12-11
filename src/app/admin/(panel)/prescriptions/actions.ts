"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { bool, optStr, runAdmin, str } from "@/lib/actions/admin";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { audit } from "@/lib/audit";
import { addPrescriptionNote, assignPrescription, reviewPrescription } from "@/lib/services/prescriptions";

// Never log or audit prescription values or the free-text of notes and messages.

const idSchema = z.string().min(1).max(64);
const statusSchema = z.enum(["PENDING", "UNDER_REVIEW", "VERIFIED", "REQUIRES_CORRECTION", "REJECTED"]);

const SUCCESS: Record<z.infer<typeof statusSchema>, string> = {
  PENDING: "Moved back to pending",
  UNDER_REVIEW: "Marked as under review",
  VERIFIED: "Prescription verified – the customer has been notified",
  REQUIRES_CORRECTION: "Correction requested – the customer has been notified",
  REJECTED: "Prescription rejected – the customer has been notified",
};

export async function reviewPrescriptionAction(id: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("prescriptions:review", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Prescription not found.");
    const status = statusSchema.safeParse(str(fd, "status"));
    if (!status.success) return fail("Choose a valid status.");
    const internalNote = optStr(fd, "internalNote");
    const customerMessage = optStr(fd, "customerMessage");

    if (internalNote && internalNote.length > 2000) return fail("The internal note is too long.", { internalNote: "Keep it under 2,000 characters" });
    if (customerMessage && customerMessage.length > 1000) return fail("The message is too long.", { customerMessage: "Keep it under 1,000 characters" });
    if ((status.data === "REQUIRES_CORRECTION" || status.data === "REJECTED") && (!customerMessage || customerMessage.length < 10)) {
      return fail("Tell the customer what is needed.", { customerMessage: "Write a clear message for the customer (at least 10 characters)" });
    }
    if (status.data === "VERIFIED" && !bool(fd, "confirmChecked")) {
      return fail("Confirm that you checked every value against the original.", { confirmChecked: "Required before verifying" });
    }

    await reviewPrescription(actor, { id, status: status.data, internalNote, customerMessage, ipAddress: ip });
    refresh();
    return ok(undefined, SUCCESS[status.data]);
  });
}

export async function addPrescriptionNoteAction(id: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("prescriptions:review", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Prescription not found.");
    const note = str(fd, "note");
    if (note.length < 2) return fail("Write a note first.", { note: "Write a note" });
    if (note.length > 2000) return fail("The note is too long.", { note: "Keep it under 2,000 characters" });
    await addPrescriptionNote(actor, id, note);
    await audit({ actorId: actor.id, action: "prescription.note_added", entityType: "prescription", entityId: id, ipAddress: ip });
    refresh();
    return ok(undefined, "Internal note added");
  });
}

export async function assignPrescriptionAction(id: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("prescriptions:review", async ({ actor }) => {
    if (!idSchema.safeParse(id).success) return fail("Prescription not found.");
    const assigneeId = optStr(fd, "assigneeId");
    if (assigneeId && !idSchema.safeParse(assigneeId).success) return fail("Choose a staff member.");
    await assignPrescription(actor, id, assigneeId);
    refresh();
    return ok(undefined, assigneeId ? (assigneeId === actor.id ? "Assigned to you" : "Prescription assigned") : "Assignment cleared");
  });
}
