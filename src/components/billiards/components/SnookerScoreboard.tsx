import React from 'react';
import { Bot, Flag, User } from 'lucide-react';
import { SNOOKER_COLOR_ORDER, SNOOKER_COLOR_SPOTS } from '../constants';
import { PlayPhase, SnookerColorNum, SnookerHud, TurnOwner } from '../types';
import {
  getSnookerBallName,
  getSnookerTargetLabel,
  isLegalSnookerTarget,
  isSnookerColor,
  isSnookerRed,
} from '../utils';

interface SnookerScoreboardProps {
  snookerHud: SnookerHud;
  turn: TurnOwner;
  phase: PlayPhase;
  pocketedSnapshot: number[];
  onNominateColor?: (colorNum: SnookerColorNum) => void;
  onSelectFreeBall?: (ballNum: number) => void;
  onConcede?: () => void;
}

export const SnookerScoreboard: React.FC<SnookerScoreboardProps> = ({
  snookerHud,
  turn,
  phase,
  pocketedSnapshot,
  onNominateColor,
  onSelectFreeBall,
  onConcede,
}) => {
  const diff = snookerHud.playerScore - snookerHud.aiScore;
  const isSnookeredScore =
    !snookerHud.respottedBlack && Math.abs(diff) > snookerHud.remainingPoints;
  const breakBallsTail = snookerHud.breakBalls.slice(-18);
  const canPlayerNominate =
    turn === 'player' && phase === 'aiming' && !snookerHud.freeBall && snookerHud.target === 'color';
  const canPlayerPickFreeBall = turn === 'player' && phase === 'aiming' && snookerHud.freeBall;

  return (
    <section
      aria-label="斯诺克实时记分牌"
      className="rounded-2xl obsidian-glass overflow-hidden relative"
    >
      {/* Brushed champagne-gold hairline top accent */}
      <div className="h-[1.5px] w-full champagne-divider" />

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5">
        {/* Left Wing: Player */}
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl border transition-colors min-w-0 ${
            turn === 'player'
              ? 'bg-emerald-500/10 border-emerald-500/45 shadow-[inset_0_0_16px_rgba(16,185,129,0.08)]'
              : 'bg-[#090E14]/75 border-slate-800/80'
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              aria-hidden="true"
              className={`text-[10px] transition-opacity shrink-0 ${
                turn === 'player'
                  ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.85)] opacity-100'
                  : 'text-slate-600 opacity-30'
              }`}
            >
              ▶
            </span>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-slate-100 whitespace-nowrap">
              <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              你
            </span>
            <span
              className={`hidden sm:inline text-[10px] font-medium whitespace-nowrap ${
                turn === 'player' ? 'text-emerald-300' : 'text-slate-500'
              }`}
            >
              {turn === 'player' ? '出杆中' : '待机'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {turn === 'player' && snookerHud.currentBreak > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono-num font-bold border whitespace-nowrap ${
                  snookerHud.currentBreak >= 50
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                }`}
              >
                +{snookerHud.currentBreak}
              </span>
            )}
            <div
              className={`min-w-[48px] sm:min-w-[56px] px-2 sm:px-2.5 py-0.5 rounded-lg bg-[#070B10] border text-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] ${
                turn === 'player' ? 'border-emerald-500/50' : 'border-slate-800'
              }`}
            >
              <span className="font-mono-num text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none">
                {snookerHud.playerScore}
              </span>
            </div>
          </div>
        </div>

        {/* Center Console: Telemetry + Visual Ball Rack */}
        <div className="flex flex-col items-center gap-1 px-1">
          <div className="flex items-center gap-1.5 text-[11px] flex-wrap justify-center">
            <span
              className={`px-1.5 py-0.5 rounded font-mono-num font-semibold border whitespace-nowrap leading-none ${
                diff > 0
                  ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30'
                  : diff < 0
                    ? 'bg-amber-500/12 text-amber-300 border-amber-500/30'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700'
              }`}
            >
              {diff > 0 ? `领先 ${diff}` : diff < 0 ? `落后 ${Math.abs(diff)}` : '平分'}
            </span>
            <span className="text-slate-400 font-mono-num whitespace-nowrap">
              台面 <strong className="text-slate-100">{snookerHud.remainingPoints}</strong>
            </span>
            {snookerHud.respottedBlack ? (
              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold whitespace-nowrap leading-none">
                争黑
              </span>
            ) : (
              isSnookeredScore && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold whitespace-nowrap leading-none">
                  已超分
                </span>
              )
            )}
            {snookerHud.freeBall && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/45 font-semibold whitespace-nowrap leading-none">
                自由球
              </span>
            )}
            {snookerHud.touchingBallNames.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-400/40 font-semibold whitespace-nowrap leading-none">
                贴球:{snookerHud.touchingBallNames.join('/')}
              </span>
            )}
            {phase !== 'game-over' && onConcede && (
              <button
                type="button"
                onClick={onConcede}
                title="主动认输并结束本局"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors whitespace-nowrap leading-none ${
                  diff < 0 && isSnookeredScore
                    ? 'bg-rose-500/20 text-rose-200 border-rose-400/50 hover:bg-rose-500/30'
                    : 'bg-slate-800/75 text-slate-400 border-slate-700/80 hover:text-rose-300 hover:border-rose-500/40'
                }`}
              >
                <Flag className="w-2.5 h-2.5" />
                认输
              </button>
            )}
          </div>

          {/* Visual Snooker Ball Rack */}
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full obsidian-well">
            {/* Red Ball Stack */}
            <div
              title={`剩余红球 ${snookerHud.remainingReds} 颗`}
              className={`flex items-center gap-1 px-1 py-0.5 rounded-md transition-all ${
                snookerHud.target === 'red'
                  ? 'ring-1 ring-emerald-400/90 bg-emerald-500/12'
                  : snookerHud.remainingReds === 0
                    ? 'opacity-30'
                    : 'opacity-85'
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0 shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.55)] relative"
                style={{
                  background:
                    'radial-gradient(circle at 32% 30%, #F87171 0%, #DC2626 55%, #7F1D1D 100%)',
                }}
              />
              <span className="font-mono-num text-[11px] font-bold text-slate-200">
                ×{snookerHud.remainingReds}
              </span>
            </div>

            <span aria-hidden="true" className="w-px h-3.5 bg-slate-700/80" />

            {/* 6 Color Spheres */}
            <div className="flex items-center gap-1">
              {SNOOKER_COLOR_ORDER.map((num) => {
                const spot = SNOOKER_COLOR_SPOTS[num];
                const pocketed = pocketedSnapshot.includes(num);
                const isNominated = snookerHud.nominatedColor === num;
                const isFreeSelected = snookerHud.freeBallNum === num;
                const isExactTarget = snookerHud.target === num || isNominated || isFreeSelected;
                const isSelectableNomination = canPlayerNominate && !pocketed;
                const isSelectableFree =
                  canPlayerPickFreeBall && !pocketed && !isLegalSnookerTarget(num, snookerHud.target);
                const isInteractive = isSelectableNomination || isSelectableFree;

                return (
                  <button
                    key={num}
                    type="button"
                    disabled={!isInteractive}
                    onClick={() => {
                      if (isSelectableNomination) onNominateColor?.(num);
                      else if (isSelectableFree) onSelectFreeBall?.(num);
                    }}
                    title={`${spot.name} (${num}分)${
                      pocketed
                        ? ' · 已清袋'
                        : isSelectableNomination
                          ? ' · 点击指定为目标彩球'
                          : isSelectableFree
                            ? ' · 点击指定为自由球'
                            : ''
                    }`}
                    className={`w-[18px] h-[18px] rounded-full inline-flex items-center justify-center text-[10px] font-mono-num font-extrabold relative transition-all select-none ${
                      pocketed
                        ? 'opacity-20 border border-dashed border-slate-600 text-slate-500 bg-slate-900'
                        : isExactTarget
                          ? 'scale-110 ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.55)] text-white'
                          : isInteractive
                            ? 'ring-1 ring-emerald-400/85 hover:scale-110 cursor-pointer text-white shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.45)]'
                            : 'text-white/95 shadow-[inset_-1px_-2px_3px_rgba(0,0,0,0.5)]'
                    }`}
                    style={
                      !pocketed
                        ? {
                            backgroundColor: spot.color,
                            backgroundImage:
                              'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.42) 100%)',
                          }
                        : undefined
                    }
                  >
                    {num}
                  </button>
                );
              })}
            </div>

            <span className="hidden lg:inline-block text-[11px] text-slate-300 font-medium pl-1 whitespace-nowrap">
              {getSnookerTargetLabel(snookerHud.target, snookerHud.nominatedColor, snookerHud.freeBallNum)}
            </span>
          </div>
        </div>

        {/* Right Wing: AI */}
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl border transition-colors min-w-0 ${
            turn === 'ai'
              ? 'bg-amber-500/10 border-amber-500/45 shadow-[inset_0_0_16px_rgba(245,158,11,0.08)]'
              : 'bg-[#090E14]/75 border-slate-800/80'
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className={`min-w-[48px] sm:min-w-[56px] px-2 sm:px-2.5 py-0.5 rounded-lg bg-[#070B10] border text-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] ${
                turn === 'ai' ? 'border-amber-500/50' : 'border-slate-800'
              }`}
            >
              <span className="font-mono-num text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none">
                {snookerHud.aiScore}
              </span>
            </div>
            {turn === 'ai' && snookerHud.currentBreak > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono-num font-bold border whitespace-nowrap ${
                  snookerHud.currentBreak >= 50
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                }`}
              >
                +{snookerHud.currentBreak}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              className={`hidden sm:inline text-[10px] font-medium whitespace-nowrap ${
                turn === 'ai' ? 'text-amber-300' : 'text-slate-500'
              }`}
            >
              {turn === 'ai' ? (phase === 'ai-thinking' ? '思考中' : '击球中') : '待机'}
            </span>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-slate-100 whitespace-nowrap">
              <Bot className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              电脑
            </span>
            <span
              aria-hidden="true"
              className={`text-[10px] transition-opacity shrink-0 ${
                turn === 'ai'
                  ? 'text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.85)] opacity-100'
                  : 'text-slate-600 opacity-30'
              }`}
            >
              ◀
            </span>
          </div>
        </div>
      </div>

      {/* Live Break Ball Sequence Strip */}
      {breakBallsTail.length > 0 && (
        <div className="flex items-center justify-center gap-2 px-3 py-1 bg-[#090E14]/90 border-t border-slate-800/80 text-[11px]">
          <span className="text-slate-400 font-medium whitespace-nowrap">本杆</span>
          <div className="flex items-center gap-1 flex-wrap justify-center">
            {snookerHud.breakBalls.length > 18 && (
              <span className="text-slate-500 font-mono-num">...</span>
            )}
            {breakBallsTail.map((ballNum, idx) => {
              const dotColor = isSnookerRed(ballNum)
                ? '#DC2626'
                : isSnookerColor(ballNum)
                  ? SNOOKER_COLOR_SPOTS[ballNum].color
                  : '#E2E8F0';
              return (
                <span
                  key={`${ballNum}-${idx}`}
                  title={getSnookerBallName(ballNum)}
                  className="w-2.5 h-2.5 rounded-full border border-white/20 shadow-sm"
                  style={{
                    backgroundColor: dotColor,
                    backgroundImage:
                      'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.5) 0%, transparent 60%)',
                  }}
                />
              );
            })}
          </div>
          <span className="font-mono-num font-bold text-emerald-300 whitespace-nowrap">
            = {snookerHud.currentBreak} 分
          </span>
        </div>
      )}
    </section>
  );
};
