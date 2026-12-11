import { Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

/**
 * Staff contact shortcuts. WhatsApp messages only ever carry the prefilled text passed in
 * (an order number at most) – never prescription values, addresses or other customer data.
 */
export function ContactLinks({ phone, email, whatsappMessage, className }: { phone?: string | null; email?: string | null; whatsappMessage?: string; className?: string }) {
  const wa = phone ? whatsappLink(phone, whatsappMessage) : null;
  const tel = phone ? phone.replace(/[^\d+]/g, "") : "";
  if (!tel && !email) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {tel && (
        <Button asChild size="sm" variant="outline">
          <a href={`tel:${tel}`}>
            <Phone /> Call
          </a>
        </Button>
      )}
      {wa && (
        <Button asChild size="sm" variant="outline">
          <a href={wa} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> WhatsApp
          </a>
        </Button>
      )}
      {email && (
        <Button asChild size="sm" variant="outline">
          <a href={`mailto:${email}`}>
            <Mail /> Email
          </a>
        </Button>
      )}
    </div>
  );
}

/** Vertical timeline used for order status history and audit trails. */
export function Timeline({ items, empty = "Nothing recorded yet." }: { items: { id: string; title: React.ReactNode; meta: React.ReactNode; body?: React.ReactNode }[]; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ol className="relative space-y-5 border-l border-line pl-5">
      {items.map((item, i) => (
        <li key={item.id} className="relative">
          <span className={cn("absolute -left-[25px] top-1 size-2.5 rounded-full ring-4 ring-white", i === 0 ? "bg-gold" : "bg-line-strong")} aria-hidden />
          <div className="text-sm font-semibold text-ink">{item.title}</div>
          <div className="mt-0.5 text-[12.5px] text-muted">{item.meta}</div>
          {item.body && <div className="mt-1.5 whitespace-pre-line rounded-[var(--radius-md)] bg-cream px-3 py-2 text-[13px] text-ink-3">{item.body}</div>}
        </li>
      ))}
    </ol>
  );
}
