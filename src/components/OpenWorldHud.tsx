import React, { useMemo } from 'react';
import { Heart, Pause, Zap } from 'lucide-react';
import type { OpenWorldHudSnapshot } from '../game/openWorldTypes';
import type { SaveData } from '../game/types';
import type { OpenWorldCanvasHandle } from './OpenWorldCanvas';
import { TouchControlsOverlay } from './TouchControlsOverlay';

interface OpenWorldHudProps {
  hud: OpenWorldHudSnapshot;
  save: SaveData;
  showTouchControls: boolean;
  canvasHandleRef: React.MutableRefObject<OpenWorldCanvasHandle | null>;
  onPause: () => void;
}

export const OpenWorldHud: React.FC<OpenWorldHudProps> = ({
  hud,
  save,
  showTouchControls,
  canvasHandleRef,
  onPause,
}) => {
  const hi = save.language === 'hi';
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));

  const touchCallbacks = useMemo(
    () => ({
      onMoveLeft: (active: boolean) => {
        canvasHandleRef.current?.setHoldInput('left', active);
      },
      onMoveRight: (active: boolean) => {
        canvasHandleRef.current?.setHoldInput('right', active);
      },
      onJump: (active: boolean) => {
        if (active) canvasHandleRef.current?.triggerAction('jumpPressed');
        canvasHandleRef.current?.setHoldInput('jumpHeld', active);
      },
      onAttack: (active: boolean) => {
        if (active) canvasHandleRef.current?.triggerAction('attackPressed');
      },
      onDash: () => {
        canvasHandleRef.current?.triggerAction('dashPressed');
      },
      onSpecial: () => {
        canvasHandleRef.current?.triggerAction('magicPressed');
      },
    }),
    [canvasHandleRef],
  );

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between safe-area-inset select-none">
      {/* TOP PERIMETER: Compact Health & Energy + Center Boss + Top-Right Pause */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        {/* TOP LEFT: Slim Health Bar + Energy Bar */}
        <div className="flex flex-col gap-1 w-[116px] sm:w-[148px]">
          <div
            data-testid="ow-health-bar"
            aria-label={`Health ${hud.hp} of ${hud.maxHp}`}
            className="flex items-center gap-1.5"
          >
            <Heart className="w-3.5 h-3.5 text-[#F43F5E] fill-[#F43F5E] shrink-0" />
            <div className="flex-1 h-2 rounded-full bg-[#0B0C14]/80 border border-white/[0.1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#F43F5E] transition-all duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-[#F8FAFC] tabular-nums w-10 text-right hud-text-stroke">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>

          <div
            data-testid="ow-energy-bar"
            aria-label={`Energy ${hud.mana} of ${hud.maxMana}`}
            className="flex items-center gap-1.5"
          >
            <Zap className="w-3.5 h-3.5 text-[#38BDF8] fill-[#38BDF8] shrink-0" />
            <div className="flex-1 h-1.5 rounded-full bg-[#0B0C14]/80 border border-white/[0.1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#38BDF8] transition-all duration-150"
                style={{ width: `${manaPct}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-[#CBD5E1] tabular-nums w-10 text-right hud-text-stroke">
              {hud.mana}/{hud.maxMana}
            </span>
          </div>
        </div>

        {/* TOP CENTER: Boss Health Bar ONLY when fighting a boss */}
        {hud.bossBar ? (
          <div className="flex flex-col items-center w-[148px] sm:w-[236px]">
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-[#F8FAFC] hud-text-stroke mb-0.5">
              <span className="truncate">{hud.bossBar.name}</span>
              <span className="tabular-nums text-[#CBD5E1] ml-1.5">
                {hud.bossBar.hp}/{hud.bossBar.maxHp}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#0B0C14]/80 border border-white/[0.1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#8B5CF6] transition-all duration-150"
                style={{
                  width: `${Math.max(0, (hud.bossBar.hp / Math.max(1, hud.bossBar.maxHp)) * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* TOP RIGHT: Compact Circular Pause Icon */}
        <div className="pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            data-testid="ow-pause-btn"
            aria-label={hi ? 'पॉज़' : 'Pause'}
            title={hi ? 'पॉज़' : 'Pause'}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="relative w-9 h-9 rounded-full bg-[#090B12]/48 hover:bg-[#7C3AED]/30 active:bg-[#7C3AED]/48 active:border-[#A78BFA] active:scale-90 border border-white/22 text-white shadow-[0_2px_10px_rgba(0,0,0,0.42)] flex items-center justify-center transition-all cursor-pointer before:content-[''] before:absolute before:-inset-1"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Contextual Zone Entry Fade */}
      {hud.zoneBanner && (
        <div
          className="self-center text-center transition-opacity duration-300"
          style={{ opacity: hud.zoneBanner.alpha }}
        >
          <div className="font-display text-base sm:text-xl font-bold tracking-wide text-[#F8FAFC] hud-text-stroke">
            {hud.zoneBanner.title}
          </div>
        </div>
      )}

      {/* Contextual Interact Popup ONLY when standing near an NPC / Shrine / Chest / Dungeon */}
      {hud.promptLabel && (
        <div
          className="self-center pointer-events-auto"
          style={{ marginBottom: showTouchControls ? '84px' : '12px' }}
        >
          <button
            type="button"
            data-testid="ow-interact-prompt"
            onClick={() =>
              canvasHandleRef.current?.triggerAction(
                hud.promptKind === 'finisher' ? 'finisherPressed' : 'interactPressed',
              )
            }
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              hud.promptKind === 'finisher'
                ? 'bg-[#7C3AED] hover:bg-[#8B5CF6] border-[#C4B5FD] text-white'
                : 'bg-[#0B0C14]/88 hover:bg-[#1B1D30] border-[#38BDF8]/45 text-[#F8FAFC]'
            }`}
          >
            {hud.promptLabel}
          </button>
        </div>
      )}

      {/* MOBILE / ADJUSTABLE TOUCH CONTROLS */}
      {showTouchControls && (
        <TouchControlsOverlay
          styleMode={save.touchControlStyle ?? 'buttons'}
          scale={save.touchSensitivity}
          opacity={save.touchControlOpacity ?? 0.9}
          margin={save.touchControlMargin ?? 'normal'}
          customLayout={save.customTouchLayout}
          joystickSensitivity={save.touchJoystickSensitivity ?? 1}
          hapticsEnabled={save.hapticsEnabled !== false}
          dashEnabled
          dashCooldown={hud.dashCooldown}
          specialEnabled={Boolean(hud.equippedSpell)}
          specialCooldown={hud.spellCooldown}
          specialHighlight={hud.canFinisher}
          callbacks={touchCallbacks}
        />
      )}
    </div>
  );
};
