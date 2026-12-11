import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/payments/razorpay";
import { signToken, verifyToken, safeEqual } from "@/lib/security/signed-token";
import { detectFileType, safeFileName } from "@/lib/security/file-type";
import { normalizeWhatsAppNumber, whatsappLink, whatsappMessages } from "@/lib/whatsapp";

describe("Razorpay signatures", () => {
  const secret = "key_secret_for_tests";
  it("verifies checkout signatures (order_id|payment_id)", () => {
    const signature = createHmac("sha256", secret).update("order_ABC|pay_XYZ").digest("hex");
    expect(verifyCheckoutSignature({ orderId: "order_ABC", paymentId: "pay_XYZ", signature }, secret)).toBe(true);
    expect(verifyCheckoutSignature({ orderId: "order_ABC", paymentId: "pay_OTHER", signature }, secret)).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_ABC", paymentId: "pay_XYZ", signature }, "wrong")).toBe(false);
  });

  it("verifies webhook signatures over the raw body", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const sig = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
  });
});

describe("signed file tokens", () => {
  afterEach(() => vi.useRealTimers());

  it("round-trips and rejects tampering", () => {
    const token = signToken({ key: "rx/abc.pdf" }, 60);
    expect(verifyToken<{ key: string }>(token)?.key).toBe("rx/abc.pdf");
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ key: "rx/other.pdf", exp: 9999999999 })).toString("base64url");
    expect(verifyToken(`${forged}.${sig}`)).toBeNull();
    expect(verifyToken(`${body}.AAAA`)).toBeNull();
    expect(verifyToken("garbage")).toBeNull();
  });

  it("expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const token = signToken({ key: "x" }, 60);
    vi.setSystemTime(new Date("2026-01-01T00:02:00Z"));
    expect(verifyToken(token)).toBeNull();
  });

  it("compares in constant time", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("file type sniffing", () => {
  const pad = (bytes: number[]) => new Uint8Array([...bytes, ...new Array(16).fill(0)]);
  it("detects allowed types by magic bytes", () => {
    expect(detectFileType(pad([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(detectFileType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(detectFileType(pad([0x25, 0x50, 0x44, 0x46, 0x2d]))?.mime).toBe("application/pdf");
    expect(detectFileType(pad([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))?.mime).toBe("image/webp");
  });

  it("rejects everything else, including HTML/SVG disguised as images", () => {
    expect(detectFileType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(detectFileType(new TextEncoder().encode("<!DOCTYPE html><html></html>"))).toBeNull();
    expect(detectFileType(pad([0x4d, 0x5a]))).toBeNull(); // Windows executable
    expect(detectFileType(new Uint8Array([0xff, 0xd8]))).toBeNull(); // too short
  });

  it("sanitises file names", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("C:\\Users\\me\\rx <1>.pdf")).toBe("rx _1_.pdf");
  });
});

describe("WhatsApp links", () => {
  it("normalises Indian numbers", () => {
    expect(normalizeWhatsAppNumber("98765 43210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("+91-98765-43210")).toBe("919876543210");
    expect(normalizeWhatsAppNumber("123")).toBeNull();
    expect(whatsappLink("", "hi")).toBeNull();
  });

  it("builds encoded links that never carry prescription data", () => {
    const url = whatsappLink("9876543210", whatsappMessages.prescription());
    expect(url).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    const text = decodeURIComponent(url!.split("text=")[1]!);
    expect(text).not.toMatch(/SPH|CYL|AXIS|[+-]\d\.\d\d/);
    expect(whatsappMessages.order("CV261210-ABCDE")).toContain("CV261210-ABCDE");
  });
});
