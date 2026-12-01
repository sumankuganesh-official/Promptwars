import React, { useCallback, useMemo, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  MapPin,
  Navigation,
  RefreshCw,
} from 'lucide-react';
import {
  CoordSourceBadge,
  DamageBadge,
  DemoBadge,
  LiveBadge,
  PriorityBadge,
} from '../components/Badges';

const PRIORITY_COLORS = {
  'P1 - Critical': '#EF4444',
  'P2 - High': '#F59E0B',
  'P3 - Moderate': '#22D3EE',
  'P4 - Low': '#22C55E',
  Unassigned: '#94A3B8',
};

const FACILITY_COLORS = {
  hospital: '#EF4444',
  shelter: '#22C55E',
  fire_station: '#F59E0B',
  command_post: '#22D3EE',
  staging_depot: '#A855F7',
};

const ROAD_COLORS = {
  open: '#22C55E',
  partially_flooded: '#F59E0B',
  blocked: '#EF4444',
  unknown: '#94A3B8',
};

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

export function DisasterMap({ reports = [], demoContext, onSelectReport, onNavigate }) {
  const [showAffected, setShowAffected] = useState(true);
  const [showFacilities, setShowFacilities] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [focusedItem, setFocusedItem] = useState(null);
  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [hasLoadedTile, setHasLoadedTile] = useState(false);
  const [tileRetryKey, setTileRetryKey] = useState(0);

  const georeferencedReports = useMemo(
    () => reports.filter((r) => r.coordinates && r.coordinates.latitude != null),
    [reports]
  );

  const unlocatedReports = useMemo(
    () => reports.filter((r) => !r.coordinates || r.coordinates.latitude == null),
    [reports]
  );

  const facilities = demoContext?.facilities || [];
  const roads = demoContext?.roads || [];

  const mapCenter = useMemo(() => {
    if (georeferencedReports.length > 0) {
      const first = georeferencedReports[0].coordinates;
      return [first.latitude, first.longitude];
    }
    return [12.987, 80.232];
  }, [georeferencedReports]);

  const handleTileLoad = useCallback(() => {
    setHasLoadedTile(true);
    setTileErrorCount(0);
  }, []);

  const handleTileError = useCallback(() => {
    setTileErrorCount((prev) => prev + 1);
  }, []);

  const handleRetryTiles = useCallback(() => {
    setTileErrorCount(0);
    setHasLoadedTile(false);
    setTileRetryKey((prev) => prev + 1);
  }, []);

  const tileEventHandlers = useMemo(
    () => ({
      tileload: handleTileLoad,
      tileerror: handleTileError,
    }),
    [handleTileLoad, handleTileError]
  );

  const showTileWarning = tileErrorCount >= 3 && !hasLoadedTile;

  return (
    <div className="space-y-5">
      {/* Header + Layer Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#24324A] bg-[#151F30] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-white">Geospatial Disaster Map</h1>
            <DemoBadge />
          </div>
          <p className="mt-1 text-xs text-slate-300">
            Interactive Leaflet + OpenStreetMap view. Only reports with verified EXIF GPS, user-supplied
            coordinates, or explicit demo coordinates are plotted.
          </p>
        </div>

        <div role="group" aria-label="Map layer visibility toggles" className="flex flex-wrap items-center gap-2">
          <LayerToggle
            active={showAffected}
            onClick={() => setShowAffected((v) => !v)}
            label={`Affected Zones (${georeferencedReports.length})`}
            dotColor="#EF4444"
          />
          <LayerToggle
            active={showFacilities}
            onClick={() => setShowFacilities((v) => !v)}
            label={`Emergency Facilities (${facilities.length})`}
            dotColor="#22C55E"
          />
          <LayerToggle
            active={showRoads}
            onClick={() => setShowRoads((v) => !v)}
            label={`Road Corridors (${roads.length})`}
            dotColor="#F59E0B"
          />
        </div>
      </div>

      {/* Main Map + Side Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div
          role="region"
          aria-label="Interactive OpenStreetMap disaster map"
          className="overflow-hidden rounded-xl border border-[#24324A] bg-[#151F30] xl:col-span-8"
        >
          {showTileWarning && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>
                  OpenStreetMap base tiles could not be loaded (check internet access or tile server
                  availability). Disaster markers, facilities, and road corridors remain active.
                </span>
              </div>
              <button
                type="button"
                onClick={handleRetryTiles}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-500/30"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry Tiles
              </button>
            </div>
          )}

          <div className="relative h-[520px] w-full">
            <MapContainer
              center={mapCenter}
              zoom={13}
              scrollWheelZoom={true}
              className="h-full w-full"
            >
              <TileLayer
                key={tileRetryKey}
                attribution={OSM_ATTRIBUTION}
                url={OSM_TILE_URL}
                maxZoom={19}
                eventHandlers={tileEventHandlers}
              />

              {/* Roads */}
              {showRoads &&
                roads.map((rd) => (
                  <Polyline
                    key={rd.id}
                    positions={rd.coords}
                    pathOptions={{
                      color: ROAD_COLORS[rd.status] || '#94A3B8',
                      weight: 5,
                      opacity: 0.85,
                      dashArray: rd.status === 'blocked' ? '8 6' : undefined,
                    }}
                    eventHandlers={{
                      click: () => setFocusedItem({ kind: 'road', data: rd }),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[210px] space-y-1 text-xs">
                        <div className="font-semibold text-white">{rd.name}</div>
                        <div className="text-slate-300">{rd.road_type} · DEMO DATA</div>
                        <div className="font-semibold uppercase text-amber-300">
                          Status: {rd.status.replace('_', ' ')}
                        </div>
                        <p className="text-slate-200">{rd.note}</p>
                      </div>
                    </Popup>
                  </Polyline>
                ))}

              {/* Facilities */}
              {showFacilities &&
                facilities.map((fac) => (
                  <CircleMarker
                    key={fac.id}
                    center={[fac.latitude, fac.longitude]}
                    radius={8}
                    pathOptions={{
                      color: '#0B1220',
                      weight: 2,
                      fillColor: FACILITY_COLORS[fac.facility_type] || '#22D3EE',
                      fillOpacity: 0.95,
                    }}
                    eventHandlers={{
                      click: () => setFocusedItem({ kind: 'facility', data: fac }),
                    }}
                  >
                    <Popup>
                      <div className="min-w-[210px] space-y-1 text-xs">
                        <div className="font-semibold text-white">{fac.name}</div>
                        <div className="capitalize text-cyan-300">
                          {fac.facility_type.replace('_', ' ')} · DEMO DATA
                        </div>
                        <div className="text-slate-200">{fac.status}</div>
                        {fac.capacity_note && (
                          <div className="text-slate-300">{fac.capacity_note}</div>
                        )}
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}

              {/* Affected locations from reports */}
              {showAffected &&
                georeferencedReports.map((r) => {
                  const prio = r.pipeline?.risk_prioritisation_agent?.priority_level || 'Unassigned';
                  const color = PRIORITY_COLORS[prio] || '#22D3EE';
                  return (
                    <CircleMarker
                      key={r.analysis_id}
                      center={[r.coordinates.latitude, r.coordinates.longitude]}
                      radius={13}
                      pathOptions={{
                        color,
                        weight: 3,
                        fillColor: color,
                        fillOpacity: 0.35,
                      }}
                      eventHandlers={{
                        click: () => setFocusedItem({ kind: 'report', data: r }),
                      }}
                    >
                      <Popup>
                        <div className="min-w-[230px] space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-white">{r.analysis_id}</span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-200">
                              {prio}
                            </span>
                          </div>
                          <div className="font-medium text-slate-200">
                            {r.pipeline?.geospatial_agent?.affected_zone_name}
                          </div>
                          <div className="text-slate-300">
                            Detected Objects: {r.detection_summary?.total_objects || 0} · Damage:{' '}
                            <strong className="text-white">
                              {r.pipeline?.damage_assessment_agent?.damage_level}
                            </strong>
                          </div>
                          <div className="font-mono text-[10px] text-slate-300">
                            {r.coordinates.latitude}, {r.coordinates.longitude} ({r.coordinates.source})
                          </div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  );
                })}
            </MapContainer>
          </div>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-4 border-t border-[#24324A] bg-[#0E1728] px-4 py-3 text-xs text-slate-200">
            <span className="font-semibold text-slate-300">Legend:</span>
            <LegendDot color="#EF4444" label="P1 Critical / Blocked Road" />
            <LegendDot color="#F59E0B" label="P2 High / Partially Flooded" />
            <LegendDot color="#22D3EE" label="P3 Moderate / Command Post" />
            <LegendDot color="#22C55E" label="P4 Low / Open Road / Shelter" />
          </div>
        </div>

        {/* Right: Location Details & Unlocated Notice */}
        <aside aria-label="Geospatial location inspector" className="space-y-5 xl:col-span-4">
          <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Navigation className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Location Inspector
            </h2>

            {focusedItem?.kind === 'report' ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-white">
                    {focusedItem.data.analysis_id}
                  </span>
                  {focusedItem.data.is_demo_data ? <DemoBadge /> : <LiveBadge />}
                </div>
                <div className="text-sm font-semibold text-cyan-300">
                  {focusedItem.data.pipeline?.geospatial_agent?.affected_zone_name}
                </div>
                <div className="flex flex-wrap gap-2">
                  <PriorityBadge
                    level={focusedItem.data.pipeline?.risk_prioritisation_agent?.priority_level}
                  />
                  <DamageBadge
                    level={focusedItem.data.pipeline?.damage_assessment_agent?.damage_level}
                  />
                  <CoordSourceBadge source={focusedItem.data.coordinates?.source} />
                </div>
                <div className="rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3 text-xs text-slate-200">
                  <div className="font-semibold text-white">Detected Objects</div>
                  <div className="mt-1">
                    {Object.entries(focusedItem.data.detection_summary?.class_counts || {})
                      .map(([k, v]) => `${v} ${k}`)
                      .join(', ') || 'None'}
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {focusedItem.data.pipeline?.geospatial_agent?.accessibility_summary}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSelectReport?.(focusedItem.data.analysis_id);
                    onNavigate?.('ai-intelligence');
                  }}
                  className="w-full rounded-lg border border-cyan-400/40 bg-cyan-400/10 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
                >
                  Open Full Agent Analysis
                </button>
              </div>
            ) : focusedItem?.kind === 'facility' ? (
              <div className="mt-4 space-y-2 text-xs">
                <DemoBadge />
                <div className="text-sm font-semibold text-white">{focusedItem.data.name}</div>
                <div className="capitalize text-cyan-300">
                  {focusedItem.data.facility_type.replace('_', ' ')}
                </div>
                <div className="text-slate-200">{focusedItem.data.status}</div>
                <div className="text-slate-300">{focusedItem.data.capacity_note}</div>
              </div>
            ) : focusedItem?.kind === 'road' ? (
              <div className="mt-4 space-y-2 text-xs">
                <DemoBadge />
                <div className="text-sm font-semibold text-white">{focusedItem.data.name}</div>
                <div className="uppercase text-amber-300">
                  {focusedItem.data.status.replace('_', ' ')}
                </div>
                <p className="text-slate-200">{focusedItem.data.note}</p>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-4 text-xs text-slate-300">
                Select any zone circle, facility marker, or road corridor on the map — or use the
                accessible lists below — to inspect geospatial intelligence details.
              </div>
            )}
          </div>

          {/* Georeferenced list quick selector */}
          <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              Plotted Sectors ({georeferencedReports.length})
            </h2>
            <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {georeferencedReports.map((r) => (
                <button
                  key={r.analysis_id}
                  type="button"
                  onClick={() => setFocusedItem({ kind: 'report', data: r })}
                  className="flex w-full items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 px-3 py-2 text-left text-xs hover:border-cyan-400/40"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white">
                      {r.pipeline?.geospatial_agent?.affected_zone_name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-300">
                      {r.coordinates.latitude}, {r.coordinates.longitude}
                    </div>
                  </div>
                  <PriorityBadge
                    level={r.pipeline?.risk_prioritisation_agent?.priority_level}
                  />
                </button>
              ))}
            </div>

            {unlocatedReports.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  {unlocatedReports.length} Unlocated Image(s) Excluded
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-100/90">
                  Uploaded images without EXIF GPS or user-supplied coordinates are not plotted with
                  invented coordinates.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Keyboard / Screen-Reader Accessible Geospatial Data Summary */}
      <section
        aria-label="Accessible geospatial summary of facilities and road corridors"
        className="rounded-xl border border-[#24324A] bg-[#151F30] p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Accessible Corridor &amp; Facility Directory
          </h2>
          <DemoBadge />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-lg border border-[#24324A]">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Emergency facilities in Sector 4 demo coverage</caption>
              <thead className="bg-[#0B1220] text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2">Facility</th>
                  <th scope="col" className="px-3 py-2">Type</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24324A] bg-[#0B1220]/40 text-slate-200">
                {facilities.map((fac) => (
                  <tr key={fac.id}>
                    <td className="px-3 py-2 font-medium text-white">
                      <button
                        type="button"
                        onClick={() => setFocusedItem({ kind: 'facility', data: fac })}
                        className="text-left hover:text-cyan-300"
                      >
                        {fac.name}
                      </button>
                    </td>
                    <td className="px-3 py-2 capitalize text-slate-300">
                      {fac.facility_type.replace('_', ' ')}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{fac.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#24324A]">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Road corridors and flood passability status</caption>
              <thead className="bg-[#0B1220] text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2">Road Corridor</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24324A] bg-[#0B1220]/40 text-slate-200">
                {roads.map((rd) => (
                  <tr key={rd.id}>
                    <td className="px-3 py-2 font-medium text-white">
                      <button
                        type="button"
                        onClick={() => setFocusedItem({ kind: 'road', data: rd })}
                        className="text-left hover:text-cyan-300"
                      >
                        {rd.name}
                      </button>
                    </td>
                    <td className="px-3 py-2 uppercase text-amber-200">
                      {rd.status.replace('_', ' ')}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{rd.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function LayerToggle({ active, onClick, label, dotColor }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? 'border-cyan-400/40 bg-cyan-400/10 text-white'
          : 'border-[#24324A] bg-[#0B1220] text-slate-300'
      }`}
    >
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dotColor }} />
      {label}
    </button>
  );
}

function LegendDot({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      <span>{label}</span>
    </span>
  );
}
