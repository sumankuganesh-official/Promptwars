import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  FileJson,
  FileText,
  Image as ImageIcon,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { api, downloadFileFromUrl, resolveAssetUrl } from '../services/api';
import {
  CoordSourceBadge,
  DamageBadge,
  DemoBadge,
  LiveBadge,
  PriorityBadge,
} from '../components/Badges';
import { AlertBanner } from '../components/AlertBanner';
import { formatCoords, formatDateTime } from '../utils/formatters';

export function Reports({ reports = [], selectedReport, onSelectReport }) {
  const [copiedId, setCopiedId] = useState(null);
  const [exportError, setExportError] = useState(null);

  const active = selectedReport || reports[0] || null;

  const buildSummaryText = (report) => {
    if (!report) return '';
    const dmg = report.pipeline?.damage_assessment_agent;
    const geo = report.pipeline?.geospatial_agent;
    const risk = report.pipeline?.risk_prioritisation_agent;
    const plan = report.pipeline?.response_planning_agent;

    return [
      `FLOODGUARD AI — DISASTER ASSESSMENT SUMMARY`,
      `==========================================`,
      `Analysis ID: ${report.analysis_id}`,
      `Timestamp:   ${report.timestamp}`,
      `Data Origin: ${report.is_demo_data ? 'DEMO DATA (Simulated)' : 'LIVE UPLOADED ANALYSIS'}`,
      `Scenario:    ${report.scenario_name}`,
      `Image File:  ${report.image_filename}`,
      `Coordinates: ${
        report.coordinates
          ? `${report.coordinates.latitude}, ${report.coordinates.longitude} (${report.coordinates.source})`
          : 'Not available (unlocated)'
      }`,
      ``,
      `DETECTION SUMMARY (${report.detection_summary?.detector_backend})`,
      `Model:         ${report.detection_summary?.model_name || 'N/A'}`,
      `Total Objects: ${report.detection_summary?.total_objects || 0}`,
      `Classes:       ${JSON.stringify(report.detection_summary?.class_counts || {})}`,
      ``,
      `DAMAGE & RISK ASSESSMENT`,
      `Damage Level:  ${dmg?.damage_level} (Confidence: ${Math.round((dmg?.confidence || 0) * 100)}%)`,
      `Reasoning:     ${dmg?.reasoning}`,
      `Priority:      ${risk?.priority_level} (Score: ${risk?.risk_score}/100)`,
      `Sector:        ${geo?.affected_zone_name}`,
      ``,
      `RECOMMENDED ACTIONS (DECISION SUPPORT ONLY)`,
      ...(plan?.recommended_first_actions || []).map((a, i) => `  ${i + 1}. ${a}`),
      ``,
      `NOTICE: ${plan?.human_review_notice}`,
    ].join('\n');
  };

  const handleDownload = async (url, filename) => {
    setExportError(null);
    try {
      await downloadFileFromUrl(url, filename);
    } catch (err) {
      setExportError(err.message || 'Export download failed.');
    }
  };

  const downloadSummaryTxt = (report) => {
    const text = buildSummaryText(report);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `floodguard_summary_${report.analysis_id}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copySummary = async (report) => {
    setExportError(null);
    try {
      await navigator.clipboard.writeText(buildSummaryText(report));
      setCopiedId(report.analysis_id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setExportError('Clipboard access unavailable in this browser context. Use Summary download instead.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Bulk Export Buttons */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#24324A] bg-[#151F30] p-5 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-white">Structured Reports &amp; Exports</h1>
          <p className="mt-1 text-xs text-slate-300">
            Export detection records, coordinates (when available), damage estimates, and agent
            recommendations as CSV, RFC 7946 GeoJSON, annotated imagery, or assessment briefs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleDownload(api.getCsvExportUrl(), 'floodguard_all_reports.csv')}
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Export All CSV
          </button>
          <button
            type="button"
            onClick={() => handleDownload(api.getGeoJsonExportUrl(), 'floodguard_all_geo.geojson')}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
          >
            <FileJson className="h-4 w-4" aria-hidden="true" />
            Export All GeoJSON
          </button>
        </div>
      </div>

      <AlertBanner variant="error" message={exportError} />

      {/* Reports Table + Detail Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section aria-label="Assessment records list" className="rounded-xl border border-[#24324A] bg-[#151F30] p-4 xl:col-span-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
            Assessment Records ({reports.length})
          </h2>
          <div className="max-h-[560px] space-y-2.5 overflow-y-auto pr-1">
            {reports.length === 0 ? (
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-6 text-center text-xs text-slate-300">
                No assessment records visible. Upload an image or enable Demonstration Data in Settings.
              </div>
            ) : (
              reports.map((r) => {
                const isSelected = active?.analysis_id === r.analysis_id;
                return (
                  <button
                    key={r.analysis_id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectReport(r.analysis_id)}
                    className={`w-full rounded-lg border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-cyan-400/50 bg-cyan-400/10'
                        : 'border-[#24324A] bg-[#0B1220]/70 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {r.analysis_id}
                        </span>
                        {r.is_demo_data ? <DemoBadge /> : <LiveBadge />}
                      </div>
                      <PriorityBadge
                        level={r.pipeline?.risk_prioritisation_agent?.priority_level}
                      />
                    </div>
                    <div className="mt-1.5 truncate text-xs text-slate-200">
                      {r.pipeline?.geospatial_agent?.affected_zone_name}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
                      <span>{r.detection_summary?.total_objects || 0} object(s)</span>
                      <span>{formatDateTime(r.timestamp)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <section aria-label="Selected report details" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5 xl:col-span-7">
          {active ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#24324A] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono text-base font-bold text-white">
                      {active.analysis_id}
                    </h2>
                    {active.is_demo_data ? <DemoBadge /> : <LiveBadge />}
                    <DamageBadge
                      level={active.pipeline?.damage_assessment_agent?.damage_level}
                    />
                    <PriorityBadge
                      level={active.pipeline?.risk_prioritisation_agent?.priority_level}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-300">
                    {active.image_filename} · {formatDateTime(active.timestamp)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownload(
                        api.getCsvExportUrl(active.analysis_id),
                        `floodguard_${active.analysis_id}.csv`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                  >
                    <Download className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownload(
                        api.getGeoJsonExportUrl(active.analysis_id),
                        `floodguard_${active.analysis_id}.geojson`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-400/40"
                  >
                    <FileJson className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    GeoJSON
                  </button>
                  {active.annotated_image_url && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDownload(
                          resolveAssetUrl(active.annotated_image_url),
                          `annotated_${active.image_filename}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Image
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => downloadSummaryTxt(active)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                  >
                    <FileText className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => copySummary(active)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                  >
                    {copiedId === active.analysis_id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : null}
                    {copiedId === active.analysis_id ? 'Copied' : 'Copy Brief'}
                  </button>
                </div>
              </div>

              {/* Coordinates check */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-300">Georeference:</span>
                  <CoordSourceBadge source={active.coordinates?.source || 'none'} />
                </div>
                {active.coordinates ? (
                  <span className="font-mono text-slate-200">
                    {formatCoords(active.coordinates)}
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    Excluded from GeoJSON Point features (no coordinates)
                  </span>
                )}
              </div>

              {/* Detections Table */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Detected Objects ({active.detections?.length || 0})
                </h3>
                <div className="overflow-x-auto rounded-lg border border-[#24324A]">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">
                      Detected objects for report {active.analysis_id}
                    </caption>
                    <thead className="bg-[#0B1220] text-slate-300">
                      <tr>
                        <th scope="col" className="px-3 py-2">Class</th>
                        <th scope="col" className="px-3 py-2">Confidence</th>
                        <th scope="col" className="px-3 py-2">Bounding Box [x1, y1, x2, y2]</th>
                        <th scope="col" className="px-3 py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24324A] bg-[#0B1220]/40 text-slate-200">
                      {active.detections?.length > 0 ? (
                        active.detections.map((d) => (
                          <tr key={d.id}>
                            <td className="px-3 py-2 font-medium capitalize">{d.class_name}</td>
                            <td className="px-3 py-2 font-mono text-cyan-300">
                              {(d.confidence * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-300">
                              [{Math.round(d.bbox.x1)}, {Math.round(d.bbox.y1)},{' '}
                              {Math.round(d.bbox.x2)}, {Math.round(d.bbox.y2)}]
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-300">{d.source}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-3 py-4 text-center text-slate-300">
                            No detected objects recorded for this report.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Assessment & Recommendations */}
              <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-4 text-xs">
                <h3 className="font-semibold text-white">Assessment &amp; Recommendations</h3>
                <p className="mt-1.5 text-slate-200">
                  {active.pipeline?.damage_assessment_agent?.reasoning}
                </p>
                <ul className="mt-2.5 space-y-1 text-slate-200">
                  {active.pipeline?.response_planning_agent?.recommended_first_actions?.map(
                    (rec, i) => (
                      <li key={i}>• {rec}</li>
                    )
                  )}
                </ul>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-300">No reports available.</div>
          )}
        </section>
      </div>
    </div>
  );
}
