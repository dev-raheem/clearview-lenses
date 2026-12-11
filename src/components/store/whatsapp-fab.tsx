"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileText, MessageCircle, Phone, Search, X } from "lucide-react";

type Item = { label: string; description: string; href: string; icon: "chat" | "rx" | "search" | "call"; external?: boolean };

const ICONS = { chat: MessageCircle, rx: FileText, search: Search, call: Phone };

export function WhatsAppFab({ items }: { items: Item[] }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div ref={ref} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 print:hidden">
      <AnimatePresence>
        {open && (
          <motion.div
            id="support-menu"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="w-[300px] overflow-hidden rounded-[var(--radius-xl)] border border-line bg-white shadow-lift"
          >
            <div className="bg-ink px-5 py-4 text-white">
              <p className="font-display text-[15px] font-bold">Need help choosing?</p>
              <p className="mt-0.5 text-xs text-white/60">Talk to a lens expert – usually replies within minutes.</p>
            </div>
            <ul className="p-2">
              {items.map((item) => {
                const Icon = ICONS[item.icon];
                return (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target={item.external ? "_blank" : undefined}
                      rel={item.external ? "noopener noreferrer" : undefined}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 rounded-[var(--radius-md)] px-3 py-2.5 transition hover:bg-cream"
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#25D366]/12 text-[#128C7E]">
                        <Icon className="size-4" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-ink">{item.label}</span>
                        <span className="block text-xs text-muted">{item.description}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="support-menu"
        aria-label={open ? "Close support menu" : "Chat with us on WhatsApp"}
        className="surface-dark flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_10px_30px_-8px_rgba(37,211,102,0.6)] transition hover:scale-105 focus-visible:outline-offset-4"
      >
        {open ? (
          <X className="size-6" />
        ) : (
          <svg viewBox="0 0 32 32" className="size-7" fill="currentColor" aria-hidden>
            <path d="M16.04 3C9.13 3 3.5 8.6 3.5 15.5c0 2.2.58 4.35 1.68 6.25L3.4 28.5l6.93-1.8a12.6 12.6 0 0 0 5.7 1.37h.01c6.9 0 12.53-5.6 12.53-12.5S22.95 3 16.04 3Zm0 22.9h-.01c-1.87 0-3.7-.5-5.3-1.45l-.38-.22-4.11 1.07 1.1-4-.25-.4a10.33 10.33 0 0 1-1.6-5.4C5.49 9.8 10.22 5.1 16.05 5.1c2.82 0 5.47 1.1 7.46 3.08a10.4 10.4 0 0 1 3.09 7.36c0 5.73-4.73 10.37-10.56 10.37Zm5.79-7.76c-.32-.16-1.88-.92-2.17-1.03-.29-.1-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.87-1.76-2.19-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.71-.98-2.34-.26-.62-.52-.53-.71-.54h-.61c-.21 0-.55.08-.84.4-.29.32-1.1 1.07-1.1 2.62s1.13 3.04 1.29 3.25c.16.21 2.22 3.38 5.37 4.74.75.32 1.34.52 1.8.66.75.24 1.44.2 1.98.12.6-.09 1.88-.77 2.14-1.51.27-.74.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37Z" />
          </svg>
        )}
      </button>
    </div>
  );
}
