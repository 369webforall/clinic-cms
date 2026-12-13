import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Clinic CMS</h1>
          <p className="mt-1 text-sm text-slate-500">
            Orthopedic &amp; GP clinic management
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
