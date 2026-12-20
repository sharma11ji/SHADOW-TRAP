import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Flag,
  Heart,
  Play,
  PlusCircle,
  Search,
  Users,
  WifiOff,
} from 'lucide-react';
import { compileCustomLevelToLevelDef } from '../game/customLevels';
import type { CommunityLevelRecord, PlayerAccountProfile } from '../game/onlineTypes';
import type { Language, LevelDef } from '../game/types';
import {
  submitContentReportToFirestore,
  toggleCommunityLevelLikeInFirestore,
  toggleFavoriteLevelInFirestore,
} from '../services/cloudService';
import { onlineClient } from '../services/onlineClient';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface CommunityLevelsModalProps {
  language: Language;
  isOnline: boolean;
  account: PlayerAccountProfile | null;
  onPlayLevel: (levelDef: LevelDef, record: CommunityLevelRecord) => void;
  onHostCoopLevel: (record: CommunityLevelRecord) => void;
  onOpenEditor: () => void;
  onClose: () => void;
}

export const CommunityLevelsModal: React.FC<CommunityLevelsModalProps> = ({
  language,
  isOnline,
  account,
  onPlayLevel,
  onHostCoopLevel,
  onOpenEditor,
  onClose,
}) => {
  const hi = language === 'hi';
  const [levels, setLevels] = useState<CommunityLevelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [sort, setSort] = useState('popular');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [reportingLevel, setReportingLevel] = useState<CommunityLevelRecord | null>(null);
  const [reportReason, setReportReason] = useState<'inappropriate' | 'impossible' | 'spam'>('inappropriate');
  const [reportDetails, setReportDetails] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadLevels = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await onlineClient.fetchCommunityLevels({
        q: queryText.trim(),
        difficulty,
        sort,
      });
      setLevels(list);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not load community levels.');
    } finally {
      setLoading(false);
    }
  }, [isOnline, queryText, difficulty, sort]);

  useEffect(() => {
    void loadLevels();
  }, [loadLevels]);

  const handlePlay = async (rec: CommunityLevelRecord) => {
    try {
      await onlineClient.recordCommunityLevelPlay(rec.id);
    } catch {
      // non-blocking
    }
    const compiled = compileCustomLevelToLevelDef({
      id: rec.id,
      title: rec.title,
      editorData: rec.editorData,
    });
    onPlayLevel(compiled, rec);
  };

  const handleLike = async (rec: CommunityLevelRecord) => {
    if (!account) {
      setNotice('Sign in to like levels.');
      return;
    }
    try {
      const res = await onlineClient.toggleCommunityLevelLike(rec.id);
      setLevels((prev) =>
        prev.map((l) => (l.id === rec.id ? { ...l, likedByMe: res.liked, likesCount: res.likesCount } : l)),
      );
      if (!account.isGuest && account.emailVerified) {
        void toggleCommunityLevelLikeInFirestore(rec.id, Boolean(rec.likedByMe), rec.likesCount).catch(() => {});
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to like level.');
    }
  };

  const handleFavorite = async (rec: CommunityLevelRecord) => {
    if (!account) {
      setNotice('Sign in to favorite levels.');
      return;
    }
    try {
      const res = await onlineClient.toggleCommunityLevelFavorite(rec.id);
      setLevels((prev) =>
        prev.map((l) => (l.id === rec.id ? { ...l, favoritedByMe: res.favorited } : l)),
      );
      if (!account.isGuest && account.emailVerified) {
        void toggleFavoriteLevelInFirestore(rec.id, rec.title, Boolean(rec.favoritedByMe)).catch(() => {});
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to favorite level.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingLevel || !account) return;
    try {
      await onlineClient.submitModerationReport({
        targetType: 'level',
        targetId: reportingLevel.id,
        reason: reportReason,
        details: reportDetails,
      });
      if (!account.isGuest && account.emailVerified) {
        void submitContentReportToFirestore('level', reportingLevel.id, reportReason, reportDetails).catch(() => {});
      }
      setNotice(`Report submitted for "${reportingLevel.title}".`);
      setReportingLevel(null);
      setReportDetails('');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Report failed.');
    }
  };

  const shown = favoritesOnly ? levels.filter((l) => l.favoritedByMe) : levels;

  return (
    <ModalShell
      title={hi ? 'कम्युनिटी' : 'Community Levels'}
      ariaLabel="Community Levels Browser"
      maxWidthClass="max-w-[940px]"
      zIndexClass="z-50"
      closeLabel="Close Community Levels"
      headerRight={
        <button type="button" onClick={onOpenEditor} className={UI.btnPrimaryXs}>
          <PlusCircle className="w-3.5 h-3.5" />
          <span>{hi ? 'बनाएँ' : 'Create'}</span>
        </button>
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {/* Inline Search & Filters (no second header row) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[150px]">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2" />
            <input
              type="text"
              aria-label="Search community levels"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={hi ? 'खोजें...' : 'Search levels...'}
              className="w-full h-8 pl-8 pr-2.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#F8FAFC] placeholder-[#64748B] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          <select
            aria-label="Filter difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="h-8 px-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#CBD5E1]"
          >
            <option value="all">All</option>
            <option value="easy">Easy</option>
            <option value="normal">Normal</option>
            <option value="hard">Hard</option>
            <option value="extreme">Extreme</option>
          </select>
          <select
            aria-label="Sort community levels"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-8 px-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#CBD5E1]"
          >
            <option value="popular">Popular</option>
            <option value="liked">Liked</option>
            <option value="newest">Newest</option>
          </select>
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={favoritesOnly ? UI.btnPrimaryXs : UI.btnSecondarySm}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{hi ? 'पसंद' : 'Saved'}</span>
          </button>
        </div>

        {notice && (
          <div className="px-2.5 py-1.5 rounded-[8px] bg-[#1D1C31] border border-[#38BDF8]/40 text-[12px] text-[#E2E8F0]">
            {notice}
          </div>
        )}

        {!isOnline ? (
          <div className={`${UI.card} py-8 px-4 text-center`}>
            <WifiOff className="w-7 h-7 text-[#94A3B8] mx-auto mb-1.5" />
            <p className="text-[13px] font-semibold text-[#F8FAFC]">Online Connection Required</p>
            <p className="text-[12px] text-[#94A3B8] mt-0.5">
              Connect to browse levels. Local Level Creator works offline.
            </p>
          </div>
        ) : loading ? (
          <div className="py-8 text-center text-[13px] text-[#94A3B8]">Loading levels...</div>
        ) : shown.length === 0 ? (
          <div className={`${UI.card} py-8 px-4 text-center`}>
            <p className="text-[13px] font-semibold text-[#F8FAFC]">No Published Levels Yet</p>
            <p className="text-[12px] text-[#94A3B8] mt-0.5">Build, playtest, and publish your first level.</p>
            <button type="button" onClick={onOpenEditor} className={`${UI.btnPrimarySm} mt-2.5 mx-auto`}>
              Create a Level
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {shown.map((rec) => (
              <div key={rec.id} className={`${UI.card} p-2 flex flex-col justify-between gap-1.5`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold text-[#F8FAFC] truncate">{rec.title}</h3>
                    <div className="text-[12px] text-[#94A3B8] truncate">
                      {rec.authorUsername} · {rec.worldId}
                    </div>
                  </div>
                  <span className="h-[22px] px-1.5 rounded-full bg-[#0E0F1A] border border-white/[0.08] text-[12px] font-semibold uppercase text-[#38BDF8] inline-flex items-center shrink-0">
                    {rec.difficulty}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                  <div className="flex items-center gap-2.5 text-[12px] text-[#94A3B8]">
                    <span className="tabular-nums">{rec.playCount}p</span>
                    <button
                      type="button"
                      onClick={() => handleLike(rec)}
                      className={`inline-flex items-center gap-1 cursor-pointer ${rec.likedByMe ? 'text-[#FB7185]' : 'hover:text-white'}`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span>{rec.likesCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFavorite(rec)}
                      aria-label={`Favorite ${rec.title}`}
                      className={`cursor-pointer ${rec.favoritedByMe ? 'text-[#A78BFA]' : 'hover:text-white'}`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportingLevel(rec)}
                      aria-label={`Report ${rec.title}`}
                      className="hover:text-[#FDA4AF] cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => onHostCoopLevel(rec)} className={UI.btnSecondarySm}>
                      <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>Co-op</span>
                    </button>
                    <button type="button" onClick={() => handlePlay(rec)} className={UI.btnPrimaryXs}>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {reportingLevel && (
        <div className="fixed inset-0 z-60 bg-[#06060B]/80 flex items-center justify-center p-3">
          <form onSubmit={handleSubmitReport} className={`${UI.panel} max-w-[380px] p-3 flex flex-col gap-2`}>
            <h3 className="font-display text-[15px] font-bold text-[#F8FAFC]">
              Report: {reportingLevel.title}
            </h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as 'inappropriate' | 'impossible' | 'spam')}
              className="h-8 px-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#F8FAFC]"
            >
              <option value="inappropriate">Inappropriate</option>
              <option value="impossible">Impossible / Broken</option>
              <option value="spam">Spam</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value.slice(0, 300))}
              rows={2}
              placeholder="Optional details..."
              className="p-2 rounded-[8px] bg-[#0D0E18] border border-white/[0.1] text-[12px] text-[#F8FAFC]"
            />
            <div className="flex justify-end gap-1.5">
              <button type="button" onClick={() => setReportingLevel(null)} className={UI.btnSecondarySm}>
                Cancel
              </button>
              <button type="submit" className={UI.btnDangerSm}>
                Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </ModalShell>
  );
};
