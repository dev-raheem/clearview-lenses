"use client";

import * as React from "react";
import { ArrowRight, Check } from "lucide-react";
import { subscribeNewsletterAction } from "@/lib/actions/store";

export function NewsletterForm() {
  const [state, action, pending] = React.useActionState(subscribeNewsletterAction, null);
  if (state?.ok) {
    return (
      <p className="flex items-start gap-2 text-sm text-gold-light" role="status">
        <Check className="mt-0.5 size-4 shrink-0" /> {state.message}
      </p>
    );
  }
  return (
    <form action={action} className="w-full">
      <label htmlFor="newsletter-email" className="sr-only">
        Email address
      </label>
      <div className="flex h-12 overflow-hidden rounded-full border border-white/15 bg-white/[0.04] focus-within:border-gold/70">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="Your email address"
          className="min-w-0 flex-1 bg-transparent px-5 text-sm text-white placeholder:text-white/40 focus:outline-none"
          aria-invalid={state && !state.ok ? true : undefined}
          aria-describedby={state && !state.ok ? "newsletter-error" : undefined}
        />
        <button type="submit" disabled={pending} className="m-1 flex items-center gap-1.5 rounded-full bg-gold px-4 text-[13px] font-semibold text-ink transition hover:bg-gold-light disabled:opacity-60">
          {pending ? "…" : "Subscribe"} <ArrowRight className="size-3.5" />
        </button>
      </div>
      {state && !state.ok && (
        <p id="newsletter-error" className="mt-2 text-xs text-[#ff9d8f]" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
