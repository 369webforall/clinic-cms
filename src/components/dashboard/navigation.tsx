"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { Role } from "@prisma/client";
import {
  Bot,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  Pill,
  Stethoscope,
  Users,
  UsersRound,
} from "lucide-react";

const items = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, roles: ["ADMIN"] },
  { href: "/frontdesk", label: "Frontdesk", icon: Users, roles: ["ADMIN", "FRONTDESK", "NURSE"] },
  { href: "/doctor", label: "Doctor", icon: Stethoscope, roles: ["ADMIN", "DOCTOR"] },
  { href: "/lab", label: "Laboratory", icon: FlaskConical, roles: ["ADMIN", "LAB_TECH", "DOCTOR"] },
  { href: "/pharmacy", label: "Pharmacy", icon: Pill, roles: ["ADMIN", "PHARMACIST", "DOCTOR"] },
  { href: "/billing", label: "Billing", icon: CreditCard, roles: ["ADMIN", "FRONTDESK"] },
  { href: "/admin/agents", label: "AI Agents", icon: Bot, roles: ["ADMIN", "DOCTOR", "FRONTDESK"] },
  { href: "/admin/doctors", label: "Doctors", icon: UsersRound, roles: ["ADMIN"] },
  { href: "/admin/activity", label: "Activity log", icon: ClipboardList, roles: ["ADMIN"] },
];

export function DashboardNavigation({ role }: { role: Role }) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const visible = items.filter((item) => item.roles.includes(role));

  function links(closeMenu?: () => void) {
    return visible.map((item) => {
      const active = item.href === "/admin"
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? "page" : undefined}
          onClick={closeMenu}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            active
              ? "bg-white text-[#104c4a] shadow-sm"
              : "text-[#d7eae7] hover:bg-white/10 hover:text-white"
          }`}
        >
          <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          {item.label}
        </Link>
      );
    });
  }

  return (
    <>
      <nav aria-label="Main navigation" className="hidden flex-1 space-y-1 px-3 py-5 md:block">
        <p className="px-3 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#aacdc7]">Workspace</p>
        {links()}
      </nav>
      <details ref={menuRef} className="group px-3 pb-3 md:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-white/20 px-3 py-2.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          Navigate workspace
          <ChevronDown className="h-4 w-4 transition group-open:rotate-180" aria-hidden="true" />
        </summary>
        <nav aria-label="Mobile navigation" className="space-y-1 pt-2">
          {links(() => {
            if (menuRef.current) menuRef.current.open = false;
          })}
        </nav>
      </details>
    </>
  );
}
