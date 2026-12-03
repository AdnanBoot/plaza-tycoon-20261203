// Core tycoon simulation: plot slots, buildings, upgrades, staff, customers, events, and ledger.

import {
  BUILDINGS,
  DAILY_EVENTS,
  GAME_CONFIG,
  RANKS,
  STAFF_NAMES,
  STAFF_TYPES,
} from './config.js';
import { createRng } from './random.js';

export function getBuildingDef(id) {
  return BUILDINGS.find((b) => b.id === id) || BUILDINGS[0];
}

export function getStaffDef(id) {
  return STAFF_TYPES.find((s) => s.id === id) || STAFF_TYPES[0];
}

export function getUpgradeCost(buildingDef, currentLevel) {
  if (currentLevel >= 3) return null;
  if (currentLevel === 1) return Math.round(buildingDef.cost * GAME_CONFIG.upgradeCostFactor);
  return Math.round(buildingDef.cost * GAME_CONFIG.upgradeLv3Factor);
}

export function createWorld(seed = 20261203) {
  let rng = createRng(seed);

  const state = {
    mode: 'title', // 'title' | 'playing' | 'profit'
    seed,
    day: 1,
    cash: GAME_CONFIG.startingCash,
    openSlots: GAME_CONFIG.initialOpenSlots,
    expansionLevel: 0,
    selectedBuildId: 'kiosk',
    selectedSlotIndex: null,
    promoActive: false,
    slots: Array.from({ length: GAME_CONFIG.gridCols * GAME_CONFIG.gridRows }, (_, i) => ({
      index: i,
      building: null, // { id, level, totalEarned, todayVisits }
    })),
    staff: [], // { uid, typeId, name, wage, assignedBuildingId }
    nextStaffUid: 1,
    currentEvent: DAILY_EVENTS[0],
    customers: [], // animated street walkers
    popups: [], // floating coin/text popups
    dayToast: null, // { text, tone, timer }
    history: [], // per-day ledger history
    totals: {
      revenue: 0,
      upkeep: 0,
      wages: 0,
      spentBuilding: 0,
      customersServed: 0,
    },
    cashierTargetId: 'kiosk',
    time: 0,
  };

  function reset(newSeed = state.seed, startMode = 'playing') {
    rng = createRng(newSeed);
    state.seed = newSeed;
    state.mode = startMode;
    state.day = 1;
    state.cash = GAME_CONFIG.startingCash;
    state.openSlots = GAME_CONFIG.initialOpenSlots;
    state.expansionLevel = 0;
    state.selectedBuildId = 'kiosk';
    state.selectedSlotIndex = null;
    state.promoActive = false;
    state.slots.forEach((s) => {
      s.building = null;
    });
    state.staff = [];
    state.nextStaffUid = 1;
    state.currentEvent = DAILY_EVENTS[0];
    state.customers = [];
    state.popups = [];
    state.dayToast = null;
    state.history = [];
    state.totals = {
      revenue: 0,
      upkeep: 0,
      wages: 0,
      spentBuilding: 0,
      customersServed: 0,
    };
    state.cashierTargetId = 'kiosk';
    spawnCustomers();
  }

  function getBuiltSlots() {
    return state.slots.filter((s) => s.building !== null);
  }

  function getPropertyValue() {
    let val = 0;
    for (const slot of state.slots) {
      if (!slot.building) continue;
      const def = getBuildingDef(slot.building.id);
      let invested = def.cost;
      if (slot.building.level >= 2) invested += getUpgradeCost(def, 1);
      if (slot.building.level >= 3) invested += getUpgradeCost(def, 2);
      val += Math.round(invested * 0.75);
    }
    return val;
  }

  function getNetWorth() {
    return state.cash + getPropertyValue();
  }

  function getSatisfaction() {
    const built = getBuiltSlots();
    if (built.length === 0) return 70;
    const distinctTypes = new Set(built.map((s) => s.building.id)).size;
    const cleaners = state.staff.filter((st) => st.typeId === 'cleaner').length;
    const raw = 72 + distinctTypes * 3 + cleaners * 5 + state.currentEvent.satDelta;
    return Math.max(25, Math.min(100, raw));
  }

  function getTotalAttraction() {
    let attraction = 0;
    for (const slot of state.slots) {
      if (!slot.building) continue;
      const def = getBuildingDef(slot.building.id);
      attraction += def.attraction * (1 + 0.25 * (slot.building.level - 1));
    }
    if (state.promoActive) attraction += GAME_CONFIG.marketingBoostAttraction;
    return attraction;
  }

  function getShopIncomeForSlot(slot) {
    if (!slot.building) return 0;
    const def = getBuildingDef(slot.building.id);
    const lvMult = GAME_CONFIG.levelMultipliers[slot.building.level - 1] ?? 1;
    const managers = state.staff.filter((st) => st.typeId === 'manager').length;
    const cashiers = state.staff.filter(
      (st) => st.typeId === 'cashier' && st.assignedBuildingId === slot.building.id
    ).length;
    const staffMult = 1 + managers * 0.25 + cashiers * 0.1;
    const eventMult = state.currentEvent.incomeMult;
    return Math.round(def.income * lvMult * staffMult * eventMult);
  }

  function getProjectedLedger() {
    const built = getBuiltSlots();
    let revenue = 0;
    let upkeep = 0;
    for (const slot of built) {
      const def = getBuildingDef(slot.building.id);
      revenue += getShopIncomeForSlot(slot);
      upkeep += def.upkeep;
    }
    const wages = state.staff.reduce((sum, st) => sum + st.wage, 0);
    const profit = revenue - upkeep - wages;
    return { revenue, upkeep, wages, profit };
  }

  function getVisitorStats() {
    const built = getBuiltSlots();
    const attraction = getTotalAttraction();
    const ev = state.currentEvent;
    const totalVisitors =
      built.length === 0
        ? 4
        : Math.max(4, Math.round((attraction * 0.55 + 8) * ev.visitorMult + ev.visitorFlat));

    const visitsByType = {};
    for (const b of BUILDINGS) visitsByType[b.id] = 0;

    if (built.length > 0 && attraction > 0) {
      for (const slot of built) {
        const def = getBuildingDef(slot.building.id);
        const shopAttr = def.attraction * (1 + 0.25 * (slot.building.level - 1));
        const share = Math.max(1, Math.round((shopAttr / attraction) * totalVisitors));
        slot.building.todayVisits = share;
        visitsByType[def.id] = (visitsByType[def.id] || 0) + share;
      }
    }
    return {
      totalVisitors,
      satisfaction: getSatisfaction(),
      visitsByType,
    };
  }

  function addPopup(x, y, text, color = '#f1c40f') {
    state.popups.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
  }

  function spawnCustomers() {
    const { totalVisitors } = getVisitorStats();
    const targetCount = Math.min(28, Math.max(4, Math.round(totalVisitors * 0.55)));
    const shirtPalette = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e84393'];
    const customers = [];
    for (let i = 0; i < targetCount; i++) {
      customers.push({
        x: rng.next(),
        y: 0.2 + rng.next() * 0.65,
        dir: rng.next() > 0.5 ? 1 : -1,
        speed: 0.04 + rng.next() * 0.055,
        shirt: shirtPalette[i % shirtPalette.length],
        bobOffset: rng.next() * Math.PI * 2,
        happy: rng.next() > 0.2,
      });
    }
    state.customers = customers;
  }

  function buildOnSlot(slotIndex, buildingId = state.selectedBuildId) {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    const slot = state.slots[slotIndex];
    if (!slot || slotIndex >= state.openSlots) return { ok: false, reason: 'Plot locked' };
    if (slot.building) return { ok: false, reason: 'Plot occupied' };
    const def = getBuildingDef(buildingId);
    if (state.cash < def.cost) return { ok: false, reason: `Need ${def.cost} coins` };

    state.cash -= def.cost;
    state.totals.spentBuilding += def.cost;
    slot.building = {
      id: def.id,
      level: 1,
      totalEarned: 0,
      todayVisits: 0,
    };
    state.selectedSlotIndex = slotIndex;
    state.cashierTargetId = def.id;
    spawnCustomers();
    return { ok: true, def };
  }

  function upgradeSlot(slotIndex) {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    const slot = state.slots[slotIndex];
    if (!slot || !slot.building) return { ok: false, reason: 'No building' };
    if (slot.building.level >= 3) return { ok: false, reason: 'Max level' };
    const def = getBuildingDef(slot.building.id);
    const cost = getUpgradeCost(def, slot.building.level);
    if (state.cash < cost) return { ok: false, reason: `Need ${cost} coins` };

    state.cash -= cost;
    state.totals.spentBuilding += cost;
    slot.building.level += 1;
    spawnCustomers();
    return { ok: true, def, level: slot.building.level, cost };
  }

  function demolishSlot(slotIndex) {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    const slot = state.slots[slotIndex];
    if (!slot || !slot.building) return { ok: false, reason: 'No building' };
    const def = getBuildingDef(slot.building.id);
    const refund = Math.round(def.cost * 0.5);
    state.cash += refund;
    slot.building = null;
    if (state.selectedSlotIndex === slotIndex) state.selectedSlotIndex = null;
    spawnCustomers();
    return { ok: true, refund };
  }

  function buyExpansion() {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    const nextExp = GAME_CONFIG.expansions[state.expansionLevel];
    if (!nextExp) return { ok: false, reason: 'All plots unlocked' };
    if (state.cash < nextExp.cost) return { ok: false, reason: `Need ${nextExp.cost} coins` };
    state.cash -= nextExp.cost;
    state.openSlots += nextExp.slotsAdded;
    state.expansionLevel += 1;
    return { ok: true, expansion: nextExp };
  }

  function buyPromo() {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    if (state.promoActive) return { ok: false, reason: 'Promo already active' };
    if (state.cash < GAME_CONFIG.marketingBoostCost) {
      return { ok: false, reason: `Need ${GAME_CONFIG.marketingBoostCost} coins` };
    }
    state.cash -= GAME_CONFIG.marketingBoostCost;
    state.promoActive = true;
    spawnCustomers();
    return { ok: true };
  }

  function hireStaff(typeId, assignedBuildingId = state.cashierTargetId) {
    if (state.mode !== 'playing') return { ok: false, reason: 'Not playing' };
    const def = getStaffDef(typeId);
    const builtCount = getBuiltSlots().length;
    if (builtCount < def.minShops) {
      return { ok: false, reason: `Requires ${def.minShops} shops` };
    }
    const name = STAFF_NAMES[(state.nextStaffUid - 1) % STAFF_NAMES.length];
    const member = {
      uid: state.nextStaffUid++,
      typeId: def.id,
      role: def.role,
      name,
      wage: def.wage,
      assignedBuildingId: def.id === 'cashier' ? assignedBuildingId : null,
    };
    state.staff.push(member);
    return { ok: true, member };
  }

  function fireStaff(uid) {
    const idx = state.staff.findIndex((s) => s.uid === uid);
    if (idx === -1) return false;
    state.staff.splice(idx, 1);
    return true;
  }

  function rollDailyEvent() {
    if (state.day <= 1) {
      state.currentEvent = DAILY_EVENTS[0];
      return;
    }
    const roll = rng.next();
    if (roll < 0.35) {
      state.currentEvent = DAILY_EVENTS[0];
    } else {
      state.currentEvent = rng.pick(DAILY_EVENTS.slice(1));
    }
  }

  function endDay() {
    if (state.mode !== 'playing') return null;
    const ledger = getProjectedLedger();
    const visitors = getVisitorStats();

    for (const slot of state.slots) {
      if (!slot.building) continue;
      slot.building.totalEarned += getShopIncomeForSlot(slot);
    }

    state.cash += ledger.profit;
    state.totals.revenue += ledger.revenue;
    state.totals.upkeep += ledger.upkeep;
    state.totals.wages += ledger.wages;
    state.totals.customersServed += visitors.totalVisitors;

    state.history.push({
      day: state.day,
      ...ledger,
      visitors: visitors.totalVisitors,
      event: state.currentEvent.title,
    });

    const sign = ledger.profit >= 0 ? '+' : '';
    state.dayToast = {
      text: `Day ${state.day} Settled: +${ledger.revenue}c rev, -${ledger.upkeep + ledger.wages}c costs (${sign}${ledger.profit}c)`,
      tone: ledger.profit >= 0 ? 'good' : 'bad',
      timer: 4.5,
    };

    state.promoActive = false;

    if (state.day >= GAME_CONFIG.totalDays) {
      state.mode = 'profit';
    } else {
      state.day += 1;
      rollDailyEvent();
      spawnCustomers();
    }

    return ledger;
  }

  function getProfitSummary() {
    const netWorth = getNetWorth();
    const netProfit = state.totals.revenue - state.totals.upkeep - state.totals.wages;
    let bestShop = null;
    for (const slot of state.slots) {
      if (!slot.building) continue;
      if (!bestShop || slot.building.totalEarned > bestShop.totalEarned) {
        const def = getBuildingDef(slot.building.id);
        bestShop = {
          name: def.name,
          level: slot.building.level,
          totalEarned: slot.building.totalEarned,
        };
      }
    }
    const rank = RANKS.find((r) => netWorth >= r.minNetWorth) || RANKS[RANKS.length - 1];
    return {
      netWorth,
      cash: state.cash,
      propertyValue: getPropertyValue(),
      totalRevenue: state.totals.revenue,
      totalUpkeep: state.totals.upkeep,
      totalWages: state.totals.wages,
      totalCosts: state.totals.upkeep + state.totals.wages,
      netProfit,
      customersServed: state.totals.customersServed,
      bestShop,
      rank,
      goalMet: netWorth >= GAME_CONFIG.goalNetWorth,
    };
  }

  function update(dt) {
    state.time += dt;
    for (const c of state.customers) {
      c.x += c.dir * c.speed * dt;
      if (c.x < 0.02) {
        c.x = 0.02;
        c.dir = 1;
      } else if (c.x > 0.98) {
        c.x = 0.98;
        c.dir = -1;
      }
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.life -= dt;
      p.y -= 24 * dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
    if (state.dayToast) {
      state.dayToast.timer -= dt;
      if (state.dayToast.timer <= 0) state.dayToast = null;
    }
  }

  spawnCustomers();

  return {
    state,
    reset,
    getBuiltSlots,
    getPropertyValue,
    getNetWorth,
    getSatisfaction,
    getTotalAttraction,
    getShopIncomeForSlot,
    getProjectedLedger,
    getVisitorStats,
    getProfitSummary,
    addPopup,
    spawnCustomers,
    buildOnSlot,
    upgradeSlot,
    demolishSlot,
    buyExpansion,
    buyPromo,
    hireStaff,
    fireStaff,
    endDay,
    update,
  };
}
