import { Suspense } from 'react';
import { DashboardClientShell } from '@/components/dashboard/DashboardClientShell';

function DashboardShellFallback() {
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

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardShellFallback />}>
      <DashboardClientShell />
    </Suspense>
  );
}
