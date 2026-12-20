import { CharacterSkin } from '../types/game';

export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    id: 'shiba',
    name: '布丁柴犬',
    subtitle: '元气仓库队长',
    trait: '红色小领巾 · 干劲十足',
    accentColor: '#E07A2F',
    surfaceTint: '#FFF4E6',
    crateTint: '#D98A3D',
  },
  {
    id: 'bunny',
    name: '奶糖兔兔',
    subtitle: '草莓蝴蝶结甜心',
    trait: '软萌长耳朵 · 轻盈跳跃',
    accentColor: '#E15A82',
    surfaceTint: '#FFF0F5',
    crateTint: '#E5989B',
  },
  {
    id: 'panda',
    name: '竹叶熊猫',
    subtitle: '悠闲滚滚学徒',
    trait: '头顶嫩竹叶 · 稳重可靠',
    accentColor: '#1F9D68',
    surfaceTint: '#ECFDF5',
    crateTint: '#6B9E78',
  },
  {
    id: 'cat',
    name: '橘子猫猫',
    subtitle: '铃铛巡逻小管家',
    trait: '金色小铃铛 · 灵巧转身',
    accentColor: '#D97706',
    surfaceTint: '#FEF9E7',
    crateTint: '#C87D32',
  },
  {
    id: 'penguin',
    name: '小星企鹅',
    subtitle: '暖冬围巾探险家',
    trait: '珊瑚红围巾 · 冰爽滑步',
    accentColor: '#2563EB',
    surfaceTint: '#EFF6FF',
    crateTint: '#5B84B1',
  },
];

export function getSkinById(id: string): CharacterSkin {
  return CHARACTER_SKINS.find((s) => s.id === id) ?? CHARACTER_SKINS[0];
}
