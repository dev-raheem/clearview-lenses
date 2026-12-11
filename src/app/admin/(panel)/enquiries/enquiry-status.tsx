"use client";

import * as React from "react";
import { SubmitButton, useFormAction } from "@/components/admin/client";
import { NativeSelect } from "@/components/ui/form";
import { updateEnquiryStatusAction } from "./actions";

const OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUOTED", label: "Quoted" },
  { value: "CLOSED", label: "Closed" },
];

export function EnquiryStatusControl({ enquiryId, current }: { enquiryId: string; current: string }) {
  const [status, setStatus] = React.useState(current);
  const { formAction } = useFormAction(updateEnquiryStatusAction);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="enquiryId" value={enquiryId} />
      <div className="w-40">
        <NativeSelect name="status" aria-label="Enquiry status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 text-sm">
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <SubmitButton size="sm" variant={status === current ? "outline" : "primary"} disabled={status === current}>
        Update
      </SubmitButton>
    </form>
  );
}
