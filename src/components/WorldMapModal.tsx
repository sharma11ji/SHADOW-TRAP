import React, { useState } from 'react';
import { CheckCircle2, Compass, Lock, MapPin, Skull } from 'lucide-react';
import {
  OPEN_WORLD_QUESTS,
  OPEN_WORLD_ZONES,
  REGIONS,
  SHRINE_REGISTRY,
} from '../game/openWorldData';
import { OPEN_WORLD_DUNGEONS } from '../game/openWorldDungeons';
import { canFastTravelTo, createDefaultOpenWorldSave } from '../game/openWorldSystems';
import type { RegionId } from '../game/openWorldTypes';
import type { SaveData } from '../game/types';
import { ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

interface WorldMapModalProps {
  save: SaveData;
  currentZoneId: string;
  onFastTravel: (shrineId: string) => { success: boolean; reason?: string };
  onClose: () => void;
}

const REGION_SHORT: Record<string, string> = {
  dark_forest: 'Forest',
  abandoned_kingdom: 'Kingdom',
  underground_empire: 'Depths',
  haunted_mountains: 'Peaks',
  shadow_realm: 'Shadow',
};

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  save,
  currentZoneId,
  onFastTravel,
  onClose,
}) => {
  const isHi = save.language === 'hi';
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const [selectedRegion, setSelectedRegion] = useState<RegionId>(ow.currentRegionId);
  const [feedback, setFeedback] = useState<string | null>(null);

  const region = REGIONS.find((r) => r.id === selectedRegion) ?? REGIONS[0];
  const isRegionUnlocked = ow.unlockedRegions.includes(region.id);
  const regionZones = OPEN_WORLD_ZONES.filter((z) => z.regionId === region.id);
  const regionShrines = SHRINE_REGISTRY.filter((s) => s.regionId === region.id);
  const regionDungeons = OPEN_WORLD_DUNGEONS.filter((d) => d.regionId === region.id);

  const activeQuestsInRegion = OPEN_WORLD_QUESTS.filter(
    (q) =>
      q.regionId === region.id &&
      (ow.quests[q.id]?.status === 'active' || ow.quests[q.id]?.status === 'ready_to_turn_in'),
  );

  const handleTravel = (shrineId: string) => {
    const res = onFastTravel(shrineId);
    if (res.success) {
      onClose();
    } else {
      setFeedback(res.reason ?? 'Cannot fast travel here yet');
    }
  };

  const railTabs: ModalTabItem[] = REGIONS.map((r) => {
    const unlocked = ow.unlockedRegions.includes(r.id);
    const label = REGION_SHORT[r.id] ?? r.name.split(' ')[0];
    return {
      id: r.id,
      label,
      subLabel: unlocked ? `Lv.${r.recommendedLevel}+` : isHi ? 'लॉक' : 'Lock',
      icon: unlocked ? <Compass className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
    };
  });

  return (
    <ModalShell
      title={isHi ? 'विश्व नक्शा' : 'World Map'}
      testId="world-map-modal"
      maxWidthClass="max-w-[960px]"
      zIndexClass="z-50"
      closeLabel="Close World Map"
      headerRight={
        <span className={`${UI.chip} text-[#CBD5E1] hidden sm:inline-flex`}>
          {ow.discoveredZones.length}/15 · {ow.clearedDungeons.length}/10
        </span>
      }
      tabs={railTabs}
      activeTabId={selectedRegion}
      onSelectTab={(id) => setSelectedRegion(id as RegionId)}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        {/* Interactive SVG Map */}
        <div className="sm:col-span-6 flex flex-col gap-1.5">
          <div className="relative w-full aspect-[16/10] rounded-[10px] bg-[#0B0C16] border border-white/[0.08] overflow-hidden">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <path
                d="M 10 72 L 16 60 L 24 54 L 32 46 L 38 38 L 44 46 L 46 74 L 54 78 L 60 68 L 64 38 L 70 28 L 76 36 L 82 56 L 88 48 L 94 56"
                fill="none"
                stroke="#334155"
                strokeWidth="0.9"
                strokeDasharray="2 1.5"
              />
              {REGIONS.map((reg) => {
                const unlocked = ow.unlockedRegions.includes(reg.id);
                const selected = reg.id === selectedRegion;
                return (
                  <g key={reg.id} onClick={() => setSelectedRegion(reg.id)} className="cursor-pointer">
                    <circle
                      cx={reg.mapCenter.x}
                      cy={reg.mapCenter.y}
                      r={selected ? 11.5 : 9.5}
                      fill={unlocked ? (selected ? '#7C3AED' : '#38BDF8') : '#1E293B'}
                      fillOpacity={unlocked ? (selected ? 0.28 : 0.14) : 0.35}
                      stroke={selected ? '#A78BFA' : unlocked ? '#38BDF8' : '#475569'}
                      strokeWidth={selected ? 1.1 : 0.5}
                    />
                    <rect
                      x={reg.mapCenter.x - 13.5}
                      y={reg.mapCenter.y + 12.2}
                      width="27"
                      height="5.2"
                      rx="1.6"
                      fill="#0D0E18"
                      fillOpacity="0.9"
                    />
                    <text
                      x={reg.mapCenter.x}
                      y={reg.mapCenter.y + 15.8}
                      textAnchor="middle"
                      fontSize="2.7"
                      fontWeight="bold"
                      fill={unlocked ? '#F8FAFC' : '#94A3B8'}
                    >
                      {reg.name}
                    </text>
                  </g>
                );
              })}
              {OPEN_WORLD_ZONES.map((z) => {
                const discovered = ow.discoveredZones.includes(z.id);
                const isCurrent = z.id === currentZoneId;
                return (
                  <circle
                    key={z.id}
                    cx={z.mapPos.x}
                    cy={z.mapPos.y}
                    r={isCurrent ? 2.5 : 1.7}
                    fill={isCurrent ? '#A78BFA' : discovered ? '#38BDF8' : '#334155'}
                    stroke="#090D16"
                    strokeWidth="0.5"
                    onClick={() => setSelectedRegion(z.regionId)}
                    className="cursor-pointer"
                  />
                );
              })}
              {OPEN_WORLD_DUNGEONS.map((d) => {
                const cleared = ow.clearedDungeons.includes(d.id);
                return (
                  <rect
                    key={d.id}
                    x={d.mapPos.x - 1.3}
                    y={d.mapPos.y - 1.3}
                    width="2.6"
                    height="2.6"
                    transform={`rotate(45 ${d.mapPos.x} ${d.mapPos.y})`}
                    fill={cleared ? '#38BDF8' : '#7C3AED'}
                    stroke="#090D16"
                    strokeWidth="0.4"
                    onClick={() => setSelectedRegion(d.regionId)}
                    className="cursor-pointer"
                  />
                );
              })}
            </svg>
          </div>
          <div className="flex flex-wrap gap-2 px-1 text-[12px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#A78BFA]" />You</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#38BDF8]" />Zone</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rotate-45 bg-[#7C3AED]" />Dungeon</span>
          </div>
        </div>

        {/* Right Inspector */}
        <div className="sm:col-span-6 flex flex-col gap-2">
          <div className={`${UI.card} p-2`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[14px] font-bold text-[#F8FAFC] truncate">
                {isHi ? region.hindiName : region.name}
              </h3>
              <span className={`text-[12px] font-semibold shrink-0 ${isRegionUnlocked ? 'text-[#38BDF8]' : 'text-[#FDA4AF]'}`}>
                {isRegionUnlocked ? `Lv.${region.recommendedLevel}+` : 'Locked'}
              </span>
            </div>
            {!isRegionUnlocked && (
              <div className="text-[12px] text-[#CBD5E1] mt-0.5">{region.unlockRequirementLabel}</div>
            )}
          </div>

          {feedback && (
            <div className="px-2 py-1.5 rounded-[8px] bg-[#2D141C] border border-[#F43F5E]/40 text-[12px] text-[#FECDD3]">
              {feedback}
            </div>
          )}

          <div className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <div className="text-[12px] font-semibold text-[#38BDF8] flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> Fast Travel Shrines
            </div>
            {regionShrines.map((s) => {
              const check = canFastTravelTo(ow, s.regionId, s.shrineId);
              return (
                <div key={s.shrineId} className="flex items-center justify-between gap-2 p-1.5 rounded-[6px] bg-[#0E0F1A]">
                  <span className="text-[12px] font-semibold text-[#F8FAFC] truncate">{s.name}</span>
                  <button
                    type="button"
                    disabled={!check.allowed}
                    onClick={() => handleTravel(s.shrineId)}
                    className={check.allowed ? UI.btnAccentBlueXs : UI.btnDisabledSm}
                  >
                    Travel
                  </button>
                </div>
              );
            })}
          </div>

          <div className={`${UI.card} p-2 flex flex-col gap-1`}>
            <div className="text-[12px] font-semibold text-[#A78BFA] flex items-center gap-1">
              <Skull className="w-3.5 h-3.5" /> Dungeons ({regionDungeons.length})
            </div>
            {regionDungeons.map((d) => {
              const cleared = ow.clearedDungeons.includes(d.id);
              return (
                <div key={d.id} className="flex items-center justify-between gap-2 text-[12px] p-1 rounded-[6px] bg-[#0E0F1A]">
                  <span className="text-[#E2E8F0] truncate">{d.name}</span>
                  {cleared ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  ) : (
                    <span className="text-[#A78BFA] tabular-nums shrink-0">Lv.{d.recommendedLevel}+</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1">
            {regionZones.map((z) => {
              const disc = ow.discoveredZones.includes(z.id);
              return (
                <span
                  key={z.id}
                  className={`text-[12px] px-2 py-0.5 rounded-full border ${
                    z.id === currentZoneId
                      ? 'bg-[#7C3AED]/25 border-[#7C3AED] text-white'
                      : disc
                        ? 'bg-[#181A29] border-[#38BDF8]/35 text-[#CBD5E1]'
                        : 'bg-[#0E0F1A] border-white/[0.06] text-[#64748B]'
                  }`}
                >
                  {disc ? z.name : 'Fog'}
                </span>
              );
            })}
            {activeQuestsInRegion.map((q) => (
              <span key={q.id} className="text-[12px] px-2 py-0.5 rounded-full bg-[#1D1C31] border border-[#A78BFA]/45 text-[#DDD6FE]">
                ★ {q.title}
              </span>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
