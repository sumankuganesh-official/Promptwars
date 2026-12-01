import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useCommandData } from './hooks/useCommandData';
import { Overview } from './pages/Overview';
import { ImageAnalysis } from './pages/ImageAnalysis';
import { DisasterMap } from './pages/DisasterMap';
import { AIIntelligence } from './pages/AIIntelligence';
import { ResponsePlanning } from './pages/ResponsePlanning';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';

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
          onRefresh={refreshAll}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 p-4 md:p-6">
          {backendError && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>
                  <strong>Backend Connection Issue:</strong> {backendError}. Start FastAPI on port
                  8000 or check Settings.
                </span>
              </div>
              <button
                onClick={refreshAll}
                className="rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1 font-semibold text-white hover:bg-red-500/30"
              >
                Retry
              </button>
            </div>
          )}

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
              settings={settings}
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
        </main>
      </div>
    </div>
  );
}
