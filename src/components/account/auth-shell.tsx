import * as React from "react";
import { Check } from "lucide-react";

const POINTS = ["Save prescriptions securely", "Track every order step", "Faster checkout & saved addresses"];

/** Branded two-panel card used by every customer auth page. */
export function AuthShell({ eyebrow, title, subtitle, children, footer }: { eyebrow?: string; title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="bg-cream">
      <div className="container-page py-10 sm:py-16">
        <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[var(--radius-xl)] border border-line bg-white shadow-soft lg:grid-cols-[1fr_1.1fr]">
          <aside className="relative hidden overflow-hidden bg-ink p-10 lg:flex lg:flex-col lg:justify-between">
            <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-[radial-gradient(circle,rgba(216,180,90,0.22),transparent_65%)]" aria-hidden />
            <div className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full border border-gold/15" aria-hidden />
            <div className="relative">
              <p className="text-sm font-bold tracking-[0.16em] text-white">
                CLEARVIEW <span className="font-light text-gold">LENSES</span>
              </p>
              <p className="mt-1 text-[11px] tracking-[0.2em] text-white/45">SEE BETTER. LIVE BETTER.</p>
            </div>
            <div className="relative">
              <h2 className="max-w-xs text-3xl font-bold leading-tight text-white">
                Your prescription. <span className="text-gold">The right lens.</span>
              </h2>
              <ul className="mt-7 space-y-3">
                {POINTS.map((p) => (
                  <li key={p} className="flex items-center gap-3 text-sm text-white/75">
                    <span className="flex size-5 items-center justify-center rounded-full bg-gold/15 text-gold">
                      <Check className="size-3" />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <p className="relative text-xs text-white/40">Prescriptions are stored privately and reviewed only by our verification team.</p>
          </aside>
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            {eyebrow && <p className="eyebrow mb-3 text-gold-deep">{eyebrow}</p>}
            <h1 className="text-[26px] font-bold leading-tight sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 border-t border-line pt-6 text-sm text-muted">{footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PasswordHint() {
  return <span>At least 8 characters. Use a mix of words, numbers and symbols.</span>;
}
