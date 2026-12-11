vi.mock("next/headers", async () => (await import("../support/next-mocks")).nextHeaders);
vi.mock("next/cache", async () => (await import("../support/next-mocks")).nextCache);
vi.mock("@/lib/auth/session", async () => (await import("../support/next-mocks")).session);

import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addToCartAction } from "@/lib/actions/cart";
import { placeOrder } from "@/lib/services/orders";
import {
  createPrescription,
  deletePrescriptionByOwner,
  getPrescriptionFileUrl,
  purgeExpiredPrescriptions,
  reviewPrescription,
  updatePrescriptionByOwner,
} from "@/lib/services/prescriptions";
import { GET as signedFile } from "@/app/api/files/signed/route";
import { GET as retentionCron, POST as retentionSchedule } from "@/app/api/cron/prescription-retention/route";
import { resetRequestState, setCurrentUser, setRequestHeaders } from "../support/next-mocks";
import { ADDRESS, createUser, MANUAL_RX, PNG_BYTES, productBySlug } from "../support/factories";

const storageRoot = path.resolve(process.env.STORAGE_LOCAL_ROOT ?? "./storage-test", "private");
const onDisk = (key: string) => existsSync(path.join(storageRoot, key));

beforeEach(() => resetRequestState());

async function uploaded() {
  const owner = await createUser();
  const rx = await createPrescription(owner, MANUAL_RX, { name: "scan.png", bytes: PNG_BYTES });
  const row = await db.prescription.findUniqueOrThrow({ where: { id: rx.id } });
  return { owner, rx, row };
}

describe("prescription storage", () => {
  it("stores uploads privately with consent, retention and an audit entry", async () => {
    const { owner, rx, row } = await uploaded();
    expect(rx.status).toBe("PENDING");
    expect(row.userId).toBe(owner.id);
    expect(row.source).toBe("UPLOAD");
    expect(row.fileMimeType).toBe("image/png");
    expect(row.fileKey).toMatch(new RegExp(`^prescriptions/${owner.id}/\\d+-\\d+\\.png$`));
    expect(onDisk(row.fileKey!)).toBe(true);
    // Files live outside /public: nothing under the web root points at them.
    expect(row.fileKey).not.toContain("public");
    expect(row.consentAt).toBeInstanceOf(Date);
    expect(row.retainUntil!.getTime()).toBeGreaterThan(Date.now());
    const log = await db.auditLog.findFirst({ where: { entityId: rx.id, action: "prescription.submitted" } });
    expect(log).toBeTruthy();
    // The audit metadata never contains the prescription values themselves.
    expect(JSON.stringify(log?.metadata)).not.toContain("-2.25");
  });

  it("rejects files that are not JPG, PNG or PDF, whatever their name says", async () => {
    const owner = await createUser();
    const fake = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    await expect(createPrescription(owner, MANUAL_RX, { name: "scan.png", bytes: fake })).rejects.toThrow("Only JPG, PNG or PDF files are accepted.");
    await expect(createPrescription(owner, MANUAL_RX, { name: "empty.pdf", bytes: new Uint8Array() })).rejects.toThrow("The uploaded file is empty.");
    const tooBig = new Uint8Array(4 * 1024 * 1024 + 1);
    tooBig.set(PNG_BYTES);
    await expect(createPrescription(owner, MANUAL_RX, { name: "big.png", bytes: tooBig })).rejects.toThrow("too large");
    expect(await db.prescription.count({ where: { userId: owner.id } })).toBe(0);
  });

  it("lets the owner delete an unused prescription and its file", async () => {
    const { owner, rx, row } = await uploaded();
    const stranger = await createUser();
    await expect(deletePrescriptionByOwner(stranger, rx.id)).rejects.toThrow("Prescription not found.");
    await deletePrescriptionByOwner(owner, rx.id);
    expect(await db.prescription.findUnique({ where: { id: rx.id } })).toBeNull();
    expect(onDisk(row.fileKey!)).toBe(false);
  });
});

describe("signed file access", () => {
  it("issues short-lived links to the owner and to prescription verifiers only", async () => {
    const { owner, rx } = await uploaded();
    const verifier = await createUser("PRESCRIPTION_VERIFIER");
    const stranger = await createUser();
    const admin = await createUser("ADMIN");
    const orderManager = await createUser("ORDER_MANAGER");

    const ownerUrl = await getPrescriptionFileUrl(owner, rx.id);
    expect(ownerUrl).toMatch(/^\/api\/files\/signed\?token=/);
    expect(await getPrescriptionFileUrl(verifier, rx.id)).toMatch(/^\/api\/files\/signed\?token=/);

    for (const actor of [stranger, admin, orderManager]) {
      await expect(getPrescriptionFileUrl(actor, rx.id)).rejects.toThrow("You are not allowed to open this file.");
    }
    const views = await db.auditLog.count({ where: { entityId: rx.id, action: "prescription.file_viewed" } });
    expect(views).toBe(2);
  });

  it("serves the file for a valid token with private, no-store headers", async () => {
    const { owner, rx } = await uploaded();
    const url = await getPrescriptionFileUrl(owner, rx.id);
    const res = await signedFile(new Request(`http://localhost${url}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("refuses tampered and expired tokens", async () => {
    const { owner, rx } = await uploaded();
    const url = await getPrescriptionFileUrl(owner, rx.id);
    const token = new URL(`http://localhost${url}`).searchParams.get("token")!;
    const tampered = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    expect((await signedFile(new Request(`http://localhost/api/files/signed?token=${encodeURIComponent(tampered)}`))).status).toBe(403);
    expect((await signedFile(new Request("http://localhost/api/files/signed"))).status).toBe(403);

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 61_000);
      expect((await signedFile(new Request(`http://localhost${url}`))).status).toBe(403);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("prescription review", () => {
  it("only lets verifiers and owners review, and enforces allowed transitions", async () => {
    const { rx } = await uploaded();
    const verifier = await createUser("PRESCRIPTION_VERIFIER");
    const admin = await createUser("ADMIN");
    const customer = await createUser();

    for (const actor of [admin, customer]) {
      await expect(reviewPrescription(actor, { id: rx.id, status: "VERIFIED" })).rejects.toThrow("You are not allowed to review prescriptions.");
    }
    await expect(reviewPrescription(verifier, { id: rx.id, status: "REQUIRES_CORRECTION" })).rejects.toThrow("write a message for the customer");
    await expect(reviewPrescription(verifier, { id: rx.id, status: "REJECTED", customerMessage: "   " })).rejects.toThrow("write a message for the customer");

    await reviewPrescription(verifier, { id: rx.id, status: "UNDER_REVIEW" });
    const flagged = await reviewPrescription(verifier, { id: rx.id, status: "REQUIRES_CORRECTION", customerMessage: "Please upload a clearer photo." });
    expect(flagged.customerMessage).toBe("Please upload a clearer photo.");
    expect(flagged.assignedToId).toBe(verifier.id);

    const verified = await reviewPrescription(verifier, { id: rx.id, status: "VERIFIED", internalNote: "Checked against original." });
    expect(verified.verifiedAt).toBeInstanceOf(Date);
    expect(verified.customerMessage).toBeNull();

    // VERIFIED → REJECTED is not a permitted transition.
    await expect(reviewPrescription(verifier, { id: rx.id, status: "REJECTED", customerMessage: "No" })).rejects.toThrow("Cannot change a prescription from VERIFIED to REJECTED.");

    const history = await db.prescriptionReview.findMany({ where: { prescriptionId: rx.id }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.toStatus)).toEqual(["PENDING", "UNDER_REVIEW", "REQUIRES_CORRECTION", "VERIFIED"]);
    expect(history.at(-1)?.reviewerId).toBe(verifier.id);
  });

  it("refuses to verify a manual prescription with no power values", async () => {
    const owner = await createUser();
    const verifier = await createUser("PRESCRIPTION_VERIFIER");
    const blank = { ...MANUAL_RX, right: { sph: null, cyl: null, axis: null, add: null }, left: { sph: null, cyl: null, axis: null, add: null } };
    const rx = await createPrescription(owner, blank, null);
    await expect(reviewPrescription(verifier, { id: rx.id, status: "VERIFIED" })).rejects.toThrow("without power values");
  });

  it("lets customers correct a flagged prescription but not one that is verified", async () => {
    const { owner, rx } = await uploaded();
    const verifier = await createUser("PRESCRIPTION_VERIFIER");
    await reviewPrescription(verifier, { id: rx.id, status: "REQUIRES_CORRECTION", customerMessage: "Axis is missing." });
    await updatePrescriptionByOwner(owner, rx.id, { ...MANUAL_RX, right: { ...MANUAL_RX.right, axis: 175 } }, null);
    const updated = await db.prescription.findUniqueOrThrow({ where: { id: rx.id } });
    expect(updated.status).toBe("PENDING");
    expect(updated.rightAxis).toBe(175);

    await reviewPrescription(verifier, { id: rx.id, status: "VERIFIED" });
    await expect(updatePrescriptionByOwner(owner, rx.id, MANUAL_RX, null)).rejects.toThrow("can no longer be edited");
  });

  it("moves a COD order through the prescription stages as the review progresses", async () => {
    const { owner, rx } = await uploaded();
    const verifier = await createUser("PRESCRIPTION_VERIFIER");
    setCurrentUser(owner);
    const p = await productBySlug("clearview-single-vision");
    expect((await addToCartAction({ productId: p.id, prescriptionId: rx.id })).ok).toBe(true);
    const placed = await placeOrder(owner, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: randomUUID() });

    const status = async () => (await db.order.findUniqueOrThrow({ where: { orderNumber: placed.orderNumber } })).status;
    // Submitted prescription: the order waits on the store.
    expect(await status()).toBe("PRESCRIPTION_UNDER_REVIEW");
    // Correction requested: the order waits on the customer.
    await reviewPrescription(verifier, { id: rx.id, status: "REQUIRES_CORRECTION", customerMessage: "Please re-upload." });
    expect(await status()).toBe("PRESCRIPTION_PENDING");
    await reviewPrescription(verifier, { id: rx.id, status: "VERIFIED" });
    expect(await status()).toBe("PRESCRIPTION_VERIFIED");

    const order = await db.order.findUniqueOrThrow({ where: { orderNumber: placed.orderNumber }, include: { statusHistory: true } });
    expect(order.statusHistory.map((h) => h.toStatus)).toEqual(expect.arrayContaining(["PRESCRIPTION_PENDING", "PRESCRIPTION_VERIFIED"]));
    // A prescription that is part of an order is kept for that order's records.
    await expect(deletePrescriptionByOwner(owner, rx.id)).rejects.toThrow("linked to an order");
  });
});

describe("retention", () => {
  it("purges expired files and values, keeping prescriptions on open orders", async () => {
    const expired = await uploaded();
    const onOpenOrder = await uploaded();
    setCurrentUser(onOpenOrder.owner);
    const p = await productBySlug("clearview-single-vision");
    await addToCartAction({ productId: p.id, prescriptionId: onOpenOrder.rx.id });
    await placeOrder(onOpenOrder.owner, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: randomUUID() });

    const past = new Date(Date.now() - 86400_000);
    await db.prescription.updateMany({ where: { id: { in: [expired.rx.id, onOpenOrder.rx.id] } }, data: { retainUntil: past } });

    await purgeExpiredPrescriptions();

    const gone = await db.prescription.findUniqueOrThrow({ where: { id: expired.rx.id } });
    expect(gone.fileKey).toBeNull();
    expect(gone.fileDeletedAt).toBeInstanceOf(Date);
    expect(gone.rightSph).toBeNull();
    expect(gone.pd).toBeNull();
    expect(onDisk(expired.row.fileKey!)).toBe(false);

    const kept = await db.prescription.findUniqueOrThrow({ where: { id: onOpenOrder.rx.id } });
    expect(kept.fileKey).toBe(onOpenOrder.row.fileKey);
    expect(kept.rightSph).not.toBeNull();
    expect(onDisk(onOpenOrder.row.fileKey!)).toBe(true);
  });

  it("only runs the retention job with the cron secret", async () => {
    expect((await retentionCron()).status).toBe(401);
    setRequestHeaders({ authorization: "Bearer wrong-secret-value" });
    expect((await retentionCron()).status).toBe(401);
    setRequestHeaders({ authorization: `Bearer ${process.env.CRON_SECRET}` });
    const res = await retentionCron();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  describe("Vercel schedule entry point", () => {
    const dispatch = (overrides: Record<string, string> = {}) =>
      new Request("http://localhost/api/cron/prescription-retention", {
        method: "POST",
        headers: {
          "ce-specversion": "1.0",
          "ce-type": "com.vercel.schedule.v1beta",
          "ce-source": "vercel-schedules",
          "ce-id": `exec_${randomUUID()}`,
          "ce-vssscheduledat": new Date().toISOString(),
          "ce-vssscheduleid": "sched_test",
          "ce-vssschedulename": "prescription-retention",
          "ce-vssnamespace": "default",
          "ce-vssschedulesource": "static",
          "ce-vssexpression": "30 2 * * *",
          ...overrides,
        },
      });

    afterEach(() => vi.unstubAllEnvs());

    it("is refused outside Vercel, where the scheduler headers could be forged", async () => {
      vi.stubEnv("VERCEL", "");
      expect((await retentionSchedule(dispatch())).status).toBe(404);
    });

    it("runs the purge for a scheduler dispatch on Vercel and rejects anything else", async () => {
      vi.stubEnv("VERCEL", "1");
      const expired = await uploaded();
      await db.prescription.update({ where: { id: expired.rx.id }, data: { retainUntil: new Date(Date.now() - 86400_000) } });

      expect((await retentionSchedule(new Request("http://localhost/api/cron/prescription-retention", { method: "POST" }))).status).toBe(400);
      expect((await retentionSchedule(dispatch({ "ce-type": "com.example.other" }))).status).toBe(400);
      expect(onDisk(expired.row.fileKey!)).toBe(true);

      expect((await retentionSchedule(dispatch())).status).toBe(200);
      expect(onDisk(expired.row.fileKey!)).toBe(false);
      expect((await db.prescription.findUniqueOrThrow({ where: { id: expired.rx.id } })).fileDeletedAt).toBeInstanceOf(Date);
    });
  });
});
