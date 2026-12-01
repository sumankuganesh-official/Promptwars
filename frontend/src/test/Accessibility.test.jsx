import React from 'react';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { Overview } from '../pages/Overview';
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

async function assertNoSeriousAxeViolations(container) {
  const results = await axe.run(container, {
    rules: {
      // color-contrast is skipped in JSDOM because computed styles lack full CSS cascade
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  });
  const serious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );
  expect(serious).toEqual([]);
}

describe('WCAG 2.2 AA Automated Axe-Core Audits (All 7 Pages)', () => {
  it('Overview has zero critical/serious axe violations', async () => {
    const { container } = render(
      <Overview
        reports={MOCK_REPORTS}
        demoContext={MOCK_DEMO_CONTEXT}
        onNavigate={vi.fn()}
        onSelectReport={vi.fn()}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('ImageAnalysis has zero critical/serious axe violations', async () => {
    const { container } = render(
      <ImageAnalysis
        settings={{ confidenceThreshold: 0.25, aiMode: 'auto' }}
        onAnalysisComplete={vi.fn()}
        onNavigate={vi.fn()}
        latestReport={MOCK_REPORTS[0]}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('DisasterMap has zero critical/serious axe violations', async () => {
    const { container } = render(
      <DisasterMap
        reports={MOCK_REPORTS}
        demoContext={MOCK_DEMO_CONTEXT}
        onSelectReport={vi.fn()}
        onNavigate={vi.fn()}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('AIIntelligence has zero critical/serious axe violations', async () => {
    const { container } = render(
      <AIIntelligence
        reports={MOCK_REPORTS}
        selectedReport={MOCK_REPORTS[0]}
        onSelectReport={vi.fn()}
        settings={{ aiMode: 'auto' }}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('ResponsePlanning has zero critical/serious axe violations', async () => {
    const { container } = render(
      <ResponsePlanning reports={MOCK_REPORTS} demoContext={MOCK_DEMO_CONTEXT} />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('Reports has zero critical/serious axe violations', async () => {
    const { container } = render(
      <Reports
        reports={MOCK_REPORTS}
        selectedReport={MOCK_REPORTS[0]}
        onSelectReport={vi.fn()}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });

  it('Settings has zero critical/serious axe violations', async () => {
    const { container } = render(
      <Settings
        health={MOCK_HEALTH}
        settings={{ confidenceThreshold: 0.25, aiMode: 'auto', showDemoData: true }}
        onUpdateSettings={vi.fn()}
        onRefresh={vi.fn()}
        onResetDemo={vi.fn()}
      />
    );
    await assertNoSeriousAxeViolations(container);
  });
});
