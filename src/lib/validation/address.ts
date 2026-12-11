import { z } from "zod";

export const INDIAN_STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

export const indianMobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+91/, "").replace(/^0/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: "Enter a valid 10-digit mobile number" });

export const pincode = z
  .string()
  .trim()
  .refine((v) => /^[1-9]\d{5}$/.test(v), { message: "Enter a valid 6-digit PIN code" });

export const addressSchema = z.object({
  label: z.string().trim().max(40).optional().nullable(),
  fullName: z.string().trim().min(2, "Enter the recipient's full name").max(120),
  phone: indianMobile,
  line1: z.string().trim().min(5, "Enter house / flat and street").max(200),
  line2: z.string().trim().max(200).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2, "Enter the city").max(80),
  state: z.enum(INDIAN_STATES, { error: "Select a state" }),
  pincode,
  isDefault: z.boolean().optional(),
});

export type AddressInput = z.infer<typeof addressSchema>;

export const checkoutSchema = addressSchema.extend({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  paymentMethod: z.enum(["RAZORPAY", "COD"]),
  customerNotes: z.string().trim().max(500).optional().nullable(),
  saveAddress: z.boolean().optional(),
  idempotencyKey: z.string().min(10).max(80),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
