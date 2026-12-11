import { z } from "zod";
import { STAFF_ROLES } from "@/lib/auth/permissions";

export const staffRoleSchema = z.enum(STAFF_ROLES, { error: "Choose a staff role" });

export const staffInviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(120),
  role: staffRoleSchema,
});

export const acceptInviteSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(80),
    password: z.string().min(12, "Use at least 12 characters").max(128, "Password is too long"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
