import React, { Suspense, lazy, useMemo, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useCommandData } from './hooks/useCommandData';

const Overview = lazy(() =>
  import('./pages/Overview').then((m) => ({ default: m.Overview }))
);
const ImageAnalysis = lazy(() =>
  import('./pages/ImageAnalysis').then((m) => ({ default: m.ImageAnalysis }))
);
const DisasterMap = lazy(() =>
  import('./pages/DisasterMap').then((m) => ({ default: m.DisasterMap }))
);
const AIIntelligence = lazy(() =>
  import('./pages/AIIntelligence').then((m) => ({ default: m.AIIntelligence }))
);
const ResponsePlanning = lazy(() =>
  import('./pages/ResponsePlanning').then((m) => ({ default: m.ResponsePlanning }))
);
const Reports = lazy(() =>
  import('./pages/Reports').then((m) => ({ default: m.Reports }))
);
const Settings = lazy(() =>
  import('./pages/Settings').then((m) => ({ default: m.Settings }))
);

function PageFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[320px] items-center justify-center gap-2.5 rounded-xl border border-[#24324A] bg-[#151F30] p-6 text-xs text-slate-300"
    >
      <Loader2 className="h-4 w-4 animate-spin text-cyan-400" aria-hidden="true" />
      <span>Loading command module...</span>
    </div>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const {
    health,
    demoContext,
    visibleReports,
    selectedReport,
    setSelectedReportId,
    loading,
    backendError,
    settings,
    updateSettings,
    refreshAll,
    registerNewReport,
    resetDemo,
  } = useCommandData();

  const criticalCount = useMemo(
    () =>
      visibleReports.filter(
        (r) =>
          r.pipeline?.risk_prioritisation_agent?.priority_level === 'P1 - Critical' ||
          r.pipeline?.risk_prioritisation_agent?.priority_level === 'P2 - High'
      ).length,
    [visibleReports]
  );

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        criticalCount={criticalCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopBar
          health={health}
          demoContext={demoContext}
          backendError={backendError}
          loading={loading}
          mobileMenuOpen={mobileMenuOpen}
          onRefresh={refreshAll}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 focus:outline-none md:p-6">
          {backendError && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-100"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                <span>
                  <strong>Backend Connection Issue:</strong> {backendError}. Start FastAPI on port
                  8000 or check Settings.
                </span>
              </div>
              <button
                type="button"
                onClick={refreshAll}
                className="rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1 font-semibold text-white hover:bg-red-500/30"
              >
                Retry
              </button>
            </div>
          )}

          <Suspense fallback={<PageFallback />}>
            {activePage === 'overview' && (
              <Overview
                reports={visibleReports}
                demoContext={demoContext}
                onNavigate={setActivePage}
                onSelectReport={setSelectedReportId}
              />
            )}

            {activePage === 'image-analysis' && (
              <ImageAnalysis
                settings={settings}
                latestReport={selectedReport}
                onAnalysisComplete={registerNewReport}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'disaster-map' && (
              <DisasterMap
                reports={visibleReports}
                demoContext={demoContext}
                onSelectReport={setSelectedReportId}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'ai-intelligence' && (
              <AIIntelligence
                reports={visibleReports}
                selectedReport={selectedReport}
                onSelectReport={setSelectedReportId}
                settings={settings}
              />
            )}

            {activePage === 'response-planning' && (
              <ResponsePlanning
                reports={visibleReports}
                demoContext={demoContext}
              />
            )}

            {activePage === 'reports' && (
              <Reports
                reports={visibleReports}
                selectedReport={selectedReport}
                onSelectReport={setSelectedReportId}
              />
            )}

            {activePage === 'settings' && (
              <Settings
                health={health}
                settings={settings}
                onUpdateSettings={updateSettings}
                onRefresh={refreshAll}
                onResetDemo={resetDemo}
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
