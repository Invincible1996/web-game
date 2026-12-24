import React from 'react';
import { Check, X } from 'lucide-react';
import { CUE_STYLES, CueStyleId } from '../cues';

interface CuePickerModalProps {
  selectedId: CueStyleId;
  onSelect: (id: CueStyleId) => void;
  onClose: () => void;
}

export const CuePickerModal: React.FC<CuePickerModalProps> = ({
  selectedId,
  onSelect,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="选择球杆样式"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#04060A]/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl obsidian-glass border border-white/15 shadow-[0_30px_80px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[#D4AF63] shadow-[0_0_10px_rgba(212,175,99,0.8)]" />
            <h2 className="text-sm sm:text-base font-bold text-slate-50 tracking-wide">
              球杆收藏与样式切换
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#D4AF63]/15 text-[#F3DFA2] border border-[#D4AF63]/30">
              {CUE_STYLES.length} 款匠心杆型
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭球杆弹窗"
            className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/12 text-slate-300 hover:text-white hover:bg-white/[0.12] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cue Grid */}
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
          {CUE_STYLES.map((cue) => {
            const active = cue.id === selectedId;
            return (
              <button
                key={cue.id}
                type="button"
                onClick={() => onSelect(cue.id)}
                className={`text-left rounded-2xl p-3.5 border transition-all duration-200 flex flex-col gap-3 group cursor-pointer ${
                  active
                    ? 'bg-emerald-500/12 border-emerald-400/55 shadow-[0_0_24px_rgba(52,211,153,0.16),inset_0_1px_0_rgba(255,255,255,0.14)]'
                    : 'bg-black/35 border-white/10 hover:border-[#D4AF63]/45 hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-slate-100 truncate">
                      {cue.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/10 whitespace-nowrap">
                      {cue.tag}
                    </span>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-emerald-400 text-[#031F15] flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(52,211,153,0.6)]">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                {/* Tactile Horizontal Cue Preview */}
                <div className="relative h-9 rounded-xl bg-[#05080C]/90 border border-white/[0.06] shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)] flex items-center px-3 overflow-hidden">
                  <div className="w-full flex items-center h-2.5 drop-shadow-[0_4px_6px_rgba(0,0,0,0.75)]">
                    {/* Chalk tip */}
                    <span
                      className="h-[6px] w-2 rounded-l-full shrink-0"
                      style={{ backgroundColor: cue.tipColor }}
                    />
                    {/* Ferrule */}
                    <span
                      className="h-[6px] w-3 shrink-0"
                      style={{
                        background: `linear-gradient(180deg, #FFFFFF 0%, ${cue.ferruleColor} 55%, #94A3B8 100%)`,
                      }}
                    />
                    {/* Shaft */}
                    <span
                      className="h-[7px] flex-[5] shrink-0"
                      style={{
                        background: `linear-gradient(180deg, ${cue.shaftTop} 0%, ${cue.shaftMid} 42%, ${cue.shaftBot} 100%)`,
                      }}
                    />
                    {/* Joint collar */}
                    <span
                      className="h-[8.5px] w-3.5 shrink-0 border-x border-black/30"
                      style={{
                        background: `linear-gradient(180deg, ${cue.collarHighlight} 0%, ${cue.collarColor} 48%, #3B2E17 100%)`,
                      }}
                    />
                    {/* Forearm */}
                    <span
                      className="h-[9px] flex-[1.5] shrink-0 relative"
                      style={{
                        background: `linear-gradient(180deg, ${cue.buttTop} 0%, ${cue.buttMid} 48%, ${cue.buttBot} 100%)`,
                      }}
                    >
                      {cue.hasSplicePoints && (
                        <span
                          className="absolute inset-y-1 left-2 w-2.5 rounded-r-full opacity-90"
                          style={{ backgroundColor: cue.inlayColor }}
                        />
                      )}
                    </span>
                    {/* Wrap */}
                    <span
                      className="h-[9.5px] flex-[2.2] shrink-0"
                      style={{
                        background: `repeating-linear-gradient(110deg, ${cue.wrapColor} 0 4px, ${cue.wrapStripe}55 4px 5.5px)`,
                      }}
                    />
                    {/* Butt sleeve */}
                    <span
                      className="h-[10px] flex-[1] shrink-0"
                      style={{
                        background: `linear-gradient(180deg, ${cue.buttTop} 0%, ${cue.buttMid} 48%, ${cue.buttBot} 100%)`,
                      }}
                    />
                    {/* Butt cap */}
                    <span
                      className="h-[10px] w-3 rounded-r-[3px] shrink-0 border-r-2 border-black/70"
                      style={{
                        background: `linear-gradient(180deg, ${cue.collarHighlight} 0%, ${cue.capColor} 50%, #241D11 100%)`,
                      }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between text-xs text-slate-400">
          <span>选择后实时同步到台面球杆，并自动保存偏好</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#031F15] font-semibold hover:brightness-110 transition-all"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
