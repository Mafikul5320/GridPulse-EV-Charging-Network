'use client';

import { AlertOctagon, RotateCcw, SearchX } from 'lucide-react';
import { formatShortDate } from '@/lib/formatters';

export function LoadingState() {
  return (
    <section
      className="flex flex-col gap-3 xl:flex-1 xl:min-h-0"
      aria-label="Loading dashboard telemetry"
    >
      {/* KPI Strip Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
        <div className="gp-panel p-3"><div className="skeleton h-14 w-full" /></div>
        <div className="gp-panel p-3"><div className="skeleton h-14 w-full" /></div>
        <div className="gp-panel p-3"><div className="skeleton h-14 w-full" /></div>
        <div className="gp-panel p-3"><div className="skeleton h-14 w-full" /></div>
      </div>

      {/* 12-Column Workbench Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 xl:flex-1 xl:min-h-0">
        <div className="lg:col-span-4 xl:col-span-3 gp-panel p-3 space-y-2.5">
          <div className="skeleton h-6 w-2/3" />
          <div className="skeleton h-7 w-full" />
          <div className="skeleton h-20 w-full" />
          <div className="skeleton h-20 w-full" />
          <div className="skeleton h-20 w-full" />
          <div className="skeleton h-20 w-full" />
        </div>

        <div className="lg:col-span-8 xl:col-span-6 flex flex-col gap-3 xl:min-h-0">
          <div className="gp-panel p-3 xl:flex-[64] min-h-[340px]">
            <div className="skeleton h-full min-h-[310px] w-full" />
          </div>
          <div className="gp-panel p-3 xl:flex-[36]">
            <div className="skeleton h-40 xl:h-full w-full" />
          </div>
        </div>

        <div className="lg:col-span-12 xl:col-span-3 grid grid-cols-1 md:grid-cols-2 xl:flex xl:flex-col gap-3">
          <div className="gp-panel p-3 xl:flex-[46]">
            <div className="skeleton h-48 xl:h-full w-full" />
          </div>
          <div className="gp-panel p-3 xl:flex-[54]">
            <div className="skeleton h-52 xl:h-full w-full" />
          </div>
        </div>
      </div>
    </section>
  );
}

interface EmptyStateProps {
  selectedArea: string;
  startDate: string;
  endDate: string;
  onReset: () => void;
}

export function EmptyState({
  selectedArea,
  startDate,
  endDate,
  onReset,
}: EmptyStateProps) {
  return (
    <section className="gp-panel p-10 text-center max-w-lg mx-auto my-12">
      <div
        className="w-12 h-12 mx-auto rounded-xl flex items-center justify-center mb-3"
        style={{
          background: 'var(--accent-cyan-soft)',
          color: 'var(--accent-cyan-bright)',
        }}
      >
        <SearchX className="w-6 h-6" />
      </div>
      <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
        No Matching Stations or Sessions
      </h2>
      <p
        className="text-xs mt-1.5 leading-relaxed"
        style={{ color: 'var(--text-secondary)' }}
      >
        Active filters (
        <span className="font-semibold">
          {selectedArea === 'ALL' ? 'All Dhaka' : selectedArea}
        </span>{' '}
        •{' '}
        <span className="font-mono-num">
          {formatShortDate(startDate)} – {formatShortDate(endDate, true)}
        </span>
        ) returned zero operational records.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer transition hover:opacity-90"
        style={{ background: 'var(--accent-emerald)' }}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Reset All Filters
      </button>
    </section>
  );
}

interface ErrorStateProps {
  message: string | null;
  onRetry: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <section
      className="gp-panel p-10 text-center max-w-lg mx-auto my-12"
      style={{ borderColor: 'var(--accent-red)' }}
    >
      <div
        className="w-12 h-12 mx-auto rounded-xl flex items-center justify-center mb-3"
        style={{
          background: 'var(--accent-red-soft)',
          color: 'var(--accent-red)',
        }}
      >
        <AlertOctagon className="w-6 h-6" />
      </div>
      <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
        Unable to Load Network Telemetry
      </h2>
      <p
        className="text-xs mt-1.5 leading-relaxed"
        style={{ color: 'var(--text-secondary)' }}
      >
        {message ||
          'Failed to fetch /data/gridpulse-data.json. Check that the export file is accessible and retry.'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer transition hover:opacity-90"
        style={{ background: 'var(--accent-red)' }}
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Retry Load
      </button>
    </section>
  );
}
