import * as THREE from 'three';
import type { PlayerSlot } from '../../engine/gameTypes';
import { PLAYER_COLORS, type MonopolyTileDef } from './monopolyTypes';

const FONT_FAMILY = '"Manrope Variable", "Manrope", "Segoe UI", system-ui, sans-serif';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function finalizeTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.needsUpdate = true;
  return texture;
}

export function createTileTexture(
  tile: MonopolyTileDef,
  owner: PlayerSlot | null,
  mortgaged: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const isCorner = tile.index % 10 === 0;
  const w = isCorner ? 384 : 256;
  const h = isCorner ? 384 : 448;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment lacquerware card surface
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#FBF7EE');
  bg.addColorStop(1, '#EFE6D2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp subtle border frame
  ctx.strokeStyle = '#C9B99B';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, w - 5, h - 5);

  if (isCorner) {
    drawCornerContent(ctx, tile, w, h);
  } else if (tile.type === 'PROPERTY') {
    const bandH = Math.round(h * 0.24);
    ctx.fillStyle = tile.groupColor;
    ctx.fillRect(5, 5, w - 10, bandH);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(5, 5, w - 10, 6);

    // Subtle divider under color band
    ctx.strokeStyle = '#8F7A5A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(5, bandH + 5);
    ctx.lineTo(w - 5, bandH + 5);
    ctx.stroke();

    // City name
    ctx.fillStyle = '#1E2430';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 32px ${FONT_FAMILY}`;
    const nameLines = wrapText(ctx, tile.name, w - 34, 2);
    const nameStartY = nameLines.length === 1 ? h * 0.44 : h * 0.4;
    nameLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, nameStartY + idx * 38);
    });

    // Landmark subtitle
    ctx.fillStyle = '#5A5243';
    ctx.font = `600 20px ${FONT_FAMILY}`;
    const subLines = wrapText(ctx, tile.subtitle, w - 28, 2);
    const subY = nameStartY + nameLines.length * 36 + 18;
    subLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, subY + idx * 24);
    });

    // Price pill
    ctx.fillStyle = '#2A2218';
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText(`${tile.price} Tr`, w / 2, h - 46);
  } else {
    // Non-property edge tiles (Railroad, Utility, Chance, Community Chest, Tax)
    ctx.fillStyle = tile.groupColor;
    ctx.fillRect(5, 5, w - 10, 14);

    // Emblem circle
    const cy = h * 0.42;
    ctx.fillStyle = `${tile.groupColor}1E`;
    ctx.beginPath();
    ctx.arc(w / 2, cy, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tile.groupColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tile.groupColor;
    if (tile.type === 'RAILROAD') {
      ctx.font = `800 44px ${FONT_FAMILY}`;
      ctx.fillText('GA', w / 2, cy + 2);
    } else if (tile.type === 'UTILITY') {
      ctx.font = `800 38px ${FONT_FAMILY}`;
      ctx.fillText(tile.index === 12 ? 'EVN' : 'H₂O', w / 2, cy + 2);
    } else if (tile.type === 'CHANCE') {
      ctx.font = `900 72px ${FONT_FAMILY}`;
      ctx.fillText('?', w / 2, cy + 4);
    } else if (tile.type === 'COMMUNITY_CHEST') {
      ctx.font = `900 54px ${FONT_FAMILY}`;
      ctx.fillText('★', w / 2, cy + 4);
    } else if (tile.type === 'TAX') {
      ctx.font = `900 42px ${FONT_FAMILY}`;
      ctx.fillText('₫', w / 2, cy + 2);
    }

    // Name
    ctx.fillStyle = '#1E2430';
    ctx.font = `800 28px ${FONT_FAMILY}`;
    const lines = wrapText(ctx, tile.name, w - 28, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, h * 0.67 + idx * 32);
    });

    if (tile.price > 0) {
      ctx.fillStyle = tile.type === 'TAX' ? '#B91C1C' : '#2A2218';
      ctx.font = `800 28px ${FONT_FAMILY}`;
      ctx.fillText(tile.type === 'TAX' ? `-${tile.price} Tr` : `${tile.price} Tr`, w / 2, h - 46);
    }
  }

  // Owner ribbon strip
  if (owner) {
    ctx.fillStyle = PLAYER_COLORS[owner];
    ctx.fillRect(5, h - 18, w - 10, 13);
  }

  // Mortgaged stamp overlay
  if (mortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(28, 25, 23, 0.32)';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.42);
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(-130, -24, 260, 48);
    ctx.strokeStyle = '#FEE2E2';
    ctx.lineWidth = 3;
    ctx.strokeRect(-126, -20, 252, 40);
    ctx.fillStyle = '#FEF2F2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText('ĐÃ THẾ CHẤP', 0, 1);
    ctx.restore();
  }

  return finalizeTexture(canvas, maxAnisotropy);
}

function drawCornerContent(ctx: CanvasRenderingContext2D, tile: MonopolyTileDef, w: number, h: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (tile.type === 'GO') {
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#D49B35';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    ctx.fillStyle = '#92400E';
    ctx.font = `800 34px ${FONT_FAMILY}`;
    ctx.fillText('XUẤT PHÁT', w / 2, h * 0.36);

    ctx.fillStyle = '#B91C1C';
    ctx.font = `900 44px ${FONT_FAMILY}`;
    ctx.fillText('+200 Tr', w / 2, h * 0.56);

    // Direction arrow pointing left toward tile 1
    ctx.fillStyle = '#D49B35';
    ctx.beginPath();
    ctx.moveTo(76, h * 0.78);
    ctx.lineTo(132, h * 0.72);
    ctx.lineTo(132, h * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(130, h * 0.76, 170, 16);
  } else if (tile.type === 'JAIL') {
    // Inner orange-slate cell area for jailed pawns
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(w * 0.24, 14, w * 0.72, h * 0.62);
    // Bars
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 7;
    for (let i = 0; i < 5; i++) {
      const bx = w * 0.31 + i * 54;
      ctx.beginPath();
      ctx.moveTo(bx, 18);
      ctx.lineTo(bx, h * 0.65);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 28px ${FONT_FAMILY}`;
    ctx.fillText('TẠM GIAM', w * 0.6, h * 0.42);
    ctx.fillStyle = '#1E293B';
    ctx.font = `800 24px ${FONT_FAMILY}`;
    ctx.fillText('THĂM NUÔI', w / 2, h * 0.84);
  } else if (tile.type === 'FREE_PARKING') {
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#047857';
    ctx.font = `800 32px ${FONT_FAMILY}`;
    ctx.fillText('TRẠM DỪNG', w / 2, h * 0.36);
    ctx.fillText('MIỄN PHÍ', w / 2, h * 0.5);
    ctx.font = `900 48px ${FONT_FAMILY}`;
    ctx.fillText('☕', w / 2, h * 0.72);
  } else {
    ctx.fillStyle = '#FEF2F2';
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#B91C1C';
    ctx.font = `900 40px ${FONT_FAMILY}`;
    ctx.fillText('VÀO TÙ', w / 2, h * 0.42);
    ctx.fillStyle = '#7F1D1D';
    ctx.font = `700 24px ${FONT_FAMILY}`;
    ctx.fillText('Tới ô 10', w / 2, h * 0.62);
    ctx.font = `800 20px ${FONT_FAMILY}`;
    ctx.fillText('Không qua Xuất Phát', w / 2, h * 0.76);
  }
}

export function createCenterCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Jade-teal East Sea gradient
  const sea = ctx.createRadialGradient(size * 0.48, size * 0.45, 80, size * 0.5, size * 0.5, size * 0.72);
  sea.addColorStop(0, '#1B6B7C');
  sea.addColorStop(0.55, '#0F4C5C');
  sea.addColorStop(1, '#0A2E3B');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, size, size);

  // Subtle bathymetry contour rings
  ctx.strokeStyle = 'rgba(212, 155, 53, 0.14)';
  ctx.lineWidth = 2;
  for (let r = 130; r <= 470; r += 68) {
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Nautical latitude/longitude hairline grid
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.08)';
  ctx.lineWidth = 1.5;
  for (let g = 128; g < size; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();
  }

  // Brass lacquer double border
  ctx.strokeStyle = '#D49B35';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, size - 40, size - 40);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(34, 34, size - 68, size - 68);

  // Compass rose in bottom-right ocean area
  ctx.save();
  ctx.translate(size * 0.8, size * 0.8);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = i === 0 ? '#F6D57A' : 'rgba(246, 213, 122, 0.5)';
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(10, 0);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#FDE68A';
  ctx.font = `800 20px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('B', 0, -68);
  ctx.restore();

  // Golden crest banner on left side beside the S-map
  ctx.save();
  ctx.translate(215, 220);
  ctx.fillStyle = 'rgba(246, 213, 122, 0.92)';
  ctx.textAlign = 'center';
  ctx.font = `800 42px ${FONT_FAMILY}`;
  ctx.fillText('CỜ TỶ PHÚ', 0, 0);
  ctx.font = `900 56px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FDE68A';
  ctx.fillText('VIỆT NAM', 0, 62);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = `700 20px ${FONT_FAMILY}`;
  ctx.fillText('PHIÊN BẢN DI SẢN 3D', 0, 108);
  ctx.restore();

  // Subtle archipelago labels
  ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('QĐ. Hoàng Sa', size * 0.76, size * 0.36);
  ctx.fillText('QĐ. Trường Sa', size * 0.8, size * 0.62);
  ctx.fillText('BIỂN ĐÔNG', size * 0.78, size * 0.49);

  return finalizeTexture(canvas, maxAnisotropy);
}

export function createDiceFaceTexture(pips: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.4, size * 0.35, 16, size * 0.5, size * 0.5, size * 0.75);
  grad.addColorStop(0, '#FFFDF7');
  grad.addColorStop(1, '#E8DEC8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#C9B99B';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const c = size / 2;
  const o = 62;
  const positions: Record<number, Array<[number, number]>> = {
    1: [[c, c]],
    2: [[c - o, c - o], [c + o, c + o]],
    3: [[c - o, c - o], [c, c], [c + o, c + o]],
    4: [[c - o, c - o], [c + o, c - o], [c - o, c + o], [c + o, c + o]],
    5: [[c - o, c - o], [c + o, c - o], [c, c], [c - o, c + o], [c + o, c + o]],
    6: [[c - o, c - o], [c + o, c - o], [c - o, c], [c + o, c], [c - o, c + o], [c + o, c + o]],
  };

  // Classic Vietnamese/Asian ivory die: 1 and 4 are crimson, others obsidian
  ctx.fillStyle = pips === 1 || pips === 4 ? '#C81E1E' : '#1E2430';
  const radius = pips === 1 ? 30 : 22;
  for (const [x, y] of positions[pips] ?? []) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, maxAnisotropy);
}
