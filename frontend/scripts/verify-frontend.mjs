import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const requiredPages = [
  'Overview.jsx',
  'ImageAnalysis.jsx',
  'DisasterMap.jsx',
  'AIIntelligence.jsx',
  'ResponsePlanning.jsx',
  'Reports.jsx',
  'Settings.jsx',
];

for (const page of requiredPages) {
  const fullPath = path.join(rootDir, 'src', 'pages', page);
  assert.ok(fs.existsSync(fullPath), `Missing page: ${page}`);
}

const mapSrc = fs.readFileSync(path.join(rootDir, 'src', 'pages', 'DisasterMap.jsx'), 'utf8');
assert.ok(mapSrc.includes('https://tile.openstreetmap.org/{z}/{x}/{y}.png'), 'DisasterMap must use keyless OSM tiles');
assert.ok(mapSrc.includes('tileerror'), 'DisasterMap must handle tile loading errors');
assert.ok(!mapSrc.includes('cartocdn'), 'DisasterMap should not depend on CartoDB');

const apiSrc = fs.readFileSync(path.join(rootDir, 'src', 'services', 'api.js'), 'utf8');
assert.ok(apiSrc.includes('AbortController'), 'api.js must implement request timeouts');
assert.ok(apiSrc.includes('VITE_API_BASE_URL'), 'api.js must read VITE_API_BASE_URL');

const appSrc = fs.readFileSync(path.join(rootDir, 'src', 'App.jsx'), 'utf8');
for (const routeKey of [
  'overview',
  'image-analysis',
  'disaster-map',
  'ai-intelligence',
  'response-planning',
  'reports',
  'settings',
]) {
  assert.ok(appSrc.includes(`'${routeKey}'`), `App.jsx missing route ${routeKey}`);
}

const distIndex = path.join(rootDir, 'dist', 'index.html');
assert.ok(fs.existsSync(distIndex), 'dist/index.html missing — run npm run build first');

console.log('ALL FRONTEND STATIC & BUILD CHECKS PASSED');
