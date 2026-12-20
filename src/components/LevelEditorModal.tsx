import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  FolderOpen,
  Play,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  UploadCloud,
} from 'lucide-react';
import { WORLDS } from '../game/constants';
import {
  compileCustomLevelToLevelDef,
  createBlankCustomLevel,
  createUndoRedo,
  EDITOR_GRID,
  loadLocalCustomLevels,
  pushUndoState,
  redoState,
  saveLocalCustomLevels,
  undoState,
  validateCustomLevel,
} from '../game/customLevels';
import type {
  CustomLevelDraft,
  CustomLevelEditorData,
  LevelDifficulty,
  PlayerAccountProfile,
} from '../game/onlineTypes';
import type { EnemyKind, Language, LevelDef, WeatherKind, WorldId } from '../game/types';
import { publishCommunityLevelToFirestore } from '../services/cloudService';
import { onlineClient } from '../services/onlineClient';
import { ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

type EditorTool =
  | 'platform'
  | 'moving'
  | 'crumble'
  | 'spikes'
  | 'sawblade'
  | 'enemy'
  | 'jumppad'
  | 'coin'
  | 'gem'
  | 'key'
  | 'breakable'
  | 'spawn'
  | 'exit'
  | 'erase';

interface LevelEditorModalProps {
  language: Language;
  isOnline: boolean;
  account: PlayerAccountProfile | null;
  initialDraft?: CustomLevelDraft | null;
  onPlaytestLevel: (draft: CustomLevelDraft, compiled: LevelDef) => void;
  onPublished?: () => void;
  onClose: () => void;
}

const TOOLS: Array<{ id: EditorTool; label: string; color: string }> = [
  { id: 'platform', label: 'Block', color: '#475569' },
  { id: 'moving', label: 'Moving', color: '#38BDF8' },
  { id: 'crumble', label: 'Crumble', color: '#A78BFA' },
  { id: 'spikes', label: 'Spikes', color: '#FB7185' },
  { id: 'sawblade', label: 'Saw', color: '#F97316' },
  { id: 'enemy', label: 'Enemy', color: '#EF4444' },
  { id: 'jumppad', label: 'Pad', color: '#38BDF8' },
  { id: 'coin', label: 'Coin', color: '#A78BFA' },
  { id: 'gem', label: 'Gem', color: '#60A5FA' },
  { id: 'key', label: 'Key', color: '#C4B5FD' },
  { id: 'breakable', label: 'Crate', color: '#94A3B8' },
  { id: 'spawn', label: 'Spawn', color: '#34D399' },
  { id: 'exit', label: 'Exit', color: '#7C3AED' },
  { id: 'erase', label: 'Erase', color: '#94A3B8' },
];

const ENEMY_CHOICES: EnemyKind[] = ['hunter', 'archer', 'demon', 'guardian', 'assassin', 'prowler'];

export const LevelEditorModal: React.FC<LevelEditorModalProps> = ({
  language,
  isOnline,
  account,
  initialDraft,
  onPlaytestLevel,
  onPublished,
  onClose,
}) => {
  const hi = language === 'hi';
  const [savedLevels, setSavedLevels] = useState<CustomLevelDraft[]>(() => loadLocalCustomLevels());
  const [draftMeta, setDraftMeta] = useState<Omit<CustomLevelDraft, 'editorData'>>(() => {
    const base = initialDraft ?? createBlankCustomLevel();
    return {
      id: base.id,
      title: base.title,
      description: base.description,
      difficulty: base.difficulty,
      playTested: base.playTested,
      updatedAt: base.updatedAt,
    };
  });
  const [history, setHistory] = useState(() =>
    createUndoRedo<CustomLevelEditorData>((initialDraft ?? createBlankCustomLevel()).editorData, 50),
  );
  const [tool, setTool] = useState<EditorTool>('platform');
  const [enemyKind, setEnemyKind] = useState<EnemyKind>('hunter');
  const [scrollX, setScrollX] = useState(0);
  const [showSavedList, setShowSavedList] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const data = history.present;
  const validation = useMemo(() => validateCustomLevel(draftMeta.title, data), [draftMeta.title, data]);

  const commitData = (next: CustomLevelEditorData) => {
    setHistory((h) => pushUndoState(h, next));
    setDraftMeta((m) => ({ ...m, playTested: false, updatedAt: new Date().toISOString() }));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const scale = h / data.height;
    const world = WORLDS.find((x) => x.id === data.worldId) ?? WORLDS[0];

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = world.skyTop;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-scrollX, 0);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= data.width; x += EDITOR_GRID) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, data.height);
      ctx.stroke();
    }
    for (let y = 0; y <= data.height; y += EDITOR_GRID) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(data.width, y);
      ctx.stroke();
    }

    for (const p of data.platforms) {
      ctx.fillStyle =
        p.kind === 'moving' ? '#0284C7' : p.kind === 'crumble' ? '#7C3AED' : world.tileFill;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle =
        p.kind === 'moving' ? '#38BDF8' : p.kind === 'crumble' ? '#C4B5FD' : world.tileTop;
      ctx.fillRect(p.x, p.y, p.w, 6);
      ctx.strokeStyle = '#091117';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      if (p.kind === 'moving' && p.moveDx) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(p.x + p.w / 2, p.y + p.h / 2);
        ctx.lineTo(p.x + p.w / 2 + p.moveDx, p.y + p.h / 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    for (const jp of data.jumpPads) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(jp.x, jp.y, 48, 14);
    }
    for (const b of data.breakables) {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(b.x, b.y, 36, 40);
      ctx.strokeStyle = '#FCD34D';
      ctx.strokeRect(b.x, b.y, 36, 40);
    }
    for (const t of data.traps) {
      if (t.kind === 'sawblade') {
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(t.x + t.w / 2, t.y + t.h / 2, 18, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        for (let sx = t.x; sx < t.x + t.w; sx += 16) {
          ctx.moveTo(sx, t.y + t.h);
          ctx.lineTo(sx + 8, t.y);
          ctx.lineTo(sx + 16, t.y + t.h);
        }
        ctx.fill();
      }
    }
    for (const c of data.coins) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(c.x + 12, c.y + 12, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of data.gems) {
      ctx.fillStyle = '#60A5FA';
      ctx.beginPath();
      ctx.moveTo(g.x + 12, g.y);
      ctx.lineTo(g.x + 24, g.y + 12);
      ctx.lineTo(g.x + 12, g.y + 24);
      ctx.lineTo(g.x, g.y + 12);
      ctx.closePath();
      ctx.fill();
    }
    for (const k of data.keys) {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(k.x + 4, k.y + 8, 22, 8);
      ctx.beginPath();
      ctx.arc(k.x + 8, k.y + 12, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const e of data.enemies) {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(e.x, e.y, 32, 38);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px sans-serif';
      ctx.fillText(e.kind.slice(0, 5), e.x, e.y - 4);
    }

    ctx.fillStyle = '#34D399';
    ctx.fillRect(data.spawnX, data.spawnY, 28, 44);
    ctx.fillStyle = '#064E3B';
    ctx.font = '700 10px sans-serif';
    ctx.fillText('SPAWN', data.spawnX - 2, data.spawnY - 6);

    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(data.exitX, data.exitY, 58, 82);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 11px sans-serif';
    ctx.fillText('EXIT', data.exitX + 14, data.exitY + 46);

    ctx.restore();
  }, [data, scrollX]);

  const handleCanvasInteract = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const relY = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const scale = canvas.height / data.height;
    const worldX = relX / scale + scrollX;
    const worldY = relY / scale;
    const gx = Math.max(0, Math.min(data.width - EDITOR_GRID, Math.floor(worldX / EDITOR_GRID) * EDITOR_GRID));
    const gy = Math.max(0, Math.min(data.height - EDITOR_GRID, Math.floor(worldY / EDITOR_GRID) * EDITOR_GRID));
    const uid = `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

    if (tool === 'erase') {
      const hit = (x: number, y: number, w: number, h: number) =>
        worldX >= x - 8 && worldX <= x + w + 8 && worldY >= y - 8 && worldY <= y + h + 8;
      commitData({
        ...data,
        platforms: data.platforms.filter((p) => !hit(p.x, p.y, p.w, p.h)),
        traps: data.traps.filter((t) => !hit(t.x, t.y, t.w, t.h)),
        enemies: data.enemies.filter((en) => !hit(en.x, en.y, 36, 40)),
        jumpPads: data.jumpPads.filter((jp) => !hit(jp.x, jp.y, 52, 20)),
        coins: data.coins.filter((c) => !hit(c.x, c.y, 28, 28)),
        gems: data.gems.filter((g) => !hit(g.x, g.y, 28, 28)),
        keys: data.keys.filter((k) => !hit(k.x, k.y, 28, 28)),
        breakables: data.breakables.filter((b) => !hit(b.x, b.y, 38, 42)),
      });
      return;
    }

    if (tool === 'spawn') commitData({ ...data, spawnX: gx, spawnY: gy });
    else if (tool === 'exit') commitData({ ...data, exitX: gx, exitY: Math.max(0, gy - 36) });
    else if (tool === 'platform')
      commitData({ ...data, platforms: [...data.platforms, { id: uid, x: gx, y: gy, w: EDITOR_GRID * 3, h: EDITOR_GRID, kind: 'solid' }] });
    else if (tool === 'moving')
      commitData({ ...data, platforms: [...data.platforms, { id: uid, x: gx, y: gy, w: EDITOR_GRID * 3, h: 24, kind: 'moving', moveDx: 144, moveDy: 0, moveSpeed: 1.5 }] });
    else if (tool === 'crumble')
      commitData({ ...data, platforms: [...data.platforms, { id: uid, x: gx, y: gy, w: EDITOR_GRID * 2, h: 24, kind: 'crumble' }] });
    else if (tool === 'spikes')
      commitData({ ...data, traps: [...data.traps, { id: uid, kind: 'spikes', x: gx, y: gy + 28, w: EDITOR_GRID * 2, h: 20 }] });
    else if (tool === 'sawblade')
      commitData({ ...data, traps: [...data.traps, { id: uid, kind: 'sawblade', x: gx, y: gy, w: 38, h: 38, moveDx: 140 }] });
    else if (tool === 'enemy')
      commitData({ ...data, enemies: [...data.enemies, { id: uid, kind: enemyKind, x: gx, y: gy + 6, patrolRange: 140 }] });
    else if (tool === 'jumppad') commitData({ ...data, jumpPads: [...data.jumpPads, { id: uid, x: gx, y: gy + 34 }] });
    else if (tool === 'coin') commitData({ ...data, coins: [...data.coins, { id: uid, x: gx + 12, y: gy + 12 }] });
    else if (tool === 'gem') commitData({ ...data, gems: [...data.gems, { id: uid, x: gx + 12, y: gy + 12 }] });
    else if (tool === 'key') commitData({ ...data, keys: [...data.keys, { id: uid, x: gx + 10, y: gy + 12 }] });
    else if (tool === 'breakable') commitData({ ...data, breakables: [...data.breakables, { id: uid, x: gx + 6, y: gy + 8 }] });
  };

  const buildCurrentDraft = (): CustomLevelDraft => ({
    ...draftMeta,
    updatedAt: new Date().toISOString(),
    editorData: data,
  });

  const handleSaveLocal = () => {
    const draft = buildCurrentDraft();
    const next = [draft, ...savedLevels.filter((l) => l.id !== draft.id)];
    setSavedLevels(next);
    saveLocalCustomLevels(next);
    setStatusMsg(hi ? 'लेवल सेव हुआ!' : 'Saved locally!');
  };

  const handleLoadDraft = (draft: CustomLevelDraft) => {
    setDraftMeta({
      id: draft.id,
      title: draft.title,
      description: draft.description,
      difficulty: draft.difficulty,
      playTested: draft.playTested,
      updatedAt: draft.updatedAt,
    });
    setHistory(createUndoRedo(draft.editorData, 50));
    setShowSavedList(false);
    setStatusMsg(`Loaded "${draft.title}"`);
  };

  const handleDeleteLocal = (id: string) => {
    const next = savedLevels.filter((l) => l.id !== id);
    setSavedLevels(next);
    saveLocalCustomLevels(next);
  };

  const handleNewBlank = () => handleLoadDraft(createBlankCustomLevel());

  const handlePlaytest = () => {
    if (!validation.valid) {
      setStatusMsg(validation.errors[0]);
      return;
    }
    const draft: CustomLevelDraft = { ...buildCurrentDraft(), playTested: true };
    const next = [draft, ...savedLevels.filter((l) => l.id !== draft.id)];
    setSavedLevels(next);
    saveLocalCustomLevels(next);
    setDraftMeta((m) => ({ ...m, playTested: true }));
    onPlaytestLevel(draft, compileCustomLevelToLevelDef(draft));
  };

  const handlePublish = async () => {
    if (!isOnline || !account) {
      setStatusMsg('Connect online to publish.');
      return;
    }
    if (!validation.valid) {
      setStatusMsg(validation.errors[0]);
      return;
    }
    if (!draftMeta.playTested) {
      setStatusMsg('Test level before publishing.');
      return;
    }
    setPublishing(true);
    setStatusMsg(null);
    try {
      const published = await onlineClient.publishCommunityLevel({
        id: draftMeta.id,
        title: draftMeta.title,
        description: draftMeta.description,
        difficulty: draftMeta.difficulty,
        playTested: true,
        editorData: data,
      });
      if (!account.isGuest && account.emailVerified) {
        try {
          await publishCommunityLevelToFirestore(published);
        } catch {
          // best-effort mirror
        }
      }
      setStatusMsg(`Published "${published.title}"!`);
      onPublished?.();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const toolTabs: ModalTabItem[] = TOOLS.map((t) => ({
    id: t.id,
    label: t.label,
    icon:
      t.id === 'erase' ? (
        <Eraser className="w-3.5 h-3.5" />
      ) : (
        <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ backgroundColor: t.color }} />
      ),
  }));

  return (
    <ModalShell
      title={hi ? 'लेवल क्रिएटर' : 'Level Editor'}
      ariaLabel="Custom Level Creator"
      maxWidthClass="max-w-[980px]"
      zIndexClass="z-50"
      closeLabel="Close Level Editor"
      headerRight={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setHistory((h) => undoState(h))}
            disabled={history.past.length === 0}
            aria-label="Undo"
            className={`${UI.btnIcon} disabled:opacity-35`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setHistory((h) => redoState(h))}
            disabled={history.future.length === 0}
            aria-label="Redo"
            className={`${UI.btnIcon} disabled:opacity-35`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSaveLocal}
            aria-label="Save Local"
            className={UI.btnSecondarySm}
          >
            <Save className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="hidden sm:inline">Save</span>
          </button>
          <button
            type="button"
            onClick={handlePlaytest}
            disabled={!validation.valid}
            className={`${UI.btnAccentBlueXs} disabled:opacity-40`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Test</span>
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || !validation.valid || !draftMeta.playTested || !isOnline}
            className={`${UI.btnPrimaryXs} disabled:opacity-40`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{publishing ? '...' : 'Publish'}</span>
          </button>
        </div>
      }
      tabs={toolTabs}
      activeTabId={tool}
      onSelectTab={(id) => setTool(id as EditorTool)}
      contentClassName="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5 p-2 overflow-y-auto"
      onClose={onClose}
    >
      {/* Inline Compact Meta Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          aria-label="Level Title"
          value={draftMeta.title}
          onChange={(e) => setDraftMeta((m) => ({ ...m, title: e.target.value.slice(0, 48) }))}
          placeholder="Level Title"
          className="h-8 px-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#F8FAFC] w-32 sm:w-40"
        />
        <select
          aria-label="World Theme"
          value={data.worldId}
          onChange={(e) => commitData({ ...data, worldId: e.target.value as WorldId })}
          className="h-8 px-1.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#CBD5E1]"
        >
          {WORLDS.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <select
          aria-label="Difficulty"
          value={draftMeta.difficulty}
          onChange={(e) => setDraftMeta((m) => ({ ...m, difficulty: e.target.value as LevelDifficulty }))}
          className="h-8 px-1.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#CBD5E1]"
        >
          <option value="easy">Easy</option>
          <option value="normal">Normal</option>
          <option value="hard">Hard</option>
          <option value="extreme">Extreme</option>
        </select>
        <select
          aria-label="Weather"
          value={data.weather}
          onChange={(e) => commitData({ ...data, weather: e.target.value as WeatherKind })}
          className="h-8 px-1.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#CBD5E1]"
        >
          <option value="clear">Clear</option>
          <option value="rain">Rain</option>
          <option value="thunderstorm">Storm</option>
          <option value="fog">Fog</option>
          <option value="ash">Ash</option>
        </select>
        {tool === 'enemy' && (
          <select
            aria-label="Enemy Class"
            value={enemyKind}
            onChange={(e) => setEnemyKind(e.target.value as EnemyKind)}
            className="h-8 px-1.5 rounded-[8px] bg-[#1D1C31] border border-[#7C3AED] text-[12px] text-[#DDD6FE]"
          >
            {ENEMY_CHOICES.map((ek) => (
              <option key={ek} value={ek}>{ek}</option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => setShowSavedList((v) => !v)} className={`${UI.btnSecondarySm} ml-auto`}>
          <FolderOpen className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span>{savedLevels.length}</span>
        </button>
        <button type="button" onClick={handleNewBlank} aria-label="New Level" className={UI.btnIcon}>
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Editor Canvas */}
      <div className="relative flex-1 min-h-[165px] bg-[#090A12] border border-white/[0.08] rounded-[10px] overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="level-editor-canvas"
          width={960}
          height={420}
          onClick={handleCanvasInteract}
          className="w-full h-full object-contain cursor-crosshair select-none"
        />
      </div>

      {/* Scroll & Status Row */}
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <input
          type="range"
          aria-label="Scroll Stage"
          min={0}
          max={Math.max(0, data.width - 960)}
          step={48}
          value={scrollX}
          onChange={(e) => setScrollX(Number(e.target.value))}
          className="flex-1 min-w-[120px] st-slider cursor-pointer"
        />
        <span className="text-[#94A3B8] tabular-nums shrink-0">{Math.round(scrollX)}/{data.width}px</span>
        {validation.valid ? (
          <span className="text-[#38BDF8] font-semibold inline-flex items-center gap-1 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {draftMeta.playTested ? 'Ready' : 'Valid'}
          </span>
        ) : (
          <span className="text-[#FDA4AF] font-semibold truncate max-w-[200px]">{validation.errors[0]}</span>
        )}
      </div>

      {statusMsg && (
        <div className="px-2 py-1 rounded-[6px] bg-[#1D1C31] border border-[#7C3AED]/45 text-[12px] text-[#E2E8F0]">
          {statusMsg}
        </div>
      )}

      {showSavedList && (
        <div className={`${UI.card} p-2 flex flex-col gap-1 max-h-28 overflow-y-auto`}>
          {savedLevels.length === 0 ? (
            <div className="text-[12px] text-[#64748B]">No saved levels yet.</div>
          ) : (
            savedLevels.map((lvl) => (
              <div key={lvl.id} className="flex items-center justify-between gap-2 p-1 rounded-[6px] bg-[#0E0F1A]">
                <button type="button" onClick={() => handleLoadDraft(lvl)} className="text-left min-w-0 flex-1 cursor-pointer">
                  <span className="text-[12px] font-semibold text-[#F8FAFC] truncate block">{lvl.title}</span>
                </button>
                <button type="button" onClick={() => handleDeleteLocal(lvl.id)} aria-label={`Delete ${lvl.title}`} className="text-[#94A3B8] hover:text-[#FDA4AF] cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </ModalShell>
  );
};
