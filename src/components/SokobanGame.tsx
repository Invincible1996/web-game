import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  HelpCircle,
  Palette,
  RotateCcw,
  Star,
  Undo2,
} from 'lucide-react';
import { DIFFICULTIES, LEVELS, parseLevel, posKey } from '../data/levels';
import { CHARACTER_SKINS, getSkinById } from '../data/skins';
import {
  DifficultyId,
  Direction,
  MoveSnapshot,
  Position,
  ProgressMap,
  SkinId,
} from '../types/game';
import { calculateStars, findCornerDeadlocks, findWalkPath } from '../utils/pathfinding';
import { soundFX } from '../utils/sound';
import { CharacterSprite } from './CharacterSprite';
import { GameBoard } from './GameBoard';
import { LevelModal } from './LevelModal';
import { SkinModal } from './SkinModal';
import { VictoryModal } from './VictoryModal';

const PROGRESS_KEY = 'sokoban_workshop_progress_v1';
const SKIN_KEY = 'sokoban_workshop_skin_v1';

export function loadSokobanProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as ProgressMap) : {};
  } catch {
    return {};
  }
}

function loadSkin(): SkinId {
  try {
    const raw = localStorage.getItem(SKIN_KEY);
    if (raw && CHARACTER_SKINS.some((s) => s.id === raw)) {
      return raw as SkinId;
    }
  } catch {
    // ignore storage failures
  }
  return 'shiba';
}

interface SokobanGameProps {
  onProgressChange?: (progress: ProgressMap) => void;
}

export const SokobanGame: React.FC<SokobanGameProps> = ({ onProgressChange }) => {
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const currentLevel = LEVELS[currentLevelIdx];
  const parsed = useMemo(() => parseLevel(currentLevel), [currentLevel]);

  const [player, setPlayer] = useState<Position>(parsed.playerStart);
  const [crates, setCrates] = useState<Position[]>(parsed.cratesStart);
  const [direction, setDirection] = useState<Direction>('down');
  const [moves, setMoves] = useState(0);
  const [pushes, setPushes] = useState(0);
  const [history, setHistory] = useState<MoveSnapshot[]>([]);
  const [isPushing, setIsPushing] = useState(false);
  const [isVictory, setIsVictory] = useState(false);

  const [skinId, setSkinId] = useState<SkinId>(() => loadSkin());
  const [progress, setProgress] = useState<ProgressMap>(() => loadSokobanProgress());
  const [isSkinModalOpen, setIsSkinModalOpen] = useState(false);
  const [isLevelModalOpen, setIsLevelModalOpen] = useState(false);
  const [showHelpTip, setShowHelpTip] = useState(false);

  const walkQueueRef = useRef<Direction[]>([]);
  const walkTimerRef = useRef<number | null>(null);
  const pushAnimTimerRef = useRef<number | null>(null);

  const activeSkin = useMemo(() => getSkinById(skinId), [skinId]);
  const difficultyMeta = useMemo(
    () => DIFFICULTIES.find((d) => d.id === currentLevel.difficulty) ?? DIFFICULTIES[0],
    [currentLevel.difficulty]
  );

  const clearWalkQueue = useCallback(() => {
    walkQueueRef.current = [];
    if (walkTimerRef.current !== null) {
      window.clearTimeout(walkTimerRef.current);
      walkTimerRef.current = null;
    }
  }, []);

  const resetCurrentLevel = useCallback(() => {
    clearWalkQueue();
    const fresh = parseLevel(currentLevel);
    setPlayer(fresh.playerStart);
    setCrates(fresh.cratesStart);
    setDirection('down');
    setMoves(0);
    setPushes(0);
    setHistory([]);
    setIsPushing(false);
    setIsVictory(false);
  }, [clearWalkQueue, currentLevel]);

  const selectLevelById = useCallback(
    (levelId: string) => {
      const idx = LEVELS.findIndex((l) => l.id === levelId);
      if (idx === -1) return;
      clearWalkQueue();
      const fresh = parseLevel(LEVELS[idx]);
      setCurrentLevelIdx(idx);
      setPlayer(fresh.playerStart);
      setCrates(fresh.cratesStart);
      setDirection('down');
      setMoves(0);
      setPushes(0);
      setHistory([]);
      setIsPushing(false);
      setIsVictory(false);
    },
    [clearWalkQueue]
  );

  const selectDifficulty = useCallback(
    (diff: DifficultyId) => {
      const target =
        LEVELS.find((l) => l.difficulty === diff && !progress[l.id]) ??
        LEVELS.find((l) => l.difficulty === diff);
      if (target) {
        selectLevelById(target.id);
      }
    },
    [progress, selectLevelById]
  );

  const handleSelectSkin = useCallback((id: SkinId) => {
    setSkinId(id);
    try {
      localStorage.setItem(SKIN_KEY, id);
    } catch {
      // ignore storage failures
    }
  }, []);

  const stepDirection = useCallback(
    (dir: Direction) => {
      if (isVictory) return;
      const delta: Record<Direction, Position> = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 },
      };
      const { dx, dy } = { dx: delta[dir].x, dy: delta[dir].y };
      const nx = player.x + dx;
      const ny = player.y + dy;
      const nextKey = posKey(nx, ny);

      setDirection(dir);

      if (parsed.walls.has(nextKey) || !parsed.floor.has(nextKey)) {
        soundFX.bump();
        return;
      }

      const crateIdx = crates.findIndex((c) => c.x === nx && c.y === ny);
      if (crateIdx !== -1) {
        const bx = nx + dx;
        const by = ny + dy;
        const beyondKey = posKey(bx, by);
        const blockedByCrate = crates.some((c) => c.x === bx && c.y === by);

        if (parsed.walls.has(beyondKey) || !parsed.floor.has(beyondKey) || blockedByCrate) {
          soundFX.bump();
          return;
        }

        const snapshot: MoveSnapshot = {
          player: { ...player },
          crates: crates.map((c) => ({ ...c })),
          direction,
          moves,
          pushes,
        };
        const nextCrates = crates.map((c, idx) => (idx === crateIdx ? { x: bx, y: by } : c));
        const nextMoves = moves + 1;
        const nextPushes = pushes + 1;

        setHistory((prev) => [...prev, snapshot]);
        setPlayer({ x: nx, y: ny });
        setCrates(nextCrates);
        setMoves(nextMoves);
        setPushes(nextPushes);

        setIsPushing(true);
        if (pushAnimTimerRef.current !== null) window.clearTimeout(pushAnimTimerRef.current);
        pushAnimTimerRef.current = window.setTimeout(() => setIsPushing(false), 180);

        const landedOnGoal = parsed.goals.has(beyondKey);
        const allSolved = nextCrates.every((c) => parsed.goals.has(posKey(c.x, c.y)));

        if (allSolved) {
          soundFX.victory();
          setIsVictory(true);
          const earnedStars = calculateStars(nextMoves, currentLevel.parMoves);
          setProgress((prev) => {
            const old = prev[currentLevel.id];
            const updated: ProgressMap = {
              ...prev,
              [currentLevel.id]: {
                bestMoves: old ? Math.min(old.bestMoves, nextMoves) : nextMoves,
                bestPushes: old ? Math.min(old.bestPushes, nextPushes) : nextPushes,
                stars: old ? Math.max(old.stars, earnedStars) : earnedStars,
              },
            };
            try {
              localStorage.setItem(PROGRESS_KEY, JSON.stringify(updated));
            } catch {
              // ignore storage failures
            }
            onProgressChange?.(updated);
            return updated;
          });
        } else if (landedOnGoal) {
          soundFX.goalLock();
        } else {
          soundFX.push();
        }
        return;
      }

      const snapshot: MoveSnapshot = {
        player: { ...player },
        crates: crates.map((c) => ({ ...c })),
        direction,
        moves,
        pushes,
      };
      setHistory((prev) => [...prev, snapshot]);
      setPlayer({ x: nx, y: ny });
      setMoves(moves + 1);
      soundFX.step();
    },
    [
      crates,
      currentLevel.id,
      currentLevel.parMoves,
      direction,
      isVictory,
      moves,
      onProgressChange,
      parsed,
      player,
      pushes,
    ]
  );

  const stepRef = useRef(stepDirection);
  stepRef.current = stepDirection;

  const processWalkQueue = useCallback(() => {
    if (walkQueueRef.current.length === 0) {
      walkTimerRef.current = null;
      return;
    }
    const nextDir = walkQueueRef.current.shift()!;
    stepRef.current(nextDir);
    if (walkQueueRef.current.length > 0) {
      walkTimerRef.current = window.setTimeout(processWalkQueue, 85);
    } else {
      walkTimerRef.current = null;
    }
  }, []);

  const handleWalkTo = useCallback(
    (target: Position) => {
      if (isVictory) return;
      clearWalkQueue();
      const path = findWalkPath(parsed, player, target, crates);
      if (path && path.length > 0) {
        walkQueueRef.current = path;
        processWalkQueue();
      }
    },
    [clearWalkQueue, crates, isVictory, parsed, player, processWalkQueue]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || isVictory) return;
    clearWalkQueue();
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setPlayer(last.player);
    setCrates(last.crates);
    setDirection(last.direction);
    setMoves(last.moves);
    setPushes(last.pushes);
    soundFX.undo();
  }, [clearWalkQueue, history, isVictory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isSkinModalOpen || isLevelModalOpen) {
        if (e.key === 'Escape') {
          setIsSkinModalOpen(false);
          setIsLevelModalOpen(false);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        clearWalkQueue();
        stepDirection('up');
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        clearWalkQueue();
        stepDirection('down');
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        clearWalkQueue();
        stepDirection('left');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        clearWalkQueue();
        stepDirection('right');
      } else if (key === 'z' || key === 'u') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'r') {
        e.preventDefault();
        resetCurrentLevel();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    clearWalkQueue,
    handleUndo,
    isLevelModalOpen,
    isSkinModalOpen,
    resetCurrentLevel,
    stepDirection,
  ]);

  useEffect(() => {
    return () => {
      clearWalkQueue();
      if (pushAnimTimerRef.current !== null) window.clearTimeout(pushAnimTimerRef.current);
    };
  }, [clearWalkQueue]);

  const goalsLit = useMemo(
    () => crates.filter((c) => parsed.goals.has(posKey(c.x, c.y))).length,
    [crates, parsed.goals]
  );

  const deadlockedKeys = useMemo(
    () => findCornerDeadlocks(parsed, crates),
    [crates, parsed]
  );

  const victoryStars = useMemo(
    () => calculateStars(moves, currentLevel.parMoves),
    [currentLevel.parMoves, moves]
  );

  const totalCleared = Object.keys(progress).length;
  const totalStars = Object.values(progress).reduce((sum, r) => sum + r.stars, 0);
  const currentRecord = progress[currentLevel.id];

  return (
    <div className="flex flex-col gap-5">
      {/* Workspace Difficulty & Level Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E5DBC9]">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6E5F50]">
            <span>{difficultyMeta.label}难度</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              第 {currentLevel.index}/{LEVELS.length} 关
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              已收集 {totalStars} 星 ({totalCleared} 关通关)
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#2C241D] mt-1 tracking-tight">
            {currentLevel.title}
          </h1>
        </div>

        {/* Segmented Difficulty Switcher */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAE0CE] border border-[#DDD1BC]">
            {DIFFICULTIES.map((diff) => {
              const active = currentLevel.difficulty === diff.id;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => selectDifficulty(diff.id)}
                  className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    active
                      ? 'bg-white text-[#2C241D] shadow-sm'
                      : 'text-[#645648] hover:text-[#2C241D]'
                  }`}
                >
                  {diff.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setShowHelpTip((v) => !v)}
            title="操作说明"
            aria-label="操作说明"
            className="w-10 h-10 rounded-xl border border-[#DDD1BC] bg-[#FCF9F3] flex items-center justify-center text-[#645648] hover:text-[#2C241D] hover:bg-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Operation Guide */}
      {showHelpTip && (
        <div className="rounded-xl bg-[#FCF9F3] border border-[#DFD4C1] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#57493B]">
          <p>
            使用键盘方向键 / <span className="font-mono-num font-semibold">WASD</span> 移动并推动木箱，也可以直接点击地板自动寻路或滑动屏幕；按{' '}
            <span className="font-mono-num font-semibold">Z</span> 撤销一步，按{' '}
            <span className="font-mono-num font-semibold">R</span> 重开本关。
          </p>
          <button
            type="button"
            onClick={() => setShowHelpTip(false)}
            className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0 self-end sm:self-center"
          >
            收起说明
          </button>
        </div>
      )}

      {/* Two-Column Game Arena & Tactile Control Dock */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Left Focal Anchor: Sokoban Stage */}
        <section className="flex flex-col items-center justify-center rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-4 sm:p-6 shadow-sm">
          {/* Compact Level Bar inside stage */}
          <div className="w-full flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => currentLevelIdx > 0 && selectLevelById(LEVELS[currentLevelIdx - 1].id)}
                disabled={currentLevelIdx === 0}
                aria-label="上一关"
                className="w-10 h-10 rounded-xl border border-[#DFD4C1] bg-white flex items-center justify-center text-[#4A3D31] hover:bg-[#F3ECE0] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsLevelModalOpen(true)}
                className="h-10 px-3.5 rounded-xl border border-[#DFD4C1] bg-white inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#2C241D] hover:bg-[#F3ECE0] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <Grid2x2 className="w-4 h-4 text-[#6E5F50]" />
                选关
              </button>
              <button
                type="button"
                onClick={() =>
                  currentLevelIdx < LEVELS.length - 1 &&
                  selectLevelById(LEVELS[currentLevelIdx + 1].id)
                }
                disabled={currentLevelIdx === LEVELS.length - 1}
                aria-label="下一关"
                className="w-10 h-10 rounded-xl border border-[#DFD4C1] bg-white flex items-center justify-center text-[#4A3D31] hover:bg-[#F3ECE0] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Crate target progress & icon-only restart */}
            <div className="flex items-center gap-3 text-xs sm:text-sm text-[#57493B] font-mono-num">
              <span>
                归位{' '}
                <strong className="text-emerald-700">
                  {goalsLit}/{crates.length}
                </strong>
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline">标准 {currentLevel.parMoves} 步</span>
              <button
                type="button"
                onClick={resetCurrentLevel}
                title="重开本关 (R)"
                aria-label="重开本关"
                className="w-10 h-10 rounded-xl border border-[#DFD4C1] bg-white flex items-center justify-center text-[#4A3D31] hover:bg-[#F3ECE0] hover:text-[#2C241D] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <GameBoard
            level={parsed}
            player={player}
            crates={crates}
            direction={direction}
            skinId={skinId}
            isPushing={isPushing}
            isVictory={isVictory}
            deadlockedKeys={deadlockedKeys}
            onStep={(dir) => {
              clearWalkQueue();
              stepDirection(dir);
            }}
            onWalkTo={handleWalkTo}
          />

          {/* Deadlock gentle notice */}
          <div className="min-h-[24px] mt-3 flex items-center justify-center">
            {deadlockedKeys.size > 0 && !isVictory ? (
              <p className="text-xs font-medium text-rose-700">
                有箱子被推入死角啦，可以点击「撤销一步」退回
              </p>
            ) : (
              <p className="text-xs text-[#7B6B5A]">
                点击相邻格子推箱，或点击空地自动走位
              </p>
            )}
          </div>
        </section>

        {/* Right Column: Stats, Skin Card, Actions & D-Pad */}
        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-xs text-[#6E5F50]">当前步数</div>
                <div className="font-mono-num text-2xl font-bold text-[#2C241D] mt-1">
                  {moves}
                </div>
              </div>
              <div className="border-x border-[#E8DEC9]">
                <div className="text-xs text-[#6E5F50]">推箱次数</div>
                <div className="font-mono-num text-2xl font-bold text-[#2C241D] mt-1">
                  {pushes}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#6E5F50]">历史最佳</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">
                  {currentRecord ? currentRecord.bestMoves : '—'}
                </div>
              </div>
            </div>

            {currentRecord && (
              <div className="mt-4 pt-3 border-t border-[#ECE2D0] flex items-center justify-between text-xs text-[#6E5F50]">
                <span>本关最高评价</span>
                <span className="inline-flex items-center gap-0.5">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= currentRecord.stars
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-[#D6CBB8]'
                      }`}
                    />
                  ))}
                </span>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center shrink-0 border border-black/5"
                  style={{ backgroundColor: activeSkin.surfaceTint }}
                >
                  <CharacterSprite skin={skinId} direction="down" size={46} />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-base text-[#2C241D] truncate">
                    {activeSkin.name}
                  </div>
                  <div className="text-xs text-[#6E5F50] truncate mt-0.5">
                    {activeSkin.subtitle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSkinModalOpen(true)}
                className="px-3 py-2 rounded-xl border border-[#DFD4C1] bg-white text-xs font-medium text-[#2C241D] hover:bg-[#F3ECE0] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <Palette className="w-3.5 h-3.5 text-[#6E5F50]" />
                换装
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2 mt-4 pt-3.5 border-t border-[#ECE2D0]">
              {CHARACTER_SKINS.map((s) => {
                const selected = s.id === skinId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSkin(s.id)}
                    title={s.name}
                    aria-label={`选择皮肤 ${s.name}`}
                    className={`aspect-square rounded-xl flex items-center justify-center transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      selected
                        ? 'border-emerald-500 ring-2 ring-emerald-500/25 scale-[1.04]'
                        : 'border-black/5 opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: s.surfaceTint }}
                  >
                    <CharacterSprite skin={s.id} direction="down" size="82%" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FCF9F3] border border-[#DFD4C1] p-5 shadow-sm flex flex-col gap-4">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0 || isVictory}
              className="w-full h-11 px-4 rounded-xl border border-[#D8CCB8] bg-white text-sm font-medium text-[#2C241D] hover:bg-[#F3ECE0] disabled:opacity-40 disabled:pointer-events-none transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <Undo2 className="w-4 h-4" />
              撤销一步
            </button>

            <div className="grid grid-cols-3 gap-2 w-44 mx-auto pt-1" role="group" aria-label="方向控制">
              <div />
              <button
                type="button"
                onClick={() => {
                  clearWalkQueue();
                  stepDirection('up');
                }}
                aria-label="向上移动"
                className="h-12 rounded-xl border border-[#D8CCB8] bg-white hover:bg-[#F3ECE0] active:translate-y-[1px] flex items-center justify-center text-[#2C241D] shadow-[0_2px_0_#D8CCB8] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
              <div />

              <button
                type="button"
                onClick={() => {
                  clearWalkQueue();
                  stepDirection('left');
                }}
                aria-label="向左移动"
                className="h-12 rounded-xl border border-[#D8CCB8] bg-white hover:bg-[#F3ECE0] active:translate-y-[1px] flex items-center justify-center text-[#2C241D] shadow-[0_2px_0_#D8CCB8] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  clearWalkQueue();
                  stepDirection('down');
                }}
                aria-label="向下移动"
                className="h-12 rounded-xl border border-[#D8CCB8] bg-white hover:bg-[#F3ECE0] active:translate-y-[1px] flex items-center justify-center text-[#2C241D] shadow-[0_2px_0_#D8CCB8] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ArrowDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  clearWalkQueue();
                  stepDirection('right');
                }}
                aria-label="向右移动"
                className="h-12 rounded-xl border border-[#D8CCB8] bg-white hover:bg-[#F3ECE0] active:translate-y-[1px] flex items-center justify-center text-[#2C241D] shadow-[0_2px_0_#D8CCB8] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Modals */}
      <SkinModal
        isOpen={isSkinModalOpen}
        activeSkinId={skinId}
        onSelectSkin={handleSelectSkin}
        onClose={() => setIsSkinModalOpen(false)}
      />

      <LevelModal
        isOpen={isLevelModalOpen}
        currentLevelId={currentLevel.id}
        progress={progress}
        onSelectLevel={selectLevelById}
        onClose={() => setIsLevelModalOpen(false)}
      />

      <VictoryModal
        isOpen={isVictory}
        level={currentLevel}
        moves={moves}
        pushes={pushes}
        stars={victoryStars}
        hasNextLevel={currentLevelIdx < LEVELS.length - 1}
        skinId={skinId}
        onReplay={resetCurrentLevel}
        onNextLevel={() => {
          if (currentLevelIdx < LEVELS.length - 1) {
            selectLevelById(LEVELS[currentLevelIdx + 1].id);
          }
        }}
      />
    </div>
  );
};
