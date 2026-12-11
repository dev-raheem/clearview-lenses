"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { bool, optStr, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { createPage, deletePage, updatePage } from "@/lib/services/admin/content";
import { pageSchema } from "@/lib/validation/admin/content";

const idSchema = z.string().min(1).max(64);
const SLUG_TAKEN = { slug: "Another page already uses this slug" };

function parsePage(fd: FormData) {
  return pageSchema.safeParse({
    slug: str(fd, "slug"),
    title: str(fd, "title"),
    // Keep the author's line breaks and indentation – only trim the ends.
    body: typeof fd.get("body") === "string" ? String(fd.get("body")) : "",
    seoTitle: optStr(fd, "seoTitle"),
    seoDescription: optStr(fd, "seoDescription"),
    isPublished: bool(fd, "isPublished"),
  });
}

export async function createPageAction(_prev: ActionResult<{ id: string }> | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return runAdmin<{ id: string }>("content:write", async ({ actor, ip }) => {
    const parsed = parsePage(fd);
    if (!parsed.success) return fromZod(parsed.error);
    const res = await createPage(actor, parsed.data, ip);
    if (!res.ok) return fail("That slug is already in use.", SLUG_TAKEN);
    updateTag(TAGS.pages);
    return ok({ id: res.id }, "Page created");
  });
}

export async function updatePageAction(id: string, _prev: ActionResult<{ id: string }> | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return runAdmin<{ id: string }>("content:write", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Page not found.");
    const parsed = parsePage(fd);
    if (!parsed.success) return fromZod(parsed.error);
    const res = await updatePage(actor, id, parsed.data, ip);
    if (!res.ok) return fail("That slug is already in use.", SLUG_TAKEN);
    updateTag(TAGS.pages);
    refresh();
    return ok({ id }, "Page saved");
  });
}

export async function deletePageAction(id: string): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Page not found.");
    await deletePage(actor, id, ip);
    updateTag(TAGS.pages);
    return ok(undefined, "Page deleted");
  });
}
