export type GameRouteId = 'home' | 'sokoban' | 'can-shot' | 'billiards' | 'engine';

export interface GameCatalogItem {
  id: Exclude<GameRouteId, 'home'>;
  title: string;
  englishTag: string;
  description: string;
  features: string[];
  accentHex: string;
  cardTint: string;
}

export const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: 'sokoban',
    title: '萌宠推箱子',
    englishTag: '经典益智 · 16 关卡',
    description: '四大难度阶梯与五款可爱萌宠皮肤，支持点击自动寻路、无限撤销与星级挑战。',
    features: ['4 档难度', '5 款萌宠皮肤', '自动寻路'],
    accentHex: '#059669',
    cardTint: '#ECFDF5',
  },
  {
    id: 'can-shot',
    title: '枪击易拉罐',
    englishTag: '物理远射 · 部位判定',
    description: '瞄准易拉罐的不同部位开枪，体验真实弹道、旋转跳弹与顺逆风阻，挑战滚出百米纪录。',
    features: ['5 大命中部位', '3 款枪械', '实时距离追踪'],
    accentHex: '#D97706',
    cardTint: '#FFFBEB',
  },
  {
    id: 'billiards',
    title: '经典2D桌球',
    englishTag: '台球竞技 · 黑8 / 斯诺克 / 残局特训',
    description: '高还原 2D 台球物理碰撞与超长辅助线，支持中式黑 8、标准斯诺克、单人清台与 6 大复杂球型特训。',
    features: ['中式黑 8', '斯诺克模式', '残局特训'],
    accentHex: '#0F5132',
    cardTint: '#ECFDF5',
  },
  {
    id: 'engine',
    title: '发动机气缸原理',
    englishTag: '机械物理 · 四冲程互动',
    description: '高精剖面还原吸气、压缩、做功、排气四冲程与配气凸轮联动，点击或长按油门即可轰鸣提速，支持单缸与直列四缸。',
    features: ['四冲程剖面', '油门互动提速', '直列四缸'],
    accentHex: '#EA580C',
    cardTint: '#FFF7ED',
  },
];
