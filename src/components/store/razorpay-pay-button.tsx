"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { confirmPaymentAction, reportPaymentFailureAction, startPaymentAction } from "@/lib/actions/payments";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (resp: { error?: { code?: string; description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadRazorpay(): Promise<void> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve();
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Razorpay"));
    };
    document.body.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Opens Razorpay Checkout for an existing unpaid order. The success callback is only used to ask our
 * server to verify the payment – the order is marked paid by the server, never by the browser.
 */
export function RazorpayPayButton({ orderNumber, autoOpen = false, children, ...props }: { orderNumber: string; autoOpen?: boolean } & Omit<ButtonProps, "onClick">) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const opened = React.useRef(false);

  const pay = React.useCallback(async () => {
    setBusy(true);
    try {
      const session = await startPaymentAction(orderNumber);
      if (!session.ok || !session.data) {
        toast.error(session.ok ? "Could not start payment" : session.error);
        setBusy(false);
        return;
      }
      await loadRazorpay();
      const s = session.data;
      const rzp = new window.Razorpay!({
        key: s.keyId,
        amount: s.amount,
        currency: s.currency,
        order_id: s.razorpayOrderId,
        name: "ClearView Lenses",
        description: `Order ${s.orderNumber}`,
        prefill: s.prefill,
        theme: { color: "#101010" },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (resp: RazorpayResponse) => {
          const result = await confirmPaymentAction({ razorpayOrderId: resp.razorpay_order_id, razorpayPaymentId: resp.razorpay_payment_id, razorpaySignature: resp.razorpay_signature });
          if (result.ok && result.data?.paid) toast.success("Payment successful – thank you!");
          else toast.error(result.ok ? "Payment was not completed." : result.error);
          setBusy(false);
          router.replace(`/account/orders/${encodeURIComponent(orderNumber)}?placed=1`);
          router.refresh();
        },
      });
      rzp.on("payment.failed", (resp) => {
        void reportPaymentFailureAction({ razorpayOrderId: s.razorpayOrderId, code: resp.error?.code, description: resp.error?.description });
        toast.error(resp.error?.description ?? "Payment failed. You can try again.");
      });
      rzp.open();
    } catch {
      toast.error("Payment service is unavailable. Please try again in a moment.");
      setBusy(false);
    }
  }, [orderNumber, router]);

  React.useEffect(() => {
    if (autoOpen && !opened.current) {
      opened.current = true;
      void pay();
    }
  }, [autoOpen, pay]);

  return (
    <Button type="button" onClick={pay} loading={busy} {...props}>
      {!busy && <Lock />}
      {children ?? "Pay securely"}
    </Button>
  );
}
