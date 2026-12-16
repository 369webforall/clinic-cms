import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";
import { DashboardNavigation } from "@/components/dashboard/navigation";
import { Activity, KeyRound, LogOut } from "lucide-react";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { user } = session;
  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();
  const home =
    user.role === "DOCTOR"
      ? "/doctor"
      : user.role === "LAB_TECH"
        ? "/lab"
        : user.role === "PHARMACIST"
          ? "/pharmacy"
          : user.role === "ADMIN"
            ? "/admin"
            : "/frontdesk";

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-slate-900">
        Skip to content
      </a>
      <aside className="flex w-full shrink-0 flex-col bg-[#103d3c] text-white md:sticky md:top-0 md:h-screen md:w-60 md:overflow-y-auto">
        <div className="flex items-center gap-3 px-5 py-5 md:px-4 md:py-6">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#c4e7df] text-[#104c4a]">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <Link href={home} className="font-bold tracking-tight text-white">Clinic CMS</Link>
            <p className="text-xs text-[#b8d7d1]">Care, connected.</p>
          </div>
        </div>
        <DashboardNavigation role={user.role} />
        <div className="border-t border-white/15 p-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#c4e7df] text-xs font-bold text-[#104c4a]">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.firstName} {user.lastName}</p>
              <p className="text-xs text-[#c2ded8]">{user.role.replaceAll("_", " ")}</p>
            </div>
          </div>
          <div className="mt-2 flex gap-1 md:flex-col">
            <Link href="/account/password" className="flex flex-1 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#d7eae7] hover:bg-white/10 hover:text-white">
              <KeyRound className="h-4 w-4" aria-hidden="true" /> Change password
            </Link>
            <form
              className="flex-1"
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#d7eae7] hover:bg-white/10 hover:text-white">
                <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main id="workspace-content" className="workspace min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-[1440px]">{children}</div>
      </main>
    </div>
  );
}
