'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Globe,
  LayoutGrid,
  Moon,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sun,
  Zap,
} from 'lucide-react';

interface UtilityRailProps {
  activeSection: 'overview' | 'triage' | 'map';
  isMapFullscreen: boolean;
  flaggedCount: number;
  excludeAnomalies: boolean;
  theme: 'dark' | 'light';
  onSelectOverview: () => void;
  onFocusCriticalTriage: () => void;
  onToggleMapFullscreen: () => void;
  onOpenAnomalyModal: () => void;
  onToggleExcludeAnomalies: (exclude: boolean) => void;
  onResetFilters: () => void;
  onToggleTheme: () => void;
}

export function UtilityRail({
  activeSection,
  isMapFullscreen,
  flaggedCount,
  excludeAnomalies,
  theme,
  onSelectOverview,
  onFocusCriticalTriage,
  onToggleMapFullscreen,
  onOpenAnomalyModal,
  onToggleExcludeAnomalies,
  onResetFilters,
  onToggleTheme,
}: UtilityRailProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const navBtnClass =
    'relative w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition';

  return (
    <aside
      className="relative hidden lg:flex lg:flex-col lg:items-center lg:justify-between w-14 shrink-0 border-r py-3 select-none z-40"
      style={{
        background: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
      aria-label="Operations Utility Rail"
    >
      {/* Top: Glowing Bolt Emblem + Primary Nav Icons */}
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onSelectOverview}
          title="GridPulse Operations Overview"
          className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition hover:opacity-90"
          style={{
            background: 'var(--accent-emerald-soft)',
            border: '1px solid rgba(16, 185, 129, 0.5)',
            boxShadow: '0 0 18px rgba(16, 185, 129, 0.35)',
            color: 'var(--accent-emerald-bright)',
          }}
        >
          <Zap className="w-4 h-4" />
        </button>

        <div className="w-6 h-px" style={{ background: 'var(--border-subtle)' }} />

        <nav className="flex flex-col items-center gap-2">
          {/* Overview */}
          <button
            type="button"
            onClick={onSelectOverview}
            title="Operations Overview"
            aria-label="Operations Overview"
            className={navBtnClass}
            style={{
              background:
                activeSection === 'overview' && !isMapFullscreen
                  ? 'var(--accent-emerald-soft)'
                  : 'transparent',
              color:
                activeSection === 'overview' && !isMapFullscreen
                  ? 'var(--accent-emerald-bright)'
                  : 'var(--text-secondary)',
            }}
          >
            {activeSection === 'overview' && !isMapFullscreen && (
              <span
                className="absolute -left-[10px] top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                style={{ background: 'var(--accent-emerald)' }}
              />
            )}
            <LayoutGrid className="w-4 h-4" />
          </button>

          {/* Triage */}
          <button
            type="button"
            onClick={onFocusCriticalTriage}
            title="Critical Triage Queue"
            aria-label="Critical Triage Queue"
            className={navBtnClass}
            style={{
              background:
                activeSection === 'triage' && !isMapFullscreen
                  ? 'var(--accent-red-soft)'
                  : 'transparent',
              color:
                activeSection === 'triage' && !isMapFullscreen
                  ? 'var(--accent-red)'
                  : 'var(--text-secondary)',
            }}
          >
            {activeSection === 'triage' && !isMapFullscreen && (
              <span
                className="absolute -left-[10px] top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                style={{ background: 'var(--accent-red)' }}
              />
            )}
            <ShieldAlert className="w-4 h-4" />
          </button>

          {/* 3D Map */}
          <button
            type="button"
            onClick={onToggleMapFullscreen}
            title={isMapFullscreen ? 'Exit 3D Map Fullscreen' : '3D Map Fullscreen'}
            aria-label="Toggle 3D Map Fullscreen"
            className={navBtnClass}
            style={{
              background: isMapFullscreen ? 'var(--accent-cyan-soft)' : 'transparent',
              color: isMapFullscreen ? 'var(--accent-cyan-bright)' : 'var(--text-secondary)',
            }}
          >
            {isMapFullscreen && (
              <span
                className="absolute -left-[10px] top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                style={{ background: 'var(--accent-cyan-bright)' }}
              />
            )}
            <Globe className="w-4 h-4" />
          </button>

          {/* Data Hygiene */}
          <button
            type="button"
            onClick={onOpenAnomalyModal}
            title={`Data Hygiene (${flaggedCount} anomalies ${excludeAnomalies ? 'excluded' : 'included'})`}
            aria-label="Open Data Hygiene Inspector"
            className={navBtnClass}
            style={{
              background: 'var(--accent-amber-soft)',
              color: 'var(--accent-amber)',
              border: '1px solid rgba(245, 158, 11, 0.32)',
            }}
          >
            <AlertTriangle className="w-4 h-4" />
            <span
              className="absolute -top-1.5 -right-1.5 min-w-[17px] h-4 px-1 rounded-full font-mono-num text-[9px] font-bold flex items-center justify-center text-white"
              style={{ background: '#B45309' }}
            >
              {flaggedCount}
            </span>
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            title="Operations Settings"
            aria-label="Operations Settings"
            className={navBtnClass}
            style={{
              background: settingsOpen ? 'var(--bg-card)' : 'transparent',
              color: settingsOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: settingsOpen ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            <Settings className="w-4 h-4" />
          </button>
        </nav>
      </div>

      {/* Bottom: Dark / Light Theme Toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        aria-label="Toggle Dark / Light Theme"
        className="w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition hover:opacity-90"
        style={{
          background: 'var(--bg-input)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-sky-600" />
        )}
      </button>

      {/* Quick Preferences Popover */}
      {settingsOpen && (
        <div
          className="absolute left-16 top-44 w-60 p-3 rounded-xl border shadow-2xl z-50 text-xs space-y-2.5"
          style={{
            background: 'var(--bg-panel-solid)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Console Preferences
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="text-[11px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              ✕
            </button>
          </div>

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Exclude Anomalies
            </span>
            <input
              type="checkbox"
              checked={excludeAnomalies}
              onChange={(e) => onToggleExcludeAnomalies(e.target.checked)}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              onToggleTheme();
              setSettingsOpen(false);
            }}
            className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-between cursor-pointer"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span>Theme Mode</span>
            <span className="font-mono-num uppercase" style={{ color: 'var(--accent-cyan-bright)' }}>
              {theme}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetFilters();
              setSettingsOpen(false);
            }}
            className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              background: 'var(--accent-emerald-soft)',
              color: 'var(--accent-emerald-bright)',
            }}
          >
            <RotateCcw className="w-3 h-3" />
            Reset All Filters
          </button>
        </div>
      )}
    </aside>
  );
}
