const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export function getApiBaseUrl() {
  return localStorage.getItem('floodguard_api_base') || DEFAULT_API_BASE;
}

export function setApiBaseUrl(url) {
  localStorage.setItem('floodguard_api_base', url.replace(/\/+$/, ''));
}

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${getApiBaseUrl()}${path}`;
}

async function requestJson(endpoint, options = {}) {
  const res = await fetch(`${getApiBaseUrl()}${endpoint}`, options);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody.detail || errBody.message || detail;
    } catch {
      const text = await res.text();
      if (text) detail = text;
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  getHealth: () => requestJson('/health'),
  getDemoContext: () => requestJson('/demo/context'),
  getReports: () => requestJson('/reports'),
  resetDemoReports: () => requestJson('/reports/reset-demo', { method: 'POST' }),

  analyzeImage: async ({
    file,
    latitude,
    longitude,
    locationLabel,
    coordSource,
    scenarioName,
    contextNotes,
    confidenceThreshold,
    aiMode,
  }) => {
    const form = new FormData();
    form.append('file', file);
    if (latitude !== '' && latitude !== null && latitude !== undefined) {
      form.append('latitude', String(latitude));
    }
    if (longitude !== '' && longitude !== null && longitude !== undefined) {
      form.append('longitude', String(longitude));
    }
    if (locationLabel) form.append('location_label', locationLabel);
    if (coordSource) form.append('coord_source', coordSource);
    if (scenarioName) form.append('scenario_name', scenarioName);
    if (contextNotes) form.append('context_notes', contextNotes);
    if (confidenceThreshold !== undefined) {
      form.append('confidence_threshold', String(confidenceThreshold));
    }
    if (aiMode) form.append('ai_mode', aiMode);

    return requestJson('/analyze', {
      method: 'POST',
      body: form,
    });
  },

  analyzeSampleImage: ({
    sampleId = 'sample_uav_corridor',
    attachDemoCoords = true,
    confidenceThreshold = 0.25,
    aiMode = 'auto',
  } = {}) => {
    const params = new URLSearchParams({
      sample_id: sampleId,
      attach_demo_coords: String(attachDemoCoords),
      confidence_threshold: String(confidenceThreshold),
      ai_mode: aiMode,
    });
    return requestJson(`/analyze/sample?${params.toString()}`, {
      method: 'POST',
    });
  },

  runAgents: (payload) =>
    requestJson('/agents/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getCsvExportUrl: (analysisId) => {
    const base = `${getApiBaseUrl()}/reports/export/csv`;
    return analysisId ? `${base}?analysis_id=${encodeURIComponent(analysisId)}` : base;
  },

  getGeoJsonExportUrl: (analysisId) => {
    const base = `${getApiBaseUrl()}/reports/export/geojson`;
    return analysisId ? `${base}?analysis_id=${encodeURIComponent(analysisId)}` : base;
  },
};
