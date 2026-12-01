import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageAnalysis } from '../pages/ImageAnalysis';
import { DisasterMap } from '../pages/DisasterMap';
import { AIIntelligence } from '../pages/AIIntelligence';
import { ResponsePlanning } from '../pages/ResponsePlanning';
import { Reports } from '../pages/Reports';
import { Settings } from '../pages/Settings';
import { MOCK_DEMO_CONTEXT, MOCK_HEALTH, MOCK_REPORTS } from './fixtures';

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: ({ url }) => <div data-testid="osm-tile-layer" data-url={url} />,
  CircleMarker: ({ children }) => <div>{children}</div>,
  Polyline: ({ children }) => <div>{children}</div>,
  Popup: ({ children }) => <div>{children}</div>,
}));

describe('Individual Page Behaviour & Validation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('ImageAnalysis validates invalid file types and coordinate bounds, then uploads valid image', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onNavigate = vi.fn();

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => MOCK_REPORTS[0],
    });

    const { container } = render(
      <ImageAnalysis
        settings={{ confidenceThreshold: 0.25, aiMode: 'auto' }}
        onAnalysisComplete={onComplete}
        onNavigate={onNavigate}
        latestReport={null}
      />
    );

    const fileInput = container.querySelector('#disaster-image-input');
    const badFile = new File(['bad'], 'notes.txt', { type: 'text/plain' });
    await user.upload(fileInput, badFile, { applyAccept: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Unsupported file type/i);

    const goodFile = new File([new Uint8Array([137, 80, 78, 71])], 'uav.png', { type: 'image/png' });
    await user.upload(fileInput, goodFile);
    expect(screen.getByText(/uav\.png/i)).toBeInTheDocument();

    // Test manual coordinate validation
    await user.click(screen.getByRole('button', { name: /Manual Lat\/Lon/i }));
    await user.type(screen.getByLabelText(/Latitude/i), '95.5');
    await user.type(screen.getByLabelText(/Longitude/i), '80.2');
    await user.click(screen.getByRole('button', { name: /Run Detection & AI Pipeline/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Latitude must be between -90 and 90/i);

    // Fix coordinates and submit
    await user.clear(screen.getByLabelText(/Latitude/i));
    await user.type(screen.getByLabelText(/Latitude/i), '12.9768');
    await user.click(screen.getByRole('button', { name: /Run Detection & AI Pipeline/i }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Detected Objects \(2\)/i)).toBeInTheDocument();
  });

  it('DisasterMap renders keyless OpenStreetMap tiles, accessible directory, and unlocated notice', () => {
    render(
      <DisasterMap
        reports={MOCK_REPORTS}
        demoContext={MOCK_DEMO_CONTEXT}
        onSelectReport={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    const tile = screen.getByTestId('osm-tile-layer');
    expect(tile).toHaveAttribute('data-url', 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(screen.getByText(/1 Unlocated Image\(s\) Excluded/i)).toBeInTheDocument();
    expect(screen.getByText(/Accessible Corridor & Facility Directory/i)).toBeInTheDocument();
  });

  it('AIIntelligence runs Unknown-Evidence Guardrail test cleanly', async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ pipeline: MOCK_REPORTS[1].pipeline }),
    });

    render(
      <AIIntelligence
        reports={MOCK_REPORTS}
        selectedReport={MOCK_REPORTS[0]}
        onSelectReport={vi.fn()}
        settings={{ aiMode: 'auto' }}
      />
    );

    await user.click(screen.getByRole('button', { name: /Test Unknown-Evidence Guardrail/i }));
    expect(
      await screen.findByText(/Returned Unknown — insufficient visual evidence/i)
    ).toBeInTheDocument();
  });

  it('ResponsePlanning persists officer review status across re-renders', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <ResponsePlanning reports={MOCK_REPORTS} demoContext={MOCK_DEMO_CONTEXT} />
    );

    const approveBtns = screen.getAllByRole('button', { name: /Approve Plan/i });
    await user.click(approveBtns[0]);
    expect(screen.getByText(/Approved by Officer/i)).toBeInTheDocument();

    unmount();
    render(<ResponsePlanning reports={MOCK_REPORTS} demoContext={MOCK_DEMO_CONTEXT} />);
    expect(screen.getByText(/Approved by Officer/i)).toBeInTheDocument();
  });

  it('Reports triggers CSV export download and handles backend failure cleanly', async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['analysis_id\nDEMO-FG-101'], { type: 'text/csv' }),
    });

    render(
      <Reports
        reports={MOCK_REPORTS}
        selectedReport={MOCK_REPORTS[0]}
        onSelectReport={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /Export All CSV/i }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

    // Error state on failed export
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ detail: 'Server export failure' }),
    });
    await user.click(screen.getByRole('button', { name: /Export All GeoJSON/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Server export failure/i);
  });

  it('Settings displays diagnostics and resets demo baseline', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn().mockResolvedValue([]);

    render(
      <Settings
        health={MOCK_HEALTH}
        settings={{ confidenceThreshold: 0.25, aiMode: 'auto', showDemoData: true }}
        onUpdateSettings={vi.fn()}
        onRefresh={vi.fn()}
        onResetDemo={onReset}
      />
    );

    expect(screen.getByText(/OpenStreetMap Standard/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset Report Store to Demo Baseline/i }));
    await waitFor(() => expect(onReset).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Report store reset/i)).toBeInTheDocument();
  });
});
