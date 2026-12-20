import React from 'react';
import { Check, X } from 'lucide-react';
import { CHARACTER_SKINS } from '../data/skins';
import { SkinId } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

interface SkinModalProps {
  isOpen: boolean;
  activeSkinId: SkinId;
  onSelectSkin: (skinId: SkinId) => void;
  onClose: () => void;
}

export const SkinModal: React.FC<SkinModalProps> = ({
  isOpen,
  activeSkinId,
  onSelectSkin,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C241D]/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="skin-modal-title"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#FFFDF9] border border-[#DFD4C1] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EDE4D5]">
          <div>
            <h2 id="skin-modal-title" className="font-display text-xl font-bold text-[#2C241D]">
              选择萌宠皮肤
            </h2>
            <p className="text-sm text-[#6E5F50] mt-0.5">
              每位小伙伴都有专属造型与配套木箱涂装
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭皮肤选择"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#6E5F50] hover:bg-[#F3ECE0] hover:text-[#2C241D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[70vh] overflow-y-auto">
          {CHARACTER_SKINS.map((skin) => {
            const selected = skin.id === activeSkinId;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => {
                  onSelectSkin(skin.id);
                  onClose();
                }}
                className={`group text-left p-4 rounded-xl border transition-all duration-150 flex items-center gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  selected
                    ? 'bg-emerald-50/75 border-emerald-500 shadow-sm'
                    : 'bg-white border-[#E5DBC9] hover:border-[#C7B79E] hover:bg-[#FCF9F3]'
                }`}
              >
                <div
                  className="w-16 h-16 rounded-xl flex items-center justify-center shrink-0 border border-black/5"
                  style={{ backgroundColor: skin.surfaceTint }}
                >
                  <CharacterSprite
                    skin={skin.id}
                    direction="down"
                    isVictory={selected}
                    size={54}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-base text-[#2C241D] truncate">
                      {skin.name}
                    </span>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        使用中
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#6E5F50] mt-0.5 truncate">
                    {skin.subtitle}
                  </p>
                  <div className="flex items-center gap-2 mt-2 text-xs text-[#8C7B68]">
                    <span
                      className="w-3 h-3 rounded-sm inline-block shrink-0 border border-black/15"
                      style={{ backgroundColor: skin.crateTint }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{skin.trait}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
