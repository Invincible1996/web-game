export type DifficultyId = 'easy' | 'normal' | 'hard' | 'master';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type SkinId = 'shiba' | 'bunny' | 'panda' | 'cat' | 'penguin';

export interface Position {
  x: number;
  y: number;
}

export interface LevelDefinition {
  id: string;
  index: number;
  title: string;
  difficulty: DifficultyId;
  parMoves: number;
  parPushes: number;
  grid: string[];
}

export interface ParsedLevel {
  width: number;
  height: number;
  walls: Set<string>;
  goals: Set<string>;
  floor: Set<string>;
  playerStart: Position;
  cratesStart: Position[];
}

export interface MoveSnapshot {
  player: Position;
  crates: Position[];
  direction: Direction;
  moves: number;
  pushes: number;
}

export interface LevelRecord {
  bestMoves: number;
  bestPushes: number;
  stars: number; // 1 to 3
}

export type ProgressMap = Record<string, LevelRecord>;

export interface CharacterSkin {
  id: SkinId;
  name: string;
  subtitle: string;
  trait: string;
  accentColor: string;
  surfaceTint: string;
  crateTint: string;
}
