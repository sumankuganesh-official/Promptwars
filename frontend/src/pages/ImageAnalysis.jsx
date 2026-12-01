import React, { useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  ScanSearch,
  Download,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Layers,
  Eye,
  Sparkles,
  Loader2,
  Info,
  X,
} from 'lucide-react';
import { api, downloadFileFromUrl, resolveAssetUrl } from '../services/api';
import {
  CoordSourceBadge,
  DamageBadge,
  ModeBadge,
  PriorityBadge,
} from '../components/Badges';

const MAX_FILE_BYTES = 15 * 1024 * 1024;

export function ImageAnalysis({
  settings,
  onAnalysisComplete,
  onNavigate,
  latestReport,
}) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const [coordMode, setCoordMode] = useState('auto'); // auto | manual | demo
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [confThreshold, setConfThreshold] = useState(settings.confidenceThreshold ?? 0.25);

  const [processingStep, setProcessingStep] = useState(null);
  const [error, setError] = useState(null);
  const [activeResult, setActiveResult] = useState(
    latestReport && !latestReport.is_demo_data ? latestReport : null
  );
  const [viewMode, setViewMode] = useState('annotated'); // annotated | overlay | original

  useEffect(() => {
    setConfThreshold(settings.confidenceThreshold ?? 0.25);
  }, [settings.confidenceThreshold]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleClearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChosen = (file) => {
    setError(null);
    if (!file) return;

    const valid =
      ['image/jpeg', 'image/png', 'image/jpg'].includes(file.type) ||
      /\.(jpe?g|png)$/i.test(file.name);
    if (!valid) {
      setError('Unsupported file type. Please select a JPG, JPEG, or PNG image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size === 0) {
      setError('Selected file is empty (0 bytes).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('File exceeds the 15 MB upload limit. Please compress or resize the image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileChosen(file);
  };

  const runUploadAnalysis = async () => {
    if (!selectedFile) {
      setError('Please select or drop an image first.');
      return;
    }
    setError(null);

    let latVal = null;
    let lonVal = null;
    let srcVal = null;
    let labelVal = locationLabel.trim();

    if (coordMode === 'manual') {
      if (!latitude.trim() || !longitude.trim()) {
        setError('Enter both latitude and longitude, or switch coordinate mode to EXIF / Unlocated.');
        return;
      }
      latVal = parseFloat(latitude);
      lonVal = parseFloat(longitude);
      if (
        Number.isNaN(latVal) ||
        Number.isNaN(lonVal) ||
        latVal < -90 ||
        latVal > 90 ||
        lonVal < -180 ||
        lonVal > 180
      ) {
        setError('Latitude must be between -90 and 90, and longitude between -180 and 180.');
        return;
      }
      srcVal = 'user_provided';
    } else if (coordMode === 'demo') {
      latVal = 12.9785;
      lonVal = 80.2248;
      srcVal = 'demo_simulated';
      if (!labelVal) labelVal = 'Simulated Sector 4 Test Coordinate (DEMO)';
    }

    try {
      setProcessingStep('Uploading image, validating bytes & running 5-agent analysis...');
      const report = await api.analyzeImage({
        file: selectedFile,
        latitude: latVal,
        longitude: lonVal,
        locationLabel: labelVal,
        coordSource: srcVal,
        contextNotes: contextNotes.trim() || null,
        confidenceThreshold: confThreshold,
        aiMode: settings.aiMode,
      });

      setActiveResult(report);
      setViewMode('annotated');
      onAnalysisComplete(report);
    } catch (err) {
      setError(err.message || 'Image analysis failed.');
    } finally {
      setProcessingStep(null);
    }
  };

  const runSampleAnalysis = async () => {
    setError(null);
    try {
      setProcessingStep('Running live detection & 5-agent pipeline on synthetic UAV sample...');
      const report = await api.analyzeSampleImage({
        attachDemoCoords: coordMode !== 'auto',
        confidenceThreshold: confThreshold,
        aiMode: settings.aiMode,
      });
      setActiveResult(report);
      setViewMode('annotated');
      onAnalysisComplete(report);
    } catch (err) {
      setError(err.message || 'Sample analysis failed.');
    } finally {
      setProcessingStep(null);
    }
  };

  const handleDownloadAnnotated = async () => {
    if (!annotatedUrl || !activeResult) return;
    setError(null);
    try {
      await downloadFileFromUrl(annotatedUrl, `annotated_${activeResult.image_filename}`);
    } catch (err) {
      setError(err.message || 'Annotated image download failed.');
    }
  };

  const annotatedUrl = resolveAssetUrl(activeResult?.annotated_image_url);
  const originalUrl = resolveAssetUrl(activeResult?.original_image_url) || previewUrl;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-white">Image Analysis &amp; Object Detection</h1>
          <p className="mt-1 text-sm text-slate-400">
            Upload aerial, drone, or ground disaster imagery (JPG, JPEG, PNG) to run object detection
            and the 5-agent assessment pipeline.
          </p>
        </div>
        <button
          type="button"
          onClick={runSampleAnalysis}
          disabled={Boolean(processingStep)}
          className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-400/20 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          Test with Sample UAV Image
        </button>
      </div>

      {/* Upload & Options Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Upload + Controls */}
        <div className="space-y-5 xl:col-span-5">
          <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload disaster image"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
                isDragging
                  ? 'border-cyan-400 bg-cyan-400/10'
                  : 'border-[#334666] bg-[#0B1220]/60 hover:border-cyan-400/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => handleFileChosen(e.target.files?.[0])}
              />
              <UploadCloud className="mx-auto h-10 w-10 text-cyan-400" />
              <div className="mt-3 text-sm font-semibold text-white">
                {selectedFile ? selectedFile.name : 'Drag & drop image or click to browse'}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Supports JPG, JPEG, PNG up to 15 MB · EXIF GPS auto-extracted when present
              </div>
            </div>

            {previewUrl && (
              <div className="mt-4 overflow-hidden rounded-lg border border-[#24324A] bg-[#0B1220]">
                <div className="flex items-center justify-between border-b border-[#24324A] px-3 py-2 text-xs text-slate-400">
                  <span>Upload Preview</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono">
                      {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearFile}
                      className="inline-flex items-center gap-1 rounded border border-[#24324A] px-1.5 py-0.5 text-[11px] text-slate-300 hover:border-red-400/50 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                </div>
                <img
                  src={previewUrl}
                  alt="Selected upload preview"
                  className="max-h-52 w-full object-contain"
                />
              </div>
            )}

            {/* Coordinates configuration */}
            <div className="mt-5 space-y-3 border-t border-[#24324A] pt-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Geolocation Source
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { id: 'auto', label: 'EXIF / Unlocated' },
                  { id: 'manual', label: 'Manual Lat/Lon' },
                  { id: 'demo', label: 'Demo Sector Coords' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCoordMode(opt.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      coordMode === opt.id
                        ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-300'
                        : 'border-[#24324A] bg-[#0B1220] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {coordMode === 'manual' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[11px] text-slate-400">Latitude</label>
                    <input
                      type="text"
                      placeholder="12.9792"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400">Longitude</label>
                    <input
                      type="text"
                      placeholder="80.2214"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[11px] text-slate-400">Location Label (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. East Embankment Bridge"
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {coordMode === 'auto' && (
                <p className="text-[11px] text-slate-400">
                  Reads EXIF GPS if embedded in image. Otherwise marked unlocated (no arbitrary coordinates assigned).
                </p>
              )}

              {coordMode === 'demo' && (
                <p className="text-[11px] text-amber-300/90">
                  Attaches clearly labeled simulated coordinates (12.9785, 80.2248) so you can test map &amp; routing agents.
                </p>
              )}
            </div>

            {/* Threshold & notes */}
            <div className="mt-4 space-y-3 border-t border-[#24324A] pt-4">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Confidence Threshold</span>
                  <span className="font-mono text-cyan-300">{(confThreshold * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.8"
                  step="0.05"
                  value={confThreshold}
                  onChange={(e) => setConfThreshold(parseFloat(e.target.value))}
                  className="mt-1.5 w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300">Operator Context Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={contextNotes}
                  onChange={(e) => setContextNotes(e.target.value)}
                  placeholder="e.g. UAV frame along canal road; standing water observed near junction..."
                  className="mt-1 w-full rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {processingStep && (
              <div className="mt-4 flex items-center gap-2.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 p-3 text-xs text-cyan-200">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                <span>{processingStep}</span>
              </div>
            )}

            <button
              type="button"
              onClick={runUploadAnalysis}
              disabled={!selectedFile || Boolean(processingStep)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-[#0B1220] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ScanSearch className="h-4 w-4" />
              Run Detection &amp; AI Pipeline
            </button>
          </div>
        </div>

        {/* Right: Annotated Output & Detections */}
        <div className="space-y-5 xl:col-span-7">
          {activeResult ? (
            <>
              {/* Visual Output Card */}
              <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24324A] pb-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span className="font-mono text-sm font-bold text-white">
                      {activeResult.analysis_id}
                    </span>
                    <CoordSourceBadge source={activeResult.coordinates?.source || 'none'} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-[#24324A] bg-[#0B1220] p-0.5 text-xs">
                      {[
                        { id: 'annotated', label: 'Annotated', icon: Layers },
                        { id: 'overlay', label: 'Interactive Boxes', icon: Eye },
                        { id: 'original', label: 'Original', icon: Eye },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setViewMode(tab.id)}
                          className={`rounded-md px-2.5 py-1 font-medium transition ${
                            viewMode === tab.id
                              ? 'bg-cyan-400/15 text-cyan-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {annotatedUrl && (
                      <button
                        type="button"
                        onClick={handleDownloadAnnotated}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324A] bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40 hover:text-cyan-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Annotated
                      </button>
                    )}
                  </div>
                </div>

                {/* Image Display */}
                <div className="relative mt-4 overflow-hidden rounded-lg border border-[#24324A] bg-[#0B1220]">
                  {viewMode === 'annotated' && annotatedUrl ? (
                    <img
                      src={annotatedUrl}
                      alt="Annotated detection output"
                      className="max-h-[420px] w-full object-contain"
                    />
                  ) : viewMode === 'overlay' && originalUrl ? (
                    <InteractiveBoxViewer
                      imageUrl={originalUrl}
                      detections={activeResult.detections}
                      metrics={activeResult.visual_metrics}
                    />
                  ) : (
                    <img
                      src={originalUrl}
                      alt="Original uploaded frame"
                      className="max-h-[420px] w-full object-contain"
                    />
                  )}
                </div>

                {/* Important Honesty Banner: Detections vs Estimated Assessment */}
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-cyan-400/25 bg-cyan-400/5 p-3 text-xs text-slate-300">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                  <div>
                    <span className="font-semibold text-cyan-300">
                      Actual Model Detections ({activeResult.detection_summary?.model_name}) vs. Estimated Assessment:{' '}
                    </span>
                    {activeResult.detection_summary?.note}
                  </div>
                </div>
              </div>

              {/* Detection Summary + Agent Highlights */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Actual Detections List */}
                <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">
                      Detected Objects ({activeResult.detection_summary?.total_objects || 0})
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      {activeResult.detection_summary?.detector_backend} ·{' '}
                      {activeResult.detection_summary?.inference_ms} ms
                    </span>
                  </div>

                  {activeResult.detections?.length > 0 ? (
                    <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                      {activeResult.detections.map((det) => (
                        <div
                          key={det.id}
                          className="flex items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold capitalize text-white">
                              {det.class_name.replace('_', ' ')}
                            </span>
                            <div className="font-mono text-[10px] text-slate-400">
                              [{Math.round(det.bbox.x1)}, {Math.round(det.bbox.y1)},{' '}
                              {Math.round(det.bbox.x2)}, {Math.round(det.bbox.y2)}]
                            </div>
                          </div>
                          <span className="rounded bg-cyan-400/10 px-2 py-0.5 font-mono font-semibold text-cyan-300">
                            {(det.confidence * 100).toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-[#24324A] bg-[#0B1220]/60 p-4 text-xs text-slate-400">
                      No objects exceeded the {(confThreshold * 100).toFixed(0)}% confidence threshold.
                    </div>
                  )}
                </div>

                {/* Estimated Damage & Priority Summary */}
                <div className="rounded-xl border border-[#24324A] bg-[#151F30] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Agent Assessment Summary</h3>
                    <ModeBadge mode={activeResult.pipeline?.overall_mode} />
                  </div>

                  <div className="mt-3 space-y-3">
                    <div className="flex items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3">
                      <span className="text-xs text-slate-400">Estimated Damage</span>
                      <DamageBadge
                        level={activeResult.pipeline?.damage_assessment_agent?.damage_level}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-[#24324A] bg-[#0B1220]/70 p-3">
                      <span className="text-xs text-slate-400">Risk Priority</span>
                      <PriorityBadge
                        level={activeResult.pipeline?.risk_prioritisation_agent?.priority_level}
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {activeResult.pipeline?.damage_assessment_agent?.reasoning}
                    </p>

                    {activeResult.coordinates ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-300">
                        <MapPin className="h-3.5 w-3.5" />
                        <span className="font-mono">
                          {activeResult.coordinates.latitude}, {activeResult.coordinates.longitude}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">
                        Unlocated frame — add coordinates to plot on Disaster Map.
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate('ai-intelligence')}
                        className="flex-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/20"
                      >
                        Inspect 5 Agents
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('reports')}
                        className="flex-1 rounded-lg border border-[#24324A] bg-[#0B1220] py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                      >
                        Export Report
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-[#24324A] bg-[#151F30]/60 p-8 text-center">
              <ScanSearch className="h-12 w-12 text-slate-500" />
              <h3 className="mt-4 text-base font-semibold text-white">No Live Analysis Run Yet</h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Upload a JPG, JPEG, or PNG image on the left — or click{' '}
                <strong className="text-cyan-300">Test with Sample UAV Image</strong> — to execute real
                object detection, bounding-box annotation, and the 5-agent disaster reasoning pipeline.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InteractiveBoxViewer({ imageUrl, detections, metrics }) {
  const width = metrics?.width || 960;
  const height = metrics?.height || 540;

  return (
    <div className="relative mx-auto w-full max-w-full">
      <img
        src={imageUrl}
        alt="Interactive detection overlay"
        className="block max-h-[420px] w-full object-contain"
      />
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {detections?.map((det) => {
          const x = det.bbox.x1;
          const y = det.bbox.y1;
          const w = Math.max(4, det.bbox.x2 - det.bbox.x1);
          const h = Math.max(4, det.bbox.y2 - det.bbox.y1);
          const color =
            det.category === 'person'
              ? '#22D3EE'
              : det.category === 'vehicle'
              ? '#F59E0B'
              : det.category === 'watercraft'
              ? '#22C55E'
              : '#3B82F6';
          return (
            <g key={det.id}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="none"
                stroke={color}
                strokeWidth="3"
              />
              <rect
                x={x}
                y={Math.max(0, y - 22)}
                width={Math.max(95, det.class_name.length * 10 + 48)}
                height="22"
                fill={color}
              />
              <text
                x={x + 6}
                y={Math.max(15, y - 6)}
                fill="#0B1220"
                fontSize="13"
                fontWeight="700"
                fontFamily="monospace"
              >
                {det.class_name} {(det.confidence * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
