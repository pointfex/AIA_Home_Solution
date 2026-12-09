"use client";

import { Button } from "@/components/admin/ui";
import "@/app/admin.css";

export default function AdminError({ retry }: { retry: () => void }) {
  return (
    <main id="main-content" className="a-workspace !block p-4 sm:p-8">
      <section className="a-panel a-panel-pad mx-auto max-w-xl space-y-4" role="alert">
        <h1>Workspace unavailable</h1>
        <p>We couldn’t load your workspace. Try again to reconnect and load your data.</p>
        <Button onClick={retry}>Retry</Button>
      </section>
    </main>
  );
}
