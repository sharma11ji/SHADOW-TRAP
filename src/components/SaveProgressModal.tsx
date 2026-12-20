import React, { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Save, Upload } from 'lucide-react';
import { SKINS, TOTAL_LEVELS } from '../game/constants';
import { exportSaveCode, importSaveCode } from '../game/storage';
import type { SaveData } from '../game/types';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface SaveProgressModalProps {
  save: SaveData;
  onManualSave: () => void;
  onImportSave: (nextSave: SaveData) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export const SaveProgressModal: React.FC<SaveProgressModalProps> = ({
  save,
  onManualSave,
  onImportSave,
  onResetProgress,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportCode = exportSaveCode(save);
  const completedCount = Object.keys(save.completedLevels).length;
  const formattedTime = (() => {
    try {
      return new Date(save.lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return 'Now';
    }
  })();

  const handleSaveClick = () => {
    onManualSave();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(exportCode);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      setCopiedNotice(false);
    }
  };

  const handleImportSubmit = () => {
    const res = importSaveCode(importInput);
    if (!res.ok) {
      setImportStatus({ type: 'err', text: res.error });
      return;
    }
    onImportSave(res.save);
    setImportInput('');
    setImportStatus({
      type: 'ok',
      text: hi ? 'प्रोग्रेस लोड हो गई!' : 'Progress restored!',
    });
  };

  return (
    <ModalShell
      title={hi ? 'सेव बैकअप' : 'Save Progress'}
      ariaLabel="Save Progress"
      maxWidthClass="max-w-[780px]"
      closeLabel="Close save progress"
      headerRight={
        <span className={`${UI.chip} text-[#94A3B8]`}>{formattedTime}</span>
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* Left: Stats & Manual Save */}
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-1.5">
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'लेवल पूर्ण' : 'Levels'}</div>
              <div className="font-display text-[16px] font-bold text-[#F8FAFC] tabular-nums">
                {completedCount}/{TOTAL_LEVELS}
              </div>
            </div>
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'बॉस' : 'Bosses'}</div>
              <div className="font-display text-[16px] font-bold text-[#A78BFA] tabular-nums">
                {save.bossesDefeated.length}/5
              </div>
            </div>
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'स्किन' : 'Skins'}</div>
              <div className="font-display text-[16px] font-bold text-[#38BDF8] tabular-nums">
                {save.ownedSkins.length}/{SKINS.length}
              </div>
            </div>
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'स्ट्रीक' : 'Streak'}</div>
              <div className="font-display text-[16px] font-bold text-[#F8FAFC] tabular-nums">
                {save.dailyStreak}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveClick}
            className={`${UI.btnPrimary} h-9 w-full`}
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedNotice ? (hi ? 'सेव हो गया!' : 'Saved!') : hi ? 'अभी सेव करें' : 'Save Now'}</span>
          </button>

          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <span className="text-[12px] text-[#94A3B8] truncate">
              {confirmReset
                ? hi
                  ? 'सब डेटा मिटाएँ?'
                  : 'Erase all local progress?'
                : hi
                  ? 'नई शुरुआत के लिए'
                  : 'Reset local save'}
            </span>
            {confirmReset ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => setConfirmReset(false)} className={UI.btnSecondarySm}>
                  {hi ? 'नहीं' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className={UI.btnDangerSm}
                >
                  {hi ? 'हाँ' : 'Reset'}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmReset(true)} className={UI.btnDangerSm}>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{hi ? 'रीसेट' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Export & Import */}
        <div className="flex flex-col gap-2">
          <div className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="export-save-code" className="text-[12px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{hi ? 'बैकअप कोड' : 'Export Code'}</span>
              </label>
              <button type="button" onClick={handleCopyCode} className={UI.btnSecondarySm}>
                {copiedNotice ? <Check className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedNotice ? (hi ? 'कॉपी' : 'Copied') : hi ? 'कॉपी' : 'Copy'}</span>
              </button>
            </div>
            <textarea
              id="export-save-code"
              readOnly
              rows={3}
              value={exportCode}
              className="w-full p-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.08] text-[12px] font-mono text-[#94A3B8] resize-none focus:outline-none"
            />
          </div>

          <div className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <label htmlFor="import-save-code" className="text-[12px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{hi ? 'कोड रीस्टोर' : 'Import Code'}</span>
            </label>
            <div className="flex gap-1.5">
              <input
                id="import-save-code"
                type="text"
                value={importInput}
                onChange={(e) => {
                  setImportInput(e.target.value);
                  setImportStatus(null);
                }}
                placeholder={hi ? 'कोड पेस्ट करें...' : 'Paste backup code...'}
                className="flex-1 min-w-0 h-8 px-2.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.08] text-[12px] font-mono text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#7C3AED]"
              />
              <button type="button" onClick={handleImportSubmit} className={UI.btnAccentBlueXs}>
                {hi ? 'लोड' : 'Restore'}
              </button>
            </div>
            {importStatus && (
              <p
                className={`text-[12px] font-semibold ${
                  importStatus.type === 'ok' ? 'text-[#38BDF8]' : 'text-[#FDA4AF]'
                }`}
              >
                {importStatus.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
