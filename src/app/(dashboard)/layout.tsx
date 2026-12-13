import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/lib/auth";
import {
  Users,
  Stethoscope,
  FlaskConical,
  Pill,
  CreditCard,
  Bot,
  LogOut,
  KeyRound,
  UsersRound,
} from "lucide-react";

const navItems = [
  {
    href: "/frontdesk",
    label: "Frontdesk",
    icon: Users,
    roles: ["ADMIN", "FRONTDESK", "NURSE"],
  },
  {
    href: "/doctor",
    label: "Doctor",
    icon: Stethoscope,
    roles: ["ADMIN", "DOCTOR"],
  },
  {
    href: "/lab",
    label: "Lab",
    icon: FlaskConical,
    roles: ["ADMIN", "LAB_TECH", "DOCTOR"],
  },
  {
    href: "/pharmacy",
    label: "Pharmacy",
    icon: Pill,
    roles: ["ADMIN", "PHARMACIST", "DOCTOR"],
  },
  {
    href: "/billing",
    label: "Billing",
    icon: CreditCard,
    roles: ["ADMIN", "FRONTDESK"],
  },
  {
    href: "/admin/agents",
    label: "AI Agents",
    icon: Bot,
    roles: ["ADMIN", "DOCTOR", "FRONTDESK"],
  },
  {
    href: "/admin/doctors",
    label: "Doctors",
    icon: UsersRound,
    roles: ["ADMIN"],
  },
];

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { user } = session;
  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();
  const visibleNav = navItems.filter((item) => item.roles.includes(user.role));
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
    <div className="flex min-h-screen bg-slate-50">
      <aside className="flex w-56 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4">
          <Link href={home} className="font-bold text-slate-900">
            Clinic CMS
          </Link>
          <p className="text-xs text-slate-500">Phase 6 · Agentic AI</p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3">
          <Link
            href="/account/password"
            className="mb-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-100"
          >
            <KeyRound className="h-4 w-4" />
            Change password
          </Link>
          <div className="mb-2 flex items-center gap-2 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">
                {user.firstName} {user.lastName}
              </p>
              <p className="truncate text-xs text-slate-500">{user.role}</p>
            </div>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="flex-1 overflow-auto p-6">{children}</main>
    </div>
  );
}
