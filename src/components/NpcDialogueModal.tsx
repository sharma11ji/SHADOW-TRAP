import React, { useState } from 'react';
import { MessageSquare, ShoppingBag, Sparkles } from 'lucide-react';
import { OPEN_WORLD_QUESTS } from '../game/openWorldData';
import {
  applyDialogueChoice,
  buyShopItem,
  createDefaultOpenWorldSave,
  getReputationTier,
  ITEM_BY_ID,
  sellShopItem,
} from '../game/openWorldSystems';
import type { DialogueChoiceDef, NpcDef } from '../game/openWorldTypes';
import type { SaveData } from '../game/types';
import { CurrencyChips, ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface NpcDialogueModalProps {
  npc: NpcDef;
  save: SaveData;
  isNight: boolean;
  onSaveChanged: (nextSave: SaveData) => void;
  onOpenForge: () => void;
  onClose: () => void;
}

export const NpcDialogueModal: React.FC<NpcDialogueModalProps> = ({
  npc,
  save,
  isNight,
  onSaveChanged,
  onOpenForge,
  onClose,
}) => {
  const isHi = save.language === 'hi';
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const [replyText, setReplyText] = useState<string>(
    isHi ? npc.hindiGreeting : isNight ? npc.greetingNight : npc.greetingDay,
  );
  const [showShop, setShowShop] = useState(false);

  const rep = ow.npcReputation[npc.id] ?? 0;
  const repTier = getReputationTier(rep);

  const visibleChoices = npc.choices.filter((c) => {
    if (c.requireNight && !isNight) return false;
    if (c.requireQuestActive) {
      const rt = ow.quests[c.requireQuestActive];
      if (!rt || rt.status !== 'ready_to_turn_in') return false;
    }
    if (c.acceptQuestId && ow.quests[c.acceptQuestId]) {
      return false;
    }
    return true;
  });

  const handleChoice = (choice: DialogueChoiceDef) => {
    if (choice.openForge) {
      onClose();
      onOpenForge();
      return;
    }
    if (choice.openShop) {
      setShowShop(true);
      setReplyText(isHi ? choice.hindiResponse : choice.response);
      return;
    }
    const res = applyDialogueChoice(save, npc.id, choice, OPEN_WORLD_QUESTS, isNight);
    onSaveChanged(res.nextSave);
    setReplyText(`${isHi ? choice.hindiResponse : choice.response} ${res.message !== choice.response ? `(${res.message})` : ''}`);
  };

  const handleBuy = (itemId: string) => {
    const res = buyShopItem(save, itemId);
    if (res.success) {
      onSaveChanged(res.nextSave);
      setReplyText(`Purchased ${ITEM_BY_ID[itemId]?.name}!`);
    } else if (res.reason) {
      setReplyText(res.reason);
    }
  };

  const handleSell = (itemId: string) => {
    const res = sellShopItem(save, itemId);
    if (res.success) {
      onSaveChanged(res.nextSave);
      setReplyText(`Sold ${ITEM_BY_ID[itemId]?.name} for +${ITEM_BY_ID[itemId]?.sellCoins} Coins!`);
    }
  };

  const sellableItems = Object.entries(ow.inventory)
    .filter(([id, qty]) => qty > 0 && (ITEM_BY_ID[id]?.sellCoins ?? 0) > 0)
    .map(([id, qty]) => ({ def: ITEM_BY_ID[id], qty }));

  return (
    <ModalShell
      title={isHi ? npc.hindiName : npc.name}
      testId="npc-dialogue-modal"
      maxWidthClass="max-w-[660px]"
      zIndexClass="z-50"
      closeLabel="Close Dialogue"
      headerRight={
        <CurrencyChips
          coins={save.totalCoins}
          extra={
            <span className={`${UI.chip} text-[#A78BFA] hidden sm:inline-flex`}>
              {repTier.label}
            </span>
          }
        />
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <div className={`${UI.card} p-2.5 flex items-start gap-2.5`}>
          <div
            className="w-9 h-9 rounded-[8px] flex items-center justify-center border border-white/20 shrink-0"
            style={{ backgroundColor: npc.cloakColor }}
          >
            <MessageSquare className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-[12px] text-[#38BDF8] font-semibold">
              {npc.title} · {npc.role.replace('_', ' ')}
            </div>
            <p className="text-[13px] text-[#F8FAFC] leading-snug mt-0.5">“{replyText}”</p>
          </div>
        </div>

        {!showShop ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {visibleChoices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                data-testid={`npc-choice-${choice.id}`}
                onClick={() => handleChoice(choice)}
                className={`min-h-[38px] px-3 py-1.5 rounded-[8px] border text-left text-[13px] font-semibold flex items-center justify-between gap-2 cursor-pointer active:scale-[0.97] transition-all ${
                  choice.storyDecision
                    ? 'bg-[#1D1C31] hover:bg-[#25233E] border-[#7C3AED] text-[#F8FAFC]'
                    : choice.completeQuestId
                      ? 'bg-[#162032] hover:bg-[#1C2A42] border-[#38BDF8]/60 text-[#F8FAFC]'
                      : 'bg-[#181A29] hover:bg-[#23263A] border-white/[0.08] text-[#E2E8F0]'
                }`}
              >
                <span className="truncate">{isHi ? choice.hindiText : choice.text}</span>
                {choice.storyDecision && <Sparkles className="w-4 h-4 text-[#A78BFA] shrink-0" />}
              </button>
            ))}
            <button type="button" onClick={onClose} className={`${UI.btnSecondary} w-full`}>
              {isHi ? 'विदा लें' : 'Farewell'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="text-[12px] font-semibold text-[#38BDF8] flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" /> Merchant Wares
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(npc.shopItemIds ?? []).map((id) => {
                const item = ITEM_BY_ID[id];
                if (!item || !item.buyCoins) return null;
                return (
                  <div key={id} className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#F8FAFC] truncate">{item.name}</div>
                    </div>
                    <button type="button" onClick={() => handleBuy(id)} className={UI.btnPrimaryXs}>
                      {item.buyCoins}c
                    </button>
                  </div>
                );
              })}
            </div>

            {sellableItems.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                {sellableItems.slice(0, 4).map(({ def, qty }) => (
                  <div key={def.id} className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px]">
                    <span className="text-[#CBD5E1] truncate">{def.name} ×{qty}</span>
                    <button type="button" onClick={() => handleSell(def.id)} className={UI.btnAccentBlueXs}>
                      +{def.sellCoins}c
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button type="button" onClick={() => setShowShop(false)} className={`${UI.btnSecondary} w-full`}>
              Back
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
