import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  ScanSearch,
  MapPin,
  BrainCircuit,
  ClipboardList,
  FileSpreadsheet,
  Settings,
  ShieldAlert,
  ChevronRight,
  X,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'image-analysis', label: 'Image Analysis', icon: ScanSearch },
  { id: 'disaster-map', label: 'Disaster Map', icon: MapPin },
  { id: 'ai-intelligence', label: 'AI Intelligence', icon: BrainCircuit },
  { id: 'response-planning', label: 'Response Planning', icon: ClipboardList },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ activePage, onNavigate, criticalCount = 0, mobileOpen, onCloseMobile }) {
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        aria-label="Command Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#24324A] bg-[#0E1728] transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#24324A] px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-sm">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">FloodGuard AI</div>
              <div className="text-[11px] font-medium text-slate-300">Protector Boss · EOC</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-[#151F30] hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 pb-2 pt-4">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Command Modules
          </div>
        </div>

        <nav aria-label="Primary command modules" className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-all ${
                  isActive
                    ? 'border border-cyan-400/40 bg-cyan-400/10 text-cyan-200 shadow-sm'
                    : 'border border-transparent text-slate-200 hover:bg-[#151F30] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 transition-colors ${
                      isActive ? 'text-cyan-300' : 'text-slate-300 group-hover:text-white'
                    }`}
                  />
                  {item.label}
                </span>
                {item.id === 'response-planning' && criticalCount > 0 ? (
                  <span
                    aria-label={`${criticalCount} high-priority alerts`}
                    className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-200"
                  >
                    {criticalCount}
                  </span>
                ) : isActive ? (
                  <ChevronRight className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#24324A] p-4">
          <div className="rounded-lg border border-[#24324A] bg-[#151F30] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-200">Decision Support</span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                HUMAN REVIEW
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
              AI outputs require verification by authorised emergency personnel before field dispatch.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
