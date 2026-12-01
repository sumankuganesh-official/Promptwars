import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { MOCK_DEMO_CONTEXT, MOCK_HEALTH, MOCK_REPORTS } from './fixtures';

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: ({ url }) => <div data-testid="osm-tile-layer" data-url={url} />,
  CircleMarker: ({ children }) => <div>{children}</div>,
  Polyline: ({ children }) => <div>{children}</div>,
  Popup: ({ children }) => <div>{children}</div>,
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: ({ children }) => <div>{children}</div>,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Cell: () => null,
}));

function mockFetchSuccess() {
  global.fetch = vi.fn((url) => {
    const u = String(url);
    if (u.endsWith('/health')) {
      return Promise.resolve({ ok: true, json: async () => MOCK_HEALTH });
    }
    if (u.endsWith('/demo/context')) {
      return Promise.resolve({ ok: true, json: async () => MOCK_DEMO_CONTEXT });
    }
    if (u.endsWith('/reports')) {
      return Promise.resolve({ ok: true, json: async () => MOCK_REPORTS });
    }
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });
}

describe('FloodGuard AI App Integration & Navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    mockFetchSuccess();
  });

  it('loads overview dashboard and navigates across all 7 pages', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Coastal Monsoon Surge/i)).toBeInTheDocument();
    expect(screen.getByText(/API Online/i)).toBeInTheDocument();

    const navChecks = [
      { button: /Image Analysis/i, heading: /Image Analysis & Object Detection/i },
      { button: /Disaster Map/i, heading: /Geospatial Disaster Map/i },
      { button: /AI Intelligence/i, heading: /5-Agent Orchestration Intelligence/i },
      { button: /Response Planning/i, heading: /Emergency Response Planning/i },
      { button: /Reports/i, heading: /Structured Reports & Exports/i },
      { button: /Settings/i, heading: /System Settings & Diagnostics/i },
      { button: /Overview/i, heading: /Coastal Monsoon Surge/i },
    ];

    for (const check of navChecks) {
      await user.click(screen.getByRole('button', { name: check.button }));
      expect(
        await screen.findByRole('heading', { name: check.heading }, { timeout: 5000 })
      ).toBeInTheDocument();
    }
  }, 15000);

  it('displays clear error alert when backend is unreachable', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network unreachable'));
    render(<App />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Backend Connection Issue/i);
    expect(screen.getByText(/Backend Offline/i)).toBeInTheDocument();
  });

  it('supports skip link to main content landmark', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content'));
    const skip = screen.getByRole('link', { name: /Skip to main content/i });
    expect(skip).toHaveAttribute('href', '#main-content');
  });
});
