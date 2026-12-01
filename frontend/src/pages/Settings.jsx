import React, { useState } from 'react';
import { Settings as SettingsIcon, Server, RotateCcw, CheckCircle2 } from 'lucide-react';
import { getApiBaseUrl, setApiBaseUrl } from '../services/api';

export function Settings({
  health,
  settings,
  onUpdateSettings,
  onRefresh,
  onResetDemo,
}) {
  const [apiUrlInput, setApiUrlInput] = useState(getApiBaseUrl());
  const [savedBanner, setSavedBanner] = useState(null);

  const handleSaveApiUrl = (e) => {
    e.preventDefault();
    setApiBaseUrl(apiUrlInput);
    onRefresh();
    setSavedBanner('Backend URL saved and re-synced.');
    setTimeout(() => setSavedBanner(null), 2500);
  };

  const handleResetDemo = async () => {
    await onResetDemo();
    setSavedBanner('Report store reset to initial DEMO DATA baseline.');
    setTimeout(() => setSavedBanner(null), 2500);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
        <div className="flex items-center gap-2.5">
          <SettingsIcon className="h-5 w-5 text-cyan-400" />
          <h1 className="text-xl font-bold text-white">System Settings &amp; Diagnostics</h1>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Configure FastAPI endpoint, inference preferences, AI fallback behavior, and map styling.
        </p>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* Backend Diagnostics */}
      <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <Server className="h-4 w-4 text-cyan-400" />
          Backend Runtime Diagnostics
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <DiagBox
            label="API Status"
            value={health?.status === 'ok' ? 'Connected' : 'Disconnected'}
            ok={health?.status === 'ok'}
          />
          <DiagBox
            label="Object Detector"
            value={health?.detector_mode || 'Unknown'}
            ok={Boolean(health)}
          />
          <DiagBox
            label="Gemini API Key"
            value={health?.gemini_configured ? `Configured (${health.gemini_model})` : 'Not Set (Fallback Active)'}
            ok={Boolean(health?.gemini_configured)}
          />
          <DiagBox
            label="Stored Reports"
            value={health?.reports_count ?? '—'}
            ok={Boolean(health)}
          />
        </div>

        <form onSubmit={handleSaveApiUrl} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={apiUrlInput}
            onChange={(e) => setApiUrlInput(e.target.value)}
            className="flex-1 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
            placeholder="http://127.0.0.1:8000"
          />
          <button
            type="submit"
            className="rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#0B1220] hover:bg-cyan-300"
          >
            Update &amp; Test Connection
          </button>
        </form>
      </div>

      {/* Preferences */}
      <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5 space-y-5">
        <h2 className="text-sm font-semibold text-white">Pipeline &amp; UI Preferences</h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-slate-300">
              Default Detection Confidence ({Math.round(settings.confidenceThreshold * 100)}%)
            </label>
            <input
              type="range"
              min="0.1"
              max="0.8"
              step="0.05"
              value={settings.confidenceThreshold}
              onChange={(e) =>
                onUpdateSettings({ confidenceThreshold: parseFloat(e.target.value) })
              }
              className="mt-2 w-full accent-cyan-400"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300">AI Reasoning Mode</label>
            <select
              value={settings.aiMode}
              onChange={(e) => onUpdateSettings({ aiMode: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white"
            >
              <option value="auto">Auto (Gemini API if configured, else Rule-Based)</option>
              <option value="fallback">Force Deterministic Rule-Based Fallback</option>
              <option value="gemini">Prefer Gemini API</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300">Disaster Map Tile Layer</label>
            <select
              value={settings.mapStyle}
              onChange={(e) => onUpdateSettings({ mapStyle: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white"
            >
              <option value="dark">CartoDB DarkMatter (Command Center Theme)</option>
              <option value="osm">OpenStreetMap Standard</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-white">Show Demonstration Data</div>
              <div className="text-[11px] text-slate-400">
                Include pre-seeded DEMO DATA records alongside uploads
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showDemoData}
              onChange={(e) => onUpdateSettings({ showDemoData: e.target.checked })}
              className="h-4 w-4 accent-cyan-400"
            />
          </div>
        </div>

        <div className="border-t border-[#24324A] pt-4">
          <button
            onClick={handleResetDemo}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Report Store to Demo Baseline
          </button>
        </div>
      </div>
    </div>
  );
}

function DiagBox({ label, value, ok }) {
  return (
    <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`mt-1 text-xs font-semibold ${ok ? 'text-cyan-300' : 'text-amber-300'}`}>
        {value}
      </div>
    </div>
  );
}
