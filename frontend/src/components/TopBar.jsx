import React from 'react';
import {
  Menu,
  Radio,
  Cpu,
  UserCheck,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
} from 'lucide-react';

export function TopBar({
  health,
  demoContext,
  backendError,
  loading,
  onRefresh,
  onOpenMobileMenu,
}) {
  const scenarioName =
    demoContext?.scenario?.name || 'DEMO: Coastal Monsoon Surge — Sector 4 Basin';
  const isOnline = Boolean(health && health.status === 'ok' && !backendError);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#24324A] bg-[#0E1728]/95 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-lg border border-[#24324A] bg-[#151F30] p-2 text-slate-300 hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 lg:hidden">
          <ShieldAlert className="h-5 w-5 text-cyan-400" />
          <span className="text-sm font-bold text-white">FloodGuard AI</span>
        </div>

        <div className="hidden items-center gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 md:flex">
          <Radio className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-xs font-medium text-amber-200">{scenarioName}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* System status indicator */}
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
            isOnline
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-300'
          }`}
        >
          {isOnline ? (
            <>
              <span className="pulse-dot h-2 w-2 rounded-full bg-emerald-400" />
              <span className="hidden sm:inline">API Online</span>
              <span className="hidden text-slate-400 xl:inline">·</span>
              <span className="hidden items-center gap-1 text-cyan-300 xl:inline-flex">
                <Cpu className="h-3.5 w-3.5" />
                {health.yolo_available ? 'YOLOv8 Ready' : 'OpenCV Fallback'} ·{' '}
                {health.gemini_configured ? 'Gemini AI' : 'Rule Engine'}
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
              <span>Backend Offline</span>
            </>
          )}
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          title="Refresh command telemetry"
          className="flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#151F30] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
          <span className="hidden sm:inline">Sync</span>
        </button>

        {/* User Profile */}
        <div className="flex items-center gap-2.5 rounded-lg border border-[#24324A] bg-[#151F30] px-3 py-1.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-300">
            <UserCheck className="h-3.5 w-3.5" />
          </div>
          <div className="hidden text-left sm:block">
            <div className="text-xs font-semibold leading-none text-slate-100">Cmdr. A. Menon</div>
            <div className="mt-0.5 text-[10px] leading-none text-slate-400">EOC Duty Officer</div>
          </div>
        </div>
      </div>
    </header>
  );
}
