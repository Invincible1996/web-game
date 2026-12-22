import React from 'react';
import { X } from 'lucide-react';

interface CueTipModalProps {
  tipOffset: { x: number; y: number };
  spinLabel: string;
  longAimGuide: boolean;
  onChangeTip: (tip: { x: number; y: number }) => void;
  onToggleLongAimGuide: () => void;
  onClose: () => void;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const SPIN_PRESETS = [
  { label: '高左', x: -0.45, y: 0.45 },
  { label: '高杆', x: 0, y: 0.62 },
  { label: '高右', x: 0.45, y: 0.45 },
  { label: '左塞', x: -0.6, y: 0 },
  { label: '中杆', x: 0, y: 0 },
  { label: '右塞', x: 0.6, y: 0 },
  { label: '低左', x: -0.45, y: -0.45 },
  { label: '低杆', x: 0, y: -0.65 },
  { label: '低右', x: 0.45, y: -0.45 },
];

export const CueTipModal: React.FC<CueTipModalProps> = ({
  tipOffset,
  spinLabel,
  longAimGuide,
  onChangeTip,
  onToggleLongAimGuide,
  onClose,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="精细选择母球击打部位"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#05080C]/55 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-3xl bg-[#111820] border border-slate-700/90 shadow-[0_24px_70px_rgba(0,0,0,0.72)] overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0D141C]">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">母球击打部位精调</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
              {spinLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="w-8 h-8 rounded-lg bg-[#17202A] border border-slate-700 text-slate-300 hover:text-white hover:bg-[#1E2A36] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6">
          {/* Interactive Big Cue Ball */}
          <div className="relative flex items-center justify-center shrink-0 p-4">
            <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[11px] text-slate-400 font-medium whitespace-nowrap">
              高杆 (前旋)
            </span>
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[11px] text-slate-400 font-medium whitespace-nowrap">
              低杆 (拉回)
            </span>
            <span className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 text-[11px] text-slate-400 font-medium">
              左塞
            </span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 text-[11px] text-slate-400 font-medium">
              右塞
            </span>

            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-full bg-[radial-gradient(circle_at_34%_28%,#FFFFFF_0%,#F1F5F9_42%,#CBD5E1_76%,#64748B_100%)] border-2 border-slate-500/80 shadow-[inset_-12px_-16px_28px_rgba(15,23,42,0.35),0_18px_40px_rgba(0,0,0,0.65)] relative cursor-crosshair touch-none select-none"
            >
              {/* Safe max-tip boundary circle (72%) */}
              <div
                className="absolute inset-0 m-auto rounded-full border border-dashed border-rose-500/45 pointer-events-none"
                style={{ width: '72%', height: '72%' }}
              />
              {/* Moderate spin zone circle (36%) */}
              <div
                className="absolute inset-0 m-auto rounded-full border border-dashed border-slate-500/35 pointer-events-none"
                style={{ width: '36%', height: '36%' }}
              />
              {/* Center crosshair lines */}
              <div className="absolute inset-y-4 left-1/2 -translate-x-1/2 w-px bg-slate-500/35 pointer-events-none" />
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-px bg-slate-500/35 pointer-events-none" />

              {/* Center dot reference */}
              <div className="absolute top-1/2 left-1/2 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500/35 pointer-events-none" />

              {/* Selected cue-tip chalk contact mark */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                style={{
                  left: `${(tipOffset.x * 0.5 + 0.5) * 100}%`,
                  top: `${(-tipOffset.y * 0.5 + 0.5) * 100}%`,
                }}
              >
                <span className="w-8 h-8 rounded-full bg-sky-500/25 border border-sky-500/60 shadow-[0_0_14px_rgba(14,165,233,0.45)] flex items-center justify-center">
                  <span className="w-4 h-4 rounded-full bg-[#E11D48] border-2 border-white shadow-md" />
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls & Live Spin Telemetry */}
          <div className="flex-1 w-full flex flex-col gap-4">
            <div className="rounded-xl bg-[#0B1016] border border-slate-800 p-3 grid grid-cols-2 gap-2 text-center">
              <div>
                <div className="text-[11px] text-slate-400">左右塞 (X)</div>
                <div className="font-mono-num text-sm font-bold text-slate-100 mt-0.5">
                  {tipOffset.x === 0
                    ? '0%'
                    : `${tipOffset.x > 0 ? '右 ' : '左 '}${Math.round(Math.abs(tipOffset.x) * 100)}%`}
                </div>
              </div>
              <div className="border-l border-slate-800">
                <div className="text-[11px] text-slate-400">高低杆 (Y)</div>
                <div className="font-mono-num text-sm font-bold text-slate-100 mt-0.5">
                  {tipOffset.y === 0
                    ? '0%'
                    : `${tipOffset.y > 0 ? '高 ' : '低 '}${Math.round(Math.abs(tipOffset.y) * 100)}%`}
                </div>
              </div>
            </div>

            {/* 9-Point Quick Spin Presets */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-slate-400">常用杆法快捷选择</span>
              <div className="grid grid-cols-3 gap-1.5">
                {SPIN_PRESETS.map((preset) => {
                  const active =
                    Math.hypot(tipOffset.x - preset.x, tipOffset.y - preset.y) < 0.08;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeTip({ x: preset.x, y: preset.y })}
                      className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-[#17202A] border-slate-700/80 text-slate-300 hover:bg-[#1E2A36] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 text-[11px] text-slate-300 flex items-center justify-between gap-2">
              <span>
                {longAimGuide
                  ? '击打点已实时联动台面白球停点预测'
                  : '开启超长辅助线可实时预览停球点变化'}
              </span>
              {!longAimGuide && (
                <button
                  type="button"
                  onClick={onToggleLongAimGuide}
                  className="px-2 py-0.5 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-500 shrink-0"
                >
                  开启
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChangeTip({ x: 0, y: 0 })}
                className="px-4 py-2 rounded-xl bg-[#17202A] border border-slate-700 text-xs font-medium text-slate-300 hover:bg-[#1E2A36] hover:text-white transition-colors"
              >
                回正中杆
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 transition-colors"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
