import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { getClinicDayBounds, isClinicDateKey } from "@/lib/appointments/schedule";
import { ArrowLeft } from "lucide-react";
import { Prisma } from "@prisma/client";

type ActivitySearchParams = {
  staffId?: string | string[];
  action?: string | string[];
  from?: string | string[];
  to?: string | string[];
  patientMrn?: string | string[];
  appointmentId?: string | string[];
  page?: string | string[];
};

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<ActivitySearchParams>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/frontdesk");

  const params = await searchParams;
  const filters = {
    staffId: firstParam(params.staffId).slice(0, 100),
    action: firstParam(params.action).slice(0, 100),
    from: firstParam(params.from).slice(0, 10),
    to: firstParam(params.to).slice(0, 10),
    patientMrn: firstParam(params.patientMrn).trim().slice(0, 100),
    appointmentId: firstParam(params.appointmentId).trim().slice(0, 100),
  };
  const conditions: Prisma.AuditLogWhereInput[] = [];
  let filterError: string | null = null;
  const dateRange: Prisma.DateTimeFilter = {};

  if (filters.staffId) conditions.push({ userId: filters.staffId });
  if (filters.action) conditions.push({ action: filters.action });

  if (filters.from) {
    if (!isClinicDateKey(filters.from)) {
      filterError = "Enter a valid start date.";
    } else {
      dateRange.gte = getClinicDayBounds(filters.from).start;
    }
  }
  if (filters.to) {
    if (!isClinicDateKey(filters.to)) {
      filterError = "Enter a valid end date.";
    } else {
      dateRange.lt = getClinicDayBounds(filters.to).end;
    }
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    filterError = "The start date must be on or before the end date.";
  }
  if (dateRange.gte || dateRange.lt) conditions.push({ createdAt: dateRange });

  if (filters.appointmentId) {
    conditions.push({
      entity: "Appointment",
      entityId: filters.appointmentId,
    });
  }

  if (filters.patientMrn) {
    const patient = await prisma.patient.findUnique({
      where: { mrn: filters.patientMrn },
      select: { id: true },
    });
    if (!patient) {
      filterError = "No patient was found with that MRN.";
      conditions.push({ id: { in: [] } });
    } else {
      const [appointments, encounters, labOrders, prescriptions, invoices] =
        await Promise.all([
          prisma.appointment.findMany({
            where: { patientId: patient.id },
            select: { id: true },
          }),
          prisma.encounter.findMany({
            where: { patientId: patient.id },
            select: { id: true },
          }),
          prisma.labOrder.findMany({
            where: { patientId: patient.id },
            select: { id: true },
          }),
          prisma.prescription.findMany({
            where: { patientId: patient.id },
            select: { id: true },
          }),
          prisma.invoice.findMany({
            where: { patientId: patient.id },
            select: { id: true },
          }),
        ]);
      const relatedEntityIds = [
        patient.id,
        ...appointments.map(({ id }) => id),
        ...encounters.map(({ id }) => id),
        ...labOrders.map(({ id }) => id),
        ...prescriptions.map(({ id }) => id),
        ...invoices.map(({ id }) => id),
      ];
      conditions.push({ entityId: { in: relatedEntityIds } });
    }
  }

  if (filterError) conditions.push({ id: { in: [] } });
  const where: Prisma.AuditLogWhereInput = conditions.length
    ? { AND: conditions }
    : {};

  const [staff, actions, total] = await Promise.all([
    prisma.user.findMany({
      where: { auditLogs: { some: {} } },
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
    prisma.auditLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.auditLog.count({ where }),
  ]);
  const pageSize = 30;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = Number(firstParam(params.page));
  const page = Math.min(
    totalPages,
    Math.max(1, Math.floor(Number.isFinite(requestedPage) ? requestedPage : 1))
  );
  const logs = await prisma.auditLog.findMany({
    where,
    include: {
      user: { select: { firstName: true, lastName: true, role: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  function pageHref(nextPage: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) query.set(key, value);
    }
    query.set("page", String(nextPage));
    return `/admin/activity?${query.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Admin
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Activity log</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review recorded changes by staff, patient, appointment, action, or date.
          Times use Asia/Kathmandu.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          This log records changes; patient searches and profile views are not currently tracked.
        </p>
      </div>

      <form
        action="/admin/activity"
        method="get"
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm font-medium text-slate-700">
          Staff member
          <select
            name="staffId"
            defaultValue={filters.staffId}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All staff</option>
            {staff.map((member) => (
              <option key={member.id} value={member.id}>
                {member.firstName} {member.lastName} ({member.role.replaceAll("_", " ")})
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Action
          <select
            name="action"
            defaultValue={filters.action}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">All actions</option>
            {actions.map(({ action }) => (
              <option key={action} value={action}>
                {action.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Patient MRN
          <input
            name="patientMrn"
            defaultValue={filters.patientMrn}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            placeholder="e.g. P-2026-0001"
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Appointment ID
          <input
            name="appointmentId"
            defaultValue={filters.appointmentId}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            placeholder="Exact appointment ID"
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          From (clinic date)
          <input
            type="date"
            name="from"
            defaultValue={filters.from}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          To (clinic date)
          <input
            type="date"
            name="to"
            defaultValue={filters.to}
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            className="h-9 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Apply filters
          </button>
          <Link
            href="/admin/activity"
            className="inline-flex h-9 items-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Clear
          </Link>
        </div>
      </form>

      {filterError && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {filterError}
        </p>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <p className="text-sm text-slate-600">
            {total} {total === 1 ? "event" : "events"}
          </p>
          <p className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </p>
        </div>
        {logs.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No activity matches these filters.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.map((log) => (
              <li key={log.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">
                      {log.action.replaceAll("_", " ")} · {log.entity}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {log.user
                        ? `${log.user.firstName} ${log.user.lastName} · ${log.user.role.replaceAll("_", " ")}`
                        : "System / external"}
                    </p>
                  </div>
                  <time className="text-sm text-slate-500">
                    {formatDateTime(log.createdAt)}
                  </time>
                </div>
                {log.entityId && (
                  <p className="mt-2 break-all text-xs text-slate-500">
                    Record ID: <code>{log.entityId}</code>
                  </p>
                )}
                {log.details !== null && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium text-blue-700 hover:text-blue-900">
                      View change details
                    </summary>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        {totalPages > 1 && (
          <nav
            aria-label="Activity log pages"
            className="flex items-center justify-end gap-4 border-t border-slate-200 px-4 py-3 text-sm"
          >
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="font-medium text-blue-700 hover:text-blue-900">
                Previous
              </Link>
            ) : (
              <span className="text-slate-400">Previous</span>
            )}
            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className="font-medium text-blue-700 hover:text-blue-900">
                Next
              </Link>
            ) : (
              <span className="text-slate-400">Next</span>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
