import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

const DEFAULT_SETTINGS = {
  confidenceThreshold: 0.25,
  aiMode: 'auto',
  mapStyle: 'dark',
  showDemoData: true,
};

export function useCommandData() {
  const [health, setHealth] = useState(null);
  const [demoContext, setDemoContext] = useState(null);
  const [reports, setReports] = useState([]);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState(null);

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('floodguard_settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem('floodguard_settings', JSON.stringify(next));
      return next;
    });
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    try {
      const [h, ctx, reps] = await Promise.all([
        api.getHealth(),
        api.getDemoContext(),
        api.getReports(),
      ]);
      setHealth(h);
      setDemoContext(ctx);
      setReports(reps);
      setSelectedReportId((prev) => prev || (reps[0]?.analysis_id ?? null));
    } catch (err) {
      setBackendError(err.message || 'Unable to connect to FloodGuard AI backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const registerNewReport = useCallback((newReport) => {
    setReports((prev) => [newReport, ...prev]);
    setSelectedReportId(newReport.analysis_id);
  }, []);

  const resetDemo = useCallback(async () => {
    const reps = await api.resetDemoReports();
    setReports(reps);
    setSelectedReportId(reps[0]?.analysis_id ?? null);
    return reps;
  }, []);

  const visibleReports = settings.showDemoData
    ? reports
    : reports.filter((r) => !r.is_demo_data);

  const selectedReport =
    visibleReports.find((r) => r.analysis_id === selectedReportId) ||
    visibleReports[0] ||
    null;

  return {
    health,
    demoContext,
    reports,
    visibleReports,
    selectedReport,
    selectedReportId,
    setSelectedReportId,
    loading,
    backendError,
    settings,
    updateSettings,
    refreshAll,
    registerNewReport,
    resetDemo,
  };
}
