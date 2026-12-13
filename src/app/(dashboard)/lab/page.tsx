import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getLabQueue } from "@/server/actions/lab";
import { LabQueue } from "@/components/lab/lab-queue";

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!["ADMIN", "LAB_TECH", "DOCTOR"].includes(session.user.role)) {
    redirect("/frontdesk");
  }

  const params = await searchParams;
  const status = params.status ?? "ACTIVE";
  let items = await getLabQueue(status === "ACTIVE" ? undefined : status);
  if (status === "ACTIVE") {
    items = items.filter((i) =>
      ["ORDERED", "SAMPLE_COLLECTED", "IN_PROGRESS"].includes(i.status)
    );
  }

  const canEnterResults = ["LAB_TECH", "ADMIN"].includes(session.user.role);
  const canUpdateStatus = canEnterResults;
  const tabs = [
    { key: "ACTIVE", label: "Active" },
    { key: "COMPLETED", label: "Completed" },
    { key: "ALL", label: "All" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Laboratory</h1>
        <p className="text-slate-500">Orders · samples · results</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/lab?status=${t.key}`}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              status === t.key
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <LabQueue
        items={items}
        canEnterResults={canEnterResults}
        canUpdateStatus={canUpdateStatus}
      />
    </div>
  );
}
