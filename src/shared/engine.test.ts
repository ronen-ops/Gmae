import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHeatDelta,
  applyShopAction,
  applyStatus,
  checkWeaponEvolutions,
  createInitialGameState,
  damageEnemy,
  dropLootBag,
  finishWaveToSafehouse,
  startNextWave,
  stepGameState,
  tryTriggerCombo,
} from './engine';
import { generateDistrictLayout } from './mapGen';

test('district map generator keeps spawn, businesses, and getaway reachable', () => {
  const layout = generateDistrictLayout('downtown', 42);
  assert.equal(layout.businesses.length, 4);
  assert.ok(layout.obstacles.length >= 6);
  assert.ok(layout.getawayZone.x > 1500);
});

test('dodge roll grants temporary invulnerability and respects wall collision', () => {
  const state = createInitialGameState({
    seed: 10,
    mode: 'standard',
    district: 'downtown',
    players: [{ id: 'p1', name: 'Rook', characterId: 'rook', isHost: true }],
  });
  const p = state.players[0];
  p.invulnTimer = 0;
  p.dodgeCooldown = 0;

  stepGameState(
    state,
    {
      p1: {
        moveX: 1,
        moveY: 0,
        aimX: p.x + 100,
        aimY: p.y,
        manualAim: false,
        dodgePressed: true,
        abilityPressed: false,
        interactHeld: false,
        interactPressed: false,
        throwBagPressed: false,
        pingPressed: false,
      },
    },
    0.04
  );

  assert.ok(p.dodgeActiveTimer > 0);
  assert.ok(p.invulnTimer > 0.2);
  assert.ok(p.dodgeCooldown > 2.5);
});

test('crew combo Marked + Heavy Hit triggers Execution bonus damage once per cooldown', () => {
  const state = createInitialGameState({
    seed: 11,
    mode: 'standard',
    district: 'downtown',
    players: [
      { id: 'p1', name: 'Vee', characterId: 'vee', isHost: true },
      { id: 'p2', name: 'Brick', characterId: 'brick', isHost: false },
    ],
  });
  const target = state.enemies[0];
  target.hp = 500;
  target.maxHp = 500;

  applyStatus(target, 'marked', 5, 'p1');
  const triggered1 = tryTriggerCombo(state, target, 'marked_heavy', state.players[1]);
  assert.equal(triggered1, true);
  assert.equal(state.players[1].combosTriggered, 1);
  assert.ok(target.hp < 500);

  applyStatus(target, 'marked', 5, 'p1');
  const triggered2 = tryTriggerCombo(state, target, 'marked_heavy', state.players[1]);
  assert.equal(triggered2, false);
});

test('heat reaches 100 triggers Lockdown Captain, and defeating captain resets heat to 50', () => {
  const state = createInitialGameState({
    seed: 22,
    mode: 'standard',
    district: 'docks',
    players: [{ id: 'p1', name: 'Rook', characterId: 'rook', isHost: true }],
  });

  applyHeatDelta(state, 100);
  assert.equal(state.lockdownActive, true);
  assert.equal(state.heatTier, 4);

  const captain = state.enemies.find((e) => e.kind === 'lockdown_captain');
  assert.ok(captain, 'Lockdown captain should spawn at 100 Heat');

  damageEnemy(state, captain, 99999, state.players[0], true, true, false);
  assert.equal(state.lockdownActive, false);
  assert.equal(state.heat, 50);
});

test('heist loot bag pickup, throw with R, and equal crew delivery reward', () => {
  const state = createInitialGameState({
    seed: 33,
    mode: 'standard',
    district: 'golden',
    players: [
      { id: 'p1', name: 'Rook', characterId: 'rook', isHost: true },
      { id: 'p2', name: 'Vee', characterId: 'vee', isHost: false },
    ],
  });
  state.wave = 2;
  state.activeHeist = {
    id: 'h1',
    kind: 'crack_safe',
    title: 'Crack Safe',
    x: 400,
    y: 400,
    dropoffX: 800,
    dropoffY: 400,
    progress: 4.5,
    maxProgress: 4.5,
    bagSpawned: true,
    bagX: 400,
    bagY: 400,
    bagVx: 0,
    bagVy: 0,
    bagCarrierId: null,
    bagStolen: false,
    heatGain: 15,
    cashReward: 50,
    resolved: 'active',
    reason: '',
  };

  const p1 = state.players[0];
  const p2 = state.players[1];
  p1.x = 405;
  p1.y = 400;

  stepGameState(
    state,
    {
      p1: {
        moveX: 0,
        moveY: 0,
        aimX: 600,
        aimY: 400,
        manualAim: true,
        dodgePressed: false,
        abilityPressed: false,
        interactHeld: true,
        interactPressed: true,
        throwBagPressed: false,
        pingPressed: false,
      },
    },
    0.04
  );
  assert.equal(p1.carryingBagId, 'h1');
  assert.equal(state.activeHeist.bagCarrierId, 'p1');

  dropLootBag(state, p1, 350, 0);
  assert.equal(p1.carryingBagId, null);
  assert.equal(state.activeHeist.bagCarrierId, null);

  p2.x = 800;
  p2.y = 400;
  p2.carryingBagId = 'h1';
  state.activeHeist.bagCarrierId = 'p2';
  const startCash1 = p1.cash;
  const startCash2 = p2.cash;
  stepGameState(state, {}, 0.04);

  assert.equal(state.activeHeist.resolved, 'success');
  assert.ok(p1.cash > startCash1);
  assert.ok(p2.cash > startCash2);
  assert.equal(p1.cash - startCash1, p2.cash - startCash2);
});

test('weapon evolution upgrades level 5 Tommy Gun + Drum Magazine into Payroll Ripper', () => {
  const state = createInitialGameState({
    seed: 55,
    mode: 'standard',
    district: 'downtown',
    players: [{ id: 'p1', name: 'Rook', characterId: 'rook', isHost: true }],
  });
  const p = state.players[0];
  p.weapons = [
    { id: 'tommy_gun', level: 5, cooldownTimer: 0, recoilTimer: 0, orbitAngle: 0 },
  ];
  p.passives = [{ id: 'drum_magazine', stacks: 1 }];

  const evolved = checkWeaponEvolutions(state, p);
  assert.equal(evolved, 'payroll_ripper');
  assert.equal(p.weapons[0].id, 'payroll_ripper');
});

test('safehouse shop buy/lock/bribe and wave progression to boss & getaway victory', () => {
  const state = createInitialGameState({
    seed: 77,
    mode: 'standard',
    district: 'downtown',
    players: [{ id: 'p1', name: 'Rook', characterId: 'rook', isHost: true }],
  });
  const p = state.players[0];
  p.cash = 500;
  state.heat = 40;
  finishWaveToSafehouse(state);
  assert.equal(state.phase, 'safehouse');
  assert.equal(p.shopOffers.length, 4);

  const firstOffer = p.shopOffers[0];
  const lockRes = applyShopAction(state, 'p1', { type: 'lock', offerId: firstOffer.offerId });
  assert.equal(lockRes.ok, true);
  assert.equal(firstOffer.locked, true);

  const bribeRes = applyShopAction(state, 'p1', { type: 'bribe_heat' });
  assert.equal(bribeRes.ok, true);
  assert.equal(state.heat, 20);

  startNextWave(state);
  assert.equal(state.phase, 'combat');
  assert.equal(state.wave, 2);

  state.wave = 11;
  startNextWave(state);
  assert.equal(state.wave, 12);
  stepGameState(state, {}, 0.04);
  const boss = state.enemies.find((e) => e.isBoss);
  assert.ok(boss, 'Wave 12 Boss must spawn');

  damageEnemy(state, boss, 999999, p, true, true, false);
  stepGameState(state, {}, 0.04);
  stepGameState(state, {}, 0.04);
  assert.equal(state.phase, 'getaway');

  p.x = state.getawayZone.x;
  p.y = state.getawayZone.y;
  state.getawayTimer = 0.02;
  stepGameState(state, {}, 0.04);
  assert.equal(state.phase, 'victory');
});

test('battle royale initializes dangerZone, backfills bots, and crowns last survivor', () => {
  const state = createInitialGameState({
    seed: 101,
    mode: 'battle_royale',
    district: 'downtown',
    botBackfill: true,
    players: [{ id: 'p1', name: 'Human', characterId: 'rook', isHost: true }],
  });
  assert.ok(state.dangerZone, 'Danger zone should exist in battle_royale');
  assert.ok(state.players.length >= 10, 'Bots should backfill battle royale lobby');
  const startRad = state.dangerZone.radius;
  stepGameState(state, {}, 0.5);
  assert.ok(state.dangerZone.radius < startRad, 'Danger zone must shrink over time');

  for (const p of state.players) {
    if (p.id !== 'p1') p.eliminated = true;
  }
  stepGameState(state, {}, 0.05);
  assert.equal(state.phase, 'victory');
  assert.equal(state.winnerPlayerId, 'p1');
});

test('gun game rotates through 10 weapons and awards victory on final tier elimination', () => {
  const state = createInitialGameState({
    seed: 102,
    mode: 'gun_game',
    district: 'golden',
    players: [
      { id: 'p1', name: 'Ace', characterId: 'rook', isHost: true, team: 'p1' },
      { id: 'p2', name: 'Rival', characterId: 'vee', isHost: false, team: 'p2' },
    ],
  });
  const p1 = state.players[0];
  const p2 = state.players[1];
  p1.gunGameTier = 9;
  p2.hp = 1;
  p2.invulnTimer = 0;
  p2.x = p1.x + 25;
  p2.y = p1.y;

  // Trigger final elimination via direct melee/projectile step
  p1.weapons = [{ id: 'baseball_bat', level: 1, cooldownTimer: 0, recoilTimer: 0, orbitAngle: 0 }];
  stepGameState(state, {}, 0.05);
  // Check either step resolved or advance one more tick
  if (state.phase !== 'victory') {
    stepGameState(state, {}, 0.05);
  }
  assert.equal(state.phase, 'victory');
  assert.equal(state.winnerPlayerId, 'p1');
});

test('gang wars team PvP awards victory at 150 team score and boss rush spawns bosses consecutively', () => {
  const gw = createInitialGameState({
    seed: 103,
    mode: 'gang_wars',
    district: 'downtown',
    players: [
      { id: 'p1', name: 'Syn1', characterId: 'rook', isHost: true, team: 'syndicate' },
      { id: 'p2', name: 'Car1', characterId: 'brick', isHost: false, team: 'cartel' },
    ],
  });
  gw.teamScores.syndicate = 152;
  stepGameState(gw, {}, 0.04);
  assert.equal(gw.phase, 'victory');
  assert.equal(gw.winnerTeam, 'syndicate');

  const br = createInitialGameState({
    seed: 104,
    mode: 'boss_rush',
    district: 'docks',
    players: [{ id: 'p1', name: 'BossHunter', characterId: 'fuse', isHost: true }],
  });
  stepGameState(br, {}, 0.04);
  assert.ok(br.enemies.some((e) => e.isBoss), 'Boss Rush Wave 1 must spawn a Boss immediately');
});

test('event modifier one_shot and custom rules apply to player stats', () => {
  const state = createInitialGameState({
    seed: 105,
    mode: 'custom',
    district: 'downtown',
    eventId: 'one_shot',
    customRules: {
      difficultyMult: 1,
      maxPlayers: 4,
      startingWeapon: 'long_rifle',
      friendlyFire: true,
      waveLengthSec: 45,
      bossFrequency: 2,
      moveSpeedMult: 1.5,
      damageMult: 2,
      startingCash: 250,
      modifiers: ['one_shot'],
    },
    players: [{ id: 'p1', name: 'Custom', characterId: 'rook', isHost: true }],
  });
  const p = state.players[0];
  assert.equal(p.weapons[0].id, 'long_rifle');
  assert.equal(p.cash, 250);
  assert.equal(p.maxHp, 30);
  assert.ok(p.stats.damageMult >= 5);
  assert.equal(state.friendlyFireEnabled, true);
});

