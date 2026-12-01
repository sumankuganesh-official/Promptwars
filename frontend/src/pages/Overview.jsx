import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Cpu,
  MapPin,
  Radar,
  RouteOff,
  ScanSearch,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DamageBadge, DemoBadge, LiveBadge, ModeBadge, PriorityBadge } from '../components/Badges';
import { WorkflowStrip } from '../components/WorkflowStrip';
import { formatTime } from '../utils/formatters';

const SEVERITY_COLORS = {
  Critical: '#EF4444',
  High: '#F59E0B',
  Moderate: '#22D3EE',
  Low: '#22C55E',
  Unknown: '#64748B',
};

export function Overview({
  reports = [],
  demoContext,
  onNavigate,
  onSelectReport,
}) {
  const stats = useMemo(() => {
    let totalObjects = 0;
    let affectedBuildings = 0;
    let highPriorityCount = 0;
    const severityCounts = { Critical: 0, High: 0, Moderate: 0, Low: 0, Unknown: 0 };
    const classCounts = {};

    for (const r of reports) {
      totalObjects += r.detection_summary?.total_objects || 0;
      const dmg = r.pipeline?.damage_assessment_agent;
      if (dmg) {
        affectedBuildings += dmg.affected_structures_estimate || 0;
        const lvl = dmg.damage_level || 'Unknown';
        severityCounts[lvl] = (severityCounts[lvl] || 0) + 1;
      }
      const prio = r.pipeline?.risk_prioritisation_agent?.priority_level;
      if (prio === 'P1 - Critical' || prio === 'P2 - High') {
        highPriorityCount += 1;
      }
      const counts = r.detection_summary?.class_counts || {};
      for (const [cls, cnt] of Object.entries(counts)) {
        classCounts[cls] = (classCounts[cls] || 0) + cnt;
      }
    }

    const blockedRoads = (demoContext?.roads || []).filter((rd) => rd.status === 'blocked').length;

    const severityData = Object.entries(severityCounts).map(([name, value]) => ({
      name,
      value,
      color: SEVERITY_COLORS[name],
    }));

    const objectData = Object.entries(classCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    return {
      totalObjects,
      affectedBuildings,
      highPriorityCount,
      blockedRoads,
      severityData,
      objectData,
    };
  }, [reports, demoContext]);

  const priorityAlerts = useMemo(
    () =>
      reports
        .filter((r) =>
          ['P1 - Critical', 'P2 - High'].includes(
            r.pipeline?.risk_prioritisation_agent?.priority_level
          )
        )
        .slice(0, 4),
    [reports]
  );

  const recentTraces = useMemo(() => {
    const items = [];
    for (const r of reports.slice(0, 3)) {
      const trace = r.pipeline?.trace || [];
      for (const step of trace.slice(-2)) {
        items.push({
          id: `${r.analysis_id}-${step.step}`,
          analysisId: r.analysis_id,
          isDemo: r.is_demo_data,
          agentName: step.agent_name,
          mode: step.execution_mode,
          summary: step.summary,
          duration: step.duration_ms,
        });
      }
    }
    return items.slice(0, 5);
  }, [reports]);

  return (
    <div className="space-y-6">
      {/* Scenario Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#24324A] bg-[#151F30] p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Radar className="h-4 w-4" aria-hidden="true" />
              Active Disaster Scenario
            </span>
            <DemoBadge />
          </div>
          <h1 className="mt-1.5 text-xl font-bold text-white">
            {demoContext?.scenario?.name || 'DEMO: Coastal Monsoon Surge — Sector 4 Basin'}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            {demoContext?.scenario?.region || 'Adyar–Velachery Urban Floodplain (Simulated)'} ·
            Upload an image anytime to run live detection alongside demonstration intelligence.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('image-analysis')}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:bg-cyan-300"
        >
          <ScanSearch className="h-4 w-4" aria-hidden="true" />
          Analyze New Image
        </button>
      </div>

      {/* Problem Statement Workflow Strip */}
      <WorkflowStrip onNavigate={onNavigate} />

      {/* KPI Grid */}
      <section aria-label="Operational key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Detected Objects"
          value={stats.totalObjects}
          subtitle={`Across ${reports.length} assessment record(s)`}
          icon={ScanSearch}
          accent="cyan"
        />
        <KpiCard
          title="Affected Buildings (Est.)"
          value={stats.affectedBuildings}
          subtitle="Agent-estimated impacted structures"
          icon={Building2}
          accent="amber"
        />
        <KpiCard
          title="High-Priority Locations"
          value={stats.highPriorityCount}
          subtitle="P1 Critical & P2 High zones"
          icon={ShieldAlert}
          accent="red"
        />
        <KpiCard
          title="Potentially Blocked Roads"
          value={stats.blockedRoads}
          subtitle="DEMO GIS road corridor status"
          icon={RouteOff}
          accent="red"
          isDemo
        />
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-label="Disaster severity distribution" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Disaster Severity Distribution</h2>
              <p className="text-xs text-slate-300">
                Breakdown by Damage Assessment Agent classification
              </p>
            </div>
            <span className="rounded border border-[#24324A] bg-[#0B1220] px-2 py-1 font-mono text-[11px] text-slate-200">
              n = {reports.length}
            </span>
          </div>
          <div className="h-60" role="img" aria-label={`Bar chart showing severity across ${reports.length} reports`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.severityData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#24324A" vertical={false} />
                <XAxis dataKey="name" stroke="#CBD5E1" fontSize={12} tickLine={false} />
                <YAxis stroke="#CBD5E1" fontSize={12} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1220',
                    borderColor: '#24324A',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {stats.severityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section aria-label="Object detection statistics" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Object Detection Statistics</h2>
              <p className="text-xs text-slate-300">
                Detected classes across live uploads &amp; demo telemetry
              </p>
            </div>
            <span className="rounded border border-[#24324A] bg-[#0B1220] px-2 py-1 font-mono text-[11px] text-cyan-200">
              {stats.totalObjects} objects
            </span>
          </div>
          <div className="h-60" role="img" aria-label={`Bar chart of ${stats.totalObjects} detected objects`}>
            {stats.objectData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.objectData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#24324A" vertical={false} />
                  <XAxis dataKey="name" stroke="#CBD5E1" fontSize={12} tickLine={false} />
                  <YAxis stroke="#CBD5E1" fontSize={12} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1220',
                      borderColor: '#24324A',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" fill="#22D3EE" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-300">
                No object detections recorded yet.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom 3-column operational feeds */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Recent Analysis History */}
        <section aria-label="Recent analysis history" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Recent Analysis History
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              View all
            </button>
          </div>
          <div className="space-y-3">
            {reports.length > 0 ? (
              reports.slice(0, 4).map((r) => (
                <button
                  key={r.analysis_id}
                  type="button"
                  onClick={() => {
                    onSelectReport(r.analysis_id);
                    onNavigate('ai-intelligence');
                  }}
                  className="flex w-full items-start justify-between gap-3 rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3 text-left transition hover:border-cyan-400/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-white">
                        {r.analysis_id}
                      </span>
                      {r.is_demo_data ? <DemoBadge /> : <LiveBadge />}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-300">
                      {r.pipeline?.geospatial_agent?.affected_zone_name || r.image_filename}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {r.detection_summary?.total_objects || 0} object(s) · {formatTime(r.timestamp)}
                    </div>
                  </div>
                  <DamageBadge level={r.pipeline?.damage_assessment_agent?.damage_level} />
                </button>
              ))
            ) : (
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-4 text-xs text-slate-300">
                No analysis records visible. Upload an image or enable Demonstration Data in Settings.
              </div>
            )}
          </div>
        </section>

        {/* Priority Alerts */}
        <section aria-label="Priority alerts" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
              Priority Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('response-planning')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Response Plan
            </button>
          </div>
          <div className="space-y-3">
            {priorityAlerts.length > 0 ? (
              priorityAlerts.map((r) => (
                <div
                  key={r.analysis_id}
                  className="rounded-lg border border-red-500/25 bg-red-500/5 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PriorityBadge level={r.pipeline?.risk_prioritisation_agent?.priority_level} />
                    <span className="font-mono text-xs font-semibold text-slate-200">
                      Risk {r.pipeline?.risk_prioritisation_agent?.risk_score}/100
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-white">
                    <MapPin className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                    {r.pipeline?.geospatial_agent?.affected_zone_name}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {r.pipeline?.response_planning_agent?.recommended_first_actions?.[0]}
                  </p>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-4 text-xs text-slate-300">
                No P1/P2 high-priority alerts active.
              </div>
            )}
          </div>
        </section>

        {/* Recent AI Agent Activities */}
        <section aria-label="Recent AI agent activities" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Recent AI Agent Activities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('ai-intelligence')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Inspect Agents
            </button>
          </div>
          <div className="space-y-3">
            {recentTraces.length > 0 ? (
              recentTraces.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-cyan-300">{item.agentName}</span>
                    <ModeBadge mode={item.mode} />
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-200">{item.summary}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono">{item.analysisId}</span>
                    <span>{item.duration} ms</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-4 text-xs text-slate-300">
                No agent traces recorded yet.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiCard({ title, value, subtitle, icon: Icon, accent = 'cyan', isDemo = false }) {
  const accentStyles = {
    cyan: 'text-cyan-300 bg-cyan-400/10 border-cyan-400/30',
    red: 'text-red-300 bg-red-500/10 border-red-500/30',
    amber: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    green: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  };

  return (
    <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5 transition hover:border-slate-600">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-300">{title}</span>
            {isDemo && <DemoBadge />}
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight text-white">
            {value}
          </div>
        </div>
        <div className={`rounded-lg border p-2.5 ${accentStyles[accent]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-3 text-xs text-slate-300">{subtitle}</div>
    </div>
  );
}
