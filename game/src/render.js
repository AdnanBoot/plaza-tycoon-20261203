// Canvas renderer for Plaza Tycoon: sky, plaza grid, 5 distinct shop silhouettes, street, and walking customers.

import { GAME_CONFIG } from './config.js';
import { getBuildingDef } from './world.js';

export function getSlotRects(width, height) {
  const cols = GAME_CONFIG.gridCols;
  const rows = GAME_CONFIG.gridRows;
  const streetHeight = Math.round(height * 0.23);
  const topMargin = Math.round(height * 0.14);
  const sideMargin = Math.round(width * 0.045);
  const gapX = 14;
  const gapY = 12;
  const availW = width - sideMargin * 2 - gapX * (cols - 1);
  const availH = height - topMargin - streetHeight - 16 - gapY * (rows - 1);
  const slotW = Math.floor(availW / cols);
  const slotH = Math.floor(availH / rows);

  const rects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rects.push({
        index: r * cols + c,
        x: sideMargin + c * (slotW + gapX),
        y: topMargin + r * (slotH + gapY),
        w: slotW,
        h: slotH,
      });
    }
  }
  return { rects, streetY: height - streetHeight, streetHeight };
}

export function hitTestSlot(canvasX, canvasY, width, height) {
  const { rects } = getSlotRects(width, height);
  for (const r of rects) {
    if (canvasX >= r.x && canvasX <= r.x + r.w && canvasY >= r.y && canvasY <= r.y + r.h) {
      return r.index;
    }
  }
  return null;
}

function drawRoundedRect(ctx, x, y, w, h, rad) {
  const r = Math.min(rad, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShopArt(ctx, rect, building, def, income) {
  const { x, y, w, h } = rect;
  const pad = 6;
  const bx = x + pad;
  const by = y + pad + 10;
  const bw = w - pad * 2;
  const bh = h - pad * 2 - 12;

  // Shadow
  ctx.fillStyle = 'rgba(10, 15, 28, 0.28)';
  drawRoundedRect(ctx, bx + 3, by + 4, bw, bh, 8);
  ctx.fill();

  // Main building body
  const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
  grad.addColorStop(0, def.color);
  grad.addColorStop(1, '#1e272e');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, bx, by, bw, bh, 7);
  ctx.fill();

  // Roof / awning silhouette per building type
  if (def.id === 'kiosk') {
    ctx.fillStyle = def.roof;
    drawRoundedRect(ctx, bx - 3, by - 4, bw + 6, 14, 4);
    ctx.fill();
    // Striped awning
    const stripes = 5;
    const sw = (bw + 4) / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#e74c3c';
      ctx.fillRect(bx - 2 + i * sw, by + 6, sw, 7);
    }
    // Counter window
    ctx.fillStyle = def.accent;
    ctx.fillRect(bx + 10, by + 18, bw - 20, bh * 0.36);
  } else if (def.id === 'cafe') {
    ctx.fillStyle = def.roof;
    drawRoundedRect(ctx, bx - 2, by - 5, bw + 4, 13, 4);
    ctx.fill();
    // Warm cafe windows
    ctx.fillStyle = '#ffeaa7';
    ctx.fillRect(bx + 8, by + 15, bw * 0.42, bh * 0.38);
    ctx.fillRect(bx + bw * 0.54, by + 15, bw * 0.36, bh * 0.38);
    // Coffee cup sign
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx + bw - 14, by + 4, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.id === 'boutique') {
    // Stepped pediment roof
    ctx.fillStyle = def.roof;
    drawRoundedRect(ctx, bx + 6, by - 8, bw - 12, 14, 5);
    ctx.fill();
    // Arched display window
    ctx.fillStyle = def.accent;
    drawRoundedRect(ctx, bx + 10, by + 13, bw - 20, bh * 0.44, 10);
    ctx.fill();
    // Display mannequin / dress silhouette
    ctx.fillStyle = '#8e44ad';
    ctx.beginPath();
    ctx.moveTo(bx + bw * 0.5, by + 17);
    ctx.lineTo(bx + bw * 0.42, by + 35);
    ctx.lineTo(bx + bw * 0.58, by + 35);
    ctx.closePath();
    ctx.fill();
    // Door
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(bx + bw * 0.4, by + bh * 0.62, bw * 0.2, bh * 0.34);
  } else if (def.id === 'arcade') {
    ctx.fillStyle = def.roof;
    drawRoundedRect(ctx, bx - 2, by - 6, bw + 4, 14, 3);
    ctx.fill();
    // Neon strip
    ctx.fillStyle = '#00d2d3';
    ctx.fillRect(bx + 4, by + 4, bw - 8, 4);
    // Glowing screen windows
    ctx.fillStyle = '#54a0ff';
    ctx.fillRect(bx + 9, by + 15, bw * 0.35, bh * 0.34);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(bx + bw * 0.52, by + 15, bw * 0.35, bh * 0.34);
  } else if (def.id === 'cinema') {
    // Grand marquee
    ctx.fillStyle = def.roof;
    drawRoundedRect(ctx, bx - 4, by - 8, bw + 8, 17, 5);
    ctx.fill();
    ctx.fillStyle = '#f1c40f';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(bx + 8 + i * ((bw - 16) / 5), by, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef9e7';
    ctx.fillRect(bx + 10, by + 14, bw - 20, 12);
    ctx.fillStyle = '#78281f';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NOW SHOWING', bx + bw / 2, by + 23);
  }

  // Bottom label bar inside building
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  drawRoundedRect(ctx, bx + 4, by + bh - 24, bw - 8, 20, 4);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(def.name, bx + 9, by + bh - 10);

  // Income badge
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`+${income}c/d`, bx + bw - 9, by + bh - 10);

  // Level pips (1-3) at top-right of slot
  for (let lv = 1; lv <= 3; lv++) {
    const px = bx + bw - 10 - (3 - lv) * 11;
    const py = by - 10;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = lv <= building.level ? '#facc15' : 'rgba(148, 163, 184, 0.4)';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function renderWorld(ctx, world, hoverSlotIndex, width, height) {
  const { state } = world;
  const { rects, streetY, streetHeight } = getSlotRects(width, height);

  // Sky / backdrop gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#1e3a5f');
  sky.addColorStop(0.28, '#2d5a7b');
  sky.addColorStop(0.32, '#334155');
  sky.addColorStop(1, '#1e293b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Subtle distant skyline silhouettes
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  const skyline = [34, 52, 28, 64, 42, 58, 30, 48, 68, 36, 50, 40];
  const segW = width / skyline.length;
  skyline.forEach((sh, i) => {
    ctx.fillRect(i * segW + 4, streetY * 0.16 - sh + 28, segW - 8, sh);
  });

  // Plaza paved terrace
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, Math.round(height * 0.11), width, streetY - Math.round(height * 0.11));

  // Decorative tile grid lines on plaza
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, Math.round(height * 0.11));
    ctx.lineTo(gx, streetY);
    ctx.stroke();
  }

  // Draw 12 plot slots
  for (const rect of rects) {
    const slot = state.slots[rect.index];
    const isUnlocked = rect.index < state.openSlots;
    const isSelected = state.selectedSlotIndex === rect.index;
    const isHovered = hoverSlotIndex === rect.index;

    if (!isUnlocked) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED PLOT', rect.x + rect.w / 2, rect.y + rect.h / 2 - 4);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('Buy Expansion', rect.x + rect.w / 2, rect.y + rect.h / 2 + 14);
      continue;
    }

    if (!slot.building) {
      ctx.fillStyle = isHovered ? 'rgba(56, 189, 248, 0.16)' : 'rgba(30, 41, 59, 0.45)';
      drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.strokeStyle = isHovered ? '#38bdf8' : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = isHovered ? 2 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isHovered ? '#7dd3fc' : '#cbd5e1';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', rect.x + rect.w / 2, rect.y + rect.h / 2 + 4);

      const selDef = getBuildingDef(state.selectedBuildId);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = isHovered ? '#e0f2fe' : '#94a3b8';
      ctx.fillText(`Build ${selDef.name} (${selDef.cost}c)`, rect.x + rect.w / 2, rect.y + rect.h / 2 + 24);
    } else {
      const def = getBuildingDef(slot.building.id);
      const income = world.getShopIncomeForSlot(slot);
      drawShopArt(ctx, rect, slot.building, def, income);
      if (isSelected || isHovered) {
        ctx.strokeStyle = isSelected ? '#facc15' : '#38bdf8';
        ctx.lineWidth = isSelected ? 2.5 : 1.5;
        drawRoundedRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 8);
        ctx.stroke();
      }
    }
  }

  // Sidewalk curb + Street
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, streetY, width, 10);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, streetY + 10, width, streetHeight - 10);

  // Road dashed center line
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 16]);
  ctx.beginPath();
  ctx.moveTo(0, streetY + streetHeight * 0.62);
  ctx.lineTo(width, streetY + streetHeight * 0.62);
  ctx.stroke();
  ctx.setLineDash([]);

  // Streetlamps along the sidewalk
  for (let lx = 65; lx < width; lx += 160) {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(lx - 2, streetY - 22, 4, 24);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(lx, streetY - 24, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Walking customers on the sidewalk/street
  for (const c of state.customers) {
    const cx = c.x * width;
    const bob = Math.sin(state.time * 8 + c.bobOffset) * 2;
    const cy = streetY + 14 + c.y * (streetHeight * 0.36) + bob;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = c.shirt;
    drawRoundedRect(ctx, cx - 4.5, cy - 1, 9, 11, 3);
    ctx.fill();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx, cy - 5, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating popups
  for (const p of state.popups) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
    ctx.globalAlpha = 1;
  }
}
