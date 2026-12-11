"use server";

import { revalidatePath } from "next/cache";
import { runAdmin } from "@/lib/actions/admin";
import { fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { updateEnquiryStatus } from "@/lib/services/admin/customers";
import { enquiryStatusSchema } from "@/lib/validation/admin/ops";

export async function updateEnquiryStatusAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("enquiries:manage", async ({ actor, ip }) => {
    const enquiryId = fd.get("enquiryId");
    const status = fd.get("status");
    const parsed = enquiryStatusSchema.safeParse({ enquiryId: typeof enquiryId === "string" ? enquiryId : undefined, status: typeof status === "string" ? status : undefined });
    if (!parsed.success) return fromZod(parsed.error);
    await updateEnquiryStatus({ ...parsed.data, actorId: actor.id, ip });
    revalidatePath("/admin/enquiries");
    return ok(undefined, "Enquiry updated");
  });
}
