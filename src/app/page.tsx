import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="max-w-lg text-center">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">
          Clinic CMS
        </h1>
        <p className="mt-3 text-slate-600">
          Paperless clinic management for orthopedic surgeons and general
          physicians. Phases 1–3 — frontdesk + doctor SOAP / ortho workspace.
        </p>
        <ul className="mt-6 space-y-1 text-left text-sm text-slate-600">
          <li>✓ Next.js App Router + TypeScript + Tailwind</li>
          <li>✓ PostgreSQL + Prisma (no pgvector required)</li>
          <li>✓ Auth.js email/password + role-based access</li>
          <li>✓ Frontdesk: register, book, walk-in, live queue</li>
          <li>✓ Doctor: queue, SOAP, ortho assessment, similar cases</li>
          <li>→ Next: Lab &amp; Pharmacy</li>
        </ul>
        <div className="mt-8">
          <Link href="/login">
            <Button size="lg">Sign in</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
