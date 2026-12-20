import { DifficultyId, LevelDefinition, ParsedLevel, Position } from '../types/game';

export interface DifficultyMeta {
  id: DifficultyId;
  label: string;
  description: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

export const DIFFICULTIES: DifficultyMeta[] = [
  {
    id: 'easy',
    label: '入门',
    description: '轻松热身，熟悉推箱基本规则',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-200',
  },
  {
    id: 'normal',
    label: '标准',
    description: '需要提前规划走位与推箱顺序',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    accentBorder: 'border-sky-200',
  },
  {
    id: 'hard',
    label: '困难',
    description: '狭窄通道与多箱联动，步步为营',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-200',
  },
  {
    id: 'master',
    label: '大师',
    description: '高阶空间谜题，考验逆向推理能力',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
    accentBorder: 'border-rose-200',
  },
];

// All 16 levels have been verified solvable via push-BFS with optimal par counts.
export const LEVELS: LevelDefinition[] = [
  // ======================== 入门 (EASY) ========================
  {
    id: 'easy-1',
    index: 1,
    title: '晨间热身',
    difficulty: 'easy',
    parMoves: 15,
    parPushes: 4,
    grid: [
      '#######',
      '#     #',
      '# .$. #',
      '#  @  #',
      '#  $  #',
      '#     #',
      '#######',
    ],
  },
  {
    id: 'easy-2',
    index: 2,
    title: '双翼归位',
    difficulty: 'easy',
    parMoves: 16,
    parPushes: 4,
    grid: [
      '###### ',
      '#    # ',
      '# ## ##',
      '# $.. #',
      '# $@$ #',
      '#  .  #',
      '#######',
    ],
  },
  {
    id: 'easy-3',
    index: 3,
    title: '十字庭院',
    difficulty: 'easy',
    parMoves: 29,
    parPushes: 4,
    grid: [
      '#######',
      '#     #',
      '# .$. #',
      '# $@$ #',
      '#  .  #',
      '#     #',
      '#######',
    ],
  },
  {
    id: 'easy-4',
    index: 4,
    title: '转角仓库',
    difficulty: 'easy',
    parMoves: 33,
    parPushes: 8,
    grid: [
      '####  ',
      '# .#  ',
      '#  ###',
      '#*@  #',
      '#  $ #',
      '#  ###',
      '####  ',
    ],
  },

  // ======================== 标准 (NORMAL) ========================
  {
    id: 'normal-1',
    index: 5,
    title: '菱形花园',
    difficulty: 'normal',
    parMoves: 19,
    parPushes: 6,
    grid: [
      '#######',
      '#  .  #',
      '# #.# #',
      '# $*$ #',
      '#  @  #',
      '#  $  #',
      '#  .  #',
      '#######',
    ],
  },
  {
    id: 'normal-2',
    index: 6,
    title: '双廊穿梭',
    difficulty: 'normal',
    parMoves: 42,
    parPushes: 8,
    grid: [
      '  ##### ',
      '###   # ',
      '# .@$ # ',
      '#  $# # ',
      '##. . # ',
      ' # $# # ',
      ' #    # ',
      ' ###### ',
    ],
  },
  {
    id: 'normal-3',
    index: 7,
    title: '回环小径',
    difficulty: 'normal',
    parMoves: 42,
    parPushes: 8,
    grid: [
      '######  ',
      '#    ###',
      '# #$   #',
      '#  $.# #',
      '##.@.  #',
      ' # * $ #',
      ' #   ###',
      ' #####  ',
    ],
  },
  {
    id: 'normal-4',
    index: 8,
    title: '长廊分拣',
    difficulty: 'normal',
    parMoves: 62,
    parPushes: 11,
    grid: [
      '########',
      '#   #  #',
      '# $  . #',
      '##$##. #',
      '#  @ $.#',
      '#      #',
      '########',
    ],
  },

  // ======================== 困难 (HARD) ========================
  {
    id: 'hard-1',
    index: 9,
    title: '对称密室',
    difficulty: 'hard',
    parMoves: 24,
    parPushes: 5,
    grid: [
      '  ####  ',
      '###  ###',
      '#   $  #',
      '# #..# #',
      '#  **  #',
      '###  ###',
      '  #@$#  ',
      '  #  #  ',
      '  ####  ',
    ],
  },
  {
    id: 'hard-2',
    index: 10,
    title: '五箱队列',
    difficulty: 'hard',
    parMoves: 24,
    parPushes: 5,
    grid: [
      ' ###### ',
      ' #    # ',
      '## ## # ',
      '# $.. # ',
      '# $*$ # ',
      '#  .@ # ',
      '#  $  # ',
      '#  .  # ',
      '####### ',
    ],
  },
  {
    id: 'hard-3',
    index: 11,
    title: '石柱工坊',
    difficulty: 'hard',
    parMoves: 80,
    parPushes: 7,
    grid: [
      '#######  ',
      '#     ###',
      '# .$.   #',
      '##$#$## #',
      '# .@.$  #',
      '#  $#   #',
      '#  .  ###',
      '#######  ',
    ],
  },
  {
    id: 'hard-4',
    index: 12,
    title: '七重奏',
    difficulty: 'hard',
    parMoves: 48,
    parPushes: 12,
    grid: [
      '  ##### ',
      '###   # ',
      '#.@$  # ',
      '### $.# ',
      '#.##$ # ',
      '# # . ##',
      '#$ *$$.#',
      '#   .  #',
      '########',
    ],
  },

  // ======================== 大师 (MASTER) ========================
  {
    id: 'master-1',
    index: 13,
    title: '错位货仓',
    difficulty: 'master',
    parMoves: 46,
    parPushes: 10,
    grid: [
      '  ###### ',
      '  #    # ',
      '### ## # ',
      '#  $   # ',
      '# #$## ##',
      '# @..*  #',
      '###..$$ #',
      '  #  #  #',
      '  #######',
    ],
  },
  {
    id: 'master-2',
    index: 14,
    title: '镜像棋盘',
    difficulty: 'master',
    parMoves: 60,
    parPushes: 10,
    grid: [
      ' ####### ',
      ' #  .  # ',
      '## #$# ##',
      '#  $@$  #',
      '# .$#$. #',
      '##  .  ##',
      ' #  .  # ',
      ' ####### ',
    ],
  },
  {
    id: 'master-3',
    index: 15,
    title: '叠影回廊',
    difficulty: 'master',
    parMoves: 52,
    parPushes: 12,
    grid: [
      '########',
      '#   .  #',
      '# $#$# #',
      '# .@.  #',
      '##$#$###',
      ' # .   #',
      ' #  $  #',
      ' #  .  #',
      ' #######',
    ],
  },
  {
    id: 'master-4',
    index: 16,
    title: '工坊终章',
    difficulty: 'master',
    parMoves: 91,
    parPushes: 15,
    grid: [
      '  ##### ',
      '###   # ',
      '#  $  # ',
      '# #$# # ',
      '# .$. # ',
      '##.*.###',
      ' # @ $ #',
      ' #     #',
      ' #######',
    ],
  },
];

export function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseLevel(level: LevelDefinition): ParsedLevel {
  const height = level.grid.length;
  const width = Math.max(...level.grid.map((r) => r.length));
  const walls = new Set<string>();
  const goals = new Set<string>();
  const floor = new Set<string>();
  const cratesStart: Position[] = [];
  let playerStart: Position = { x: 1, y: 1 };

  for (let y = 0; y < height; y++) {
    const row = level.grid[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? ' ';
      const key = posKey(x, y);
      if (ch === '#') {
        walls.add(key);
      } else if (ch === '.') {
        goals.add(key);
      } else if (ch === '$') {
        cratesStart.push({ x, y });
      } else if (ch === '*') {
        goals.add(key);
        cratesStart.push({ x, y });
      } else if (ch === '@') {
        playerStart = { x, y };
      } else if (ch === '+') {
        goals.add(key);
        playerStart = { x, y };
      }
    }
  }

  // Flood-fill interior floor tiles starting from playerStart so outer void remains clean
  const queue: Position[] = [playerStart];
  floor.add(posKey(playerStart.x, playerStart.y));
  const dirs = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nk = posKey(nx, ny);
      if (!walls.has(nk) && !floor.has(nk)) {
        floor.add(nk);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  return {
    width,
    height,
    walls,
    goals,
    floor,
    playerStart,
    cratesStart,
  };
}
