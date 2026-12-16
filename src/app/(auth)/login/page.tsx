import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Activity, ClipboardList, HeartPulse, ShieldCheck } from "lucide-react";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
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
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:grid-cols-2">
        <div className="relative overflow-hidden bg-[#103d3c] px-7 py-9 text-white sm:px-12 lg:flex lg:flex-col lg:justify-between lg:py-12">
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#c4e7df] text-[#104c4a]"><Activity className="h-6 w-6" aria-hidden="true" /></span>
              <div><p className="text-lg font-bold tracking-tight">Clinic CMS</p><p className="text-xs text-[#c2ded8]">Care, connected.</p></div>
            </div>
            <div className="mt-12 lg:mt-24">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b6ddd4]">For your care team</p>
              <h1 className="mt-4 max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">A clearer day starts with connected care.</h1>
              <p className="mt-5 max-w-md text-sm leading-7 text-[#d2e8e3]">One workspace for appointments, clinical care, laboratory, pharmacy and billing.</p>
            </div>
          </div>
          <div className="relative mt-10 grid gap-3 sm:grid-cols-2 lg:mt-16">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
              <ClipboardList className="h-5 w-5 text-[#b6ddd4]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">Organized workflows</p>
              <p className="mt-1 text-xs leading-5 text-[#c2ded8]">Keep the day&apos;s work moving across your team.</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-4">
              <HeartPulse className="h-5 w-5 text-[#b6ddd4]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">Patient-centered care</p>
              <p className="mt-1 text-xs leading-5 text-[#c2ded8]">The information you need, in one place.</p>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-center px-6 py-10 sm:px-12">
          <div className="w-full max-w-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Welcome back</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Sign in</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Use your clinic account to access your workspace.</p>
            <div className="mt-8"><LoginForm /></div>
            <p className="mt-6 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> For authorized clinic staff</p>
          </div>
        </div>
      </div>
    </main>
  );
}
