import React from 'react';
import { ArrowRight } from 'lucide-react';

const WORKFLOW_STAGES = [
  { id: 'image-analysis', step: '01', label: 'UAV / Aerial Input' },
  { id: 'image-analysis', step: '02', label: 'YOLOv8 / OpenCV Detection' },
  { id: 'ai-intelligence', step: '03', label: 'Damage Assessment' },
  { id: 'disaster-map', step: '04', label: 'Geospatial Intelligence' },
  { id: 'ai-intelligence', step: '05', label: 'Risk Prioritisation' },
  { id: 'response-planning', step: '06', label: 'Response Planning' },
  { id: 'reports', step: '07', label: 'CSV / GeoJSON Reports' },
];

export function WorkflowStrip({ onNavigate }) {
  return (
    <section
      aria-label="End-to-end disaster intelligence workflow"
      className="rounded-xl border border-[#24324A] bg-[#151F30] p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          End-to-End Agentic Workflow
        </h2>
        <span className="text-[11px] text-slate-300">
          Click any stage to open module
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {WORKFLOW_STAGES.map((stage, idx) => (
          <React.Fragment key={stage.step}>
            <button
              type="button"
              onClick={() => onNavigate?.(stage.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220]/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              <span className="font-mono text-[10px] font-bold text-cyan-300">
                {stage.step}
              </span>
              <span>{stage.label}</span>
            </button>
            {idx < WORKFLOW_STAGES.length - 1 && (
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            )}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}
