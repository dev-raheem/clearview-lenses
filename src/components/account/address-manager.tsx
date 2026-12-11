"use client";

import * as React from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, NativeSelect } from "@/components/ui/form";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { deleteAddressAction, saveAddressAction, setDefaultAddressAction, type AddressFormState } from "@/lib/actions/account";
import { INDIAN_STATES } from "@/lib/validation/address";

export type AddressData = {
  id: string;
  label: string | null;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
};

export function AddressManager({ addresses, max }: { addresses: AddressData[]; max: number }) {
  // "new" = adding, an id = editing that address, null = closed
  const [editing, setEditing] = React.useState<string | null>(null);
  const atLimit = addresses.length >= max;
  const editingAddress = editing && editing !== "new" ? addresses.find((a) => a.id === editing) : undefined;

  return (
    <div className="space-y-4">
      {editing ? (
        <AddressForm key={editing} address={editingAddress} isFirst={addresses.length === 0} onDone={() => setEditing(null)} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            {addresses.length} of {max} addresses saved
          </p>
          <Button onClick={() => setEditing("new")} disabled={atLimit}>
            <Plus aria-hidden /> Add address
          </Button>
        </div>
      )}
      {atLimit && !editing && <FormAlert tone="info">You&apos;ve reached the limit of {max} saved addresses. Delete one to add another.</FormAlert>}

      {addresses.length === 0 && !editing ? (
        <EmptyState icon={<MapPin />} title="No saved addresses" description="Save your delivery address for a faster checkout." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className={a.isDefault ? "rounded-[var(--radius-lg)] border border-gold/50 bg-white p-5 ring-1 ring-gold/20" : "rounded-[var(--radius-lg)] border border-line bg-white p-5"}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">{a.label || a.fullName}</span>
                {a.isDefault && <Badge tone="gold">Default</Badge>}
              </div>
              <address className="text-[13px] not-italic leading-relaxed text-ink-3">
                {a.label && (
                  <>
                    {a.fullName}
                    <br />
                  </>
                )}
                {a.line1}
                {a.line2 && (
                  <>
                    <br />
                    {a.line2}
                  </>
                )}
                {a.landmark && (
                  <>
                    <br />
                    Landmark: {a.landmark}
                  </>
                )}
                <br />
                {a.city}, {a.state} {a.pincode}
                <br />
                {a.phone}
              </address>
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
                <Button variant="ghost" size="sm" onClick={() => setEditing(a.id)} disabled={Boolean(editing)}>
                  <Pencil aria-hidden /> Edit
                </Button>
                {!a.isDefault && <SetDefaultButton id={a.id} disabled={Boolean(editing)} />}
                <DeleteAddressButton id={a.id} name={a.label || a.fullName} disabled={Boolean(editing)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SetDefaultButton({ id, disabled }: { id: string; disabled?: boolean }) {
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      disabled={disabled}
      onClick={() =>
        startTransition(async () => {
          const res = await setDefaultAddressAction({ id });
          if (res.ok) toast.success(res.message ?? "Default address updated.");
          else toast.error(res.error);
        })
      }
    >
      <Star aria-hidden /> Make default
    </Button>
  );
}

function DeleteAddressButton({ id, name, disabled }: { id: string; name: string; disabled?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await deleteAddressAction({ id });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast.success(res.message ?? "Address deleted.");
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft" disabled={disabled}>
          <Trash2 aria-hidden /> Delete
        </Button>
      </DialogTrigger>
      <DialogContent title="Delete this address?" description={`"${name}" will be removed from your address book. Past orders keep their delivery address.`}>
        <div className="space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="ghost" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={pending}>
              Delete address
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddressForm({ address, isFirst, onDone }: { address?: AddressData; isFirst: boolean; onDone: () => void }) {
  const [state, formAction, pending] = React.useActionState<AddressFormState, FormData>(saveAddressAction, null);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  const handled = React.useRef<AddressFormState>(null);
  React.useEffect(() => {
    if (state?.ok && handled.current !== state) {
      handled.current = state;
      toast.success(state.message ?? "Address saved.");
      onDone();
    }
  }, [state, onDone]);

  return (
    <form action={formAction} className="rounded-[var(--radius-lg)] border border-line bg-white p-5 sm:p-6" noValidate>
      <h2 className="mb-4 text-[15px] font-semibold text-ink">{address ? "Edit address" : "Add a new address"}</h2>
      {address && <input type="hidden" name="id" value={address.id} />}
      {state && !state.ok && (
        <div className="mb-4">
          <FormAlert>{state.error}</FormAlert>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="fullName" error={fe("fullName")} required>
          {(p) => <Input {...p} autoComplete="name" defaultValue={address?.fullName} maxLength={120} />}
        </Field>
        <Field label="Mobile number" name="phone" error={fe("phone")} hint="10-digit Indian mobile" required>
          {(p) => <Input {...p} type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={address?.phone} maxLength={16} />}
        </Field>
        <Field label="House / flat, street" name="line1" error={fe("line1")} className="sm:col-span-2" required>
          {(p) => <Input {...p} autoComplete="address-line1" defaultValue={address?.line1} maxLength={200} />}
        </Field>
        <Field label="Area / locality" name="line2" error={fe("line2")}>
          {(p) => <Input {...p} autoComplete="address-line2" defaultValue={address?.line2 ?? ""} maxLength={200} />}
        </Field>
        <Field label="Landmark" name="landmark" error={fe("landmark")}>
          {(p) => <Input {...p} defaultValue={address?.landmark ?? ""} maxLength={120} />}
        </Field>
        <Field label="City" name="city" error={fe("city")} required>
          {(p) => <Input {...p} autoComplete="address-level2" defaultValue={address?.city} maxLength={80} />}
        </Field>
        <Field label="PIN code" name="pincode" error={fe("pincode")} required>
          {(p) => <Input {...p} inputMode="numeric" autoComplete="postal-code" defaultValue={address?.pincode} maxLength={6} />}
        </Field>
        <Field label="State" name="state" error={fe("state")} required>
          {(p) => (
            <NativeSelect {...p} autoComplete="address-level1" defaultValue={address?.state ?? "Uttar Pradesh"}>
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Label (optional)" name="label" error={fe("label")} hint="e.g. Home, Office">
          {(p) => <Input {...p} defaultValue={address?.label ?? ""} maxLength={40} />}
        </Field>
      </div>
      {!address?.isDefault && !isFirst && <Checkbox name="isDefault" label="Use as my default delivery address" className="mt-4" />}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          {address ? "Save changes" : "Save address"}
        </Button>
      </div>
    </form>
  );
}
