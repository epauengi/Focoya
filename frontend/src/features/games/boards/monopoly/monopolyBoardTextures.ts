import * as THREE from 'three';
import type { MonopolySlot } from '../../engine/gameTypes';
import { PLAYER_COLORS, type MonopolyTileDef } from './monopolyTypes';

const FONT_FAMILY = '"Manrope Variable", "Manrope", "Segoe UI", system-ui, sans-serif';
const DISPLAY_FONT = '"Newsreader", Georgia, "Times New Roman", serif';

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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTileVectorIcon(
  ctx: CanvasRenderingContext2D,
  tile: MonopolyTileDef,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = tile.groupColor;
  ctx.strokeStyle = tile.groupColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tile.type === 'RAILROAD') {
    // Classic locomotive front silhouette
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -r * 0.56, -r * 0.52, r * 1.12, r * 0.88, 12);
    ctx.fill();
    ctx.fillStyle = '#FBF7EE';
    drawRoundedRect(ctx, -r * 0.38, -r * 0.36, r * 0.76, r * 0.34, 6);
    ctx.fill();
    // Headlight
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(0, r * 0.16, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    // Smokestack & cowcatcher tracks
    ctx.fillStyle = tile.groupColor;
    ctx.fillRect(-r * 0.14, -r * 0.68, r * 0.28, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, r * 0.38);
    ctx.lineTo(-r * 0.62, r * 0.68);
    ctx.moveTo(r * 0.35, r * 0.38);
    ctx.lineTo(r * 0.62, r * 0.68);
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, r * 0.54);
    ctx.lineTo(r * 0.5, r * 0.54);
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (tile.type === 'UTILITY' && tile.index === 12) {
    // Lightning bolt (EVN)
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -r * 0.68);
    ctx.lineTo(-r * 0.44, r * 0.08);
    ctx.lineTo(r * 0.02, r * 0.08);
    ctx.lineTo(-r * 0.12, r * 0.68);
    ctx.lineTo(r * 0.44, -r * 0.1);
    ctx.lineTo(-r * 0.02, -r * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (tile.type === 'UTILITY') {
    // Water droplet (Cấp Nước)
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.68);
    ctx.bezierCurveTo(r * 0.58, -r * 0.08, r * 0.62, r * 0.64, 0, r * 0.64);
    ctx.bezierCurveTo(-r * 0.62, r * 0.64, -r * 0.58, -r * 0.08, 0, -r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, r * 0.18, r * 0.09, r * 0.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.type === 'CHANCE') {
    // Ornate question crest
    ctx.font = `900 ${Math.round(r * 1.48)}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, r * 0.05);
  } else if (tile.type === 'COMMUNITY_CHEST') {
    // Gilded treasure / lotus chest
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -r * 0.56, -r * 0.24, r * 1.12, r * 0.66, 8);
    ctx.fill();
    ctx.fillStyle = '#0B5A54';
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.24);
    ctx.quadraticCurveTo(0, -r * 0.72, r * 0.58, -r * 0.24);
    ctx.closePath();
    ctx.fill();
    // Brass clasp & band
    ctx.fillStyle = '#F3C65D';
    ctx.fillRect(-r * 0.56, -r * 0.26, r * 1.12, r * 0.1);
    drawRoundedRect(ctx, -r * 0.14, -r * 0.34, r * 0.28, r * 0.32, 4);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, -r * 0.18, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.type === 'TAX') {
    // Stacked gold coins emblem
    for (let i = 0; i < 3; i++) {
      const y = r * 0.28 - i * r * 0.24;
      ctx.fillStyle = i === 2 ? '#D97706' : '#B45309';
      ctx.beginPath();
      ctx.ellipse(0, y, r * 0.48, r * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `900 ${Math.round(r * 0.44)}px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₫', 0, -r * 0.2);
  }
  ctx.restore();
}

export function createTileTexture(
  tile: MonopolyTileDef,
  owner: MonopolySlot | null,
  mortgaged: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const isCorner = tile.index % 10 === 0;
  const w = isCorner ? 512 : 320;
  const h = isCorner ? 512 : 540;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment lacquerware card surface
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#FFFBF2');
  bg.addColorStop(0.55, '#F6EEDF');
  bg.addColorStop(1, '#E8DAC0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle top highlight & outer frame
  ctx.strokeStyle = '#B8A07A';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.strokeStyle = 'rgba(212, 155, 53, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  if (isCorner) {
    drawCornerContent(ctx, tile, w, h);
  } else if (tile.type === 'PROPERTY') {
    const bandH = Math.round(h * 0.235);
    const bandGrad = ctx.createLinearGradient(0, 6, 0, bandH + 6);
    bandGrad.addColorStop(0, tile.groupColor);
    bandGrad.addColorStop(1, `${tile.groupColor}E6`);
    ctx.fillStyle = bandGrad;
    ctx.fillRect(6, 6, w - 12, bandH);

    // Top sheen on color header
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fillRect(6, 6, w - 12, 8);

    // Fine gold accent strip separating header band
    ctx.fillStyle = '#E6B44C';
    ctx.fillRect(6, bandH + 2, w - 12, 5);
    ctx.strokeStyle = '#6E5A3E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, bandH + 7);
    ctx.lineTo(w - 6, bandH + 7);
    ctx.stroke();

    // City name
    ctx.fillStyle = '#18202C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 42px ${DISPLAY_FONT}`;
    const nameLines = wrapText(ctx, tile.name, w - 42, 2);
    const nameStartY = nameLines.length === 1 ? h * 0.43 : h * 0.39;
    nameLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, nameStartY + idx * 48);
    });

    // Landmark subtitle
    ctx.fillStyle = '#5B5142';
    ctx.font = `600 24px ${FONT_FAMILY}`;
    const subLines = wrapText(ctx, tile.subtitle, w - 36, 2);
    const subY = nameStartY + nameLines.length * 46 + 22;
    subLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, subY + idx * 30);
    });

    // Subtle divider above price badge
    ctx.strokeStyle = 'rgba(143, 122, 90, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h - 98);
    ctx.lineTo(w * 0.76, h - 98);
    ctx.stroke();

    // Price badge
    ctx.fillStyle = '#1E160D';
    ctx.font = `800 38px ${FONT_FAMILY}`;
    ctx.fillText(`${tile.price} Tr`, w / 2, h - 58);
  } else {
    // Non-property edge tiles
    ctx.fillStyle = tile.groupColor;
    ctx.fillRect(6, 6, w - 12, 18);
    ctx.fillStyle = '#E6B44C';
    ctx.fillRect(6, 22, w - 12, 4);

    // Emblem medallion
    const cy = h * 0.4;
    ctx.fillStyle = `${tile.groupColor}18`;
    ctx.beginPath();
    ctx.arc(w / 2, cy, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tile.groupColor;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(212, 155, 53, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, cy, 65, 0, Math.PI * 2);
    ctx.stroke();

    drawTileVectorIcon(ctx, tile, w / 2, cy, 52);

    // Name
    ctx.fillStyle = '#18202C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 35px ${DISPLAY_FONT}`;
    const lines = wrapText(ctx, tile.name, w - 34, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, h * 0.65 + idx * 40);
    });

    if (tile.price > 0) {
      ctx.fillStyle = tile.type === 'TAX' ? '#B91C1C' : '#1E160D';
      ctx.font = `800 36px ${FONT_FAMILY}`;
      ctx.fillText(tile.type === 'TAX' ? `-${tile.price} Tr` : `${tile.price} Tr`, w / 2, h - 58);
    }
  }

  // Owner ribbon strip
  if (owner) {
    ctx.fillStyle = PLAYER_COLORS[owner];
    ctx.fillRect(6, h - 22, w - 12, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(6, h - 22, w - 12, 3);
  }

  // Mortgaged stamp overlay
  if (mortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(24, 20, 18, 0.34)';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.42);
    ctx.fillStyle = '#991B1B';
    drawRoundedRect(ctx, -158, -32, 316, 64, 8);
    ctx.fill();
    ctx.strokeStyle = '#FEE2E2';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -150, -24, 300, 48, 5);
    ctx.stroke();
    ctx.fillStyle = '#FEF2F2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 26px ${FONT_FAMILY}`;
    ctx.fillText('ĐÃ THẾ CHẤP', 0, 1);
    ctx.restore();
  }

  return finalizeTexture(canvas, maxAnisotropy);
}

function drawCornerContent(ctx: CanvasRenderingContext2D, tile: MonopolyTileDef, w: number, h: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (tile.type === 'GO') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#FFF8E1');
    grad.addColorStop(1, '#F5DFA4');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#B88424';
    ctx.lineWidth = 10;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.fillStyle = '#78350F';
    ctx.font = `700 46px ${DISPLAY_FONT}`;
    ctx.fillText('XUẤT PHÁT', w / 2, h * 0.34);

    ctx.fillStyle = '#B91C1C';
    ctx.font = `900 58px ${FONT_FAMILY}`;
    ctx.fillText('+200 Tr', w / 2, h * 0.54);

    // Ornate arrow pointing left toward tile 1
    ctx.fillStyle = '#B88424';
    ctx.beginPath();
    ctx.moveTo(92, h * 0.76);
    ctx.lineTo(176, h * 0.69);
    ctx.lineTo(164, h * 0.74);
    ctx.lineTo(410, h * 0.74);
    ctx.lineTo(410, h * 0.78);
    ctx.lineTo(164, h * 0.78);
    ctx.lineTo(176, h * 0.83);
    ctx.closePath();
    ctx.fill();
  } else if (tile.type === 'JAIL') {
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(10, 10, w - 20, h - 20);
    // Warm cell floor
    ctx.fillStyle = '#C2410C';
    ctx.fillRect(w * 0.25, 18, w * 0.71, h * 0.62);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 10;
    ctx.strokeRect(w * 0.25, 18, w * 0.71, h * 0.62);

    // Iron cell bars
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 9;
    for (let i = 1; i <= 4; i++) {
      const bx = w * 0.25 + (w * 0.71 * i) / 5;
      ctx.beginPath();
      ctx.moveTo(bx, 18);
      ctx.lineTo(bx, h * 0.62 + 18);
      ctx.stroke();
    }
    // Signplate
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    drawRoundedRect(ctx, w * 0.34, h * 0.28, w * 0.54, 62, 10);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.font = `800 34px ${FONT_FAMILY}`;
    ctx.fillText('TẠM GIAM', w * 0.61, h * 0.34);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('THĂM NUÔI', w / 2, h * 0.84);
  } else if (tile.type === 'FREE_PARKING') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#ECFDF5');
    grad.addColorStop(1, '#D1FAE5');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    ctx.fillStyle = '#065F46';
    ctx.font = `700 42px ${DISPLAY_FONT}`;
    ctx.fillText('TRẠM DỪNG', w / 2, h * 0.29);
    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('MIỄN PHÍ', w / 2, h * 0.41);

    // Drawn ceramic lotus teacup icon
    ctx.save();
    ctx.translate(w / 2, h * 0.68);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    // Steam wisps
    for (const sx of [-24, 0, 24]) {
      ctx.beginPath();
      ctx.moveTo(sx, -24);
      ctx.quadraticCurveTo(sx - 10, -48, sx + 4, -68);
      ctx.stroke();
    }
    // Cup & handle
    ctx.fillStyle = '#047857';
    ctx.beginPath();
    ctx.moveTo(-48, -10);
    ctx.lineTo(48, -10);
    ctx.quadraticCurveTo(46, 48, 0, 50);
    ctx.quadraticCurveTo(-46, 48, -48, -10);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(46, 16, 18, -Math.PI * 0.45, Math.PI * 0.55);
    ctx.stroke();
    // Saucer
    ctx.fillStyle = '#065F46';
    ctx.beginPath();
    ctx.ellipse(0, 58, 66, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, '#FEF2F2');
    grad.addColorStop(1, '#FEE2E2');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Drawn caution shield emblem
    ctx.save();
    ctx.translate(w / 2, h * 0.31);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEE2E2';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#FEF2F2';
    ctx.font = `900 58px ${FONT_FAMILY}`;
    ctx.fillText('!', 0, 4);
    ctx.restore();

    ctx.fillStyle = '#991B1B';
    ctx.font = `700 48px ${DISPLAY_FONT}`;
    ctx.fillText('VÀO TÙ', w / 2, h * 0.57);
    ctx.fillStyle = '#7F1D1D';
    ctx.font = `700 28px ${FONT_FAMILY}`;
    ctx.fillText('Tới ô 10', w / 2, h * 0.71);
    ctx.font = `600 22px ${FONT_FAMILY}`;
    ctx.fillText('Không qua Xuất Phát', w / 2, h * 0.81);
  }
}

export function createCenterCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich jade-emerald East Sea gradient
  const sea = ctx.createRadialGradient(size * 0.48, size * 0.46, 110, size * 0.5, size * 0.5, size * 0.76);
  sea.addColorStop(0, '#1D7484');
  sea.addColorStop(0.52, '#0E4E5E');
  sea.addColorStop(1, '#082934');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, size, size);

  // Subtle Trống Đồng Đông Sơn geometric sun-ray ring watermark
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.strokeStyle = 'rgba(230, 180, 76, 0.11)';
  ctx.lineWidth = 3;
  for (const r of [165, 210, 320, 430, 560, 650]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 14 sun rays
  ctx.fillStyle = 'rgba(230, 180, 76, 0.065)';
  for (let i = 0; i < 14; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 14);
    ctx.beginPath();
    ctx.moveTo(0, -165);
    ctx.lineTo(18, -320);
    ctx.lineTo(-18, -320);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Outer dotted heritage ring
  ctx.fillStyle = 'rgba(230, 180, 76, 0.14)';
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI * 2) / 48;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 595, Math.sin(a) * 595, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle nautical latitude/longitude grid
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.065)';
  ctx.lineWidth = 2;
  for (let g = 192; g < size; g += 192) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();
  }

  // Ornate double brass border with corner fretwork squares
  ctx.strokeStyle = '#D49B35';
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 26, size - 52, size - 52);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, size - 96, size - 96);

  const cornerFret = (cx: number, cy: number) => {
    ctx.fillStyle = '#D49B35';
    ctx.fillRect(cx - 12, cy - 12, 24, 24);
    ctx.strokeStyle = '#082934';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 6, cy - 6, 12, 12);
  };
  cornerFret(38, 38);
  cornerFret(size - 38, 38);
  cornerFret(38, size - 38);
  cornerFret(size - 38, size - 38);

  // Refined compass rose in bottom-right ocean
  ctx.save();
  ctx.translate(size * 0.81, size * 0.81);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const len = i % 2 === 0 ? 74 : 46;
    ctx.fillStyle = i === 0 ? '#FDE68A' : i % 2 === 0 ? 'rgba(246, 213, 122, 0.65)' : 'rgba(246, 213, 122, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(i % 2 === 0 ? 13 : 9, 0);
    ctx.lineTo(i % 2 === 0 ? -13 : -9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#FDE68A';
  ctx.font = `800 26px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('B', 0, -98);
  ctx.restore();

  // Golden heritage crest banner on left side beside the S-map
  ctx.save();
  ctx.translate(310, 315);
  ctx.fillStyle = 'rgba(246, 213, 122, 0.94)';
  ctx.textAlign = 'center';
  ctx.font = `700 56px ${DISPLAY_FONT}`;
  ctx.fillText('CỜ TỶ PHÚ', 0, 0);
  ctx.font = `700 84px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FDE68A';
  ctx.fillText('VIỆT NAM', 0, 88);
  ctx.strokeStyle = 'rgba(246, 213, 122, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-160, 128);
  ctx.lineTo(160, 128);
  ctx.stroke();
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = `700 24px ${FONT_FAMILY}`;
  ctx.fillText('DI SẢN 3D · PHIÊN BẢN SƠN MÀI', 0, 166);
  ctx.restore();

  // Archipelago labels
  ctx.fillStyle = 'rgba(254, 243, 199, 0.62)';
  ctx.font = `700 24px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('QĐ. Hoàng Sa', size * 0.77, size * 0.35);
  ctx.fillText('QĐ. Trường Sa', size * 0.81, size * 0.63);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.42)';
  ctx.font = `700 28px ${DISPLAY_FONT}`;
  ctx.fillText('BIỂN ĐÔNG', size * 0.78, size * 0.49);

  return finalizeTexture(canvas, maxAnisotropy);
}

export function createTableSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm dark walnut & lacquer studio tabletop gradient
  const rad = ctx.createRadialGradient(size * 0.5, size * 0.48, 90, size * 0.5, size * 0.5, size * 0.72);
  rad.addColorStop(0, '#271E19');
  rad.addColorStop(0.55, '#19161D');
  rad.addColorStop(1, '#0D1119');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal walnut wood grain streaks
  for (let y = 0; y < size; y += 6) {
    const alpha = 0.018 + (Math.sin(y * 0.17) * 0.5 + 0.5) * 0.025;
    ctx.fillStyle = `rgba(212, 165, 116, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, y, size, 2 + (y % 3));
  }

  return finalizeTexture(canvas, maxAnisotropy);
}

export function createDiceFaceTexture(pips: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.36, size * 0.32, 18, size * 0.5, size * 0.5, size * 0.78);
  grad.addColorStop(0, '#FFFDF9');
  grad.addColorStop(0.75, '#F2E9D6');
  grad.addColorStop(1, '#DFD2B8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle gilded bevel border
  ctx.strokeStyle = 'rgba(200, 175, 128, 0.72)';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 10, 10, size - 20, size - 20, 26);
  ctx.stroke();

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

  // Classic Vietnamese ivory die: 1 and 4 are crimson, others obsidian
  const isRed = pips === 1 || pips === 4;
  const radius = pips === 1 ? 31 : 23;
  for (const [x, y] of positions[pips] ?? []) {
    // Subtle recessed pip rim
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(x, y + 2, radius + 2, 0, Math.PI * 2);
    ctx.fill();

    const pGrad = ctx.createRadialGradient(x - 4, y - 5, 2, x, y, radius);
    if (isRed) {
      pGrad.addColorStop(0, '#E11D48');
      pGrad.addColorStop(1, '#991B1B');
    } else {
      pGrad.addColorStop(0, '#334155');
      pGrad.addColorStop(1, '#0F172A');
    }
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, maxAnisotropy);
}
