import React, { useState } from 'react';
import {
  Download,
  Gamepad2,
  Globe,
  Monitor,
  Music,
  Save,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  GraphicsQuality,
  Language,
  ParticleDensity,
  SaveData,
  TouchControlMargin,
  TouchControlsMode,
  TouchControlStyle,
} from '../game/types';
import { ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

type SettingsTab = 'audio' | 'graphics' | 'language' | 'controls' | 'account';

interface SettingsModalProps {
  save: SaveData;
  onUpdateSettings: (patch: Partial<SaveData>) => void;
  onOpenSave: () => void;
  showInstallApp?: boolean;
  isInstallPromptReady?: boolean;
  onInstallApp?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onUpdateSettings,
  onOpenSave,
  showInstallApp = false,
  isInstallPromptReady = false,
  onInstallApp,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [activeTab, setActiveTab] = useState<SettingsTab>('audio');
  const controlStyle: TouchControlStyle = save.touchControlStyle ?? 'buttons';
  const controlOpacity = save.touchControlOpacity ?? 0.9;
  const controlMargin: TouchControlMargin = save.touchControlMargin ?? 'normal';
  const particleDensity: ParticleDensity = save.particleDensity ?? 'high';

  const qualityOptions: Array<{ value: GraphicsQuality; label: string; labelHi: string }> = [
    { value: 'low', label: 'Low', labelHi: 'कम' },
    { value: 'medium', label: 'Medium', labelHi: 'मध्यम' },
    { value: 'high', label: 'High', labelHi: 'उच्च' },
  ];

  const particleOptions: Array<{ value: ParticleDensity; label: string; labelHi: string }> = [
    { value: 'low', label: 'Low', labelHi: 'कम' },
    { value: 'medium', label: 'Medium', labelHi: 'मध्यम' },
    { value: 'high', label: 'High', labelHi: 'उच्च' },
  ];

  const langOptions: Array<{ value: Language; label: string; sub: string }> = [
    { value: 'en', label: 'English', sub: 'Default UI' },
    { value: 'hi', label: 'हिंदी', sub: 'Hindi UI' },
  ];

  const touchModeOptions: Array<{ value: TouchControlsMode; label: string; labelHi: string }> = [
    { value: 'auto', label: 'Auto', labelHi: 'ऑटो' },
    { value: 'on', label: 'On', labelHi: 'चालू' },
    { value: 'off', label: 'Off', labelHi: 'बंद' },
  ];

  const styleOptions: Array<{ value: TouchControlStyle; label: string; labelHi: string }> = [
    { value: 'buttons', label: 'Buttons', labelHi: 'बटन' },
    { value: 'joystick', label: 'Joystick', labelHi: 'जॉयस्टिक' },
  ];

  const marginOptions: Array<{ value: TouchControlMargin; label: string; labelHi: string }> = [
    { value: 'compact', label: 'Compact', labelHi: 'कम' },
    { value: 'normal', label: 'Normal', labelHi: 'सामान्य' },
    { value: 'wide', label: 'Wide', labelHi: 'अधिक' },
  ];

  const tabs: ModalTabItem[] = [
    { id: 'audio', label: hi ? 'ऑडियो' : 'Audio', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'graphics', label: hi ? 'ग्राफ़िक्स' : 'Graphics', icon: <Monitor className="w-4 h-4" /> },
    { id: 'language', label: hi ? 'भाषा' : 'Language', icon: <Globe className="w-4 h-4" /> },
    { id: 'controls', label: hi ? 'कंट्रोल' : 'Controls', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'account', label: hi ? 'खाता' : 'Account', icon: <Save className="w-4 h-4" /> },
  ];

  return (
    <ModalShell
      title={hi ? 'सेटिंग्स' : 'Settings'}
      ariaLabel={hi ? 'सेटिंग्स' : 'Settings'}
      testId="settings-modal"
      maxWidthClass="max-w-[700px]"
      closeLabel={hi ? 'बंद करें' : 'Close settings'}
      tabs={tabs}
      activeTabId={activeTab}
      onSelectTab={(id) => setActiveTab(id as SettingsTab)}
      onClose={onClose}
    >
      {activeTab === 'audio' && (
        <div className="flex flex-col gap-2">
          <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settings-music-slider"
                className="flex items-center gap-2 text-[13px] font-semibold text-[#F8FAFC]"
              >
                <Music className="w-4 h-4 text-[#38BDF8]" />
                <span>{hi ? 'संगीत' : 'Music'}</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold tabular-nums text-[#CBD5E1] w-10 text-right">
                  {save.musicEnabled ? `${Math.round(save.musicVolume * 100)}%` : '0%'}
                </span>
                <button
                  type="button"
                  aria-label={save.musicEnabled ? 'Mute music' : 'Unmute music'}
                  onClick={() => onUpdateSettings({ musicEnabled: !save.musicEnabled })}
                  className={UI.btnIcon}
                >
                  {save.musicEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#38BDF8]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#64748B]" />
                  )}
                </button>
              </div>
            </div>
            <input
              id="settings-music-slider"
              type="range"
              min={0}
              max={100}
              value={save.musicEnabled ? Math.round(save.musicVolume * 100) : 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateSettings({ musicVolume: v / 100, musicEnabled: v > 0 });
              }}
              className="w-full st-slider st-slider-blue cursor-pointer"
            />
          </div>

          <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settings-sfx-slider"
                className="flex items-center gap-2 text-[13px] font-semibold text-[#F8FAFC]"
              >
                <Volume2 className="w-4 h-4 text-[#A78BFA]" />
                <span>{hi ? 'ध्वनि प्रभाव' : 'Sound Effects'}</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold tabular-nums text-[#CBD5E1] w-10 text-right">
                  {save.soundEnabled ? `${Math.round(save.sfxVolume * 100)}%` : '0%'}
                </span>
                <button
                  type="button"
                  aria-label={save.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  onClick={() => onUpdateSettings({ soundEnabled: !save.soundEnabled })}
                  className={UI.btnIcon}
                >
                  {save.soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#A78BFA]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#64748B]" />
                  )}
                </button>
              </div>
            </div>
            <input
              id="settings-sfx-slider"
              type="range"
              min={0}
              max={100}
              value={save.soundEnabled ? Math.round(save.sfxVolume * 100) : 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateSettings({ sfxVolume: v / 100, soundEnabled: v > 0 });
              }}
              className="w-full st-slider cursor-pointer"
            />
          </div>
        </div>
      )}

      {activeTab === 'graphics' && (
        <div className="flex flex-col gap-2">
          <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F8FAFC]">
              <Monitor className="w-4 h-4 text-[#38BDF8]" />
              <span>{hi ? 'ग्राफ़िक्स गुणवत्ता' : 'Graphics Quality'}</span>
            </div>
            <div className={`${UI.tabTrack} grid grid-cols-3`} role="group" aria-label="Graphics Quality">
              {qualityOptions.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsQuality: q.value })}
                  className={
                    save.graphicsQuality === q.value
                      ? `${UI.tabActive} justify-center`
                      : `${UI.tabIdle} justify-center`
                  }
                >
                  {hi ? q.labelHi : q.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${UI.card} p-2.5 flex flex-col gap-2`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F8FAFC]">
                <Sparkles className="w-4 h-4 text-[#A78BFA]" />
                <span>{hi ? 'पार्टिकल घनत्व' : 'Particle Density'}</span>
              </div>
              <span className="text-[12px] text-[#94A3B8]">
                {hi ? 'प्रदर्शन' : 'Performance'}
              </span>
            </div>
            <div
              className={`${UI.tabTrack} grid grid-cols-3`}
              role="group"
              aria-label={hi ? 'पार्टिकल घनत्व' : 'Particle Density'}
            >
              {particleOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`particle-density-${opt.value}`}
                  aria-pressed={particleDensity === opt.value}
                  onClick={() => onUpdateSettings({ particleDensity: opt.value })}
                  className={
                    particleDensity === opt.value
                      ? `${UI.tabActive} justify-center`
                      : `${UI.tabIdle} justify-center`
                  }
                >
                  {hi ? opt.labelHi : opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'language' && (
        <div className="grid grid-cols-2 gap-2">
          {langOptions.map((l) => {
            const active = save.language === l.value;
            return (
              <button
                key={l.value}
                type="button"
                onClick={() => onUpdateSettings({ language: l.value })}
                className={`p-3 rounded-[10px] border text-left transition-all cursor-pointer active:scale-[0.97] ${
                  active ? UI.cardActive : UI.card
                }`}
              >
                <div className="text-[14px] font-semibold text-[#F8FAFC]">{l.label}</div>
                <div className="text-[12px] text-[#94A3B8] mt-0.5">{l.sub}</div>
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'controls' && (
        <div className="flex flex-col gap-2">
          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <span className="text-[13px] font-medium text-[#F8FAFC] shrink-0">
              {hi ? 'टच कंट्रोल' : 'Touch UI'}
            </span>
            <div className={`${UI.tabTrack} grid grid-cols-3 w-[200px]`}>
              {touchModeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`touch-mode-${opt.value}`}
                  onClick={() => onUpdateSettings({ touchControlsMode: opt.value })}
                  className={
                    save.touchControlsMode === opt.value
                      ? `${UI.tabActive} justify-center px-1.5`
                      : `${UI.tabIdle} justify-center px-1.5`
                  }
                >
                  {hi ? opt.labelHi : opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <span className="text-[13px] font-medium text-[#F8FAFC] shrink-0">
              {hi ? 'मूवमेंट' : 'Movement'}
            </span>
            <div className={`${UI.tabTrack} grid grid-cols-2 w-[200px]`}>
              {styleOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`touch-style-${opt.value}`}
                  onClick={() => onUpdateSettings({ touchControlStyle: opt.value })}
                  className={
                    controlStyle === opt.value
                      ? `${UI.tabActive} justify-center px-1.5`
                      : `${UI.tabIdle} justify-center px-1.5`
                  }
                >
                  {hi ? opt.labelHi : opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <span className="text-[13px] font-medium text-[#F8FAFC] shrink-0">
              {hi ? 'किनारा दूरी' : 'Edge Margin'}
            </span>
            <div className={`${UI.tabTrack} grid grid-cols-3 w-[200px]`}>
              {marginOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ touchControlMargin: opt.value })}
                  className={
                    controlMargin === opt.value
                      ? `${UI.tabActive} justify-center px-1`
                      : `${UI.tabIdle} justify-center px-1`
                  }
                >
                  {hi ? opt.labelHi : opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${UI.card} p-2.5 flex flex-col gap-2.5`}>
            <div className="flex items-center gap-2.5">
              <label htmlFor="settings-scale-slider" className="text-[12px] text-[#CBD5E1] w-16 shrink-0">
                {hi ? 'आकार' : 'Size'}
              </label>
              <input
                id="settings-scale-slider"
                type="range"
                min={80}
                max={120}
                value={Math.min(120, Math.round(save.touchSensitivity * 100))}
                onChange={(e) =>
                  onUpdateSettings({ touchSensitivity: Number(e.target.value) / 100 })
                }
                className="flex-1 st-slider cursor-pointer"
              />
              <span className="text-[12px] font-semibold tabular-nums text-[#F8FAFC] w-10 text-right">
                {Math.round(save.touchSensitivity * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="settings-opacity-slider" className="text-[12px] text-[#CBD5E1] w-16 shrink-0">
                {hi ? 'पारदर्शिता' : 'Opacity'}
              </label>
              <input
                id="settings-opacity-slider"
                type="range"
                min={50}
                max={100}
                value={Math.round(controlOpacity * 100)}
                onChange={(e) =>
                  onUpdateSettings({ touchControlOpacity: Number(e.target.value) / 100 })
                }
                className="flex-1 st-slider st-slider-blue cursor-pointer"
              />
              <span className="text-[12px] font-semibold tabular-nums text-[#F8FAFC] w-10 text-right">
                {Math.round(controlOpacity * 100)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'account' && (
        <div className="flex flex-col gap-2">
          {showInstallApp && onInstallApp && (
            <button
              type="button"
              data-testid="settings-install-app-btn"
              onClick={onInstallApp}
              className={`${UI.btnPrimarySm} w-full`}
            >
              <Download className="w-4 h-4" />
              <span>
                {isInstallPromptReady
                  ? hi
                    ? 'ऐप इंस्टॉल करें'
                    : 'Install App'
                  : hi
                    ? 'इंस्टॉल गाइड'
                    : 'Install App'}
              </span>
            </button>
          )}

          <div className={`${UI.card} p-2.5 flex items-center justify-between gap-2.5`}>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#F8FAFC]">
                {hi ? 'सेव बैकअप और डेटा' : 'Save & Backup'}
              </div>
              <div className="text-[12px] text-[#94A3B8] truncate">
                {hi ? 'बैकअप निर्यात या पुनर्स्थापित करें' : 'Export, import, or reset progress'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSave();
              }}
              className={UI.btnSecondary}
            >
              <Save className="w-4 h-4 text-[#38BDF8]" />
              <span>{hi ? 'खोलें' : 'Open'}</span>
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
};
