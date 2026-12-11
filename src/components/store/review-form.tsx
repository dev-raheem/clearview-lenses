"use client";

import * as React from "react";
import { CircleCheck, Star } from "lucide-react";
import { submitReviewAction } from "@/lib/actions/store";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export function ReviewForm({ productId }: { productId: string }) {
  const [state, action, pending] = React.useActionState(submitReviewAction, null);
  const [rating, setRating] = React.useState(0);
  const [hover, setHover] = React.useState(0);

  if (state?.ok) {
    return (
      <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-success/20 bg-success-soft p-5 text-sm text-success" role="status">
        <CircleCheck className="size-5 shrink-0" /> {state.message}
      </div>
    );
  }
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-4 rounded-[var(--radius-lg)] border border-line p-5">
      <p className="font-display font-bold">Write a review</p>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating || ""} />
      {state && !state.ok && !state.fieldErrors && <FormAlert>{state.error}</FormAlert>}
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink-3" id="rating-label">
          Your rating<span className="ml-0.5 text-gold-deep">*</span>
        </p>
        <div className="flex gap-1" role="radiogroup" aria-labelledby="rating-label" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(n)}
              onClick={() => setRating(n)}
              className="p-0.5"
            >
              <Star className={cn("size-7 transition", n <= (hover || rating) ? "fill-gold text-gold" : "fill-line text-line")} />
            </button>
          ))}
        </div>
        {err("rating") && <p className="mt-1 text-xs text-danger">{err("rating")}</p>}
      </div>
      <Field label="Title (optional)" name="title" error={err("title")}>
        {(p) => <Input {...p} name="title" maxLength={120} />}
      </Field>
      <Field label="Your review" name="body" error={err("body")} required>
        {(p) => <Textarea {...p} name="body" rows={4} maxLength={2000} required />}
      </Field>
      <Button type="submit" loading={pending}>
        Submit review
      </Button>
      <p className="text-xs text-muted">Reviews are published after moderation.</p>
    </form>
  );
}
