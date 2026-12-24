'use client';

import { useMemo } from 'react';
import { AlertCircle, CheckCircle2, Ticket, Wrench, Zap } from 'lucide-react';
import type { StationHealthSummary, TicketQueueSummary } from '@/types/gridpulse';
import { formatBDT } from '@/lib/formatters';

export type TriageTab = 'urgent' | 'warning' | 'all';

interface TriageQueuePanelProps {
  stationSummaries: StationHealthSummary[];
  ticketQueue: TicketQueueSummary;
  selectedStationId: string | null;
  selectedArea: string;
  activeTab: TriageTab;
  onTabChange: (tab: TriageTab) => void;
  onSelectStation: (stationId: string, openDrawer?: boolean) => void;
}

export function TriageQueuePanel({
  stationSummaries,
  ticketQueue,
  selectedStationId,
  selectedArea,
  activeTab,
  onTabChange,
  onSelectStation,
}: TriageQueuePanelProps) {
  const { urgentList, warningList, allList } = useMemo(() => {
    const urgent = stationSummaries.filter((s) => s.status === 'critical');
    const warning = stationSummaries.filter((s) => s.status === 'warning');
    return { urgentList: urgent, warningList: warning, allList: stationSummaries };
  }, [stationSummaries]);

  const visibleStations =
    activeTab === 'urgent' ? urgentList : activeTab === 'warning' ? warningList : allList;

  const tabs: Array<{ id: TriageTab; label: string; count: number }> = [
    { id: 'urgent', label: 'Urgent', count: urgentList.length },
    { id: 'warning', label: 'Warning', count: warningList.length },
    { id: 'all', label: 'All', count: allList.length },
  ];

  return (
    <aside className="lg:col-span-4 xl:col-span-3 gp-panel flex flex-col xl:h-full xl:min-h-0 overflow-hidden">
      {/* 36px Header */}
      <div className="gp-panel-header">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider truncate"
          style={{ color: 'var(--text-primary)' }}
        >
          Incident Triage Queue
        </h2>
        <span
          className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded whitespace-nowrap shrink-0"
          style={{
            background:
              urgentList.length > 0 ? 'var(--accent-red-soft)' : 'var(--accent-emerald-soft)',
            color:
              urgentList.length > 0 ? 'var(--accent-red)' : 'var(--accent-emerald-bright)',
          }}
        >
          {urgentList.length} CRIT
        </span>
      </div>

      {/* Segmented Tabs */}
      <div className="px-3 pt-2.5 pb-2 shrink-0">
        <div
          className="grid grid-cols-3 gap-1 p-0.5 rounded-lg text-[10.5px] font-semibold"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className="py-1 rounded-md transition cursor-pointer font-mono-num"
                style={{
                  background: active ? 'var(--bg-panel-solid)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: active ? '0 1px 3px rgba(0,0,0,0.22)' : 'none',
                }}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Dense Scrollable Station Cards with 3px Left Severity Bars */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-2.5 space-y-2 max-h-[380px] xl:max-h-none">
        {visibleStations.length === 0 ? (
          <div className="gp-card p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            <CheckCircle2
              className="w-4 h-4 mx-auto mb-1"
              style={{ color: 'var(--accent-emerald-bright)' }}
            />
            No {activeTab} stations in {selectedArea === 'ALL' ? 'Dhaka' : selectedArea}.
          </div>
        ) : (
          visibleStations.map((item, idx) => {
            const isCrit = item.status === 'critical';
            const isWarn = item.status === 'warning';
            const accent = isCrit
              ? 'var(--accent-red)'
              : isWarn
                ? 'var(--accent-amber)'
                : 'var(--accent-emerald-bright)';
            const isSelected = item.station.station_id === selectedStationId;

            return (
              <button
                key={item.station.station_id}
                type="button"
                onClick={() => onSelectStation(item.station.station_id, true)}
                className="gp-card w-full text-left px-2.5 py-2 cursor-pointer"
                style={{
                  borderLeft: `3px solid ${accent}`,
                  background: isSelected && isCrit
                    ? 'var(--card-crit-bg)'
                    : isSelected && isWarn
                      ? 'var(--card-warn-bg)'
                      : undefined,
                  borderColor: isSelected ? accent : undefined,
                  boxShadow: isSelected
                    ? isCrit
                      ? '0 0 0 1px rgba(239, 68, 68, 0.55), 0 0 18px -6px rgba(239, 68, 68, 0.5)'
                      : `0 0 0 1px ${accent}`
                    : undefined,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="text-[11.5px] font-bold truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span className="font-mono-num">{item.station.station_id}</span> ·{' '}
                      {item.station.name}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className="text-[9px] font-mono-num uppercase font-bold px-1.5 py-0.5 rounded"
                        style={{
                          background: isCrit
                            ? 'var(--accent-red-soft)'
                            : isWarn
                              ? 'var(--accent-amber-soft)'
                              : 'var(--accent-emerald-soft)',
                          color: accent,
                        }}
                      >
                        {isCrit ? `CRIT #${idx + 1}` : isWarn ? 'WARN' : 'HEALTHY'}
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {item.station.area}
                      </span>
                    </div>
                  </div>

                  {/* Urgency Score + Micro Bar */}
                  <div className="text-right shrink-0 font-mono-num w-14">
                    <div className="text-xs font-extrabold leading-none" style={{ color: accent }}>
                      {item.urgencyScore}
                      <span className="text-[9px] opacity-65">/100</span>
                    </div>
                    <div
                      className="w-full h-1 rounded-full overflow-hidden mt-1"
                      style={{ background: 'var(--bg-input)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${item.urgencyScore}%`, background: accent }}
                      />
                    </div>
                  </div>
                </div>

                <div
                  className="mt-1.5 space-y-0.5 text-[10.5px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <Zap className="w-3 h-3 shrink-0" style={{ color: accent }} />
                    <span className="truncate">{item.faultSummary}</span>
                  </div>

                  {item.openTicketSummary ? (
                    <div className="flex items-center gap-1.5 truncate font-mono-num text-[10px]">
                      <Ticket
                        className="w-3 h-3 shrink-0"
                        style={{ color: 'var(--accent-cyan-bright)' }}
                      />
                      <span className="truncate">{item.openTicketSummary}</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span>{item.periodSessions} sessions</span>
                      <span>{formatBDT(item.periodRevenueBdt, true)}</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Sub-Panel: Real Technician Tickets */}
      <div
        className="shrink-0 border-t px-3 py-2.5"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-elevated)',
        }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <h3
            className="text-[10.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Wrench className="w-3 h-3" style={{ color: 'var(--accent-cyan-bright)' }} />
            Technician Tickets
          </h3>
          <span
            className="text-[10px] font-mono-num font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            {ticketQueue.total} total
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num mb-2">
          <div className="gp-card py-1 px-1">
            <div className="text-[11.5px] font-extrabold" style={{ color: 'var(--accent-amber)' }}>
              {ticketQueue.open} <span className="text-[9px] font-semibold">OPEN</span>
            </div>
          </div>
          <div className="gp-card py-1 px-1">
            <div
              className="text-[11.5px] font-extrabold"
              style={{ color: 'var(--accent-cyan-bright)' }}
            >
              {ticketQueue.inProgress} <span className="text-[9px] font-semibold">ACTIVE</span>
            </div>
          </div>
          <div className="gp-card py-1 px-1">
            <div
              className="text-[11.5px] font-extrabold"
              style={{ color: 'var(--accent-emerald-bright)' }}
            >
              {ticketQueue.closed} <span className="text-[9px] font-semibold">CLOSED</span>
            </div>
          </div>
        </div>

        {/* Mini Scrolling Feed of Active Dispatches */}
        <div className="space-y-1 max-h-[76px] overflow-y-auto pr-0.5">
          {ticketQueue.activeItems.length === 0 ? (
            <div className="text-[10.5px] text-center py-1" style={{ color: 'var(--text-muted)' }}>
              No active tickets in scope
            </div>
          ) : (
            ticketQueue.activeItems.map((item) => {
              const isOpen = item.ticket.status === 'open';
              return (
                <button
                  key={item.ticket.ticket_id}
                  type="button"
                  onClick={() => onSelectStation(item.stationId, true)}
                  className="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-md transition hover:opacity-90 cursor-pointer text-[10.5px]"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                    <AlertCircle
                      className="w-3 h-3 shrink-0"
                      style={{
                        color:
                          item.fault.severity === 'critical'
                            ? 'var(--accent-red)'
                            : 'var(--accent-amber)',
                      }}
                    />
                    <span className="truncate">
                      <strong
                        className="font-mono-num"
                        style={{ color: 'var(--accent-cyan-bright)' }}
                      >
                        {item.ticket.ticket_id}
                      </strong>{' '}
                      {item.ticket.technician} · {item.stationName}
                    </span>
                  </span>
                  <span
                    className="font-mono-num text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0"
                    style={{
                      background: isOpen
                        ? 'var(--accent-amber-soft)'
                        : 'var(--accent-cyan-soft)',
                      color: isOpen ? 'var(--accent-amber)' : 'var(--accent-cyan-bright)',
                    }}
                  >
                    {isOpen ? 'Open' : 'Active'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
