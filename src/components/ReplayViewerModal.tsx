import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  Film,
  Ghost,
  Globe,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Users,
} from 'lucide-react';
import type { CloudGhostSummary } from '../game/onlineTypes';
import {
  buildReplayTimelineMarkers,
  decodeShareableReplay,
  encodeShareableReplay,
  sampleReplayAtTime,
} from '../game/replay';
import type { GhostReplayData, SaveData } from '../game/types';
import { onlineClient } from '../services/onlineClient';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface ReplayViewerModalProps {
  save: SaveData;
  isOnline: boolean;
  isAuthenticated: boolean;
  initialLevel?: number;
  onRaceGhost: (replay: GhostReplayData, label: string) => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2] as const;

export const ReplayViewerModal: React.FC<ReplayViewerModalProps> = ({
  save,
  isOnline,
  isAuthenticated,
  initialLevel,
  onRaceGhost,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const localReplays = useMemo(() => {
    return Object.values(save.ghostReplays ?? {})
      .filter((r) => r && Array.isArray(r.samples) && r.samples.length >= 2)
      .sort((a, b) => a.levelNumber - b.levelNumber);
  }, [save.ghostReplays]);

  const [selectedLevel, setSelectedLevel] = useState<number>(() => {
    if (initialLevel && save.ghostReplays?.[initialLevel]) return initialLevel;
    return localReplays[0]?.levelNumber ?? initialLevel ?? 1;
  });
  const [activeReplay, setActiveReplay] = useState<GhostReplayData | null>(() => {
    if (initialLevel && save.ghostReplays?.[initialLevel]) return save.ghostReplays[initialLevel];
    return localReplays[0] ?? null;
  });
  const [activeLabel, setActiveLabel] = useState<string>(() => {
    const start =
      (initialLevel && save.ghostReplays?.[initialLevel]) || localReplays[0] || null;
    return start ? `Personal Best · Lv.${start.levelNumber}` : '';
  });

  // Playback state
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [currentTime, setCurrentTime] = useState(0);

  // Share/import state
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Cloud ghosts state
  const [cloudGhosts, setCloudGhosts] = useState<CloudGhostSummary[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const duration = useMemo(() => {
    if (!activeReplay) return 0;
    const lastT = activeReplay.samples[activeReplay.samples.length - 1]?.t ?? 0;
    return Math.max(0.1, activeReplay.bestTime || lastT || 0.1);
  }, [activeReplay]);

  const markers = useMemo(
    () => (activeReplay ? buildReplayTimelineMarkers(activeReplay) : []),
    [activeReplay],
  );

  const loadCloudGhosts = useCallback(
    async (levelNum: number) => {
      if (!isOnline) {
        setCloudGhosts([]);
        return;
      }
      setCloudLoading(true);
      try {
        const list = await onlineClient.fetchGhostsForLevel(levelNum);
        setCloudGhosts(list);
      } catch {
        setCloudGhosts([]);
      } finally {
        setCloudLoading(false);
      }
    },
    [isOnline],
  );

  useEffect(() => {
    void loadCloudGhosts(selectedLevel);
  }, [selectedLevel, loadCloudGhosts]);

  // Smooth animation loop for playback
  useEffect(() => {
    if (!playing || !activeReplay) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt * speed;
        if (next >= duration) {
          setPlaying(false);
          return duration;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, activeReplay, speed, duration]);

  // Draw deterministic replay path & interpolated runner on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark blueprint grid
    ctx.fillStyle = '#090A14';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (!activeReplay || activeReplay.samples.length < 2) {
      ctx.fillStyle = '#64748B';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        hi ? 'कोई रिप्ले उपलब्ध नहीं' : 'Select or import a replay to preview',
        w / 2,
        h / 2,
      );
      return;
    }

    const samples = activeReplay.samples;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of samples) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) maxY = s.y;
    }
    const pad = 28;
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(90, maxY - minY);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const offsetX = (w - spanX * scale) / 2 - minX * scale;
    const offsetY = (h - spanY * scale) / 2 - minY * scale;

    const tx = (x: number) => x * scale + offsetX;
    const ty = (y: number) => y * scale + offsetY;

    // Full faded trajectory
    ctx.beginPath();
    samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(tx(s.x), ty(s.y));
      else ctx.lineTo(tx(s.x), ty(s.y));
    });
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Active progress trail
    const pose = sampleReplayAtTime(activeReplay, currentTime);
    if (pose) {
      ctx.beginPath();
      let started = false;
      for (const s of samples) {
        if (s.t <= currentTime) {
          if (!started) {
            ctx.moveTo(tx(s.x), ty(s.y));
            started = true;
          } else {
            ctx.lineTo(tx(s.x), ty(s.y));
          }
        }
      }
      if (!started) ctx.moveTo(tx(pose.x), ty(pose.y));
      else ctx.lineTo(tx(pose.x), ty(pose.y));
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Start & Finish nodes
    const first = samples[0];
    const last = samples[samples.length - 1];
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(tx(first.x), ty(first.y), 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(tx(last.x), ty(last.y), 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Split checkpoint ticks
    if (duration >= 8) {
      for (const frac of [0.25, 0.5, 0.75]) {
        const sp = sampleReplayAtTime(activeReplay, duration * frac);
        if (!sp) continue;
        ctx.fillStyle = '#A78BFA';
        ctx.beginPath();
        ctx.arc(tx(sp.x), ty(sp.y), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Interpolated runner orb + facing triangle
    if (pose) {
      const px = tx(pose.x);
      const py = ty(pose.y);
      const glow = ctx.createRadialGradient(px, py, 2, px, py, 18);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.9)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#7C3AED';
      ctx.beginPath();
      ctx.moveTo(px + pose.facing * 12, py);
      ctx.lineTo(px + pose.facing * 5, py - 4.5);
      ctx.lineTo(px + pose.facing * 5, py + 4.5);
      ctx.closePath();
      ctx.fill();
    }
  }, [activeReplay, currentTime, duration, hi]);

  const selectLocalReplay = (replay: GhostReplayData) => {
    setSelectedLevel(replay.levelNumber);
    setActiveReplay(replay);
    setActiveLabel(`Personal Best · Lv.${replay.levelNumber}`);
    setCurrentTime(0);
    setPlaying(true);
    setNotice(null);
  };

  const handleLoadCloudGhost = async (summary: CloudGhostSummary) => {
    setNotice(null);
    try {
      const full = await onlineClient.fetchGhostById(summary.id);
      setActiveReplay({
        levelNumber: full.levelNumber,
        bestTime: full.clearTimeSec,
        samples: full.samples,
      });
      setActiveLabel(`${full.username} · Lv.${full.levelNumber}`);
      setCurrentTime(0);
      setPlaying(true);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to load cloud ghost.',
      });
    }
  };

  const handleCopyShareCode = async () => {
    if (!activeReplay) return;
    try {
      const code = encodeShareableReplay(activeReplay, {
        label: activeLabel.slice(0, 20),
        skinId: save.selectedSkin,
      });
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setNotice({
        kind: 'ok',
        text: hi ? 'रिप्ले कोड कॉपी हो गया।' : 'Shareable replay code copied!',
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice({
        kind: 'err',
        text: hi ? 'क्लिपबोर्ड अनुमति नहीं मिली।' : 'Clipboard unavailable on this device.',
      });
    }
  };

  const handleImportCode = () => {
    const res = decodeShareableReplay(importText);
    if (!res.ok) {
      setNotice({ kind: 'err', text: res.error });
      return;
    }
    setSelectedLevel(res.replay.levelNumber);
    setActiveReplay(res.replay);
    setActiveLabel(res.label || `Shared · Lv.${res.replay.levelNumber}`);
    setCurrentTime(0);
    setPlaying(true);
    setImportText('');
    setNotice({
      kind: 'ok',
      text: hi ? 'रिप्ले लोड हो गया — अब देखें या रेस करें।' : 'Replay imported! Watch or race it.',
    });
  };

  const handleUploadGhost = async () => {
    if (!activeReplay || !isAuthenticated || !isOnline) return;
    setUploading(true);
    setNotice(null);
    try {
      const res = await onlineClient.submitCloudGhost({
        levelNumber: activeReplay.levelNumber,
        clearTimeSec: activeReplay.bestTime,
        samples: activeReplay.samples,
      });
      setNotice({
        kind: 'ok',
        text: res.keptPreviousBest
          ? hi
            ? 'आपका पिछला क्लाउड घोस्ट तेज़ है।'
            : 'Your existing cloud ghost is faster.'
          : hi
            ? 'घोस्ट क्लाउड पर अपलोड हो गया!'
            : 'Ghost uploaded to Cloud Challenge!',
      });
      void loadCloudGhosts(activeReplay.levelNumber);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <ModalShell
      title={hi ? 'रिप्ले और घोस्ट हब' : 'Replay & Ghost Hub'}
      ariaLabel={hi ? 'रिप्ले और घोस्ट हब' : 'Replay & Ghost Hub'}
      testId="replay-viewer-modal"
      maxWidthClass="max-w-[920px]"
      closeLabel={hi ? 'बंद करें' : 'Close replays'}
      headerRight={
        <span className={`${UI.chip} text-[#38BDF8]`}>
          <Ghost className="w-3.5 h-3.5" />
          <span>{localReplays.length}</span>
        </span>
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        {/* Left: Playback Stage + Controls */}
        <div className="md:col-span-7 flex flex-col gap-2">
          <div className={`${UI.card} p-2 flex flex-col gap-2`}>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Film className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                <span className="font-semibold text-[#F8FAFC] truncate">
                  {activeLabel || (hi ? 'कोई रिप्ले चयनित नहीं' : 'No Replay Selected')}
                </span>
              </div>
              {activeReplay && (
                <span className="font-mono font-semibold text-[#38BDF8] tabular-nums shrink-0">
                  {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
                </span>
              )}
            </div>

            <div className="rounded-[8px] overflow-hidden border border-white/[0.08] bg-[#090A14]">
              <canvas
                ref={canvasRef}
                width={520}
                height={230}
                className="w-full h-[180px] sm:h-[220px] block"
              />
            </div>

            {/* Scrub Bar */}
            <input
              type="range"
              aria-label="Replay timeline"
              min={0}
              max={duration || 1}
              step={0.05}
              disabled={!activeReplay}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => {
                setPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="w-full st-slider st-slider-blue cursor-pointer disabled:opacity-40"
            />

            {/* Timeline Markers */}
            {markers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {markers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setCurrentTime(m.timeSec);
                    }}
                    className="h-6 px-2 rounded-full bg-[#0E0F1A] border border-white/[0.08] hover:border-[#38BDF8]/50 text-[11px] font-semibold text-[#CBD5E1] cursor-pointer tabular-nums"
                  >
                    {hi ? m.labelHi : m.label} · {m.timeSec.toFixed(1)}s
                  </button>
                ))}
              </div>
            )}

            {/* Transport & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!activeReplay}
                  onClick={() => {
                    if (currentTime >= duration) setCurrentTime(0);
                    setPlaying((p) => !p);
                  }}
                  className={`${UI.btnPrimaryXs} h-8 px-2.5 disabled:opacity-40`}
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{playing ? (hi ? 'रोकें' : 'Pause') : hi ? 'चलाएं' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  disabled={!activeReplay}
                  aria-label="Restart replay"
                  onClick={() => {
                    setCurrentTime(0);
                    setPlaying(true);
                  }}
                  className={`${UI.btnSecondarySm} h-8 px-2 disabled:opacity-40`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center bg-[#0E0F1A] rounded-[8px] border border-white/[0.08] p-0.5">
                  {SPEED_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`h-7 px-2 rounded-[6px] text-[11px] font-semibold cursor-pointer tabular-nums ${
                        speed === sp
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!activeReplay}
                  onClick={() => void handleCopyShareCode()}
                  className={`${UI.btnSecondarySm} h-8 px-2 disabled:opacity-40`}
                  title={hi ? 'कोड कॉपी करें' : 'Copy share code'}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{hi ? 'शेयर' : 'Share'}</span>
                </button>
                {isAuthenticated && isOnline && activeReplay && (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleUploadGhost()}
                    className={`${UI.btnAccentBlueXs} h-8 px-2 disabled:opacity-40`}
                    title={hi ? 'क्लाउड पर अपलोड करें' : 'Upload to cloud'}
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{uploading ? '…' : hi ? 'अपलोड' : 'Upload'}</span>
                  </button>
                )}
              </div>
            </div>

            {activeReplay && (
              <button
                type="button"
                data-testid="race-ghost-btn"
                onClick={() => onRaceGhost(activeReplay, activeLabel)}
                className={`${UI.btnPrimary} w-full h-9 text-[13px]`}
              >
                <Swords className="w-4 h-4" />
                <span>
                  {hi
                    ? `लेवल ${activeReplay.levelNumber} में इस घोस्ट से रेस करें`
                    : `RACE THIS GHOST · LV.${activeReplay.levelNumber}`}
                </span>
              </button>
            )}
          </div>

          {notice && (
            <div
              className={`px-2.5 py-1.5 rounded-[8px] border text-[12px] ${
                notice.kind === 'ok'
                  ? 'bg-[#0F2420] border-[#10B981]/40 text-[#A7F3D0]'
                  : 'bg-[#2D141C] border-[#F43F5E]/40 text-[#FECDD3]'
              }`}
            >
              {notice.text}
            </div>
          )}
        </div>

        {/* Right: Local Library + Online Ghosts + Import Code */}
        <div className="md:col-span-5 flex flex-col gap-2">
          {/* Import Share Code */}
          <div className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F8FAFC]">
              <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{hi ? 'शेयर कोड इम्पोर्ट करें' : 'Import Replay Code'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="STRP1:..."
                className="flex-1 h-8 px-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.1] text-[12px] text-[#F8FAFC] placeholder:text-[#475569] outline-none focus:border-[#38BDF8]/60"
              />
              <button
                type="button"
                disabled={!importText.trim()}
                onClick={handleImportCode}
                className={`${UI.btnAccentBlueXs} h-8 px-2.5 disabled:opacity-40`}
              >
                {hi ? 'लोड' : 'Load'}
              </button>
            </div>
          </div>

          {/* Local Personal Best Replays */}
          <div className={`${UI.card} p-2 flex flex-col gap-1.5 max-h-[155px] overflow-y-auto`}>
            <div className="text-[12px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Ghost className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{hi ? 'लोकल रिकॉर्डिंग' : 'Your Saved Replays'}</span>
            </div>
            {localReplays.length === 0 ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi
                  ? 'पहला रिप्ले सेव करने के लिए कोई लेवल पूरा करें।'
                  : 'Complete a level to record your first ghost replay.'}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {localReplays.map((rep) => {
                  const isSel =
                    activeReplay?.levelNumber === rep.levelNumber &&
                    activeLabel.startsWith('Personal Best');
                  return (
                    <button
                      key={rep.levelNumber}
                      type="button"
                      onClick={() => selectLocalReplay(rep)}
                      className={`px-2 py-1.5 rounded-[7px] border flex items-center justify-between text-[12px] cursor-pointer ${
                        isSel
                          ? 'bg-[#1D1C31] border-[#7C3AED] text-[#F8FAFC]'
                          : 'bg-[#0E0F1A] border-white/[0.06] text-[#CBD5E1] hover:border-white/[0.15]'
                      }`}
                    >
                      <span className="font-semibold">
                        {hi ? `लेवल ${rep.levelNumber}` : `Level ${rep.levelNumber}`}
                      </span>
                      <span className="tabular-nums text-[#38BDF8] font-semibold">
                        {rep.bestTime.toFixed(2)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Online Top & Friend Ghosts */}
          <div className={`${UI.card} p-2 flex flex-col gap-1.5 max-h-[165px] overflow-y-auto`}>
            <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#F8FAFC]">
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#38BDF8]" />
                {hi ? `ऑनलाइन घोस्ट · Lv.${selectedLevel}` : `Online Ghosts · Lv.${selectedLevel}`}
              </span>
            </div>
            {!isOnline ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi ? 'क्लाउड घोस्ट देखने के लिए ऑनलाइन आएं।' : 'Connect online to browse community ghosts.'}
              </p>
            ) : cloudLoading ? (
              <p className="text-[12px] text-[#94A3B8]">{hi ? 'लोड हो रहा है…' : 'Loading ghosts…'}</p>
            ) : cloudGhosts.length === 0 ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi ? 'इस लेवल के लिए अभी कोई क्लाउड घोस्ट नहीं।' : 'No cloud ghosts uploaded for this level yet.'}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {cloudGhosts.map((g, idx) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => void handleLoadCloudGhost(g)}
                    className="px-2 py-1.5 rounded-[7px] bg-[#0E0F1A] border border-white/[0.06] hover:border-[#38BDF8]/40 flex items-center justify-between gap-2 text-[12px] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0 text-[#F8FAFC]">
                      <span className="text-[#A78BFA] font-bold tabular-nums">#{idx + 1}</span>
                      <span className="truncate font-semibold">{g.username}</span>
                      {g.isFriend && (
                        <Users className="w-3 h-3 text-[#10B981] shrink-0" aria-label="Friend" />
                      )}
                    </span>
                    <span className="tabular-nums text-[#38BDF8] font-semibold shrink-0">
                      {g.clearTimeSec.toFixed(2)}s
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
