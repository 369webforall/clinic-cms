import Link from "next/link";
import { Printer } from "lucide-react";

export function PrintLink({
  href,
  label = "Print / PDF",
}: {
  href: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      <Printer className="h-3.5 w-3.5" />
      {label}
    </Link>
  );
}
