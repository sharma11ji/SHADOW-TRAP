import React, { useState } from 'react';
import {
  Flag,
  HeartHandshake,
  MessageSquare,
  Send,
  ShieldAlert,
  Swords,
  Trophy,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  EMOTE_LIST,
  QUICK_CHAT_PRESETS,
  type ChatMessage,
  type MultiplayerRoomState,
} from '../game/onlineTypes';
import type { Language } from '../game/types';
import { onlineClient, type WsConnectionStatus } from '../services/onlineClient';

interface MultiplayerHudOverlayProps {
  room: MultiplayerRoomState;
  localUid: string;
  wsStatus: WsConnectionStatus;
  language: Language;
  chatMessages: ChatMessage[];
  mutedUids: string[];
  blockedUids: string[];
  onToggleMute: (uid: string) => void;
  onToggleBlock: (uid: string) => void;
  onReturnToLobby: () => void;
  onLeaveMatch: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const MultiplayerHudOverlay: React.FC<MultiplayerHudOverlayProps> = ({
  room,
  localUid,
  wsStatus,
  language,
  chatMessages,
  mutedUids,
  blockedUids,
  onToggleMute,
  onToggleBlock,
  onReturnToLobby,
  onLeaveMatch,
}) => {
  const hi = language === 'hi';
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const isPvp = room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2';
  const isBossRaid = room.mode === 'boss_raid';
  const isOwner = room.ownerUid === localUid;
  const me = room.players.find((p) => p.uid === localUid) ?? null;
  const nearbyDowned = isBossRaid
    ? room.players.find(
        (p) =>
          p.uid !== localUid &&
          p.downed &&
          me &&
          Math.hypot(p.x - me.x, p.y - me.y) < 130,
      )
    : null;

  const visibleChat = chatMessages
    .filter(
      (m) =>
        m.channel === room.code &&
        !blockedUids.includes(m.senderUid) &&
        !mutedUids.includes(m.senderUid),
    )
    .slice(-30);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onlineClient.sendChat(chatText.trim(), room.code, 'text');
    setChatText('');
  };

  const handleReportMessage = async (msg: ChatMessage) => {
    try {
      await onlineClient.submitModerationReport({
        targetType: 'chat',
        targetId: msg.senderUid,
        reason: 'harassment',
        details: `Reported chat message: ${msg.text.slice(0, 120)}`,
      });
      setReportNotice(hi ? 'रिपोर्ट भेजी गई।' : `Reported ${msg.senderName}.`);
      window.setTimeout(() => setReportNotice(null), 2500);
    } catch {
      // ignore
    }
  };

  const team1Kills = room.players.filter((p) => p.team === 1).reduce((a, b) => a + b.kills, 0);
  const team2Kills = room.players.filter((p) => p.team === 2).reduce((a, b) => a + b.kills, 0);
  const myReward = room.rewardsByUid?.[localUid] ?? null;

  return (
    <>
      {/* Top Center Authoritative Multiplayer Banner */}
      <div
        className="fixed top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex flex-col items-center gap-1.5 w-[min(94vw,640px)]"
        data-testid="multiplayer-hud"
      >
        <div className="pointer-events-auto px-3 py-1.5 rounded-lg bg-[#08131B]/90 border border-[#244053] shadow-lg flex flex-wrap items-center justify-center gap-2.5 text-xs text-white">
          <span className="font-mono font-bold text-[#F4B942]">{room.code}</span>
          <span className="text-[#8CA6B7]">·</span>
          {isPvp && (
            <span className="inline-flex items-center gap-2 font-bold">
              <span className="text-[#93C5FD]">T1: {team1Kills}</span>
              <Swords className="w-3.5 h-3.5 text-[#F4B942]" />
              <span className="text-[#FDA4AF]">T2: {team2Kills}</span>
            </span>
          )}
          {isBossRaid && (
            <span className="font-bold text-[#F5D0FE]">
              {room.boss?.name ?? 'Raid Boss'}
            </span>
          )}
          {!isPvp && !isBossRaid && (
            <span className="font-bold text-[#6EE7B7]">
              {hi ? 'को-ऑप सत्र' : 'Co-op'} ({room.players.filter((p) => p.reachedExit).length}/{room.players.length})
            </span>
          )}
          <span className="text-[#8CA6B7]">·</span>
          <span className="font-mono font-bold text-[#FDE68A]">{formatClock(room.matchTimer)}</span>
          <span className="text-[#8CA6B7]">·</span>
          {wsStatus === 'connected' ? (
            <span className="inline-flex items-center gap-1 text-[#34D399] font-semibold">
              <Wifi className="w-3 h-3" />
              {me?.pingMs ? `${me.pingMs}ms` : 'LIVE'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[#FB7185] font-semibold">
              <WifiOff className="w-3 h-3" />
              {wsStatus === 'reconnecting' ? 'Reconnecting…' : 'Offline'}
            </span>
          )}
          <button
            type="button"
            data-testid="leave-mp-match-btn"
            onClick={onLeaveMatch}
            className="ml-1 px-2 py-0.5 rounded bg-[#3B1722] hover:bg-[#521D2E] text-[#FECDD3] text-[10px] font-bold cursor-pointer"
          >
            {hi ? 'बाहर' : 'Leave'}
          </button>
        </div>

        {/* Shared Authoritative Boss Raid Health Bar */}
        {isBossRaid && room.boss && (
          <div className="w-full max-w-md px-3 py-1.5 rounded-lg bg-[#0B141D]/90 border border-[#5B21B6]/70">
            <div className="flex justify-between text-[11px] font-bold mb-1">
              <span className="text-[#F5D0FE]">
                {room.boss.name} · Phase {room.boss.phase}
              </span>
              <span className="font-mono text-[#E9D5FF]">
                {Math.max(0, Math.ceil(room.boss.hp))} / {room.boss.maxHp}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#170F26] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, (room.boss.hp / Math.max(1, room.boss.maxHp)) * 100))}%`,
                  background: `linear-gradient(90deg, ${room.boss.accentColor}, #F43F5E)`,
                }}
              />
            </div>
          </div>
        )}

        {/* Squad / Duelist Compact HP Strip */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {room.players.map((p) => {
            const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
            return (
              <div
                key={p.uid}
                className={`px-2 py-1 rounded bg-[#08131B]/85 border text-[10px] flex items-center gap-1.5 ${
                  p.uid === localUid
                    ? 'border-[#F4B942]'
                    : p.downed
                      ? 'border-[#EF4444]'
                      : 'border-[#223B4D]'
                }`}
              >
                <span className="font-bold text-white max-w-[78px] truncate">{p.username}</span>
                <div className="w-12 h-1.5 rounded-full bg-[#1E293B] overflow-hidden">
                  <div
                    className={`h-full ${
                      p.downed
                        ? 'bg-[#EF4444]'
                        : isPvp && p.team === 2
                          ? 'bg-[#FB7185]'
                          : 'bg-[#34D399]'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                {p.downed && <span className="text-[#FCA5A5] font-bold">DOWN</span>}
                {p.reconnecting && <span className="text-[#FBBF24]">⟳</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile & Desktop Revive Prompt when near downed ally */}
      {nearbyDowned && room.status === 'playing' && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={() => onlineClient.sendReviveTick()}
            className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#34D399] text-[#052E16] font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer"
          >
            <HeartHandshake className="w-4 h-4" />
            {hi
              ? `${nearbyDowned.username} को रिवाइव करें (E दबाएँ)`
              : `Revive ${nearbyDowned.username} (Hold E / Tap)`}
          </button>
        </div>
      )}

      {/* Floating Emote + Chat Toggle Controls (Right Middle/Bottom Safe Area) */}
      {room.status === 'playing' && (
        <div className="fixed right-3 top-16 z-30 flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1 bg-[#08131B]/90 border border-[#243E50] rounded-lg p-1">
            {EMOTE_LIST.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => onlineClient.sendEmote(em.id)}
                title={em.label}
                className="w-7 h-7 rounded hover:bg-[#183040] text-sm flex items-center justify-center cursor-pointer"
              >
                {em.symbol}
              </button>
            ))}
            <button
              type="button"
              data-testid="toggle-ingame-chat-btn"
              onClick={() => setChatOpen((v) => !v)}
              className="px-2.5 h-7 rounded bg-[#142B3B] hover:bg-[#1E3F57] text-[#7DD3FC] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{hi ? 'चैट' : 'Chat'}</span>
            </button>
          </div>

          {chatOpen && (
            <div className="w-72 sm:w-80 bg-[#08131B]/95 border border-[#2A495E] rounded-xl shadow-2xl p-2.5 flex flex-col gap-2 text-xs text-white">
              <div className="flex items-center justify-between border-b border-[#1D3241] pb-1.5">
                <span className="font-bold text-[#7DD3FC]">{hi ? 'लाइव मैच चैट' : 'Live Match Chat'}</span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="text-[#8CA6B7] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1">
                {visibleChat.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-1.5 leading-snug">
                    <div>
                      {m.kind === 'system' ? (
                        <span className="text-[#93C5FD] italic">{m.text}</span>
                      ) : (
                        <>
                          <span className="font-bold text-[#FDE68A]">{m.senderName}: </span>
                          <span className="text-[#E2E8F0]">{m.text}</span>
                        </>
                      )}
                    </div>
                    {m.senderUid !== localUid && m.kind !== 'system' && (
                      <div className="flex items-center gap-1 shrink-0 text-[10px]">
                        <button
                          type="button"
                          onClick={() => onToggleMute(m.senderUid)}
                          className="text-[#8CA6B7] hover:text-white cursor-pointer"
                          title="Mute player"
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleBlock(m.senderUid)}
                          className="text-[#FB7185] hover:text-white cursor-pointer"
                          title="Block player"
                        >
                          B
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportMessage(m)}
                          className="text-[#FBBF24] hover:text-white cursor-pointer"
                          title="Report message"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {reportNotice && <div className="text-[10px] text-[#6EE7B7]">{reportNotice}</div>}

              <div className="flex flex-wrap gap-1">
                {QUICK_CHAT_PRESETS.slice(0, 4).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onlineClient.sendChat(hi ? q.textHi : q.text, room.code, 'quick')}
                    className="px-1.5 py-0.5 rounded bg-[#132633] hover:bg-[#1E3B4F] text-[10px] text-[#CBE0ED] cursor-pointer"
                  >
                    {hi ? q.textHi : q.text}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-1.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={180}
                  placeholder={hi ? 'संदेश…' : 'Message…'}
                  className="flex-1 px-2 py-1 rounded bg-[#050D13] border border-[#233D4F] text-white text-xs"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-[#38BDF8] text-[#081219] font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Authoritative Match Finished Summary Modal */}
      {room.status === 'finished' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          data-testid="mp-match-result-modal"
        >
          <div className="w-full max-w-xl bg-[#0B161E] border border-[#2E4D61] rounded-xl p-5 space-y-4 text-white shadow-2xl">
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1C2E3C] text-[#F4B942] text-xs font-bold">
                <Trophy className="w-4 h-4" />
                {isPvp
                  ? room.winnerTeam && me?.team === room.winnerTeam
                    ? hi ? 'विजय!' : 'VICTORY!'
                    : room.winnerTeam === null
                      ? hi ? 'ड्रॉ!' : 'DRAW MATCH'
                      : hi ? 'पराजय' : 'DEFEAT'
                  : room.winnerTeam === 1
                    ? hi ? 'मिशन सफल!' : 'TEAM VICTORY!'
                    : hi ? 'मिशन विफल' : 'SQUAD DEFEATED'}
              </div>
              <h2 className="text-xl font-extrabold">{room.finishReason || 'Match Complete'}</h2>
            </div>

            {myReward && (
              <div className="p-3 rounded-lg bg-[#0F2230] border border-[#285069] flex flex-wrap items-center justify-center gap-4 text-xs font-bold">
                <span className="text-[#FDE68A]">+{myReward.coins} Coins</span>
                <span className="text-[#DDD6FE]">+{myReward.gems} Gems</span>
                <span className="text-[#93C5FD]">+{myReward.xp} XP</span>
                {isPvp && (
                  <span className={myReward.ratingDelta >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'}>
                    ELO {myReward.ratingDelta >= 0 ? `+${myReward.ratingDelta}` : myReward.ratingDelta} ({myReward.newRating})
                  </span>
                )}
              </div>
            )}

            <div className="rounded-lg bg-[#081219] border border-[#1E3342] overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#0D1C26] text-[#8CA6B7]">
                  <tr>
                    <th className="px-3 py-2">{hi ? 'खिलाड़ी' : 'Player'}</th>
                    {isPvp ? (
                      <>
                        <th className="px-3 py-2">Team</th>
                        <th className="px-3 py-2 text-right">K / D</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2 text-right">Boss DMG</th>
                        <th className="px-3 py-2 text-right">Revives</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182B38]">
                  {room.players.map((p) => (
                    <tr key={p.uid} className={p.uid === localUid ? 'bg-[#132938]' : ''}>
                      <td className="px-3 py-2 font-bold">{p.username}</td>
                      {isPvp ? (
                        <>
                          <td className="px-3 py-2">Team {p.team}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {p.kills} / {p.deaths}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2 text-right font-mono text-[#F5D0FE]">{p.bossDamage}</td>
                          <td className="px-3 py-2 text-right font-mono text-[#6EE7B7]">{p.revives}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {isOwner ? (
                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="px-4 py-2 rounded-lg bg-[#F4B942] hover:bg-[#FACC5A] text-[#091117] font-bold text-xs cursor-pointer"
                >
                  {hi ? 'रूम लॉबी में लौटें' : 'Return to Room Lobby'}
                </button>
              ) : (
                <span className="text-xs text-[#8CA6B7] mr-auto flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Waiting for host to return to lobby…
                </span>
              )}
              <button
                type="button"
                onClick={onLeaveMatch}
                className="px-4 py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-white font-bold text-xs cursor-pointer"
              >
                {hi ? 'रूम छोड़ें' : 'Leave Room'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
