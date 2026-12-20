import React, { useMemo, useRef } from 'react';
import { posKey } from '../data/levels';
import { getSkinById } from '../data/skins';
import { Direction, ParsedLevel, Position, SkinId } from '../types/game';
import { CharacterSprite } from './CharacterSprite';

interface GameBoardProps {
  level: ParsedLevel;
  player: Position;
  crates: Position[];
  direction: Direction;
  skinId: SkinId;
  isPushing: boolean;
  isVictory: boolean;
  deadlockedKeys: Set<string>;
  onStep: (dir: Direction) => void;
  onWalkTo: (target: Position) => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  level,
  player,
  crates,
  direction,
  skinId,
  isPushing,
  isVictory,
  deadlockedKeys,
  onStep,
  onWalkTo,
}) => {
  const skin = useMemo(() => getSkinById(skinId), [skinId]);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Fit any grid cleanly inside the desktop & mobile stage
  const tileSize = useMemo(() => {
    const maxW = 540;
    const maxH = 440;
    const byW = Math.floor(maxW / level.width);
    const byH = Math.floor(maxH / level.height);
    return Math.max(40, Math.min(62, byW, byH));
  }, [level.width, level.height]);

  const boardWidth = level.width * tileSize;
  const boardHeight = level.height * tileSize;

  const handleCellClick = (x: number, y: number) => {
    if (isVictory) return;
    const dx = x - player.x;
    const dy = y - player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      if (dx === 1) onStep('right');
      else if (dx === -1) onStep('left');
      else if (dy === 1) onStep('down');
      else if (dy === -1) onStep('up');
      return;
    }
    onWalkTo({ x, y });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || isVictory) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      onStep(dx > 0 ? 'right' : 'left');
    } else {
      onStep(dy > 0 ? 'down' : 'up');
    }
  };

  const cells: React.ReactNode[] = [];
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const key = posKey(x, y);
      const isWall = level.walls.has(key);
      const isFloor = level.floor.has(key);
      const isGoal = level.goals.has(key);

      if (!isWall && !isFloor) {
        cells.push(
          <div
            key={key}
            style={{
              width: tileSize,
              height: tileSize,
              left: x * tileSize,
              top: y * tileSize,
            }}
            className="absolute"
          />
        );
        continue;
      }

      if (isWall) {
        cells.push(
          <div
            key={key}
            style={{
              width: tileSize,
              height: tileSize,
              left: x * tileSize,
              top: y * tileSize,
            }}
            className="absolute p-[2px]"
          >
            <div className="w-full h-full rounded-[9px] bg-[#786552] border border-[#5E4D3D] shadow-[inset_0_3px_0_rgba(255,255,255,0.22),inset_0_-3px_0_rgba(38,29,21,0.3)] flex items-center justify-center">
              <div className="w-[62%] h-[42%] rounded-[4px] border border-[#8E7A65]/45 bg-[#84705B]/40" />
            </div>
          </div>
        );
        continue;
      }

      const isChecker = (x + y) % 2 === 0;
      cells.push(
        <button
          key={key}
          type="button"
          onClick={() => handleCellClick(x, y)}
          aria-label={`格子 ${x + 1},${y + 1}${isGoal ? ' 目标点' : ''}`}
          style={{
            width: tileSize,
            height: tileSize,
            left: x * tileSize,
            top: y * tileSize,
          }}
          className={`absolute flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            isChecker ? 'bg-[#EFE7DA]' : 'bg-[#EAE0D0]'
          } hover:bg-[#E3D6C1] cursor-pointer`}
        >
          {isGoal && (
            <div className="w-[54%] h-[54%] rounded-full border-2 border-dashed border-emerald-500/75 bg-emerald-100/80 flex items-center justify-center shadow-[inset_0_1px_3px_rgba(16,185,129,0.2)]">
              <div className="w-[42%] h-[42%] rounded-full bg-emerald-500/75" />
            </div>
          )}
        </button>
      );
    }
  }

  return (
    <div
      className="relative flex items-center justify-center rounded-2xl bg-[#E4DAC8] border border-[#D4C7B0] p-4 sm:p-6 shadow-[inset_0_2px_6px_rgba(44,36,29,0.08)]"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="relative select-none"
        style={{
          width: boardWidth,
          height: boardHeight,
        }}
      >
        {/* Static walls, floor & goals */}
        {cells}

        {/* Crates layer with smooth compositor translation */}
        {crates.map((crate, idx) => {
          const key = posKey(crate.x, crate.y);
          const onGoal = level.goals.has(key);
          const isDeadlocked = deadlockedKeys.has(key);

          return (
            <div
              key={idx}
              onClick={() => handleCellClick(crate.x, crate.y)}
              style={{
                width: tileSize,
                height: tileSize,
                transform: `translate3d(${crate.x * tileSize}px, ${crate.y * tileSize}px, 0)`,
              }}
              className="absolute top-0 left-0 p-[4px] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer z-10"
            >
              <div
                className={`w-full h-full rounded-[10px] flex items-center justify-center relative transition-colors duration-150 ${
                  onGoal
                    ? 'bg-emerald-500 border-2 border-emerald-700 shadow-[0_3px_0_#047857,inset_0_2px_0_rgba(255,255,255,0.35)] animate-crate-lock'
                    : isDeadlocked
                      ? 'bg-amber-600 border-2 border-rose-600 shadow-[0_3px_0_#9F1239,inset_0_2px_0_rgba(255,255,255,0.28)]'
                      : 'border-2 border-[#9A5D24] shadow-[0_3px_0_#854D1A,inset_0_2px_0_rgba(255,255,255,0.38)]'
                }`}
                style={
                  !onGoal && !isDeadlocked
                    ? { backgroundColor: skin.crateTint }
                    : undefined
                }
              >
                {/* Wooden crate inner frame & cross brace */}
                <div
                  className={`w-[72%] h-[72%] rounded-[5px] border flex items-center justify-center ${
                    onGoal
                      ? 'border-emerald-200/70 bg-emerald-400/35'
                      : 'border-[#FFF4E0]/45 bg-[#FFF4E0]/15'
                  }`}
                >
                  {onGoal ? (
                    <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-white drop-shadow-sm" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : isDeadlocked ? (
                    <span className="text-white font-bold text-xs leading-none">!</span>
                  ) : (
                    <div className="w-full h-[2px] bg-[#784212]/35 rotate-45 rounded-full" />
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Player character layer */}
        <div
          style={{
            width: tileSize,
            height: tileSize,
            transform: `translate3d(${player.x * tileSize}px, ${player.y * tileSize}px, 0)`,
          }}
          className="absolute top-0 left-0 p-[2px] transition-transform duration-130 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none z-20"
        >
          <CharacterSprite
            skin={skinId}
            direction={direction}
            isPushing={isPushing}
            isVictory={isVictory}
          />
        </div>
      </div>
    </div>
  );
};
