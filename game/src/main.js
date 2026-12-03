// Entrypoint for Plaza Tycoon: wires world, renderer, input, audio, HUD DOM, and ?shot=/?demo=.

import { createAudio } from './audio.js';
import { BUILDINGS, GAME_CONFIG, STAFF_TYPES } from './config.js';
import { bindInput } from './input.js';
import { renderWorld } from './render.js';
import { applyShotIfRequested, createDemoRunner } from './shots.js';
import { createWorld, getBuildingDef, getUpgradeCost } from './world.js';

const canvas = document.getElementById('plaza-canvas');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261203;
const world = createWorld(seed);
const audio = createAudio();

const el = {
  cash: document.getElementById('hud-cash'),
  worth: document.getElementById('hud-worth'),
  day: document.getElementById('hud-day'),
  goalFill: document.getElementById('goal-fill'),
  goalPct: document.getElementById('goal-pct'),
  event: document.getElementById('hud-event'),
  mute: document.getElementById('btn-mute'),
  endDay: document.getElementById('btn-end-day'),
  custFace: document.getElementById('cust-face'),
  custCount: document.getElementById('cust-count'),
  custSat: document.getElementById('cust-sat'),
  custTotal: document.getElementById('cust-total'),
  visitsList: document.getElementById('visits-list'),
  ledRev: document.getElementById('led-rev'),
  ledUpkeep: document.getElementById('led-upkeep'),
  ledWages: document.getElementById('led-wages'),
  ledProfit: document.getElementById('led-profit'),
  hireGrid: document.getElementById('hire-grid'),
  staffCount: document.getElementById('staff-count'),
  staffList: document.getElementById('staff-list'),
  btnExpand: document.getElementById('btn-expand'),
  btnPromo: document.getElementById('btn-promo'),
  buildBar: document.getElementById('build-bar'),
  selectedBar: document.getElementById('selected-bar'),
  dayToast: document.getElementById('day-toast'),
  titleOverlay: document.getElementById('title-overlay'),
  profitOverlay: document.getElementById('profit-overlay'),
  profitRank: document.getElementById('profit-rank'),
  profitGrid: document.getElementById('profit-grid'),
  btnStart: document.getElementById('btn-start'),
  btnRestart: document.getElementById('btn-restart'),
};

function syncHud() {
  const { state } = world;
  const worth = world.getNetWorth();
  const pct = Math.min(100, Math.round((worth / GAME_CONFIG.goalNetWorth) * 100));

  el.cash.textContent = `${state.cash}c`;
  el.worth.textContent = `${worth}c`;
  el.day.textContent = `Day ${state.day} / ${GAME_CONFIG.totalDays}`;
  el.goalFill.style.width = `${pct}%`;
  el.goalPct.textContent = `${pct}%`;

  const ev = state.currentEvent;
  el.event.textContent = `${ev.title}: ${ev.desc}`;
  el.event.className = `event-pill event-${ev.tone}`;

  el.mute.textContent = audio.isMuted() ? 'SFX: OFF' : 'SFX: ON';
  el.endDay.disabled = state.mode !== 'playing';

  // Customers panel
  const visitors = world.getVisitorStats();
  el.custCount.textContent = String(visitors.totalVisitors);
  el.custSat.textContent = `${visitors.satisfaction}%`;
  el.custSat.className = visitors.satisfaction >= 75 ? 'pos' : visitors.satisfaction >= 50 ? 'gold' : 'neg';
  el.custFace.textContent = visitors.satisfaction >= 75 ? ':D' : visitors.satisfaction >= 50 ? ':)' : ':/';
  el.custTotal.textContent = String(state.totals.customersServed);

  el.visitsList.innerHTML = '';
  for (const b of BUILDINGS) {
    const count = visitors.visitsByType[b.id] || 0;
    const row = document.createElement('div');
    row.className = 'visit-item';
    row.innerHTML = `<span>${b.name}</span><span>${count} visits</span>`;
    el.visitsList.appendChild(row);
  }

  // Ledger panel
  const ledger = world.getProjectedLedger();
  el.ledRev.textContent = `+${ledger.revenue}c`;
  el.ledUpkeep.textContent = `-${ledger.upkeep}c`;
  el.ledWages.textContent = `-${ledger.wages}c`;
  const sign = ledger.profit >= 0 ? '+' : '';
  el.ledProfit.textContent = `${sign}${ledger.profit}c`;
  el.ledProfit.className = ledger.profit >= 0 ? 'pos' : 'neg';

  // Hire staff buttons
  const builtCount = world.getBuiltSlots().length;
  el.hireGrid.innerHTML = '';
  for (const st of STAFF_TYPES) {
    const btn = document.createElement('button');
    btn.className = 'hire-btn';
    btn.disabled = state.mode !== 'playing' || builtCount < st.minShops;
    const targetNote = st.id === 'cashier' ? ` (${getBuildingDef(state.cashierTargetId).name})` : '';
    const lockNote = builtCount < st.minShops ? ` (Needs ${st.minShops} shops)` : '';
    btn.innerHTML = `
      <div>
        <div>Hire ${st.role}${targetNote}</div>
        <div class="hire-sub">${st.bonusText}${lockNote}</div>
      </div>
      <span class="gold">${st.wage}c/d</span>
    `;
    btn.addEventListener('click', () => {
      const res = world.hireStaff(st.id);
      if (res.ok) {
        audio.playHire();
      } else {
        audio.playError();
      }
      syncHud();
    });
    el.hireGrid.appendChild(btn);
  }

  // Active staff roster
  el.staffCount.textContent = `${state.staff.length} hired`;
  el.staffList.innerHTML = '';
  if (state.staff.length === 0) {
    const empty = document.createElement('div');
    empty.style.fontSize = '11px';
    empty.style.color = '#64748b';
    empty.textContent = 'No staff hired yet.';
    el.staffList.appendChild(empty);
  } else {
    for (const member of state.staff) {
      const row = document.createElement('div');
      row.className = 'staff-row';
      const target = member.assignedBuildingId ? ` (${getBuildingDef(member.assignedBuildingId).name})` : '';
      row.innerHTML = `
        <div><strong>${member.name}</strong><div class="hire-sub">${member.role}${target} · -${member.wage}c/d</div></div>
      `;
      const fireBtn = document.createElement('button');
      fireBtn.className = 'btn-fire';
      fireBtn.textContent = 'Fire';
      fireBtn.addEventListener('click', () => {
        world.fireStaff(member.uid);
        syncHud();
      });
      row.appendChild(fireBtn);
      el.staffList.appendChild(row);
    }
  }

  // Expansion & Promo buttons
  const nextExp = GAME_CONFIG.expansions[state.expansionLevel];
  if (nextExp) {
    el.btnExpand.textContent = `${nextExp.name} — ${nextExp.cost}c`;
    el.btnExpand.disabled = state.mode !== 'playing' || state.cash < nextExp.cost;
  } else {
    el.btnExpand.textContent = 'All 12 Plots Unlocked';
    el.btnExpand.disabled = true;
  }
  el.btnPromo.textContent = state.promoActive
    ? 'Promo Active (+18 Attract)'
    : `Street Promo (${GAME_CONFIG.marketingBoostCost}c)`;
  el.btnPromo.disabled =
    state.mode !== 'playing' || state.promoActive || state.cash < GAME_CONFIG.marketingBoostCost;

  // Build menu
  el.buildBar.innerHTML = '';
  for (const b of BUILDINGS) {
    const card = document.createElement('button');
    card.className = `build-card${state.selectedBuildId === b.id ? ' selected' : ''}`;
    card.innerHTML = `
      <div class="build-head">
        <div><span class="build-swatch" style="background:${b.color}"></span><span class="build-name">${b.name}</span></div>
        <span class="build-key">[${b.key}]</span>
      </div>
      <div class="build-cost">${b.cost} coins</div>
      <div class="build-meta">
        <span class="pos">+${b.income}/day</span>
        <span class="neg">-${b.upkeep}/day</span>
      </div>
    `;
    card.addEventListener('click', () => {
      state.selectedBuildId = b.id;
      state.cashierTargetId = b.id;
      syncHud();
    });
    el.buildBar.appendChild(card);
  }

  // Selected shop contextual bar
  const selSlot = state.selectedSlotIndex !== null ? state.slots[state.selectedSlotIndex] : null;
  if (state.mode === 'playing' && selSlot && selSlot.building) {
    const def = getBuildingDef(selSlot.building.id);
    const upCost = getUpgradeCost(def, selSlot.building.level);
    const income = world.getShopIncomeForSlot(selSlot);
    el.selectedBar.style.display = 'flex';
    el.selectedBar.innerHTML = `
      <strong>${def.name} Lv.${selSlot.building.level}</strong>
      <span class="pos">+${income}c/day</span>
    `;
    if (upCost !== null) {
      const upBtn = document.createElement('button');
      upBtn.className = 'btn-upgrade';
      upBtn.textContent = `Upgrade Lv.${selSlot.building.level + 1} (${upCost}c)`;
      upBtn.disabled = state.cash < upCost;
      upBtn.addEventListener('click', () => {
        const res = world.upgradeSlot(selSlot.index);
        if (res.ok) audio.playUpgrade();
        else audio.playError();
        syncHud();
      });
      el.selectedBar.appendChild(upBtn);
    } else {
      const maxTag = document.createElement('span');
      maxTag.className = 'gold';
      maxTag.textContent = 'MAX LV';
      el.selectedBar.appendChild(maxTag);
    }
    const demBtn = document.createElement('button');
    demBtn.className = 'btn-demolish';
    demBtn.textContent = `Sell (+${Math.round(def.cost * 0.5)}c)`;
    demBtn.addEventListener('click', () => {
      world.demolishSlot(selSlot.index);
      audio.playCoin();
      syncHud();
    });
    el.selectedBar.appendChild(demBtn);
  } else {
    el.selectedBar.style.display = 'none';
  }

  // Day toast
  if (state.dayToast && state.mode === 'playing') {
    el.dayToast.style.display = 'block';
    el.dayToast.textContent = state.dayToast.text;
    el.dayToast.style.borderColor = state.dayToast.tone === 'good' ? '#22c55e' : '#ef4444';
  } else {
    el.dayToast.style.display = 'none';
  }

  // Overlays
  el.titleOverlay.classList.toggle('visible', state.mode === 'title');
  el.profitOverlay.classList.toggle('visible', state.mode === 'profit');

  if (state.mode === 'profit') {
    const summary = world.getProfitSummary();
    el.profitRank.textContent = `${summary.rank.title} · ${summary.goalMet ? 'Goal Met!' : 'Goal Missed'}`;
    el.profitRank.style.color = summary.rank.color;
    const bestText = summary.bestShop
      ? `${summary.bestShop.name} Lv.${summary.bestShop.level} (${summary.bestShop.totalEarned}c)`
      : 'None';
    el.profitGrid.innerHTML = `
      <div class="kv-row"><span>Total Revenue</span><strong class="pos">+${summary.totalRevenue}c</strong></div>
      <div class="kv-row"><span>Shop Upkeep</span><strong class="neg">-${summary.totalUpkeep}c</strong></div>
      <div class="kv-row"><span>Staff Wages Paid</span><strong class="neg">-${summary.totalWages}c</strong></div>
      <div class="kv-row"><span>Net Operating Profit</span><strong class="${summary.netProfit >= 0 ? 'pos' : 'neg'}">${summary.netProfit >= 0 ? '+' : ''}${summary.netProfit}c</strong></div>
      <div class="kv-row"><span>Best-Earning Shop</span><strong class="gold">${bestText}</strong></div>
      <div class="kv-row"><span>Customers Served</span><strong>${summary.customersServed}</strong></div>
      <hr style="border:0;border-top:1px solid #334155;" />
      <div class="kv-row"><strong>Final Net Worth (Cash + Plaza)</strong><strong class="gold">${summary.netWorth}c</strong></div>
    `;
  }
}

el.btnStart.addEventListener('click', () => {
  world.state.mode = 'playing';
  audio.playHire();
  syncHud();
});

el.btnRestart.addEventListener('click', () => {
  world.reset(seed, 'playing');
  audio.playBuild();
  syncHud();
});

el.btnExpand.addEventListener('click', () => {
  const res = world.buyExpansion();
  if (res.ok) audio.playBuild();
  else audio.playError();
  syncHud();
});

el.btnPromo.addEventListener('click', () => {
  const res = world.buyPromo();
  if (res.ok) audio.playCoin();
  else audio.playError();
  syncHud();
});

el.endDay.addEventListener('click', () => {
  const ledger = world.endDay();
  if (ledger) audio.playDayEnd(ledger.profit >= 0);
  syncHud();
});

el.mute.addEventListener('click', () => {
  audio.toggleMute();
  syncHud();
});

const input = bindInput({ canvas, world, audio, onUiChange: syncHud });
applyShotIfRequested(world, params);
const demoTick = params.get('demo') === '1' ? createDemoRunner(world, syncHud) : null;
syncHud();

// Expose read-only state hook for automated play-testing
window.__PLAZA_STATE__ = () => ({
  mode: world.state.mode,
  day: world.state.day,
  cash: world.state.cash,
  netWorth: world.getNetWorth(),
  builtCount: world.getBuiltSlots().length,
  staffCount: world.state.staff.length,
  ledger: world.getProjectedLedger(),
});

let lastTs = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;
  world.update(dt);
  if (demoTick) demoTick(dt);
  renderWorld(ctx, world, input.getHoverSlotIndex(), canvas.width, canvas.height);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
