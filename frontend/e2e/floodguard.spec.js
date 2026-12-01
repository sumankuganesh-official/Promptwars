import { expect, test } from '@playwright/test';

test.describe('FloodGuard AI End-to-End Command Workflow', () => {
  test('navigates all 7 pages, runs sample analysis, checks map, agents, response, and exports', async ({
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Open dashboard & verify API Online
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Coastal Monsoon Surge/i })).toBeVisible();
    await expect(page.getByText(/API Online/i)).toBeVisible();

    // 2. Navigate to Image Analysis & run Sample UAV image through real backend
    await page.getByRole('button', { name: /Image Analysis/i }).click();
    await expect(page.getByRole('heading', { name: /Image Analysis & Object Detection/i })).toBeVisible();
    await page.getByRole('button', { name: /Test with Sample UAV Image/i }).click();
    await expect(page.getByText(/Detected Objects/i)).toBeVisible({ timeout: 25000 });

    // 3. View Disaster Map (keyless OpenStreetMap + markers)
    await page.getByRole('button', { name: /Disaster Map/i }).click();
    await expect(page.getByRole('heading', { name: /Geospatial Disaster Map/i })).toBeVisible();
    await expect(page.getByText(/Accessible Corridor & Facility Directory/i)).toBeVisible();

    // 4. Inspect & re-run 5-Agent Intelligence
    await page.getByRole('button', { name: /AI Intelligence/i }).click();
    await expect(page.getByRole('heading', { name: /5-Agent Orchestration Intelligence/i })).toBeVisible();
    await page.getByRole('button', { name: /Test Unknown-Evidence Guardrail/i }).click();
    await expect(page.getByText(/Returned Unknown — insufficient visual evidence/i)).toBeVisible();

    // 5. View Response Planning & approve decision support item
    await page.getByRole('button', { name: /Response Planning/i }).click();
    await expect(page.getByRole('heading', { name: /Emergency Response Planning/i })).toBeVisible();
    await page.getAllByRole('button', { name: /Approve Plan/i }).first().click();
    await expect(page.getByText(/Approved by Officer/i).first()).toBeVisible();

    // 6. Reports & exports
    await page.getByRole('button', { name: /Reports/i }).click();
    await expect(page.getByRole('heading', { name: /Structured Reports & Exports/i })).toBeVisible();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export All CSV/i }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toContain('.csv');

    // 7. Settings diagnostics
    await page.getByRole('button', { name: /Settings/i }).click();
    await expect(page.getByRole('heading', { name: /System Settings & Diagnostics/i })).toBeVisible();
    await expect(page.getByText(/OpenStreetMap Standard/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
