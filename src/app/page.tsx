import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Activity } from "lucide-react";

export default async function HomePage() {
  const session = await auth();
  if (session?.user) {
    const destination =
      session.user.role === "DOCTOR"
        ? "/doctor"
        : session.user.role === "LAB_TECH"
          ? "/lab"
          : session.user.role === "PHARMACIST"
            ? "/pharmacy"
            : session.user.role === "ADMIN"
              ? "/admin"
              : "/frontdesk";
    redirect(destination);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/5 sm:p-12">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
          <Activity className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">Care, connected</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900">Clinic CMS</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-600">
          A shared workspace for your clinic team, from appointments and patient care to laboratory, pharmacy, and billing.
        </p>
        <div className="mt-8">
          <Link href="/login"><Button size="lg">Sign in to your workspace</Button></Link>
        </div>
      </div>
    </main>
  );
}
