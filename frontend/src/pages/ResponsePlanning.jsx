import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  ShieldAlert,
  Truck,
  Hospital,
  Route,
  CheckCircle2,
  Clock,
  Info,
} from 'lucide-react';
import {
  DamageBadge,
  DemoBadge,
  LiveBadge,
  PriorityBadge,
} from '../components/Badges';

const REVIEW_STORAGE_KEY = 'floodguard_officer_reviews';

export function ResponsePlanning({ reports = [], demoContext }) {
  const [reviewDecisions, setReviewDecisions] = useState(() => {
    try {
      const saved = localStorage.getItem(REVIEW_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const prioritised = useMemo(() => {
    return [...reports].sort((a, b) => {
      const rankA = a.pipeline?.risk_prioritisation_agent?.priority_rank ?? 9;
      const rankB = b.pipeline?.risk_prioritisation_agent?.priority_rank ?? 9;
      if (rankA !== rankB) return rankA - rankB;
      const scoreA = a.pipeline?.risk_prioritisation_agent?.risk_score ?? 0;
      const scoreB = b.pipeline?.risk_prioritisation_agent?.risk_score ?? 0;
      return scoreB - scoreA;
    });
  }, [reports]);

  const resources = demoContext?.resources || [];

  const setDecision = (id, status) => {
    setReviewDecisions((prev) => {
      const next = { ...prev, [id]: status };
      try {
        localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota failures
      }
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Decision Support Disclaimer Banner */}
      <div
        role="region"
        aria-label="Decision support disclaimer"
        className="flex flex-col justify-between gap-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-5 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
          <div>
            <h1 className="text-lg font-bold text-white">Emergency Response Planning</h1>
            <p className="mt-1 text-xs leading-relaxed text-amber-100">
              All prioritisation scores, suggested allocations, and route notes are{' '}
              <strong>decision support only</strong> for authorised emergency personnel. No automated
              dispatch occurs without human review.
            </p>
          </div>
        </div>
        <DemoBadge />
      </div>

      {/* Resource Inventory (DEMO DATA) */}
      <section aria-label="Available emergency resource pool" className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">
              Available Emergency Resource Pool
            </h2>
            <DemoBadge />
          </div>
          <span className="text-xs text-slate-300">Regional Staging Capacity</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {resources.map((res) => {
            const remaining = Math.max(0, res.total_available - res.allocated);
            const pct = Math.round((res.allocated / Math.max(1, res.total_available)) * 100);
            return (
              <div
                key={res.id}
                className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3.5"
              >
                <div className="text-xs font-semibold text-white">{res.resource_type}</div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-lg font-bold text-cyan-300">{remaining}</span>
                  <span className="text-[11px] text-slate-300">
                    available of {res.total_available} {res.unit}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${res.resource_type} allocated percentage`}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
                >
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-2 truncate text-[10px] text-slate-300">
                  {res.staging_base}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Prioritised Sectors Action Queue */}
      <section aria-label="Prioritised affected locations" className="space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white">
            Prioritised Affected Locations ({prioritised.length})
          </h2>
        </div>

        {prioritised.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#24324A] bg-[#151F30]/60 p-8 text-center text-xs text-slate-300">
            No assessment records available. Upload an image or enable Demonstration Data in Settings.
          </div>
        ) : (
          prioritised.map((report, index) => {
            const risk = report.pipeline?.risk_prioritisation_agent;
            const dmg = report.pipeline?.damage_assessment_agent;
            const geo = report.pipeline?.geospatial_agent;
            const plan = report.pipeline?.response_planning_agent;
            const reviewStatus = reviewDecisions[report.analysis_id] || 'Pending Review';

            return (
              <article
                key={report.analysis_id}
                aria-label={`Priority sector ${index + 1}: ${geo?.affected_zone_name || report.analysis_id}`}
                className="rounded-xl border border-[#24324A] bg-[#151F30] p-5"
              >
                <div className="flex flex-col justify-between gap-3 border-b border-[#24324A] pb-4 lg:flex-row lg:items-center">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-400/15 font-mono text-xs font-bold text-cyan-200">
                      #{index + 1}
                    </span>
                    <h3 className="font-mono text-sm font-bold text-white">
                      {report.analysis_id}
                    </h3>
                    {report.is_demo_data ? <DemoBadge /> : <LiveBadge />}
                    <PriorityBadge level={risk?.priority_level} />
                    <DamageBadge level={dmg?.damage_level} />
                    <span className="font-mono text-xs text-slate-200">
                      Risk {risk?.risk_score}/100
                    </span>
                  </div>

                  {/* Human-in-the-loop review buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      role="status"
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                        reviewStatus === 'Approved by Officer'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : reviewStatus === 'Hold for Verification'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                          : 'border-[#24324A] bg-[#0B1220] text-slate-200'
                      }`}
                    >
                      {reviewStatus === 'Approved by Officer' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {reviewStatus}
                    </span>
                    <button
                      type="button"
                      aria-pressed={reviewStatus === 'Approved by Officer'}
                      onClick={() => setDecision(report.analysis_id, 'Approved by Officer')}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      Approve Plan
                    </button>
                    <button
                      type="button"
                      aria-pressed={reviewStatus === 'Hold for Verification'}
                      onClick={() => setDecision(report.analysis_id, 'Hold for Verification')}
                      className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                    >
                      Flag Verify
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-3">
                  {/* Column 1: Why Prioritised + Actions */}
                  <div className="space-y-3">
                    <div className="text-sm font-semibold text-cyan-300">
                      {geo?.affected_zone_name}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">{risk?.summary}</p>
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        Recommended First Actions
                      </div>
                      {plan?.recommended_first_actions?.map((act, i) => (
                        <div key={i} className="text-xs text-slate-200">
                          • {act}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 2: Suggested Resource Allocation */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Suggested Resource Allocation
                    </div>
                    {plan?.resource_allocations?.map((alloc, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-white">
                          <span>{alloc.resource_type}</span>
                          <span className="font-mono text-cyan-300">
                            {alloc.recommended_units} {alloc.unit_label}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">{alloc.rationale}</p>
                      </div>
                    ))}
                  </div>

                  {/* Column 3: Nearby Facilities & Accessible Routes */}
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        <Hospital className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                        Nearby Facilities
                      </div>
                      {geo?.nearby_facilities?.length > 0 ? (
                        <div className="mt-1.5 space-y-1.5">
                          {geo.nearby_facilities.slice(0, 3).map((fac) => (
                            <div
                              key={fac.id}
                              className="flex items-center justify-between rounded border border-[#24324A] bg-[#0B1220]/70 px-2.5 py-1.5 text-xs"
                            >
                              <span className="truncate text-slate-200">{fac.name}</span>
                              <span className="ml-2 shrink-0 font-mono text-cyan-300">
                                {fac.distance_km} km
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300">
                          <Info className="h-3.5 w-3.5" aria-hidden="true" />
                          No local GIS facilities matched (unlocated or outside coverage).
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        <Route className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        Route Guidance
                      </div>
                      <div className="mt-1.5 space-y-1">
                        {plan?.suggested_routes?.map((rt, i) => (
                          <div key={i} className="text-[11px] leading-relaxed text-slate-200">
                            • {rt}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
