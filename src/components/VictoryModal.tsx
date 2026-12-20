import React from 'react';
import { ArrowRight, RotateCcw, Star } from 'lucide-react';
import { LevelDefinition, SkinId } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

interface VictoryModalProps {
  isOpen: boolean;
  level: LevelDefinition;
  moves: number;
  pushes: number;
  stars: number;
  hasNextLevel: boolean;
  skinId: SkinId;
  onReplay: () => void;
  onNextLevel: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  isOpen,
  level,
  moves,
  pushes,
  stars,
  hasNextLevel,
  skinId,
  onReplay,
  onNextLevel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C241D]/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border border-[#DFD4C1] shadow-xl p-6 text-center">
        <div className="mx-auto w-24 h-24 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
          <CharacterSprite skin={skinId} direction="down" isVictory size={74} />
        </div>

        <h2 id="victory-title" className="font-display text-2xl font-bold text-[#2C241D]">
          第 {level.index} 关完成！
        </h2>
        <p className="text-sm text-[#6E5F50] mt-1">
          {level.title} · 全部箱子已稳稳归位
        </p>

        <div className="flex items-center justify-center gap-2 my-5" aria-label={`获得 ${stars} 颗星`}>
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`w-8 h-8 transition-transform duration-200 ${
                s <= stars
                  ? 'fill-amber-400 text-amber-500 scale-105'
                  : 'text-[#DDD2C0]'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 py-3 px-4 rounded-xl bg-[#F4EFE4] border border-[#E6DCCB] mb-6">
          <div>
            <div className="text-xs text-[#6E5F50]">总步数</div>
            <div className="font-mono-num text-lg font-bold text-[#2C241D] mt-0.5">{moves}</div>
          </div>
          <div className="border-x border-[#DFD4C1]">
            <div className="text-xs text-[#6E5F50]">推箱次数</div>
            <div className="font-mono-num text-lg font-bold text-[#2C241D] mt-0.5">{pushes}</div>
          </div>
          <div>
            <div className="text-xs text-[#6E5F50]">三星标准</div>
            <div className="font-mono-num text-lg font-bold text-emerald-700 mt-0.5">
              ≤ {level.parMoves + 3}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#D8CCB8] bg-white text-[#2C241D] text-sm font-medium hover:bg-[#F7F2E9] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <RotateCcw className="w-4 h-4" />
            再玩一次
          </button>
          {hasNextLevel && (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              下一关
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
