export function WorkspaceKpiSkeleton() {
  return (
    <div className="a-kpi-grid" aria-hidden="true">
      {[0, 1, 2, 3].map(index => (
        <div className="a-kpi space-y-3" key={index}>
          <span className="block h-3 w-2/3 rounded-sm bg-(--a-surface-2)" />
          <span className="block h-7 w-1/2 rounded-sm bg-(--a-surface-2)" />
          <span className="block h-3 w-3/4 rounded-sm bg-(--a-surface-2)" />
        </div>
      ))}
    </div>
  );
}

export function AdminWorkspaceSkeleton() {
  return (
    <div className="a-workspace" role="status">
      <span className="a-sr">Loading workspace…</span>
      <aside className="a-sidebar" aria-hidden="true">
        <div className="a-sidebar-header">
          <div className="h-10 w-32 rounded-md bg-(--sf-dark-border)" />
        </div>
        <div className="a-sidebar-scroll space-y-4 p-4">
          {[0, 1, 2, 3, 4, 5].map(index => (
            <div className="h-9 rounded-md bg-(--sf-dark-border)" key={index} />
          ))}
        </div>
      </aside>
      <div className="a-main" aria-hidden="true">
        <div className="a-topbar">
          <span className="block h-6 w-32 rounded-sm bg-(--a-surface-2)" />
          <span className="ms-auto block size-9 rounded-full bg-(--a-surface-2)" />
        </div>
        <main id="main-content" className="a-content space-y-5">
          <div className="h-8 w-52 max-w-full rounded-sm bg-(--a-surface-2)" />
          <WorkspaceKpiSkeleton />
        </main>
      </div>
    </div>
  );
}
