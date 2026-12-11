"use server";

import { revalidatePath } from "next/cache";
import { runAdmin } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { addCustomerNote, deleteCustomerNote } from "@/lib/services/admin/customers";
import { customerNoteSchema } from "@/lib/validation/admin/ops";

export async function addCustomerNoteAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("customers:write", async ({ actor, ip }) => {
    const customerId = fd.get("customerId");
    const body = fd.get("body");
    const parsed = customerNoteSchema.safeParse({ customerId: typeof customerId === "string" ? customerId : undefined, body: typeof body === "string" ? body : undefined });
    if (!parsed.success) return fromZod(parsed.error);
    const customer = await addCustomerNote({ ...parsed.data, actorId: actor.id, ip });
    revalidatePath(`/admin/customers/${customer.id}`);
    return ok(undefined, "Note added");
  });
}

/** Bound with the note id on the server page: `deleteCustomerNoteAction.bind(null, note.id)`. */
export async function deleteCustomerNoteAction(noteId: string): Promise<ActionResult> {
  return runAdmin("customers:write", async ({ actor, ip }) => {
    if (typeof noteId !== "string" || noteId.length === 0 || noteId.length > 64) return fail("Invalid note.");
    const note = await deleteCustomerNote({ noteId, actorId: actor.id, ip });
    revalidatePath(`/admin/customers/${note.customerId}`);
    return ok(undefined, "Note deleted");
  });
}
