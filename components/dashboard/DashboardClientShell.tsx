'use client';

import dynamic from 'next/dynamic';

function ClientShellFallback() {
  return (
    <main
      suppressHydrationWarning
      className="min-h-screen xl:h-screen flex items-center justify-center p-6 text-xs font-mono-num"
      style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
    >
      Loading GridPulse Command Center…
    </main>
  );
}

// Skip SSR for the interactive MapLibre/WebGL workspace so browser extensions
// injecting DOM attributes (e.g. bis_skin_checked) cannot trigger hydration diffs.
const DynamicDashboardClient = dynamic(
  () => import('./DashboardClient').then((mod) => mod.DashboardClient),
  {
    ssr: false,
    loading: () => <ClientShellFallback />,
  }
);

export function DashboardClientShell() {
  return <DynamicDashboardClient />;
}
