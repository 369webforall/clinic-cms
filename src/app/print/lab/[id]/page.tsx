import { notFound } from "next/navigation";
import { getLabReportForPrint } from "@/server/actions/lab";
import { ClinicHeader } from "@/components/print/clinic-header";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { formatDateTime } from "@/lib/utils";

export default async function PrintLabPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lab = await getLabReportForPrint(id);
  if (!lab) notFound();

  return (
    <>
      <PrintToolbar title={`Lab ${lab.testName}`} />
      <article className="print-page">
        <ClinicHeader
          subtitle="LABORATORY REPORT"
          docNo={lab.sampleId || lab.id.slice(-8).toUpperCase()}
        />
        <div className="mb-6 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase text-slate-500">Patient</p>
            <p className="font-semibold">
              {lab.patient.firstName} {lab.patient.lastName}
            </p>
            <p className="text-slate-600">{lab.patient.mrn}</p>
          </div>
          <div className="text-right">
            <p>Ordered: {formatDateTime(lab.orderedAt)}</p>
            {lab.completedAt && <p>Reported: {formatDateTime(lab.completedAt)}</p>}
            <p>
              Ordering doctor: Dr. {lab.encounter.doctor.firstName}{" "}
              {lab.encounter.doctor.lastName}
            </p>
          </div>
        </div>

        <table className="mb-6 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-slate-800 text-left">
              <th className="py-2">Test</th>
              <th className="py-2">Result</th>
              <th className="py-2">Unit</th>
              <th className="py-2">Reference</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="py-3 font-medium">
                {lab.testName}
                {lab.testCode && (
                  <span className="ml-2 font-mono text-xs text-slate-500">
                    {lab.testCode}
                  </span>
                )}
              </td>
              <td className="py-3 font-semibold">{lab.result || "—"}</td>
              <td className="py-3">{lab.resultUnit || "—"}</td>
              <td className="py-3">{lab.referenceRange || "—"}</td>
              <td className="py-3">{lab.status.replace(/_/g, " ")}</td>
            </tr>
          </tbody>
        </table>

        <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
          Laboratory results for clinical correlation only · Clinic CMS
        </footer>
      </article>
    </>
  );
}
