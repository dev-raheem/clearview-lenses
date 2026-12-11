"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PrescriptionForm, type ExistingPrescription, type PrescriptionDefaults } from "@/components/shared/prescription-form";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { deletePrescriptionAction } from "@/lib/actions/account";
import { safeNext } from "./safe-next";

export function NewPrescription({ defaults, next }: { defaults: PrescriptionDefaults; next: string | null }) {
  const router = useRouter();
  const target = safeNext(next, "/account/prescriptions");
  return (
    <PrescriptionForm
      defaults={defaults}
      submitLabel="Submit prescription"
      onSaved={(rx) => {
        toast.success(rx.reference ? `Prescription ${rx.reference} submitted for verification.` : "Prescription submitted for verification.");
        router.push(target);
        router.refresh();
      }}
    />
  );
}

export function EditPrescription({ existing, next }: { existing: ExistingPrescription; next: string | null }) {
  const router = useRouter();
  const target = safeNext(next, "/account/prescriptions");
  return (
    <PrescriptionForm
      existing={existing}
      submitLabel="Save and resubmit"
      onSaved={() => {
        toast.success("Prescription updated and sent for verification.");
        router.push(target);
        router.refresh();
      }}
    />
  );
}

export function DeletePrescriptionButton({ id, reference }: { id: string; reference: string }) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await deletePrescriptionAction({ id });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast.success(res.message ?? "Prescription deleted.");
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft">
          <Trash2 aria-hidden /> Delete
        </Button>
      </DialogTrigger>
      <DialogContent title={`Delete prescription ${reference}?`} description="The prescription details and any uploaded file will be permanently deleted.">
        <div className="space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="ghost" disabled={pending}>
                Keep it
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={pending}>
              Delete permanently
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
