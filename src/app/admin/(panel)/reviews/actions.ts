"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { runAdmin } from "@/lib/actions/admin";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export async function moderateReview(reviewId: string, status: (typeof STATUSES)[number]): Promise<ActionResult> {
  return runAdmin("reviews:moderate", async ({ actor, ip }) => {
    if (!STATUSES.includes(status)) return fail("Invalid review status.");
    const review = await db.review.findUnique({ where: { id: reviewId }, select: { status: true, productId: true, rating: true } });
    if (!review) return fail("Review not found.");
    if (review.status === status) return ok(undefined, "No change");
    await db.review.update({ where: { id: reviewId }, data: { status } });
    await audit({ actorId: actor.id, action: `review.${status.toLowerCase()}`, entityType: "Review", entityId: reviewId, metadata: { from: review.status, to: status, productId: review.productId, rating: review.rating }, ipAddress: ip });
    updateTag(TAGS.reviews);
    return ok(undefined, status === "APPROVED" ? "Review approved and published" : status === "REJECTED" ? "Review rejected" : "Review moved back to pending");
  });
}

export async function deleteReview(reviewId: string): Promise<ActionResult> {
  return runAdmin("reviews:moderate", async ({ actor, ip }) => {
    const review = await db.review.findUnique({ where: { id: reviewId }, select: { status: true, productId: true, rating: true } });
    if (!review) return fail("Review not found.");
    await db.$transaction(async (tx) => {
      await tx.review.delete({ where: { id: reviewId } });
      await audit({ actorId: actor.id, action: "review.delete", entityType: "Review", entityId: reviewId, metadata: { status: review.status, productId: review.productId, rating: review.rating }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.reviews);
    return ok(undefined, "Review deleted");
  });
}
