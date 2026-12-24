export type CueStyleId =
  | 'obsidian-gold'
  | 'maple-classic'
  | 'carbon-stealth'
  | 'imperial-crimson'
  | 'aurora-emerald'
  | 'ivory-royal';

export interface CueStyle {
  id: CueStyleId;
  name: string;
  tag: string;
  tipColor: string;
  ferruleColor: string;
  shaftTop: string;
  shaftMid: string;
  shaftBot: string;
  collarColor: string;
  collarHighlight: string;
  buttTop: string;
  buttMid: string;
  buttBot: string;
  wrapColor: string;
  wrapStripe: string;
  inlayColor: string;
  capColor: string;
  hasCarbonWeave?: boolean;
  hasSplicePoints?: boolean;
  chargeGlow: string;
}

export const CUE_STORAGE_KEY = 'billiards_cue_style_v1';

export const CUE_STYLES: CueStyle[] = [
  {
    id: 'obsidian-gold',
    name: '黑钛流金',
    tag: '大师典藏',
    tipColor: '#38BDF8',
    ferruleColor: '#F8FAFC',
    shaftTop: '#F8EFE0',
    shaftMid: '#EAD8BC',
    shaftBot: '#C4AA84',
    collarColor: '#C9A255',
    collarHighlight: '#F5E1A4',
    buttTop: '#2D3138',
    buttMid: '#16191F',
    buttBot: '#090B0E',
    wrapColor: '#0F1216',
    wrapStripe: '#D4AF63',
    inlayColor: '#E5C47B',
    capColor: '#C9A255',
    hasSplicePoints: true,
    chargeGlow: 'rgba(212, 175, 99, 0.72)',
  },
  {
    id: 'carbon-stealth',
    name: '暗刃碳纤',
    tag: '低偏竞技',
    tipColor: '#34D399',
    ferruleColor: '#E2E8F0',
    shaftTop: '#475569',
    shaftMid: '#1E293B',
    shaftBot: '#0B111A',
    collarColor: '#94A3B8',
    collarHighlight: '#F1F5F9',
    buttTop: '#1E293B',
    buttMid: '#0D131D',
    buttBot: '#05080D',
    wrapColor: '#090D14',
    wrapStripe: '#34D399',
    inlayColor: '#34D399',
    capColor: '#64748B',
    hasCarbonWeave: true,
    chargeGlow: 'rgba(52, 211, 153, 0.72)',
  },
  {
    id: 'maple-classic',
    name: '经典白枫',
    tag: '赛事传统',
    tipColor: '#60A5FA',
    ferruleColor: '#F8FAFC',
    shaftTop: '#FDF4E3',
    shaftMid: '#F0DAB6',
    shaftBot: '#CCA874',
    collarColor: '#D4AF63',
    collarHighlight: '#FCECB8',
    buttTop: '#6B3420',
    buttMid: '#431D10',
    buttBot: '#240E07',
    wrapColor: '#1C1612',
    wrapStripe: '#B8914A',
    inlayColor: '#F3DFB0',
    capColor: '#C59A4B',
    hasSplicePoints: true,
    chargeGlow: 'rgba(96, 165, 250, 0.65)',
  },
  {
    id: 'imperial-crimson',
    name: '紫檀丹霞',
    tag: '漆艺限定',
    tipColor: '#38BDF8',
    ferruleColor: '#FFFBEB',
    shaftTop: '#FBF1E4',
    shaftMid: '#E6CFAF',
    shaftBot: '#BE9B6E',
    collarColor: '#E0A899',
    collarHighlight: '#FCE3DC',
    buttTop: '#881B34',
    buttMid: '#520E1F',
    buttBot: '#29050F',
    wrapColor: '#230911',
    wrapStripe: '#E5B299',
    inlayColor: '#F2C6B6',
    capColor: '#CFA08F',
    hasSplicePoints: true,
    chargeGlow: 'rgba(251, 113, 133, 0.68)',
  },
  {
    id: 'aurora-emerald',
    name: '极光翠影',
    tag: '幻彩钛金',
    tipColor: '#2DD4BF',
    ferruleColor: '#F1F5F9',
    shaftTop: '#E2E8F0',
    shaftMid: '#CBD5E1',
    shaftBot: '#94A3B8',
    collarColor: '#94A3B8',
    collarHighlight: '#FFFFFF',
    buttTop: '#0E5C48',
    buttMid: '#07362B',
    buttBot: '#031A15',
    wrapColor: '#051F1A',
    wrapStripe: '#5EEAD4',
    inlayColor: '#6EE7B7',
    capColor: '#A7B6C7',
    hasSplicePoints: true,
    chargeGlow: 'rgba(45, 212, 191, 0.72)',
  },
  {
    id: 'ivory-royal',
    name: '象牙皇家',
    tag: '手工镶嵌',
    tipColor: '#60A5FA',
    ferruleColor: '#FFFFFF',
    shaftTop: '#FFFBF2',
    shaftMid: '#F1E5CE',
    shaftBot: '#CFC0A3',
    collarColor: '#D4AF63',
    collarHighlight: '#FFF3C4',
    buttTop: '#F1EAE0',
    buttMid: '#CFC3B2',
    buttBot: '#8F8271',
    wrapColor: '#2B2118',
    wrapStripe: '#D4AF63',
    inlayColor: '#4A311E',
    capColor: '#C9A255',
    hasSplicePoints: true,
    chargeGlow: 'rgba(245, 214, 148, 0.72)',
  },
];

export function getCueStyle(id?: string | null): CueStyle {
  return CUE_STYLES.find((c) => c.id === id) ?? CUE_STYLES[0];
}

export function loadCueStyleId(): CueStyleId {
  try {
    const raw = localStorage.getItem(CUE_STORAGE_KEY);
    if (raw && CUE_STYLES.some((c) => c.id === raw)) {
      return raw as CueStyleId;
    }
  } catch {
    // ignore storage errors
  }
  return 'obsidian-gold';
}

export function saveCueStyleId(id: CueStyleId) {
  try {
    localStorage.setItem(CUE_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

/**
 * Draw a tapered, cylindrically shaded cue stick in local cue coordinates
 * where the tip starts at x = gap and extends right to x = gap + cueLen.
 */
export function drawCueStick(
  ctx: CanvasRenderingContext2D,
  style: CueStyle,
  gap: number,
  cueLen: number
) {
  const tipLen = 3.2;
  const ferruleEnd = gap + 8.5;
  const jointStart = gap + cueLen * 0.54;
  const jointEnd = jointStart + 7.5;
  const wrapStart = gap + cueLen * 0.64;
  const wrapEnd = gap + cueLen * 0.87;
  const capStart = gap + cueLen - 8;
  const endX = gap + cueLen;

  const rTip = 2.1;
  const rJoint = 3.0;
  const rEnd = 4.05;

  const radiusAt = (x: number) => rTip + ((x - gap) / cueLen) * (rEnd - rTip);

  const fillTaper = (
    x0: number,
    x1: number,
    cTop: string,
    cMid: string,
    cBot: string
  ) => {
    const r0 = radiusAt(x0);
    const r1 = radiusAt(x1);
    const grad = ctx.createLinearGradient(0, -r1, 0, r1);
    grad.addColorStop(0, cTop);
    grad.addColorStop(0.32, cMid);
    grad.addColorStop(0.85, cBot);
    grad.addColorStop(1, cMid);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0, -r0);
    ctx.lineTo(x1, -r1);
    ctx.lineTo(x1, r1);
    ctx.lineTo(x0, r0);
    ctx.closePath();
    ctx.fill();
  };

  // Soft cast shadow on felt
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.moveTo(gap + 1, -rTip + 5.5);
  ctx.lineTo(endX + 2, -rEnd + 7);
  ctx.lineTo(endX + 2, rEnd + 7);
  ctx.lineTo(gap + 1, rTip + 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Shaft
  fillTaper(ferruleEnd, jointStart, style.shaftTop, style.shaftMid, style.shaftBot);

  // Subtle carbon weave bands along shaft for stealth carbon cue
  if (style.hasCarbonWeave) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1;
    for (let x = ferruleEnd + 6; x < jointStart - 3; x += 6) {
      const r = radiusAt(x);
      ctx.beginPath();
      ctx.moveTo(x, -r * 0.85);
      ctx.lineTo(x + 3, r * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Forearm & Butt
  fillTaper(jointEnd, wrapStart, style.buttTop, style.buttMid, style.buttBot);
  fillTaper(wrapEnd, capStart, style.buttTop, style.buttMid, style.buttBot);

  // Inlaid splice points on the forearm
  if (style.hasSplicePoints) {
    ctx.save();
    ctx.fillStyle = style.inlayColor;
    ctx.globalAlpha = 0.85;
    for (const offset of [0.025, 0.055]) {
      const x0 = jointEnd + cueLen * offset;
      const r = radiusAt(x0);
      ctx.beginPath();
      ctx.moveTo(x0, -r * 0.7);
      ctx.lineTo(x0 + 5, 0);
      ctx.lineTo(x0, r * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Textured grip wrap
  fillTaper(wrapStart, wrapEnd, '#272A30', style.wrapColor, '#050608');
  ctx.save();
  ctx.strokeStyle = style.wrapStripe;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.8;
  for (let x = wrapStart + 3; x < wrapEnd - 2; x += 4.5) {
    const r = radiusAt(x);
    ctx.beginPath();
    ctx.moveTo(x, -r * 0.85);
    ctx.lineTo(x + 1.5, r * 0.85);
    ctx.stroke();
  }
  ctx.restore();

  // Joint collar (metallic brushed band + decorative rings)
  fillTaper(jointStart, jointEnd, style.collarHighlight, style.collarColor, '#4A3A1E');
  ctx.fillStyle = style.inlayColor;
  ctx.fillRect(jointStart - 2.2, -rJoint + 0.1, 1.4, (rJoint - 0.1) * 2);
  ctx.fillRect(jointEnd + 0.8, -rJoint + 0.1, 1.4, (rJoint - 0.1) * 2);

  // Butt cap
  fillTaper(capStart, endX, style.collarHighlight, style.capColor, '#2A2112');
  ctx.fillStyle = '#0B0D10';
  ctx.fillRect(endX - 1.8, -rEnd, 1.8, rEnd * 2);

  // Ferrule
  fillTaper(gap + tipLen, ferruleEnd, '#FFFFFF', style.ferruleColor, '#CBD5E1');

  // Chalked leather tip
  ctx.fillStyle = style.tipColor;
  ctx.beginPath();
  ctx.roundRect(gap - 0.6, -rTip, tipLen + 0.6, rTip * 2, [2, 0, 0, 2]);
  ctx.fill();

  // Continuous glossy upper specular highlight across the whole stick
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(ferruleEnd, -rTip * 0.45);
  ctx.lineTo(capStart, -rEnd * 0.48);
  ctx.stroke();
  ctx.restore();
}
