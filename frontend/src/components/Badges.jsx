import React from 'react';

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
  const styles = {
    Critical: 'border-red-500/50 bg-red-500/15 text-red-300',
    High: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    Moderate: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300',
    Low: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    Unknown: 'border-slate-500/50 bg-slate-500/15 text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
        styles[level] || styles.Unknown
      }`}
    >
      {level || 'Unknown'}
    </span>
  );
}

export function PriorityBadge({ level }) {
  const styles = {
    'P1 - Critical': 'border-red-500/50 bg-red-500/15 text-red-300',
    'P2 - High': 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    'P3 - Moderate': 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300',
    'P4 - Low': 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    Unassigned: 'border-slate-500/50 bg-slate-600/20 text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
        styles[level] || styles.Unassigned
      }`}
    >
      {level || 'Unassigned'}
    </span>
  );
}

export function ModeBadge({ mode }) {
  const isGemini = mode === 'gemini';
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] ${
        isGemini
          ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300'
          : 'border-slate-600 bg-slate-800/80 text-slate-300'
      }`}
    >
      {isGemini ? 'Gemini API' : mode === 'hybrid_gemini_fallback' ? 'Hybrid Gemini/Rule' : 'Rule-Based Fallback'}
    </span>
  );
}

export function CoordSourceBadge({ source }) {
  const map = {
    exif_gps: { label: 'EXIF GPS', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
    user_provided: { label: 'User Coords', cls: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300' },
    demo_simulated: { label: 'Simulated Demo Coords', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-300' },
    none: { label: 'Unlocated (No GPS)', cls: 'border-slate-600 bg-slate-800 text-slate-400' },
  };
  const cfg = map[source] || map.none;
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
