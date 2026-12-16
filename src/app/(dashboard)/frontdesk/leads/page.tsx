import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { CLINIC_TIME_ZONE } from "@/lib/appointments/schedule";
import { getLeadsPage, listLeads, MAX_LEADS_PAGE } from "@/lib/leads";

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: CLINIC_TIME_ZONE,
});

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "FRONTDESK", "NURSE"].includes(session.user.role)) redirect("/");

  const page = getLeadsPage((await searchParams).page);
  let result: Awaited<ReturnType<typeof listLeads>>;
  try {
    result = await listLeads(page);
  } catch (error) {
    console.error("Unable to load website leads", error instanceof Error ? error.name : "unknown error");
    return (
      <div className="space-y-4">
        <Link href="/frontdesk" className="text-sm text-slate-500 hover:text-slate-800">
          &larr; Frontdesk
        </Link>
        <h1 className="text-2xl font-bold text-slate-900">Website leads</h1>
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          Leads could not be loaded. Check the marketing database configuration and try again.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/frontdesk" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-4 w-4" /> Frontdesk
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Website leads</h1>
        <p className="text-slate-500">Consented website follow-up requests, newest first. Times are Nepal time.</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="p-4">Received</th>
              <th scope="col" className="p-4">Name</th>
              <th scope="col" className="p-4">Phone</th>
              <th scope="col" className="p-4">Request</th>
              <th scope="col" className="p-4">Source</th>
              <th scope="col" className="p-4">Consent recorded</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {result.leads.length === 0 ? (
              <tr><td colSpan={6} className="p-4 text-slate-500">
                {page === 1 ? "No website leads yet." : "No leads on this page."}
              </td></tr>
            ) : result.leads.map((lead) => (
              <tr key={lead.id}>
                <td className="whitespace-nowrap p-4">{dateFormat.format(lead.created_at)}</td>
                <td className="p-4 font-medium text-slate-900">{lead.name}</td>
                <td className="whitespace-nowrap p-4">{lead.phone}</td>
                <td className="p-4">{lead.summary}</td>
                <td className="p-4">{lead.source}</td>
                <td className="whitespace-nowrap p-4">{dateFormat.format(lead.consent_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav aria-label="Leads pages" className="flex items-center gap-4 text-sm">
        {page > 1 && <Link className="text-blue-700 hover:underline" href={`/frontdesk/leads?page=${page - 1}`}>Previous</Link>}
        <span className="text-slate-600">Page {page}</span>
        {result.hasNext && page < MAX_LEADS_PAGE && <Link className="text-blue-700 hover:underline" href={`/frontdesk/leads?page=${page + 1}`}>Next</Link>}
      </nav>
    </div>
  );
}
