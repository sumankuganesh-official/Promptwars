const DEFAULT_API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

export function getApiBaseUrl() {
  return localStorage.getItem('floodguard_api_base') || DEFAULT_API_BASE;
}

export function setApiBaseUrl(url) {
  const cleaned = String(url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/.+/i.test(cleaned)) {
    throw new Error('Backend URL must start with http:// or https://');
  }
  localStorage.setItem('floodguard_api_base', cleaned);
}

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${getApiBaseUrl()}${path}`;
}

async function requestJson(endpoint, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      ...options,
      signal: controller.signal,
    });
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
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Verify the backend server is running and responsive.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadFileFromUrl(url, fallbackFilename) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      let detail = `Download failed (HTTP ${res.status})`;
      try {
        const body = await res.json();
        detail = body.detail || detail;
      } catch {
        // keep HTTP status fallback
      }
      throw new Error(detail);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('File download timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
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

    return requestJson(
      '/analyze',
      {
        method: 'POST',
        body: form,
      },
      60000
    );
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
    return requestJson(
      `/analyze/sample?${params.toString()}`,
      { method: 'POST' },
      60000
    );
  },

  runAgents: (payload) =>
    requestJson(
      '/agents/run',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      45000
    ),

  getCsvExportUrl: (analysisId) => {
    const base = `${getApiBaseUrl()}/reports/export/csv`;
    return analysisId ? `${base}?analysis_id=${encodeURIComponent(analysisId)}` : base;
  },

  getGeoJsonExportUrl: (analysisId) => {
    const base = `${getApiBaseUrl()}/reports/export/geojson`;
    return analysisId ? `${base}?analysis_id=${encodeURIComponent(analysisId)}` : base;
  },
};
