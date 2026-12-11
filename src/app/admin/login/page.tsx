import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLoginForm } from "./login-form";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_40%,rgba(216,180,90,0.18),transparent_55%)]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full border border-gold/60 text-xs font-bold text-gold">CV</span>
            <span className="text-sm font-bold tracking-[0.16em] text-white">
              CLEARVIEW <span className="font-light text-gold">LENSES</span>
            </span>
          </div>
          <div>
            <p className="eyebrow text-gold">Admin console</p>
            <h1 className="mt-3 max-w-md text-4xl font-bold leading-tight text-white">Run the whole store from one secure place.</h1>
            <p className="mt-4 max-w-md text-white/60">Orders, prescriptions, catalogue, pricing and content – with role-based access for every member of your team.</p>
          </div>
          <p className="text-xs text-white/35">Access is restricted to invited staff. All sign-ins are logged.</p>
        </div>
      </div>
      <div className="flex items-center justify-center bg-cream px-4 py-12">
        <Suspense>
          <AdminLoginForm />
        </Suspense>
      </div>
    </main>
  );
}
