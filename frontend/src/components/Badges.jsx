import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
} from 'lucide-react';

export function DemoBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 ${className}`}
    >
      DEMO DATA
    </span>
  );
}

export function LiveBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300 ${className}`}
    >
      UPLOADED ANALYSIS
    </span>
  );
}

export function DamageBadge({ level }) {
  const config = {
    Critical: {
      cls: 'border-red-500/50 bg-red-500/15 text-red-200',
      Icon: AlertOctagon,
    },
    High: {
      cls: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
      Icon: AlertTriangle,
    },
    Moderate: {
      cls: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200',
      Icon: Info,
    },
    Low: {
      cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      Icon: CheckCircle2,
    },
    Unknown: {
      cls: 'border-slate-500/50 bg-slate-500/15 text-slate-200',
      Icon: HelpCircle,
    },
  };
  const { cls, Icon } = config[level] || config.Unknown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{level || 'Unknown'}</span>
    </span>
  );
}

export function PriorityBadge({ level }) {
  const config = {
    'P1 - Critical': {
      cls: 'border-red-500/50 bg-red-500/15 text-red-200',
      Icon: AlertOctagon,
    },
    'P2 - High': {
      cls: 'border-amber-500/50 bg-amber-500/15 text-amber-200',
      Icon: AlertTriangle,
    },
    'P3 - Moderate': {
      cls: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200',
      Icon: Info,
    },
    'P4 - Low': {
      cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
      Icon: CheckCircle2,
    },
    Unassigned: {
      cls: 'border-slate-500/50 bg-slate-600/20 text-slate-200',
      Icon: HelpCircle,
    },
  };
  const { cls, Icon } = config[level] || config.Unassigned;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{level || 'Unassigned'}</span>
    </span>
  );
}

export function ModeBadge({ mode }) {
  const isGemini = mode === 'gemini';
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] ${
        isGemini
          ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
          : 'border-slate-600 bg-slate-800/80 text-slate-200'
      }`}
    >
      {isGemini ? 'Gemini API' : mode === 'hybrid_gemini_fallback' ? 'Hybrid Gemini/Rule' : 'Rule-Based Fallback'}
    </span>
  );
}

export function CoordSourceBadge({ source }) {
  const map = {
    exif_gps: { label: 'EXIF GPS', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200' },
    user_provided: { label: 'User Coords', cls: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200' },
    demo_simulated: { label: 'Simulated Demo Coords', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-200' },
    none: { label: 'Unlocated (No GPS)', cls: 'border-slate-600 bg-slate-800 text-slate-300' },
  };
  const cfg = map[source] || map.none;
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
