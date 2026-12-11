import type { Permission } from "@/lib/auth/permissions";

export type AdminNavItem = { href: string; label: string; icon: string; permission: Permission; group: "Overview" | "Catalogue" | "Sales" | "Customers" | "Content" | "System" };

/** Sidebar modules. Each is shown only to roles holding its permission; pages re-check on the server. */
export const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "LayoutDashboard", permission: "dashboard:view", group: "Overview" },
  { href: "/admin/reports", label: "Reports & Analytics", icon: "LineChart", permission: "reports:view", group: "Overview" },
  { href: "/admin/products", label: "Products", icon: "Package", permission: "products:read", group: "Catalogue" },
  { href: "/admin/categories", label: "Categories", icon: "LayoutGrid", permission: "catalog:write", group: "Catalogue" },
  { href: "/admin/brands", label: "Brands", icon: "BadgeCheck", permission: "catalog:write", group: "Catalogue" },
  { href: "/admin/lens-configurations", label: "Lens Configurations", icon: "SlidersHorizontal", permission: "catalog:write", group: "Catalogue" },
  { href: "/admin/orders", label: "Orders", icon: "ShoppingBag", permission: "orders:read", group: "Sales" },
  { href: "/admin/payments", label: "Payments", icon: "CreditCard", permission: "payments:read", group: "Sales" },
  { href: "/admin/shipping", label: "Shipping", icon: "Truck", permission: "shipping:write", group: "Sales" },
  { href: "/admin/coupons", label: "Coupons & Discounts", icon: "TicketPercent", permission: "coupons:read", group: "Sales" },
  { href: "/admin/customers", label: "Customers", icon: "Users", permission: "customers:read", group: "Customers" },
  { href: "/admin/prescriptions", label: "Prescriptions", icon: "FileHeart", permission: "prescriptions:read", group: "Customers" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "MessageSquareText", permission: "enquiries:manage", group: "Customers" },
  { href: "/admin/reviews", label: "Reviews", icon: "Star", permission: "reviews:moderate", group: "Customers" },
  { href: "/admin/homepage", label: "Banners & Homepage", icon: "PanelsTopLeft", permission: "content:write", group: "Content" },
  { href: "/admin/pages", label: "Pages & Content", icon: "FileText", permission: "content:write", group: "Content" },
  { href: "/admin/staff", label: "Staff Management", icon: "ShieldCheck", permission: "staff:manage", group: "System" },
  { href: "/admin/settings", label: "Settings", icon: "Settings", permission: "settings:write", group: "System" },
  { href: "/admin/audit-log", label: "Audit Log", icon: "ScrollText", permission: "audit:view", group: "System" },
];
