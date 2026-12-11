/**
 * WhatsApp click-to-chat links. Messages only ever contain product names, page links or order
 * numbers – never prescription values, addresses or other sensitive data, because the text is
 * visible in the URL.
 */
export function normalizeWhatsAppNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function whatsappLink(number: string, message?: string): string | null {
  const n = normalizeWhatsAppNumber(number);
  if (!n) return null;
  return `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export const whatsappMessages = {
  support: (business: string) => `Hello ${business}, I need help choosing the right lenses.`,
  product: (productName: string, url: string) => `Hello, I'd like to know more about "${productName}" (${url}).`,
  order: (orderNumber: string) => `Hello, I have a question about my order ${orderNumber}.`,
  /** Sent by staff to a customer – order number only, never prescription or address details. */
  staffOrder: (business: string, orderNumber: string) => `Hello, this is ${business} regarding your order ${orderNumber}.`,
  prescription: () => "Hello, I need help with my prescription. Please guide me on how to share it securely.",
};
