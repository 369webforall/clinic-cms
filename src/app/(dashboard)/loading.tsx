export default function DashboardLoading() {
  return (
    <div role="status" aria-label="Loading workspace" className="space-y-6">
      <span className="sr-only">Loading workspace…</span>
      <div aria-hidden="true" className="space-y-6 motion-safe:animate-pulse">
        <div className="space-y-3">
          <div className="h-7 w-48 rounded bg-slate-200" />
          <div className="h-4 w-64 max-w-full rounded bg-slate-200" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 rounded-xl border border-slate-200 bg-white p-4">
              <div className="h-4 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-6 w-16 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-5 w-40 rounded bg-slate-200" />
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-10 rounded bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
