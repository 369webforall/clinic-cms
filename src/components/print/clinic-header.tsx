export function ClinicHeader({
  subtitle,
  docNo,
}: {
  subtitle: string;
  docNo?: string;
}) {
  return (
    <header className="mb-6 border-b border-slate-300 pb-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Clinic CMS</h1>
          <p className="text-sm text-slate-600">
            Orthopedic &amp; General Physician
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Local clinic · Printed {new Date().toLocaleString("en-NP")}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold">{subtitle}</p>
          {docNo && <p className="font-mono text-xs text-slate-500">{docNo}</p>}
        </div>
      </div>
    </header>
  );
}
