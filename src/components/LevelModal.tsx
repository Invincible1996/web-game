import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import { DIFFICULTIES, LEVELS } from '../data/levels';
import { DifficultyId, ProgressMap } from '../types/game';

interface LevelModalProps {
  isOpen: boolean;
  currentLevelId: string;
  progress: ProgressMap;
  onSelectLevel: (levelId: string) => void;
  onClose: () => void;
}

export const LevelModal: React.FC<LevelModalProps> = ({
  isOpen,
  currentLevelId,
  progress,
  onSelectLevel,
  onClose,
}) => {
  const currentLevel = LEVELS.find((l) => l.id === currentLevelId) ?? LEVELS[0];
  const [selectedTab, setSelectedTab] = useState<DifficultyId>(currentLevel.difficulty);

  if (!isOpen) return null;

  const filteredLevels = LEVELS.filter((l) => l.difficulty === selectedTab);
  const activeMeta = DIFFICULTIES.find((d) => d.id === selectedTab) ?? DIFFICULTIES[0];

  const totalStars = Object.values(progress).reduce((sum, rec) => sum + rec.stars, 0);
  const clearedCount = Object.keys(progress).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C241D]/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-modal-title"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#FFFDF9] border border-[#DFD4C1] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EDE4D5]">
          <div>
            <h2 id="level-modal-title" className="font-display text-xl font-bold text-[#2C241D]">
              关卡目录
            </h2>
            <p className="text-xs text-[#6E5F50] mt-0.5 font-mono-num">
              已通关 {clearedCount}/{LEVELS.length} 关 · 累计星数 {totalStars}/{LEVELS.length * 3}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭关卡目录"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#6E5F50] hover:bg-[#F3ECE0] hover:text-[#2C241D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#EFE8DA]">
            {DIFFICULTIES.map((diff) => {
              const active = diff.id === selectedTab;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setSelectedTab(diff.id)}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    active
                      ? 'bg-white text-[#2C241D] shadow-sm'
                      : 'text-[#6E5F50] hover:text-[#2C241D]'
                  }`}
                >
                  {diff.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[#6E5F50] mt-3">{activeMeta.description}</p>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[58vh] overflow-y-auto">
          {filteredLevels.map((lvl) => {
            const record = progress[lvl.id];
            const isCurrent = lvl.id === currentLevelId;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => {
                  onSelectLevel(lvl.id);
                  onClose();
                }}
                className={`text-left p-4 rounded-xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  isCurrent
                    ? 'bg-emerald-50/75 border-emerald-500 shadow-sm'
                    : 'bg-white border-[#E5DBC9] hover:border-[#C7B79E] hover:bg-[#FCF9F3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-base text-[#2C241D]">
                    {String(lvl.index).padStart(2, '0')}. {lvl.title}
                  </span>
                  <div className="flex items-center gap-0.5" aria-label={`评价 ${record?.stars ?? 0} 星`}>
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          record && s <= record.stars
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-[#D6CBB8]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2 text-xs text-[#6E5F50] font-mono-num">
                  <span>标准步数 {lvl.parMoves}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {record ? `最佳 ${record.bestMoves} 步` : '尚未通关'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
