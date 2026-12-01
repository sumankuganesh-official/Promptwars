import React, { useState } from 'react';
import {
  BrainCircuit,
  Camera,
  ShieldAlert,
  Globe2,
  Gauge,
  ClipboardCheck,
  Play,
  Loader2,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import {
  CoordSourceBadge,
  DamageBadge,
  DemoBadge,
  LiveBadge,
  ModeBadge,
  PriorityBadge,
} from '../components/Badges';
import { AlertBanner } from '../components/AlertBanner';

export function AIIntelligence({
  reports = [],
  selectedReport,
  onSelectReport,
  settings,
}) {
  const [customPipeline, setCustomPipeline] = useState(null);
  const [aiModeOverride, setAiModeOverride] = useState(settings?.aiMode || 'auto');
  const [popEstimate, setPopEstimate] = useState('');
  const [notesOverride, setNotesOverride] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  const activePipeline = customPipeline || selectedReport?.pipeline;

  const handleRerunAgents = async () => {
    if (!selectedReport) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAgents({
        analysis_id: selectedReport.analysis_id,
        scenario_name: selectedReport.scenario_name,
        ai_mode: aiModeOverride,
        context_notes: notesOverride.trim() || selectedReport.context_notes,
        affected_population_estimate: popEstimate ? parseInt(popEstimate, 10) : null,
      });
      setCustomPipeline(res.pipeline);
    } catch (err) {
      setError(err.message || 'Failed to run multi-agent pipeline.');
    } finally {
      setRunning(false);
    }
  };

  const handleTestInsufficientEvidence = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAgents({
        scenario_name: 'Insufficient Evidence Guardrail Check',
        detections: [],
        visual_metrics: null,
        coordinates: null,
        ai_mode: 'fallback',
      });
      setCustomPipeline(res.pipeline);
    } catch (err) {
      setError(err.message || 'Guardrail test failed.');
    } finally {
      setRunning(false);
    }
  };

  const agent1 = activePipeline?.image_analysis_agent;
  const agent2 = activePipeline?.damage_assessment_agent;
  const agent3 = activePipeline?.geospatial_agent;
  const agent4 = activePipeline?.risk_prioritisation_agent;
  const agent5 = activePipeline?.response_planning_agent;

  return (
    <div className="space-y-6">
      {/* Header & Orchestration Controls */}
      <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h1 className="text-xl font-bold text-white">
                5-Agent Orchestration Intelligence
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Modular sequential pipeline passing structured JSON outputs from Image Analysis → Damage
              Assessment → Geospatial Intelligence → Risk Prioritisation → Emergency Response Planning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ai-report-select" className="sr-only">
              Select assessment record to inspect
            </label>
            <select
              id="ai-report-select"
              value={selectedReport?.analysis_id || ''}
              onChange={(e) => {
                setCustomPipeline(null);
                onSelectReport(e.target.value);
              }}
              className="rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              {reports.length === 0 ? (
                <option value="">No reports available</option>
              ) : (
                reports.map((r) => (
                  <option key={r.analysis_id} value={r.analysis_id}>
                    {r.analysis_id} — {r.is_demo_data ? '[DEMO]' : '[LIVE]'} {r.image_filename}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={handleTestInsufficientEvidence}
              disabled={running}
              className="rounded-lg border border-slate-600 bg-[#0B1220] px-3 py-2 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-50"
            >
              Test Unknown-Evidence Guardrail
            </button>
          </div>
        </div>

        {/* Interactive Re-run Bar */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#24324A] pt-4 md:grid-cols-4">
          <div>
            <label htmlFor="ai-mode-override" className="text-[11px] text-slate-300">
              Reasoning Engine Mode
            </label>
            <select
              id="ai-mode-override"
              value={aiModeOverride}
              onChange={(e) => setAiModeOverride(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white"
            >
              <option value="auto">Auto (Gemini if configured, else Fallback)</option>
              <option value="fallback">Deterministic Rule-Based Fallback</option>
              <option value="gemini">Prefer Gemini API</option>
            </select>
          </div>
          <div>
            <label htmlFor="pop-estimate-input" className="text-[11px] text-slate-300">
              Population Exposure Override
            </label>
            <input
              id="pop-estimate-input"
              type="number"
              min="0"
              placeholder="Auto from detections"
              value={popEstimate}
              onChange={(e) => setPopEstimate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="notes-override-input" className="text-[11px] text-slate-300">
              Operator Context Override
            </label>
            <input
              id="notes-override-input"
              type="text"
              placeholder="Optional situation note..."
              value={notesOverride}
              onChange={(e) => setNotesOverride(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleRerunAgents}
              disabled={!selectedReport || running}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#0B1220] transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
              Re-Run 5-Agent Pipeline
            </button>
          </div>
        </div>

        <AlertBanner variant="error" message={error} className="mt-3" />
      </div>

      {/* Pipeline Trace Strip */}
      {activePipeline && (
        <section aria-label="Agent orchestration trace" className="rounded-xl border border-[#24324A] bg-[#151F30] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <span>Orchestration Trace</span>
              {selectedReport?.is_demo_data && !customPipeline ? <DemoBadge /> : <LiveBadge />}
              <ModeBadge mode={activePipeline.overall_mode} />
            </div>
            <span className="font-mono text-[11px] text-slate-300">
              Pipeline ID: {activePipeline.pipeline_id}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-5">
            {activePipeline.trace?.map((t, idx) => (
              <div
                key={t.step}
                className="relative flex flex-col justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold text-cyan-300">AGENT {t.step}</span>
                  <span className="font-mono text-slate-300">{t.duration_ms}ms</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-white">{t.agent_name}</div>
                <div className="mt-1.5 line-clamp-2 text-[11px] text-slate-300">{t.summary}</div>
                {idx < 4 && (
                  <ArrowRight
                    aria-hidden="true"
                    className="absolute -right-3 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-cyan-400/60 md:block"
                  />
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5 Agent Detailed Cards */}
      {activePipeline ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <AgentCard
            step={1}
            title="Image Analysis Agent"
            icon={Camera}
            mode={agent1?.execution_mode}
            badge={
              <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-xs text-cyan-200">
                {agent1?.water_presence_indicator}
              </span>
            }
          >
            <p className="text-xs leading-relaxed text-slate-200">{agent1?.summary}</p>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
              {agent1?.visual_observations?.map((obs, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
            {agent1?.evidence_limitations?.length > 0 && (
              <div className="mt-3 rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-2.5 text-[11px] text-slate-300">
                <strong>Limits:</strong> {agent1.evidence_limitations.join(' ')}
              </div>
            )}
          </AgentCard>

          <AgentCard
            step={2}
            title="Damage Assessment Agent"
            icon={ShieldAlert}
            mode={agent2?.execution_mode}
            badge={<DamageBadge level={agent2?.damage_level} />}
          >
            {agent2?.insufficient_evidence && (
              <div
                role="status"
                className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-100"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>Returned Unknown — insufficient visual evidence to classify damage.</span>
              </div>
            )}
            <p className="text-xs leading-relaxed text-slate-200">{agent2?.reasoning}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-2.5">
                <span className="text-slate-300">Confidence</span>
                <div className="mt-0.5 font-mono font-bold text-white">
                  {((agent2?.confidence || 0) * 100).toFixed(0)}%
                </div>
              </div>
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-2.5">
                <span className="text-slate-300">Structures Est.</span>
                <div className="mt-0.5 font-mono font-bold text-white">
                  {agent2?.affected_structures_estimate ?? 0}
                </div>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
              {agent2?.infrastructure_indicators?.map((ind, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{ind}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] italic text-slate-300">{agent2?.caveat}</p>
          </AgentCard>

          <AgentCard
            step={3}
            title="Geospatial Intelligence Agent"
            icon={Globe2}
            mode={agent3?.execution_mode}
            badge={<CoordSourceBadge source={agent3?.coordinates?.source || 'none'} />}
          >
            <div className="text-xs font-semibold text-cyan-300">{agent3?.affected_zone_name}</div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {agent3?.accessibility_summary}
            </p>
            {agent3?.nearby_facilities?.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Nearby Facilities
                </div>
                {agent3.nearby_facilities.slice(0, 3).map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded border border-[#24324A] bg-[#0B1220]/70 px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-slate-200">{f.name}</span>
                    <span className="font-mono text-cyan-300">{f.distance_km} km</span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[11px] text-slate-300">{agent3?.spatial_caveat}</p>
          </AgentCard>

          <AgentCard
            step={4}
            title="Risk Prioritisation Agent"
            icon={Gauge}
            mode={agent4?.execution_mode}
            badge={<PriorityBadge level={agent4?.priority_level} />}
          >
            <div className="flex items-baseline justify-between">
              <p className="text-xs leading-relaxed text-slate-200">{agent4?.summary}</p>
              <span className="ml-3 shrink-0 font-mono text-xl font-bold text-white">
                {agent4?.risk_score}
                <span className="text-xs text-slate-300">/100</span>
              </span>
            </div>

            {agent4?.factor_breakdown && (
              <div className="mt-3 space-y-2 rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3 text-xs">
                <ScoreBar label="Damage Score" value={agent4.factor_breakdown.damage_score} max={45} color="bg-red-500" />
                <ScoreBar label="Exposure Score" value={agent4.factor_breakdown.exposure_score} max={25} color="bg-amber-500" />
                <ScoreBar label="Access Penalty" value={agent4.factor_breakdown.accessibility_penalty} max={20} color="bg-cyan-400" />
                <ScoreBar label="Facility Proximity" value={agent4.factor_breakdown.critical_facility_proximity_score} max={10} color="bg-emerald-500" />
              </div>
            )}

            <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
              {agent4?.prioritisation_reasons?.map((reason, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </AgentCard>

          <div className="lg:col-span-2">
            <AgentCard
              step={5}
              title="Emergency Response Planning Agent"
              icon={ClipboardCheck}
              mode={agent5?.execution_mode}
              badge={
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                  HUMAN REVIEW REQUIRED
                </span>
              }
            >
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Recommended Immediate Actions
                  </h3>
                  <ul className="mt-2 space-y-2 text-xs text-slate-200">
                    {agent5?.recommended_first_actions?.map((act, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-2.5"
                      >
                        <span className="font-mono font-bold text-cyan-300">0{i + 1}</span>
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Suggested Resources &amp; Verified Corridors
                  </h3>
                  {agent5?.resource_allocations?.map((res, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{res.resource_type}</div>
                        <div className="text-[11px] text-slate-300">{res.rationale}</div>
                      </div>
                      <span className="ml-3 shrink-0 font-mono font-bold text-cyan-200">
                        {res.recommended_units} {res.unit_label}
                      </span>
                    </div>
                  ))}
                  <div className="space-y-1 pt-1">
                    {agent5?.suggested_routes?.map((rt, i) => (
                      <div key={i} className="text-[11px] text-slate-200">
                        • {rt}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-100">
                {agent5?.human_review_notice}
              </div>
            </AgentCard>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#24324A] bg-[#151F30]/60 p-8 text-center text-xs text-slate-300">
          Select an assessment report above or click <strong>Test Unknown-Evidence Guardrail</strong> to inspect the 5-agent pipeline.
        </div>
      )}
    </div>
  );
}

function AgentCard({ step, title, icon: Icon, mode, badge, children }) {
  return (
    <section aria-label={title} className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#24324A] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
              Agent 0{step}
            </div>
            <h2 className="text-sm font-semibold text-white">{title}</h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {mode && <ModeBadge mode={mode} />}
          {badge}
        </div>
      </div>
      {children}
    </section>
  );
}

function ScoreBar({ label, value, max, color }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div>
      <div className="flex justify-between text-[11px]">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-slate-100">
          {value} / {max}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
