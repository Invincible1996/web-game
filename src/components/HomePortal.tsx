import React from 'react';
import { ArrowRight, CircleDot, Crosshair, Flame, Package } from 'lucide-react';
import { GAMES_CATALOG, GameCatalogItem, GameRouteId } from '../data/gamesRegistry';
import { LEVELS } from '../data/levels';
import { ProgressMap } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

interface HomePortalProps {
  sokobanProgress: ProgressMap;
  canShotBest: number;
  poolWins: number;
  poolBestSolo: number | null;
  enginePeakRpm: number;
  onEnterGame: (gameId: Exclude<GameRouteId, 'home'>) => void;
}

const GameIllustration: React.FC<{ id: GameCatalogItem['id'] }> = ({ id }) => {
  if (id === 'sokoban') {
    return (
      <div className="w-full h-44 rounded-xl bg-[#EFE7DA] border border-[#DED2BE] relative overflow-hidden flex items-center justify-center">
        <div className="grid grid-cols-5 grid-rows-3 gap-1 w-64 h-36 opacity-60">
          {Array.from({ length: 15 }).map((_, i) => (
            <div
              key={i}
              className={`rounded-md ${i % 2 === 0 ? 'bg-[#E3D7C3]' : 'bg-[#EADFCF]'}`}
            />
          ))}
        </div>
        <div className="absolute inset-0 flex items-center justify-center gap-4">
          <CharacterSprite skin="shiba" direction="right" size={68} />
          <div className="w-12 h-12 rounded-xl bg-[#D98A3D] border-2 border-[#9A5D24] shadow-[0_4px_0_#854D1A] flex items-center justify-center">
            <div className="w-8 h-8 rounded-md border border-[#FFF4E0]/50 flex items-center justify-center">
              <div className="w-6 h-[2px] bg-[#784212]/40 rotate-45 rounded-full" />
            </div>
          </div>
          <div className="w-11 h-11 rounded-full border-2 border-dashed border-emerald-600/80 bg-emerald-100 flex items-center justify-center">
            <div className="w-4 h-4 rounded-full bg-emerald-500" />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'billiards') {
    return (
      <div className="w-full h-44 rounded-xl bg-gradient-to-b from-[#3E2211] to-[#281409] border border-[#1E0E06] p-3 relative overflow-hidden flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,220,170,0.2)]">
        {/* Brass corner hardware */}
        <span className="absolute top-0 left-0 w-4 h-4 rounded-br-md bg-[#C8A154]" />
        <span className="absolute top-0 right-0 w-4 h-4 rounded-bl-md bg-[#C8A154]" />
        <span className="absolute bottom-0 left-0 w-4 h-4 rounded-tr-md bg-[#C8A154]" />
        <span className="absolute bottom-0 right-0 w-4 h-4 rounded-tl-md bg-[#C8A154]" />

        <div className="w-full h-full rounded-lg bg-[radial-gradient(circle_at_50%_50%,#16794B_0%,#0E4E30_70%,#08321E_100%)] border-2 border-[#062617] relative shadow-[inset_0_3px_14px_rgba(0,0,0,0.5)]">
          {/* Corner pockets */}
          <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-[#05070A] ring-2 ring-[#2B160A]" />
          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#05070A] ring-2 ring-[#2B160A]" />
          <span className="absolute -bottom-1.5 -left-1.5 w-4 h-4 rounded-full bg-[#05070A] ring-2 ring-[#2B160A]" />
          <span className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#05070A] ring-2 ring-[#2B160A]" />

          <svg viewBox="0 0 280 136" className="w-full h-full">
            <defs>
              <radialGradient id="ballShine" cx="35%" cy="32%" r="65%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.65)" />
                <stop offset="45%" stopColor="rgba(255,255,255,0.05)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.38)" />
              </radialGradient>
            </defs>
            {/* Aim guide & deflection lines */}
            <line
              x1="82"
              y1="72"
              x2="176"
              y2="54"
              stroke="rgba(255,255,255,0.72)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <circle cx="176" cy="54" r="9.5" fill="none" stroke="rgba(250,204,21,0.75)" strokeWidth="1.3" />
            {/* Pro cue stick */}
            <line x1="12" y1="85" x2="40" y2="80" stroke="#1E293B" strokeWidth="5.2" strokeLinecap="round" />
            <line x1="40" y1="80" x2="67" y2="75" stroke="#F3DFC1" strokeWidth="3.6" strokeLinecap="round" />
            <line x1="65" y1="75.3" x2="68" y2="74.8" stroke="#38BDF8" strokeWidth="3.6" strokeLinecap="round" />
            {/* Cue ball with red spin dot */}
            <circle cx="82" cy="72" r="9.5" fill="#F8FAFC" />
            <circle cx="84.5" cy="70.5" r="1.7" fill="#DC2626" />
            <circle cx="82" cy="72" r="9.5" fill="url(#ballShine)" />
            {/* Racked 3D-shaded balls */}
            {[
              { cx: 190, cy: 52, c: '#EAB308', n: '1' },
              { cx: 208, cy: 42, c: '#DC2626', n: '3' },
              { cx: 208, cy: 62, c: '#18181B', n: '8' },
              { cx: 226, cy: 52, c: '#2563EB', n: '2' },
              { cx: 226, cy: 32, c: '#16A34A', n: '6' },
              { cx: 226, cy: 72, c: '#EA580C', n: '5' },
            ].map((b) => (
              <g key={b.n}>
                <circle cx={b.cx + 1.5} cy={b.cy + 2} r="9.5" fill="rgba(0,0,0,0.35)" />
                <circle cx={b.cx} cy={b.cy} r="9.5" fill={b.c} />
                <circle cx={b.cx} cy={b.cy} r="4.2" fill="#FFFDF9" />
                <text
                  x={b.cx}
                  y={b.cy + 2.4}
                  textAnchor="middle"
                  fontSize="6.2"
                  fontWeight="700"
                  fill="#0F172A"
                >
                  {b.n}
                </text>
                <circle cx={b.cx} cy={b.cy} r="9.5" fill="url(#ballShine)" />
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  }

  if (id === 'engine') {
    return (
      <div className="w-full h-44 rounded-xl bg-gradient-to-b from-[#0E1625] to-[#080C14] border border-slate-700/70 relative overflow-hidden flex items-center justify-center">
        <svg viewBox="0 0 280 156" className="w-full h-full">
          <defs>
            <linearGradient id="engFlame" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#F97316" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#DC2626" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="engMetal" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#64748B" />
              <stop offset="45%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          {/* Intake & Exhaust runners */}
          <path d="M 42 36 L 116 36 L 116 50 L 42 50 Z" fill="rgba(56,189,248,0.22)" stroke="#475569" strokeWidth="1.5" />
          <path d="M 164 36 L 238 36 L 238 50 L 164 50 Z" fill="rgba(251,146,60,0.24)" stroke="#475569" strokeWidth="1.5" />
          {/* Throttle butterfly inside intake */}
          <line x1="68" y1="38" x2="76" y2="48" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          {/* Cylinder walls */}
          <rect x="106" y="42" width="10" height="72" fill="#334155" />
          <rect x="164" y="42" width="10" height="72" fill="#334155" />
          {/* Combustion chamber glow */}
          <rect x="116" y="44" width="48" height="30" fill="url(#engFlame)" />
          {/* Spark plug */}
          <rect x="136" y="20" width="8" height="22" rx="2" fill="#F8FAFC" />
          <rect x="134" y="34" width="12" height="8" fill="#64748B" />
          <path d="M 140 43 L 137 48 L 142 51 L 139 56" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
          {/* Cam lobes */}
          <circle cx="124" cy="24" r="6" fill="#94A3B8" stroke="#38BDF8" strokeWidth="1.2" />
          <circle cx="156" cy="24" r="6" fill="#94A3B8" stroke="#FB923C" strokeWidth="1.2" />
          {/* Piston */}
          <rect x="118" y="72" width="44" height="24" rx="2.5" fill="url(#engMetal)" stroke="#1E293B" strokeWidth="1.2" />
          <line x1="118" y1="77" x2="162" y2="77" stroke="#0F172A" strokeWidth="1.6" />
          <line x1="118" y1="81" x2="162" y2="81" stroke="#F59E0B" strokeWidth="1.6" />
          {/* Connecting rod & Crankshaft */}
          <line x1="140" y1="86" x2="152" y2="122" stroke="#CBD5E1" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="140" cy="128" r="18" fill="rgba(30,41,59,0.85)" stroke="#64748B" strokeWidth="2" />
          <circle cx="140" cy="128" r="5" fill="#E2E8F0" />
          <circle cx="152" cy="122" r="4" fill="#F59E0B" />
          {/* RPM badge */}
          <text x="210" y="132" textAnchor="middle" fontSize="11" fontWeight="700" fill="#F59E0B" className="font-mono-num">
            7800 RPM
          </text>
          <text x="68" y="132" textAnchor="middle" fontSize="10" fontWeight="600" fill="#38BDF8">
            四冲程循环
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="w-full h-44 rounded-xl bg-gradient-to-b from-[#E7F1F6] to-[#F7F1E5] border border-[#DED2BE] relative overflow-hidden">
      <div className="absolute inset-x-0 bottom-0 h-9 bg-[#D6B88D] border-t-2 border-[#5C3D20]/30" />
      <svg viewBox="0 0 320 160" className="w-full h-full relative z-10">
        <path
          d="M 105 90 Q 195 36 285 124"
          fill="none"
          stroke="#D97706"
          strokeWidth="2.2"
          strokeDasharray="5 5"
          opacity="0.7"
        />
        <rect x="78" y="102" width="24" height="32" fill="#8C6239" stroke="#5C3D20" strokeWidth="1.5" />
        <rect x="74" y="98" width="32" height="6" fill="#A87948" stroke="#5C3D20" strokeWidth="1.5" />
        <g transform="translate(81, 64)">
          <rect x="0" y="0" width="18" height="34" rx="3" fill="#DC2626" stroke="#334155" strokeWidth="1.5" />
          <rect x="1.5" y="11" width="15" height="10" fill="#FEF2F2" />
          <rect x="2" y="0" width="14" height="3" fill="#CBD5E1" />
          <rect x="2" y="31" width="14" height="3" fill="#CBD5E1" />
        </g>
        <g transform="translate(90, 84)" stroke="#059669" strokeWidth="1.8" fill="none">
          <circle cx="0" cy="0" r="12" />
          <line x1="-18" y1="0" x2="-6" y2="0" />
          <line x1="6" y1="0" x2="18" y2="0" />
          <line x1="0" y1="-18" x2="0" y2="-6" />
          <line x1="0" y1="6" x2="0" y2="18" />
        </g>
        <g transform="translate(262, 108) rotate(58)">
          <rect x="-8" y="-15" width="16" height="30" rx="3" fill="#DC2626" stroke="#334155" strokeWidth="1.5" opacity="0.85" />
          <rect x="-6.5" y="-4" width="13" height="8" fill="#FEF2F2" opacity="0.85" />
        </g>
      </svg>
    </div>
  );
};

export const HomePortal: React.FC<HomePortalProps> = ({
  sokobanProgress,
  canShotBest,
  poolWins,
  poolBestSolo,
  enginePeakRpm,
  onEnterGame,
}) => {
  const sokobanCleared = Object.keys(sokobanProgress).length;
  const sokobanStars = Object.values(sokobanProgress).reduce((s, r) => s + r.stars, 0);

  const getRecordText = (id: GameCatalogItem['id']) => {
    if (id === 'sokoban') {
      return `已通关 ${sokobanCleared}/${LEVELS.length} 关 · ${sokobanStars} 星`;
    }
    if (id === 'billiards') {
      if (poolWins > 0) return `人机胜场 ${poolWins}`;
      if (poolBestSolo !== null) return `最佳清台 ${poolBestSolo} 杆`;
      return '8球对战 / 单人清台';
    }
    if (id === 'engine') {
      return enginePeakRpm > 0 ? `峰值转速 ${enginePeakRpm} RPM` : '单缸 / 直列四缸';
    }
    return canShotBest > 0 ? `最远纪录 ${canShotBest.toFixed(1)} 米` : '等待首次挑战';
  };

  return (
    <div className="flex flex-col gap-8 py-2">
      {/* Editorial Hero Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E3D9C7]">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#7A6B5B]">
            桌面迷你游戏合集 · 持续扩充中
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#2C241D] mt-1.5 tracking-tight [text-wrap:balance]">
            挑选一款小游戏，立刻开始游玩
          </h1>
          <p className="text-sm sm:text-base text-[#645648] mt-2 leading-relaxed">
            所有游戏进度与最佳纪录都会自动保存在本地浏览器中，后续还将陆续加入更多益智与物理挑战作品。
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs sm:text-sm text-[#5C4E41] font-mono-num shrink-0">
          <div>
            <span className="text-[#8C7B68] block text-xs">已收录</span>
            <strong className="text-lg font-bold text-[#2C241D]">{GAMES_CATALOG.length} 款</strong>
          </div>
          <div className="h-8 w-px bg-[#DFD4C1]" aria-hidden="true" />
          <div>
            <span className="text-[#8C7B68] block text-xs">推箱子</span>
            <strong className="text-lg font-bold text-emerald-700">{sokobanStars} 星</strong>
          </div>
          <div className="h-8 w-px bg-[#DFD4C1]" aria-hidden="true" />
          <div>
            <span className="text-[#8C7B68] block text-xs">易拉罐</span>
            <strong className="text-lg font-bold text-amber-700">
              {canShotBest > 0 ? `${canShotBest.toFixed(1)}m` : '—'}
            </strong>
          </div>
          <div className="h-8 w-px bg-[#DFD4C1]" aria-hidden="true" />
          <div>
            <span className="text-[#8C7B68] block text-xs">桌球胜场</span>
            <strong className="text-lg font-bold text-[#0F5132]">{poolWins} 局</strong>
          </div>
        </div>
      </section>

      {/* Extensible Game Directory Grid */}
      <section aria-label="游戏列表" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {GAMES_CATALOG.map((game) => (
          <article
            key={game.id}
            className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm flex flex-col gap-5 hover:border-[#C7B79E] transition-colors"
          >
            <GameIllustration id={game.id} />

            <div className="flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2 text-xs text-[#6E5F50]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#4A3D31] truncate">
                  {game.id === 'sokoban' ? (
                    <Package className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : game.id === 'billiards' ? (
                    <CircleDot className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
                  ) : game.id === 'engine' ? (
                    <Flame className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  ) : (
                    <Crosshair className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  )}
                  {game.englishTag}
                </span>
                <span className="font-mono-num shrink-0">{getRecordText(game.id)}</span>
              </div>

              <h2 className="font-display text-2xl font-bold text-[#2C241D] mt-2">
                {game.title}
              </h2>
              <p className="text-sm text-[#645648] mt-1.5 leading-relaxed flex-1">
                {game.description}
              </p>

              <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-[#ECE2D0]">
                <span className="text-xs text-[#7B6B5A] truncate">
                  {game.features.join(' · ')}
                </span>

                <button
                  type="button"
                  onClick={() => onEnterGame(game.id)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  开始游玩
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
