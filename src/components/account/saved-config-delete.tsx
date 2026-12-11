"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteSavedConfigurationAction } from "@/lib/actions/account";

export function DeleteSavedConfigurationButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = React.useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-danger hover:bg-danger-soft"
      loading={pending}
      aria-label={`Remove ${name} from saved lenses`}
      onClick={() =>
        startTransition(async () => {
          const res = await deleteSavedConfigurationAction({ id });
          if (res.ok) toast.success(res.message ?? "Removed.");
          else toast.error(res.error);
        })
      }
    >
      <Trash2 aria-hidden /> Remove
    </Button>
  );
}
