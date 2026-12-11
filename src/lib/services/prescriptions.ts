import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { sendEmail } from "@/lib/email/send";
import { UserFacingError } from "@/lib/actions/result";
import { can } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/session";
import { privateStorage } from "@/lib/storage";
import { detectFileType, safeFileName } from "@/lib/security/file-type";
import { PRESCRIPTION_MAX_BYTES, type PrescriptionDetails } from "@/lib/validation/prescription";
import type { PrescriptionStatus } from "@/generated/prisma/enums";
import { syncOrdersForPrescription } from "./orders";
import { getSettings } from "./settings";

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newReference() {
  let s = "RX-";
  for (let i = 0; i < 7; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return s;
}

export type UploadedFile = { name: string; bytes: Uint8Array };

async function storeFile(userId: string, file: UploadedFile) {
  if (file.bytes.byteLength === 0) throw new UserFacingError("The uploaded file is empty.");
  if (file.bytes.byteLength > PRESCRIPTION_MAX_BYTES) throw new UserFacingError("The file is too large. Maximum size is 4 MB.");
  const type = detectFileType(file.bytes);
  if (!type || type.mime === "image/webp") throw new UserFacingError("Only JPG, PNG or PDF files are accepted.");
  const key = `prescriptions/${userId}/${Date.now()}-${randomInt(1e9)}.${type.ext}`;
  await privateStorage().put(key, file.bytes, type.mime);
  return { fileKey: key, fileName: safeFileName(file.name), fileMimeType: type.mime, fileSize: file.bytes.byteLength };
}

function detailsToColumns(d: PrescriptionDetails) {
  return {
    customerName: d.customerName,
    phone: d.phone,
    email: d.email,
    rightSph: d.right.sph,
    rightCyl: d.right.cyl,
    rightAxis: d.right.axis,
    rightAdd: d.right.add,
    leftSph: d.left.sph,
    leftCyl: d.left.cyl,
    leftAxis: d.left.axis,
    leftAdd: d.left.add,
    pd: d.pd,
    pdRight: d.pdRight,
    pdLeft: d.pdLeft,
    prescriptionDate: d.prescriptionDate,
    notes: d.notes || null,
  };
}

export async function createPrescription(user: CurrentUser, details: PrescriptionDetails, file: UploadedFile | null) {
  const settings = await getSettings();
  const stored = file ? await storeFile(user.id, file) : null;
  const now = new Date();
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const rx = await db.prescription.create({
          data: {
            reference: newReference(),
            userId: user.id,
            source: stored ? "UPLOAD" : "MANUAL",
            ...detailsToColumns(details),
            ...(stored ?? {}),
            consentAt: now,
            retainUntil: new Date(now.getTime() + settings.prescriptionRetentionDays * 86400 * 1000),
            reviews: { create: { toStatus: "PENDING", reviewerId: null, internalNote: "Submitted by customer" } },
          },
          select: { id: true, reference: true, status: true },
        });
        await audit({ actorId: user.id, action: "prescription.submitted", entityType: "prescription", entityId: rx.id, metadata: { source: stored ? "UPLOAD" : "MANUAL" } });
        await sendEmail({ to: details.email, template: "prescriptionReceived", userId: user.id, related: { type: "prescription", id: rx.id }, data: { name: details.customerName, reference: rx.reference } });
        return rx;
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2002" && attempt < 2) continue;
        throw error;
      }
    }
    throw new Error("Could not allocate prescription reference");
  } catch (error) {
    if (stored) await privateStorage().remove(stored.fileKey).catch(() => undefined);
    throw error;
  }
}

/** Customers can correct a prescription while it is pending or flagged for correction. */
export async function updatePrescriptionByOwner(user: CurrentUser, id: string, details: PrescriptionDetails, file: UploadedFile | null) {
  const rx = await db.prescription.findFirst({ where: { id, userId: user.id } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  if (rx.status !== "PENDING" && rx.status !== "REQUIRES_CORRECTION") throw new UserFacingError("This prescription is already being reviewed and can no longer be edited.");
  const stored = file ? await storeFile(user.id, file) : null;
  await db.prescription.update({
    where: { id },
    data: {
      ...detailsToColumns(details),
      ...(stored ? { ...stored, source: "UPLOAD" as const, fileDeletedAt: null } : {}),
      status: "PENDING",
      consentAt: new Date(),
      reviews: { create: { fromStatus: rx.status, toStatus: "PENDING", internalNote: "Updated by customer" } },
    },
  });
  if (stored && rx.fileKey) await privateStorage().remove(rx.fileKey).catch(() => undefined);
  await audit({ actorId: user.id, action: "prescription.updated_by_customer", entityType: "prescription", entityId: id });
  await syncOrdersForPrescription(id, user.id);
}

export async function deletePrescriptionByOwner(user: CurrentUser, id: string) {
  const rx = await db.prescription.findFirst({ where: { id, userId: user.id }, include: { _count: { select: { orderItems: true } } } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  if (rx._count.orderItems > 0) throw new UserFacingError("This prescription is linked to an order and is kept for that order's records.");
  if (rx.fileKey) await privateStorage().remove(rx.fileKey).catch(() => undefined);
  await db.prescription.delete({ where: { id } });
  await audit({ actorId: user.id, action: "prescription.deleted_by_customer", entityType: "prescription", entityId: id });
}

export async function listPrescriptionsForUser(userId: string) {
  return db.prescription.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      reference: true,
      status: true,
      source: true,
      customerName: true,
      createdAt: true,
      prescriptionDate: true,
      fileName: true,
      fileMimeType: true,
      fileDeletedAt: true,
      customerMessage: true,
      rightSph: true,
      rightCyl: true,
      rightAxis: true,
      rightAdd: true,
      leftSph: true,
      leftCyl: true,
      leftAxis: true,
      leftAdd: true,
      pd: true,
      pdRight: true,
      pdLeft: true,
      notes: true,
      phone: true,
      email: true,
      _count: { select: { orderItems: true } },
    },
  });
}

/**
 * Issues a short-lived signed URL for a prescription file after checking that the actor is the
 * owner or a staff member with the prescriptions:files permission. Every access is audited.
 */
export async function getPrescriptionFileUrl(actor: CurrentUser, prescriptionId: string, opts: { download?: boolean; ipAddress?: string | null } = {}) {
  const rx = await db.prescription.findUnique({ where: { id: prescriptionId }, select: { id: true, userId: true, fileKey: true, fileName: true, fileMimeType: true, fileDeletedAt: true, reference: true } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  const isOwner = rx.userId === actor.id;
  if (!isOwner && !can(actor.role, "prescriptions:files")) throw new UserFacingError("You are not allowed to open this file.");
  if (!rx.fileKey || rx.fileDeletedAt) throw new UserFacingError("No file is stored for this prescription.");
  const url = await privateStorage().signedUrl(rx.fileKey, {
    ttlSeconds: 60,
    downloadName: opts.download ? `${rx.reference}-${rx.fileName ?? "prescription"}` : undefined,
    mimeType: rx.fileMimeType ?? undefined,
  });
  await audit({ actorId: actor.id, action: opts.download ? "prescription.file_downloaded" : "prescription.file_viewed", entityType: "prescription", entityId: rx.id, ipAddress: opts.ipAddress });
  return url;
}

// ───────────── Staff review ─────────────

export const REVIEW_TRANSITIONS: Record<PrescriptionStatus, PrescriptionStatus[]> = {
  PENDING: ["UNDER_REVIEW", "VERIFIED", "REQUIRES_CORRECTION", "REJECTED"],
  UNDER_REVIEW: ["VERIFIED", "REQUIRES_CORRECTION", "REJECTED", "PENDING"],
  REQUIRES_CORRECTION: ["UNDER_REVIEW", "VERIFIED", "REJECTED", "PENDING"],
  VERIFIED: ["UNDER_REVIEW", "REQUIRES_CORRECTION"],
  REJECTED: ["UNDER_REVIEW"],
};

export async function reviewPrescription(
  actor: CurrentUser,
  input: { id: string; status: PrescriptionStatus; internalNote?: string | null; customerMessage?: string | null; ipAddress?: string | null },
) {
  if (!can(actor.role, "prescriptions:review")) throw new UserFacingError("You are not allowed to review prescriptions.");
  const rx = await db.prescription.findUnique({ where: { id: input.id } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  if (rx.status === input.status && !input.internalNote) return rx;
  if (rx.status !== input.status && !REVIEW_TRANSITIONS[rx.status].includes(input.status)) {
    throw new UserFacingError(`Cannot change a prescription from ${rx.status} to ${input.status}.`);
  }
  if ((input.status === "REQUIRES_CORRECTION" || input.status === "REJECTED") && !input.customerMessage?.trim()) {
    throw new UserFacingError("Please write a message for the customer explaining what is needed.");
  }
  if (input.status === "VERIFIED" && rx.source === "MANUAL" && rx.rightSph === null && rx.leftSph === null) {
    throw new UserFacingError("Cannot verify a manual prescription without power values.");
  }

  const updated = await db.prescription.update({
    where: { id: rx.id },
    data: {
      status: input.status,
      verifiedAt: input.status === "VERIFIED" ? new Date() : rx.status === "VERIFIED" ? null : rx.verifiedAt,
      customerMessage: input.status === "REQUIRES_CORRECTION" || input.status === "REJECTED" ? input.customerMessage!.trim() : input.status === "VERIFIED" ? null : rx.customerMessage,
      assignedToId: rx.assignedToId ?? actor.id,
      reviews: {
        create: {
          reviewerId: actor.id,
          fromStatus: rx.status,
          toStatus: input.status,
          internalNote: input.internalNote?.trim() || null,
          customerMessage: input.customerMessage?.trim() || null,
        },
      },
    },
  });
  await audit({ actorId: actor.id, action: "prescription.reviewed", entityType: "prescription", entityId: rx.id, metadata: { from: rx.status, to: input.status }, ipAddress: input.ipAddress });

  if (rx.status !== input.status) {
    const common = { to: rx.email, userId: rx.userId, related: { type: "prescription", id: rx.id } };
    if (input.status === "VERIFIED") await sendEmail({ ...common, template: "prescriptionVerified", data: { name: rx.customerName, reference: rx.reference } });
    if (input.status === "REQUIRES_CORRECTION" || input.status === "REJECTED") {
      await sendEmail({ ...common, template: "prescriptionCorrection", data: { name: rx.customerName, reference: rx.reference, message: input.customerMessage } });
    }
    await syncOrdersForPrescription(rx.id, actor.id);
  }
  return updated;
}

export async function addPrescriptionNote(actor: CurrentUser, id: string, note: string) {
  if (!can(actor.role, "prescriptions:review")) throw new UserFacingError("You are not allowed to review prescriptions.");
  const rx = await db.prescription.findUnique({ where: { id }, select: { status: true } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  await db.prescriptionReview.create({ data: { prescriptionId: id, reviewerId: actor.id, fromStatus: rx.status, toStatus: rx.status, internalNote: note.trim().slice(0, 2000) } });
}

export async function assignPrescription(actor: CurrentUser, id: string, assigneeId: string | null) {
  if (!can(actor.role, "prescriptions:review")) throw new UserFacingError("You are not allowed to assign prescriptions.");
  if (assigneeId) {
    const assignee = await db.user.findUnique({ where: { id: assigneeId }, select: { role: true, isActive: true } });
    if (!assignee || !assignee.isActive || !can(assignee.role, "prescriptions:review")) throw new UserFacingError("That staff member cannot review prescriptions.");
  }
  await db.prescription.update({ where: { id }, data: { assignedToId: assigneeId } });
  await audit({ actorId: actor.id, action: "prescription.assigned", entityType: "prescription", entityId: id, metadata: { assigneeId } });
}

/**
 * Retention: after `retainUntil`, files are deleted from storage and power values are cleared,
 * unless the prescription is still linked to an open order.
 */
export async function purgeExpiredPrescriptions(now = new Date()) {
  const expired = await db.prescription.findMany({
    where: {
      retainUntil: { lt: now },
      OR: [{ fileKey: { not: null }, fileDeletedAt: null }, { rightSph: { not: null } }, { leftSph: { not: null } }],
      orderItems: { none: { order: { status: { notIn: ["DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"] } } } },
    },
    select: { id: true, fileKey: true },
    take: 200,
  });
  let purged = 0;
  for (const rx of expired) {
    if (rx.fileKey) await privateStorage().remove(rx.fileKey).catch(() => undefined);
    await db.prescription.update({
      where: { id: rx.id },
      data: {
        fileKey: null,
        fileDeletedAt: new Date(),
        rightSph: null, rightCyl: null, rightAxis: null, rightAdd: null,
        leftSph: null, leftCyl: null, leftAxis: null, leftAdd: null,
        pd: null, pdRight: null, pdLeft: null, notes: null,
      },
    });
    purged++;
  }
  if (purged) await audit({ action: "prescription.retention_purge", entityType: "prescription", metadata: { count: purged } });
  return { purged };
}
