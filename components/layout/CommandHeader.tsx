'use client';

import { AlertTriangle, Calendar, MapPin, Moon, Sun, Zap } from 'lucide-react';
import type {
  DateRangeFilter,
  DateRangePreset,
  StationHealthSummary,
  UIViewState,
} from '@/types/gridpulse';
import { formatShortDate } from '@/lib/formatters';

interface CommandHeaderProps {
  stationSummaries: StationHealthSummary[];
  dateRange: DateRangeFilter;
  minDate: string;
  maxDate: string;
  onSelectPreset: (preset: Exclude<DateRangePreset, 'custom'>) => void;
  onCustomDateChange: (startDate: string, endDate: string) => void;
  areas: string[];
  selectedArea: string;
  onAreaChange: (area: string) => void;
  flaggedCount: number;
  excludeAnomalies: boolean;
  onOpenAnomalyModal: () => void;
  uiStatePreview: UIViewState;
  onUiStateChange: (state: UIViewState) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function CommandHeader({
  stationSummaries,
  dateRange,
  minDate,
  maxDate,
  onSelectPreset,
  onCustomDateChange,
  areas,
  selectedArea,
  onAreaChange,
  flaggedCount,
  excludeAnomalies,
  onOpenAnomalyModal,
  uiStatePreview,
  onUiStateChange,
  theme,
  onToggleTheme,
}: CommandHeaderProps) {
  const totalStations = stationSummaries.length;
  const healthyCount = stationSummaries.filter((s) => s.status === 'healthy').length;
  const criticalCount = stationSummaries.filter((s) => s.status === 'critical').length;
  const warningCount = stationSummaries.filter((s) => s.status === 'warning').length;

  const handlePresetOrCustom = (val: string) => {
    if (val === '30d' || val === '14d' || val === '7d') {
      onSelectPreset(val);
    } else if (val === 'custom') {
      onCustomDateChange(dateRange.startDate, dateRange.endDate);
    }
  };

  return (
    <header
      className="shrink-0 border-b px-3.5 py-2 xl:h-[52px] flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Left: Compact Breadcrumb & Inline Live Health Pills */}
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className="lg:hidden w-6 h-6 rounded-md flex items-center justify-center shrink-0"
            style={{
              background: 'var(--accent-emerald-soft)',
              color: 'var(--accent-emerald-bright)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
            }}
          >
            <Zap className="w-3.5 h-3.5" />
          </span>
          <span
            className="text-xs sm:text-[13px] font-bold tracking-tight whitespace-nowrap"
            style={{ color: 'var(--text-primary)' }}
          >
            GridPulse{' '}
            <span className="font-normal mx-1" style={{ color: 'var(--text-muted)' }}>
              /
            </span>{' '}
            <span style={{ color: 'var(--text-secondary)' }}>Dhaka EV Operations</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-mono-num">
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-semibold"
            style={{
              background: 'var(--accent-emerald-soft)',
              color: 'var(--accent-emerald-bright)',
            }}
          >
            <span className="live-dot" />
            {healthyCount}/{totalStations} Healthy
          </span>

          <span
            className="px-2 py-0.5 rounded-md font-semibold"
            style={{
              background: 'var(--accent-red-soft)',
              color: 'var(--accent-red)',
            }}
          >
            {criticalCount} Critical
          </span>

          <span
            className="hidden sm:inline-block px-2 py-0.5 rounded-md font-semibold"
            style={{
              background: 'var(--accent-amber-soft)',
              color: 'var(--accent-amber)',
            }}
          >
            {warningCount} Warning
          </span>
        </div>
      </div>

      {/* Right: Compact Operational Toolbar Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Date Range */}
        <div
          className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <select
            aria-label="Select date range"
            value={dateRange.preset}
            onChange={(e) => handlePresetOrCustom(e.target.value)}
            className="bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer font-mono-num"
            style={{ color: 'var(--text-primary)' }}
          >
            <option value="30d" style={{ background: 'var(--bg-panel-solid)' }}>
              30d ({formatShortDate(minDate)}–{formatShortDate(maxDate)})
            </option>
            <option value="14d" style={{ background: 'var(--bg-panel-solid)' }}>
              Last 14d
            </option>
            <option value="7d" style={{ background: 'var(--bg-panel-solid)' }}>
              Last 7d
            </option>
            <option value="custom" style={{ background: 'var(--bg-panel-solid)' }}>
              Custom
            </option>
          </select>

          {dateRange.preset === 'custom' && (
            <div className="flex items-center gap-1 text-[10.5px] font-mono-num pl-1 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
              <input
                type="date"
                aria-label="Start date"
                min={minDate}
                max={dateRange.endDate}
                value={dateRange.startDate}
                onChange={(e) => onCustomDateChange(e.target.value, dateRange.endDate)}
                className="bg-transparent outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              <span style={{ color: 'var(--text-muted)' }}>–</span>
              <input
                type="date"
                aria-label="End date"
                min={dateRange.startDate}
                max={maxDate}
                value={dateRange.endDate}
                onChange={(e) => onCustomDateChange(dateRange.startDate, e.target.value)}
                className="bg-transparent outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
          )}
        </div>

        {/* Area Filter */}
        <div
          className="h-8 flex items-center gap-1.5 px-2.5 rounded-lg"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <MapPin
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--accent-cyan-bright)' }}
          />
          <select
            aria-label="Filter by Dhaka area"
            value={selectedArea}
            onChange={(e) => onAreaChange(e.target.value)}
            className="bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <option value="ALL" style={{ background: 'var(--bg-panel-solid)' }}>
              All Dhaka ({areas.length || 8})
            </option>
            {areas.map((area) => (
              <option key={area} value={area} style={{ background: 'var(--bg-panel-solid)' }}>
                {area}
              </option>
            ))}
          </select>
        </div>

        {/* Anomalies Badge Button */}
        <button
          type="button"
          onClick={onOpenAnomalyModal}
          className="h-8 px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition hover:opacity-90"
          style={{
            background: 'var(--accent-amber-soft)',
            color: 'var(--accent-amber)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="font-mono-num">
            {flaggedCount} {excludeAnomalies ? 'Excluded' : 'Included'}
          </span>
        </button>

        {/* Edge-State UI Preview Switcher */}
        <div
          className="h-8 flex items-center gap-1 px-2.5 rounded-lg"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
          }}
          title="Preview Loading, Empty, and Error UI states"
        >
          <span
            className="text-[11px] font-medium select-none shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            State:
          </span>
          <select
            aria-label="Preview UI state"
            value={uiStatePreview}
            onChange={(e) => onUiStateChange(e.target.value as UIViewState)}
            className="bg-transparent text-[11.5px] font-semibold outline-none cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <option value="live" style={{ background: 'var(--bg-panel-solid)' }}>
              Live
            </option>
            <option value="loading" style={{ background: 'var(--bg-panel-solid)' }}>
              Loading
            </option>
            <option value="empty" style={{ background: 'var(--bg-panel-solid)' }}>
              Empty
            </option>
            <option value="error" style={{ background: 'var(--bg-panel-solid)' }}>
              Error
            </option>
          </select>
        </div>

        {/* Dark / Light Theme Toggle (visible across all screen sizes) */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-semibold cursor-pointer transition hover:opacity-90"
          style={{
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-strong)',
          }}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle Dark / Light Theme"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
