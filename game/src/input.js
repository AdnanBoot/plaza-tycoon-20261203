// Mouse and keyboard input bindings for Plaza Tycoon.

import { BUILDINGS } from './config.js';
import { getSlotRects, hitTestSlot } from './render.js';

export function bindInput({ canvas, world, audio, onUiChange }) {
  let hoverSlotIndex = null;

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('mousemove', (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    const idx = hitTestSlot(pos.x, pos.y, canvas.width, canvas.height);
    if (idx !== hoverSlotIndex) {
      hoverSlotIndex = idx;
      canvas.style.cursor = idx !== null ? 'pointer' : 'default';
    }
  });

  canvas.addEventListener('mouseleave', () => {
    hoverSlotIndex = null;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('click', (e) => {
    if (world.state.mode !== 'playing') return;
    const pos = toCanvasCoords(e.clientX, e.clientY);
    const idx = hitTestSlot(pos.x, pos.y, canvas.width, canvas.height);
    if (idx === null) return;

    const slot = world.state.slots[idx];
    const { rects } = getSlotRects(canvas.width, canvas.height);
    const slotRect = rects[idx];

    if (idx >= world.state.openSlots) {
      const res = world.buyExpansion();
      if (res.ok) {
        audio.playBuild();
        world.addPopup(slotRect.x + slotRect.w / 2, slotRect.y + 20, 'Expanded!', '#38bdf8');
      } else {
        audio.playError();
        world.addPopup(slotRect.x + slotRect.w / 2, slotRect.y + 20, res.reason, '#f87171');
      }
      onUiChange();
      return;
    }

    if (!slot.building) {
      const res = world.buildOnSlot(idx);
      if (res.ok) {
        audio.playBuild();
        world.addPopup(slotRect.x + slotRect.w / 2, slotRect.y + 18, `-${res.def.cost}c`, '#facc15');
      } else {
        audio.playError();
        world.addPopup(slotRect.x + slotRect.w / 2, slotRect.y + 18, res.reason, '#f87171');
      }
    } else {
      world.state.selectedSlotIndex = idx;
    }
    onUiChange();
  });

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'm') {
      audio.toggleMute();
      onUiChange();
      return;
    }
    if (world.state.mode === 'title' && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      world.state.mode = 'playing';
      audio.playHire();
      onUiChange();
      return;
    }
    if (world.state.mode === 'profit' && key === 'r') {
      e.preventDefault();
      world.reset(world.state.seed, 'playing');
      audio.playBuild();
      onUiChange();
      return;
    }
    if (world.state.mode !== 'playing') return;

    if (e.key === 'Enter') {
      e.preventDefault();
      const ledger = world.endDay();
      if (ledger) audio.playDayEnd(ledger.profit >= 0);
      onUiChange();
      return;
    }
    if (key === 'r') {
      e.preventDefault();
      world.reset(world.state.seed, 'playing');
      audio.playBuild();
      onUiChange();
      return;
    }
    const buildIdx = ['1', '2', '3', '4', '5'].indexOf(e.key);
    if (buildIdx !== -1 && BUILDINGS[buildIdx]) {
      world.state.selectedBuildId = BUILDINGS[buildIdx].id;
      onUiChange();
    }
  });

  return {
    getHoverSlotIndex: () => hoverSlotIndex,
  };
}
