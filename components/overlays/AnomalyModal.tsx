'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { AnomalyRuleId, CleaningSummary } from '@/types/gridpulse';
import { getAnomalyRuleLabel } from '@/lib/data-cleaner';
import { formatBDT, formatDateTime, formatDuration } from '@/lib/formatters';

interface AnomalyModalProps {
  isOpen: boolean;
  cleaning: CleaningSummary | null;
  excludeAnomalies: boolean;
  onToggleExclude: (exclude: boolean) => void;
  onClose: () => void;
}

export function AnomalyModal({
  isOpen,
  cleaning,
  excludeAnomalies,
  onToggleExclude,
  onClose,
}: AnomalyModalProps) {
  const [selectedRule, setSelectedRule] = useState<AnomalyRuleId | 'ALL'>('ALL');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !cleaning) return null;

  const visibleFlagged =
    selectedRule === 'ALL'
      ? cleaning.flaggedSessions
      : cleaning.flaggedSessions.filter((s) =>
          s.anomaly?.rules.includes(selectedRule)
        );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Data Hygiene and Anomaly Inspector"
        className="relative z-10 gp-panel w-full max-w-2xl p-5 max-h-[86vh] flex flex-col"
        style={{
          background: 'var(--bg-panel-solid)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 pb-3 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" style={{ color: 'var(--accent-amber)' }} />
              Data Hygiene &amp; Anomaly Inspector
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {cleaning.totalFlaggedCount} anomalous records flagged across{' '}
              {cleaning.rawTotals.count.toLocaleString()} raw sessions (
              {cleaning.cleanTotals.count.toLocaleString()} clean records).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close anomaly modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Exclusion Toggle */}
        <div
          className="my-3 p-3 rounded-xl flex items-center justify-between gap-3"
          style={{
            background: 'var(--accent-amber-soft)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        >
          <div>
            <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Exclude Flagged Anomalies from KPIs
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Filters duplicate IDs, null revenue, 0m durations, and negative energy reads from
              KPIs, WoW chart, Heatmap, and Drawer stats.
            </div>
          </div>

          <label className="inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={excludeAnomalies}
              onChange={(e) => onToggleExclude(e.target.checked)}
              className="sr-only peer"
              aria-label="Exclude Flagged Anomalies from KPIs"
            />
            <div className="w-11 h-6 rounded-full bg-slate-600 peer-checked:bg-emerald-500 relative after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Grouped Rule Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
          {cleaning.groups.map((grp) => {
            const active = selectedRule === grp.rule;
            return (
              <button
                key={grp.rule}
                type="button"
                onClick={() =>
                  setSelectedRule((prev) => (prev === grp.rule ? 'ALL' : grp.rule))
                }
                className="gp-card text-left p-2.5 cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent-amber)' : undefined,
                  background: active ? 'var(--accent-amber-soft)' : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{grp.label}</span>
                  <span
                    className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full"
                    style={{
                      background: 'var(--bg-input)',
                      color: 'var(--accent-amber)',
                    }}
                  >
                    {grp.count}
                  </span>
                </div>
                <p
                  className="text-[10.5px] mt-1 line-clamp-2"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {grp.description}
                </p>
                <div
                  className="mt-1.5 text-[10px] font-mono-num"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Impact: {grp.totalImpactKwh.toFixed(1)} kWh •{' '}
                  {formatBDT(grp.totalImpactBdt)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Flagged Sample Records Header */}
        <div className="flex items-center justify-between text-[11px] mb-2">
          <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Flagged Records ({visibleFlagged.length})
          </span>
          {selectedRule !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedRule('ALL')}
              className="font-semibold cursor-pointer hover:underline"
              style={{ color: 'var(--accent-cyan-bright)' }}
            >
              Show All ({cleaning.totalFlaggedCount})
            </button>
          )}
        </div>

        {/* Scrollable Records List */}
        <div className="overflow-y-auto space-y-2 pr-1 text-xs flex-1">
          {visibleFlagged.map((item) => (
            <div
              key={`${item.session_id}-${item.rowIndex}`}
              className="gp-card p-2.5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="font-mono-num font-bold"
                    style={{ color: 'var(--accent-amber)' }}
                  >
                    {item.session_id}
                  </span>
                  <span
                    className="font-mono-num text-[10px] px-1.5 py-0.5 rounded"
                    style={{ background: 'var(--bg-input)' }}
                  >
                    {item.charger_id}
                  </span>
                  {item.anomaly?.rules.map((r) => (
                    <span
                      key={r}
                      className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded"
                      style={{
                        background: 'var(--accent-amber-soft)',
                        color: 'var(--accent-amber)',
                      }}
                    >
                      {getAnomalyRuleLabel(r)}
                    </span>
                  ))}
                </div>
                <div
                  className="text-[11px] mt-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {item.anomaly?.detail}
                </div>
                <div
                  className="text-[10px] font-mono-num mt-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {formatDateTime(item.start)} • Dur: {formatDuration(item.durationMinutes)} •{' '}
                  {item.energy_kwh} kWh
                </div>
              </div>

              <div
                className="text-right font-mono-num text-[11px] font-bold shrink-0"
                style={{
                  color:
                    item.revenue_bdt === null ||
                    item.revenue_bdt === undefined ||
                    !Number.isFinite(item.revenue_bdt)
                      ? 'var(--accent-amber)'
                      : 'var(--accent-red)',
                }}
              >
                {formatBDT(item.revenue_bdt)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
