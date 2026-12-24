import type { ReactNode } from 'react';


export default function DashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <div suppressHydrationWarning className="flex-1 min-h-full flex flex-col">
      {children}
    </div>
  );
}
