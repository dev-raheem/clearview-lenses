import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { assignableRoles, ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import { listOpenInvitations, listStaff } from "@/lib/services/admin/staff";
import { DataTable, PageHeader, type Column } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import type { UserRole } from "@/generated/prisma/enums";
import { changeStaffRoleAction, inviteStaffAction, revokeInvitationAction, setStaffActiveAction } from "./actions";
import { InviteStaffDialog, RoleForm } from "./staff-forms";

export const metadata: Metadata = { title: "Staff Management" };

const ROLE_DESCRIPTIONS: Record<Exclude<UserRole, "CUSTOMER">, string> = {
  SUPER_ADMIN: "Full access, including staff management, settings and prescription files.",
  ADMIN: "Runs the store – catalogue, orders, customers, content and settings. Cannot see prescription values or manage staff.",
  ORDER_MANAGER: "Orders, payments, customers and enquiries. Sees prescription status only.",
  PRESCRIPTION_VERIFIER: "Reviews and verifies prescriptions, including the original files. Read-only order access.",
  PRODUCT_MANAGER: "Products, catalogue, pricing rules, reviews and homepage content.",
};

export default async function StaffPage() {
  const actor = await requireStaff("staff:manage");
  const [staff, invitations] = await Promise.all([listStaff(), listOpenInvitations()]);
  const roles = assignableRoles(actor.role)
    .filter((r): r is Exclude<UserRole, "CUSTOMER"> => r !== "CUSTOMER")
    .map((r) => ({ value: r, label: ROLE_LABELS[r], description: ROLE_DESCRIPTIONS[r] }));
  const activeSuperAdmins = staff.filter((s) => s.role === "SUPER_ADMIN" && s.isActive).length;
  const now = new Date();

  type StaffRow = (typeof staff)[number];
  const staffColumns: Column<StaffRow>[] = [
    {
      key: "name",
      header: "Staff member",
      cell: (s) => (
        <div>
          <p className="font-semibold text-ink">
            {s.name}
            {s.id === actor.id && <span className="ml-2 text-[12px] font-medium text-muted">(you)</span>}
          </p>
          <p className="text-[12.5px] text-muted">{s.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      cell: (s) => {
        const lastSuper = s.role === "SUPER_ADMIN" && s.isActive && activeSuperAdmins <= 1;
        if (s.id === actor.id || lastSuper || roles.length === 0) {
          return (
            <span className="inline-flex items-center gap-2">
              <Badge tone={s.role === "SUPER_ADMIN" ? "dark" : "neutral"}>{ROLE_LABELS[s.role]}</Badge>
              {lastSuper && s.id !== actor.id && <span className="text-[12px] text-muted">Last super admin</span>}
            </span>
          );
        }
        return <RoleForm action={changeStaffRoleAction.bind(null, s.id)} current={s.role} roles={roles} label={`Role for ${s.name}`} />;
      },
    },
    { key: "status", header: "Status", cell: (s) => (s.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Deactivated</Badge>) },
    { key: "login", header: "Last sign-in", cell: (s) => (s.lastLoginAt ? formatDateTime(s.lastLoginAt) : <span className="text-muted">Never</span>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (s) => {
        if (s.id === actor.id) return null;
        if (s.isActive) {
          if (s.role === "SUPER_ADMIN" && activeSuperAdmins <= 1) return null;
          return (
            <ActionButton
              action={setStaffActiveAction.bind(null, s.id, false)}
              variant="ghost"
              size="sm"
              className="text-danger"
              confirm={{ title: `Deactivate ${s.name}?`, description: "They are signed out on every device immediately and can no longer sign in. You can reactivate the account later.", confirmLabel: "Deactivate", destructive: true }}
            >
              Deactivate
            </ActionButton>
          );
        }
        return (
          <ActionButton action={setStaffActiveAction.bind(null, s.id, true)} variant="outline" size="sm" confirm={{ title: `Reactivate ${s.name}?`, description: `They will be able to sign in again as ${ROLE_LABELS[s.role]}.`, confirmLabel: "Reactivate" }}>
            Reactivate
          </ActionButton>
        );
      },
    },
  ];

  type InviteRow = (typeof invitations)[number];
  const inviteColumns: Column<InviteRow>[] = [
    { key: "email", header: "Email", cell: (i) => <span className="font-medium text-ink">{i.email}</span> },
    { key: "role", header: "Role", cell: (i) => <Badge tone="neutral">{ROLE_LABELS[i.role]}</Badge> },
    { key: "by", header: "Invited by", cell: (i) => i.invitedBy?.name ?? "—" },
    { key: "sent", header: "Sent", cell: (i) => formatDateTime(i.createdAt) },
    { key: "expires", header: "Expires", cell: (i) => (i.expiresAt <= now ? <Badge tone="warning">Expired</Badge> : formatDateTime(i.expiresAt)) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (i) => (
        <ActionButton action={revokeInvitationAction.bind(null, i.id)} variant="ghost" size="sm" className="text-danger" confirm={{ title: "Revoke this invitation?", description: `The link sent to ${i.email} stops working immediately.`, confirmLabel: "Revoke", destructive: true }}>
          {i.expiresAt <= now ? "Remove" : "Revoke"}
        </ActionButton>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Staff Management" description="Invite team members and control what each person can access." actions={roles.length > 0 ? <InviteStaffDialog action={inviteStaffAction} roles={roles} /> : undefined} />

      <div className="space-y-8">
        <DataTable columns={staffColumns} rows={staff} rowKey={(s) => s.id} empty="No staff accounts." />

        <section>
          <h2 className="mb-3 text-lg font-bold text-ink">Pending invitations</h2>
          <DataTable columns={inviteColumns} rows={invitations} rowKey={(i) => i.id} empty="No pending invitations." />
        </section>

        <Card>
          <CardHeader title="Roles" description="Permissions are enforced on the server for every page and action." />
          <dl className="divide-y divide-line">
            {(Object.keys(ROLE_DESCRIPTIONS) as (keyof typeof ROLE_DESCRIPTIONS)[]).map((r) => (
              <div key={r} className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-sm font-semibold text-ink">{ROLE_LABELS[r]}</dt>
                <dd className="text-sm text-muted">{ROLE_DESCRIPTIONS[r]}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
