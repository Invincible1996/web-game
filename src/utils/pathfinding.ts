import { posKey } from '../data/levels';
import { Direction, ParsedLevel, Position } from '../types/game';

/**
 * Finds shortest walk path (without pushing any crates) from player to target floor cell.
 */
export function findWalkPath(
  level: ParsedLevel,
  start: Position,
  target: Position,
  crates: Position[]
): Direction[] | null {
  if (start.x === target.x && start.y === target.y) return [];
  const targetKey = posKey(target.x, target.y);
  if (level.walls.has(targetKey) || !level.floor.has(targetKey)) return null;

  const crateSet = new Set(crates.map((c) => posKey(c.x, c.y)));
  if (crateSet.has(targetKey)) return null;

  const dirs: { dx: number; dy: number; dir: Direction }[] = [
    { dx: 0, dy: -1, dir: 'up' },
    { dx: 0, dy: 1, dir: 'down' },
    { dx: -1, dy: 0, dir: 'left' },
    { dx: 1, dy: 0, dir: 'right' },
  ];

  const queue: { x: number; y: number; path: Direction[] }[] = [
    { x: start.x, y: start.y, path: [] },
  ];
  const visited = new Set<string>([posKey(start.x, start.y)]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const { dx, dy, dir } of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nk = posKey(nx, ny);
      if (visited.has(nk) || level.walls.has(nk) || !level.floor.has(nk) || crateSet.has(nk)) {
        continue;
      }
      const nextPath = [...cur.path, dir];
      if (nx === target.x && ny === target.y) {
        return nextPath;
      }
      visited.add(nk);
      queue.push({ x: nx, y: ny, path: nextPath });
    }
  }

  return null;
}

/**
 * Detects crates wedged into static non-goal wall corners (a helpful hint, never blocks undo/play).
 */
export function findCornerDeadlocks(level: ParsedLevel, crates: Position[]): Set<string> {
  const deadlocked = new Set<string>();
  for (const c of crates) {
    const k = posKey(c.x, c.y);
    if (level.goals.has(k)) continue;
    const upWall = level.walls.has(posKey(c.x, c.y - 1));
    const downWall = level.walls.has(posKey(c.x, c.y + 1));
    const leftWall = level.walls.has(posKey(c.x - 1, c.y));
    const rightWall = level.walls.has(posKey(c.x + 1, c.y));
    if ((upWall || downWall) && (leftWall || rightWall)) {
      deadlocked.add(k);
    }
  }
  return deadlocked;
}

export function calculateStars(moves: number, parMoves: number): number {
  if (moves <= parMoves + 3) return 3;
  if (moves <= Math.ceil(parMoves * 1.45) + 4) return 2;
  return 1;
}
