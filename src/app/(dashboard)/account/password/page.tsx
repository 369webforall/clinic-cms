import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/account/password-form";

export default async function ChangePasswordPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Change password</h1>
        <p className="text-slate-500">
          Update your sign-in password. Use a unique password for this account.
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <PasswordForm />
      </div>
    </div>
  );
}
