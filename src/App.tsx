import React, { useCallback, useState } from 'react';
import { BilliardsGame, loadPoolStats } from './components/BilliardsGame';
import { CanShotGame } from './components/CanShotGame';
import { EngineGame, loadEngineStats } from './components/EngineGame';
import { HomePortal } from './components/HomePortal';
import { loadSokobanProgress, SokobanGame } from './components/SokobanGame';
import { GAMES_CATALOG, GameRouteId } from './data/gamesRegistry';
import { ProgressMap } from './types/game';
import { soundFX } from './utils/sound';

const CAN_BEST_STORAGE_KEY = 'can_shot_best_distance_v1';

function loadCanShotBest(): number {
  try {
    const raw = localStorage.getItem(CAN_BEST_STORAGE_KEY);
    return raw ? parseFloat(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const [route, setRoute] = useState<GameRouteId>('home');
  const [muted, setMuted] = useState(false);
  const [sokobanProgress, setSokobanProgress] = useState<ProgressMap>(() =>
    loadSokobanProgress()
  );
  const [canShotBest, setCanShotBest] = useState<number>(() => loadCanShotBest());
  const [poolStats, setPoolStats] = useState(() => loadPoolStats());
  const [engineStats, setEngineStats] = useState(() => loadEngineStats());

  const navigateTo = useCallback((nextRoute: GameRouteId) => {
    setRoute(nextRoute);
    if (nextRoute === 'home') {
      setSokobanProgress(loadSokobanProgress());
      setCanShotBest(loadCanShotBest());
      setPoolStats(loadPoolStats());
      setEngineStats(loadEngineStats());
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundFX.muted = next;
      return next;
    });
  }, []);

  const launchRandomGame = useCallback(() => {
    const other = GAMES_CATALOG.find((g) => g.id !== route) ?? GAMES_CATALOG[0];
    navigateTo(other.id);
  }, [navigateTo, route]);

  const isArenaDark = route === 'billiards' || route === 'engine';

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        isArenaDark ? 'aurora-arena text-slate-100' : 'bg-[#F6F1E7] text-[#2C241D]'
      }`}
    >
      {/* Strict 3-Zone Top Bar */}
      <header
        className={`w-full border-b backdrop-blur-xl transition-colors duration-200 ${
          isArenaDark
            ? 'border-white/[0.08] bg-[#080B10]/70 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
            : 'border-[#E3D9C7] bg-[#FCF9F3]/90'
        }`}
      >
        <div
          className={`mx-auto flex items-center justify-between gap-8 transition-all duration-200 ${
            isArenaDark
              ? 'max-w-[1760px] px-2.5 sm:px-4 h-11'
              : 'max-w-[1200px] px-4 sm:px-6 h-16'
          }`}
        >
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className={`font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
              isArenaDark ? 'text-slate-50' : 'text-[#2C241D]'
            }`}
          >
            游乐工坊
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            className={`hidden md:flex items-center gap-6 text-sm font-medium ${
              isArenaDark ? 'text-slate-400' : 'text-[#645648]'
            }`}
          >
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              } ${
                route === 'home'
                  ? isArenaDark
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#2C241D] underline underline-offset-4'
                  : ''
              }`}
            >
              游戏大厅
            </button>
            <button
              type="button"
              onClick={() => navigateTo('sokoban')}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              } ${
                route === 'sokoban'
                  ? isArenaDark
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#2C241D] underline underline-offset-4'
                  : ''
              }`}
            >
              萌宠推箱子
            </button>
            <button
              type="button"
              onClick={() => navigateTo('can-shot')}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              } ${
                route === 'can-shot'
                  ? isArenaDark
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#2C241D] underline underline-offset-4'
                  : ''
              }`}
            >
              枪击易拉罐
            </button>
            <button
              type="button"
              onClick={() => navigateTo('billiards')}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              } ${
                route === 'billiards'
                  ? isArenaDark
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#2C241D] underline underline-offset-4'
                  : ''
              }`}
            >
              经典桌球
            </button>
            <button
              type="button"
              onClick={() => navigateTo('engine')}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              } ${
                route === 'engine'
                  ? isArenaDark
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#2C241D] underline underline-offset-4'
                  : ''
              }`}
            >
              发动机气缸
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className={`hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded ${
                isArenaDark ? 'hover:text-white' : 'hover:text-[#2C241D]'
              }`}
            >
              {muted ? '开启音效' : '关闭音效'}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {route === 'home' ? (
              <button
                type="button"
                onClick={launchRandomGame}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                立即开玩
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className={`px-4 py-1.5 text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  isArenaDark
                    ? 'bg-white/[0.07] text-slate-100 hover:bg-white/[0.12] border border-white/15 backdrop-blur-md'
                    : 'bg-[#2C241D] text-white hover:bg-[#42362C]'
                }`}
              >
                返回大厅
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content View */}
      <main
        className={`flex-1 w-full mx-auto transition-all duration-200 ${
          isArenaDark
            ? 'max-w-[1760px] px-2 sm:px-3 py-1.5'
            : 'max-w-[1200px] px-4 sm:px-6 py-5 sm:py-7'
        }`}
      >
        {route === 'home' && (
          <HomePortal
            sokobanProgress={sokobanProgress}
            canShotBest={canShotBest}
            poolWins={poolStats.aiWins}
            poolBestSolo={poolStats.soloBestShots}
            enginePeakRpm={engineStats.peakRpm}
            onEnterGame={(gameId) => navigateTo(gameId)}
          />
        )}

        {route === 'sokoban' && (
          <SokobanGame onProgressChange={setSokobanProgress} />
        )}

        {route === 'can-shot' && <CanShotGame />}

        {route === 'billiards' && <BilliardsGame onStatsChange={setPoolStats} />}

        {route === 'engine' && <EngineGame onStatsChange={setEngineStats} />}
      </main>
    </div>
  );
}
