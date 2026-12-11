import type { OrderStatus, PaymentStatus, PrescriptionStatus } from "@/generated/prisma/enums";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "Pending",
  PAYMENT_PENDING: "Payment Pending",
  PAID: "Paid",
  PRESCRIPTION_PENDING: "Prescription Pending",
  PRESCRIPTION_UNDER_REVIEW: "Prescription Under Review",
  PRESCRIPTION_VERIFIED: "Prescription Verified",
  PROCESSING: "Processing",
  LENS_PREPARATION: "Lens Preparation",
  QUALITY_CHECK: "Quality Check",
  READY_FOR_DISPATCH: "Ready for Dispatch",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partially Refunded",
};

export const PRESCRIPTION_STATUS_LABELS: Record<PrescriptionStatus, string> = {
  PENDING: "Pending",
  UNDER_REVIEW: "Under Review",
  VERIFIED: "Verified",
  REQUIRES_CORRECTION: "Requires Correction",
  REJECTED: "Rejected",
};

/** Explicit state machine for staff-initiated status changes. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["PAYMENT_PENDING", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED", "PROCESSING", "CANCELLED"],
  PAYMENT_PENDING: ["PAID", "CANCELLED"],
  PAID: ["PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED", "PROCESSING", "CANCELLED"],
  PRESCRIPTION_PENDING: ["PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED", "CANCELLED"],
  PRESCRIPTION_UNDER_REVIEW: ["PRESCRIPTION_VERIFIED", "PRESCRIPTION_PENDING", "CANCELLED"],
  PRESCRIPTION_VERIFIED: ["PROCESSING", "LENS_PREPARATION", "CANCELLED"],
  PROCESSING: ["LENS_PREPARATION", "CANCELLED"],
  LENS_PREPARATION: ["QUALITY_CHECK", "CANCELLED"],
  QUALITY_CHECK: ["READY_FOR_DISPATCH", "LENS_PREPARATION"],
  READY_FOR_DISPATCH: ["SHIPPED", "OUT_FOR_DELIVERY", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: ["REFUNDED"],
  RETURNED: ["REFUNDED"],
  REFUNDED: [],
};

/** States in which lenses are being made or delivered – all prescriptions must be verified first. */
export const PRODUCTION_STATUSES: OrderStatus[] = ["PROCESSING", "LENS_PREPARATION", "QUALITY_CHECK", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

export const OPEN_STATUSES: OrderStatus[] = [
  "PENDING", "PAYMENT_PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED",
  "PROCESSING", "LENS_PREPARATION", "QUALITY_CHECK", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY",
];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export type TransitionContext = {
  paymentMethod: "RAZORPAY" | "COD";
  paymentStatus: PaymentStatus;
  /** Statuses of prescriptions for items that require one; null = no prescription attached yet. */
  itemPrescriptions: (PrescriptionStatus | null)[];
};

/** Returns an error message if the transition violates a business rule, otherwise null. */
export function transitionBlocker(from: OrderStatus, to: OrderStatus, ctx: TransitionContext): string | null {
  if (!canTransition(from, to)) return `An order cannot move from ${ORDER_STATUS_LABELS[from]} to ${ORDER_STATUS_LABELS[to]}.`;
  if (PRODUCTION_STATUSES.includes(to)) {
    if (ctx.itemPrescriptions.some((s) => s !== "VERIFIED")) {
      return "All prescriptions on this order must be verified by an optician before production starts.";
    }
    if (ctx.paymentMethod === "RAZORPAY" && ctx.paymentStatus !== "PAID") {
      return "Online payment has not been confirmed for this order.";
    }
  }
  if (to === "PRESCRIPTION_VERIFIED" && ctx.itemPrescriptions.some((s) => s !== "VERIFIED")) {
    return "Verify every prescription in Prescriptions before marking the order as verified.";
  }
  if (to === "PAID" && ctx.paymentMethod === "RAZORPAY" && ctx.paymentStatus !== "PAID") {
    return "Online orders are marked paid automatically after Razorpay confirms the payment.";
  }
  if (to === "REFUNDED" && ctx.paymentStatus !== "PAID" && ctx.paymentStatus !== "PARTIALLY_REFUNDED" && ctx.paymentStatus !== "REFUNDED") {
    return "Only paid orders can be marked as refunded.";
  }
  return null;
}

/** The status an order should take after placement / payment, based on its prescriptions. */
export function prescriptionDrivenStatus(itemPrescriptions: (PrescriptionStatus | null)[]): OrderStatus {
  if (itemPrescriptions.length === 0) return "PROCESSING";
  if (itemPrescriptions.some((s) => s === null || s === "REQUIRES_CORRECTION" || s === "REJECTED")) return "PRESCRIPTION_PENDING";
  if (itemPrescriptions.every((s) => s === "VERIFIED")) return "PRESCRIPTION_VERIFIED";
  return "PRESCRIPTION_UNDER_REVIEW";
}

/** Customer-facing progress timeline. */
export const CUSTOMER_STEPS = [
  { key: "placed", label: "Order placed" },
  { key: "payment", label: "Payment" },
  { key: "prescription", label: "Prescription verified" },
  { key: "production", label: "Lens preparation" },
  { key: "dispatch", label: "Dispatched" },
  { key: "delivered", label: "Delivered" },
] as const;

export function customerStepIndex(status: OrderStatus, paymentStatus: PaymentStatus, paymentMethod: "RAZORPAY" | "COD"): number {
  switch (status) {
    case "PENDING":
    case "PAYMENT_PENDING":
      return 0;
    case "PAID":
    case "PRESCRIPTION_PENDING":
    case "PRESCRIPTION_UNDER_REVIEW":
      return paymentStatus === "PAID" || paymentMethod === "COD" ? 1 : 0;
    case "PRESCRIPTION_VERIFIED":
    case "PROCESSING":
      return 2;
    case "LENS_PREPARATION":
    case "QUALITY_CHECK":
    case "READY_FOR_DISPATCH":
      return 3;
    case "SHIPPED":
    case "OUT_FOR_DELIVERY":
      return 4;
    case "DELIVERED":
      return 5;
    default:
      return -1;
  }
}

export function statusTone(status: OrderStatus): "neutral" | "warning" | "info" | "success" | "danger" {
  if (status === "DELIVERED" || status === "PRESCRIPTION_VERIFIED" || status === "PAID") return "success";
  if (status === "CANCELLED" || status === "RETURNED" || status === "REFUNDED") return "danger";
  if (status === "PAYMENT_PENDING" || status === "PRESCRIPTION_PENDING" || status === "PENDING") return "warning";
  return "info";
}
