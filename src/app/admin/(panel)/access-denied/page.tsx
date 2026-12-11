import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export const metadata = { title: "Access denied" };

export default function AccessDeniedPage() {
  return (
    <EmptyState
      icon={<ShieldAlert />}
      title="You don't have access to this area"
      description="Your role doesn't include permission for this module. Ask a Super Admin if you need access."
      action={
        <Button asChild variant="outline">
          <Link href="/admin">Back to dashboard</Link>
        </Button>
      }
      className="mt-10"
    />
  );
}
