import React from 'react';
import { DRILL_SCENARIOS } from '../constants';
import { DrillScenario } from '../types';

interface DrillSelectorProps {
  activeDrill: DrillScenario;
  completedIds: string[];
  onSelectDrill: (drillId: string) => void;
  onResetDrill: () => void;
  renderCompactBall: (num: number) => React.ReactNode;
}

export const DrillSelector: React.FC<DrillSelectorProps> = ({
  activeDrill,
  completedIds,
  onSelectDrill,
  onResetDrill,
  renderCompactBall,
}) => {
  return (
    <section
      aria-label="复杂球型残局特训选题"
      className="rounded-2xl bg-gradient-to-b from-[#131C26] to-[#0D141C] border border-slate-800/90 px-3.5 py-2.5 shadow-xl flex flex-col gap-2"
    >
      <div className="flex items-center gap-1.5 flex-wrap">
        {DRILL_SCENARIOS.map((drill) => {
          const selected = drill.id === activeDrill.id;
          const cleared = completedIds.includes(drill.id);
          const diffClass =
            drill.difficulty === '大师'
              ? 'text-rose-300 bg-rose-500/15'
              : drill.difficulty === '困难'
                ? 'text-amber-300 bg-amber-500/15'
                : 'text-sky-300 bg-sky-500/15';
          return (
            <button
              key={drill.id}
              type="button"
              onClick={() => onSelectDrill(drill.id)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                selected
                  ? 'bg-emerald-600/20 border-emerald-500/60 text-white shadow-sm'
                  : 'bg-[#090E14]/80 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {cleared && (
                <span className="text-emerald-400 font-bold" title="已通关">
                  ✓
                </span>
              )}
              <span>{drill.title}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${diffClass}`}>
                {drill.difficulty}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap pt-1 border-t border-slate-800/80 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-slate-400 whitespace-nowrap">目标球</span>
          <div className="flex items-center gap-1">
            {activeDrill.targetNums.map(renderCompactBall)}
          </div>
          {activeDrill.blockerNums.length > 0 && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-rose-300/90 whitespace-nowrap">障碍球勿进</span>
              <div className="flex items-center gap-1 opacity-85">
                {activeDrill.blockerNums.map(renderCompactBall)}
              </div>
            </>
          )}
          <span className="text-slate-600">·</span>
          <span className="text-slate-300 font-mono-num whitespace-nowrap">
            完美 ≤ {activeDrill.parShots} 杆 · 上限 {activeDrill.maxShots} 杆
          </span>
        </div>

        <button
          type="button"
          onClick={onResetDrill}
          className="px-2.5 py-1 rounded-lg bg-[#17202A] border border-slate-700 text-[11px] font-medium text-slate-200 hover:bg-[#1E2A36] transition-colors whitespace-nowrap"
        >
          重摆本题
        </button>
      </div>
    </section>
  );
};
