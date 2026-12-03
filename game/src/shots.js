// Deterministic ?shot= staging and ?demo=1 autopilot for Plaza Tycoon.

import { BUILDINGS, DAILY_EVENTS } from './config.js';

export function applyShotIfRequested(world, params) {
  const shot = params.get('shot');
  if (!shot) return false;

  const seed = Number(params.get('seed')) || 20261203;
  world.reset(seed, 'playing');

  if (shot === 'start') {
    // Stage a lively plaza behind the title card so the cover looks rich at a glance
    world.state.cash = 250;
    world.buildOnSlot(0, 'kiosk');
    world.buildOnSlot(1, 'cafe');
    world.buildOnSlot(4, 'boutique');
    world.state.cash = 250;
    world.state.day = 1;
    world.state.mode = 'title';
    world.spawnCustomers();
    return true;
  }

  if (shot === 'play') {
    world.state.cash = 1800;
    world.buyExpansion();
    world.buildOnSlot(0, 'kiosk');
    world.upgradeSlot(0);
    world.buildOnSlot(1, 'cafe');
    world.upgradeSlot(1);
    world.buildOnSlot(2, 'boutique');
    world.buildOnSlot(4, 'arcade');
    world.buildOnSlot(5, 'kiosk');
    world.hireStaff('cashier', 'cafe');
    world.hireStaff('cleaner');
    world.state.day = 12;
    world.state.totals.customersServed = 940;
    world.state.currentEvent = DAILY_EVENTS[1]; // Street Festival
    world.state.cash = 485;
    world.state.selectedSlotIndex = 1;
    world.state.dayToast = {
      text: 'Day 11 Settled: +162c rev, -42c costs (+120c)',
      tone: 'good',
      timer: 10,
    };
    world.spawnCustomers();
    return true;
  }

  if (shot === 'customers') {
    world.state.cash = 4200;
    world.buyExpansion();
    world.buyExpansion();
    world.buildOnSlot(0, 'kiosk');
    world.upgradeSlot(0);
    world.upgradeSlot(0);
    world.buildOnSlot(1, 'cafe');
    world.upgradeSlot(1);
    world.buildOnSlot(2, 'boutique');
    world.upgradeSlot(2);
    world.buildOnSlot(3, 'cinema');
    world.upgradeSlot(3);
    world.buildOnSlot(4, 'arcade');
    world.upgradeSlot(4);
    world.buildOnSlot(5, 'cafe');
    world.buildOnSlot(8, 'kiosk');
    world.hireStaff('cashier', 'cinema');
    world.hireStaff('cashier', 'arcade');
    world.hireStaff('cleaner');
    world.hireStaff('manager');
    world.state.day = 18;
    world.state.totals.customersServed = 1860;
    world.state.currentEvent = DAILY_EVENTS[3]; // Tour Bus Arrives
    world.state.cash = 740;
    world.state.selectedSlotIndex = 3;
    world.spawnCustomers();
    return true;
  }

  if (shot === 'end') {
    world.state.cash = 5000;
    world.buyExpansion();
    world.buyExpansion();
    const layout = ['kiosk', 'cafe', 'boutique', 'cinema', 'arcade', 'cafe', 'boutique', 'kiosk', 'arcade', 'cinema'];
    layout.forEach((id, idx) => {
      world.buildOnSlot(idx, id);
      if (idx < 6) world.upgradeSlot(idx);
      if (idx < 3) world.upgradeSlot(idx);
    });
    world.hireStaff('cashier', 'cinema');
    world.hireStaff('cleaner');
    world.hireStaff('manager');
    for (let d = 1; d <= 30; d++) {
      world.endDay();
    }
    world.state.cash = 1920;
    world.state.mode = 'profit';
    return true;
  }

  return false;
}

export function createDemoRunner(world, onUiChange) {
  let timer = 0;
  let step = 0;

  return function tickDemo(dt) {
    if (world.state.mode === 'title') {
      world.state.mode = 'playing';
      onUiChange();
      return;
    }
    if (world.state.mode !== 'playing') return;

    timer += dt;
    if (timer < 0.35) return;
    timer = 0;

    // Try building or upgrading before ending the day
    if (step % 2 === 0) {
      const empty = world.state.slots.find((s) => s.index < world.state.openSlots && !s.building);
      if (empty) {
        const affordable = [...BUILDINGS].reverse().find((b) => b.cost <= world.state.cash);
        if (affordable) {
          world.buildOnSlot(empty.index, affordable.id);
          onUiChange();
          step++;
          return;
        }
      }
      if (world.state.staff.length < 3 && world.getBuiltSlots().length >= 2) {
        const role = world.state.staff.length === 0 ? 'cashier' : world.state.staff.length === 1 ? 'cleaner' : 'manager';
        world.hireStaff(role);
      }
      const upgradable = world.state.slots.find((s) => s.building && s.building.level < 3);
      if (upgradable) {
        world.upgradeSlot(upgradable.index);
      }
    } else {
      world.endDay();
    }
    step++;
    onUiChange();
  };
}
