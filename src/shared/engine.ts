import {
  ALL_PASSIVE_IDS,
  BASE_WEAPON_IDS,
  CHARACTERS,
  DEFAULT_PLAYER_STATS,
  DISTRICTS,
  ENEMY_TEMPLATES,
  EVOLUTION_RECIPES,
  FAVOR_CATALOG,
  LEVEL_UP_POOL,
  PASSIVES,
  WEAPONS,
} from './content';
import {
  circleIntersectsRect,
  createSeededRng,
  generateDistrictLayout,
  hasLineOfSight,
  MAP_HEIGHT,
  MAP_WIDTH,
  resolveCircleRect,
} from './mapGen';
import {
  CharacterId,
  ComboType,
  CosmeticLoadout,
  CustomGameRules,
  DistrictId,
  EnemyKind,
  EnemyState,
  EquippedWeapon,
  FavorKind,
  GameMode,
  GameState,
  HeistKind,
  LiveEventId,
  PassiveId,
  PlayerInput,
  PlayerState,
  PlayerStats,
  ProjectileState,
  ShopAction,
  ShopOffer,
  StatusType,
  WeaponId,
} from './types';
import {
  computeBotInput,
  getBossKindForBossRush,
  handlePvPKill,
  hasActiveModifier,
  initModeSpecificState,
  isHostilePlayer,
  isPvPMode,
  isRespawnMode,
  stepModeSpecificTick,
} from './modes';

export interface SimCallbacks {
  onSfx?: (event: {
    type:
      | 'shoot'
      | 'hit'
      | 'crit'
      | 'kill'
      | 'combo'
      | 'explosion'
      | 'pickup'
      | 'dodge'
      | 'ability'
      | 'hurt'
      | 'heist_done'
      | 'level_up'
      | 'wave_clear'
      | 'lockdown';
    x: number;
    y: number;
    pitch?: number;
  }) => void;
}

export function createInitialGameState(params: {
  seed?: number;
  mode: GameMode;
  district: DistrictId;
  eventId?: LiveEventId | null;
  customRules?: CustomGameRules;
  botBackfill?: boolean;
  isCompetitive?: boolean;
  players: Array<{
    id: string;
    userId?: string;
    name: string;
    characterId: CharacterId;
    isHost: boolean;
    team?: string;
    cosmetics?: CosmeticLoadout;
  }>;
}): GameState {
  const seed = params.seed ?? Math.floor(Date.now() % 1000000);
  const layout = generateDistrictLayout(params.district, seed);

  const playerStates: PlayerState[] = params.players.map((p, idx) => {
    const charDef = CHARACTERS[p.characterId];
    const spawn = layout.spawnPoints[idx % layout.spawnPoints.length];
    const baseState: PlayerState = {
      id: p.id,
      userId: p.userId,
      name: p.name,
      characterId: p.characterId,
      connected: true,
      isHost: p.isHost,
      isBot: false,
      team: p.team || 'crew',
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      hp: charDef.baseHp,
      maxHp: charDef.baseHp,
      shield: 0,
      cash: params.mode === 'tutorial' ? 100 : 25,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      combosTriggered: 0,
      heistsCompleted: 0,
      revives: 0,
      weapons: [
        {
          id: charDef.startingWeapon,
          level: 1,
          cooldownTimer: 0.25,
          recoilTimer: 0,
          orbitAngle: 0,
        },
      ],
      passives: [],
      dodgeCooldown: 0,
      dodgeMaxCooldown: 4,
      dodgeActiveTimer: 0,
      dodgeDirX: 1,
      dodgeDirY: 0,
      abilityCooldown: 0,
      abilityMaxCooldown: charDef.abilityCooldown,
      abilityActiveTimer: 0,
      invulnTimer: 1.5,
      hitFlashTimer: 0,
      downed: false,
      bleedoutTimer: 18,
      reviveProgress: 0,
      respawnTimer: 0,
      eliminated: false,
      livesLeft: 99,
      gunGameTier: 0,
      extractedCash: 0,
      extracted: false,
      bounty: 0,
      activeEmote: null,
      emoteTimer: 0,
      carryingBagId: null,
      activeFavor: null,
      pendingFavorChoices: [],
      shopOffers: [],
      shopRerolls: 0,
      readyInSafehouse: false,
      pendingLevelUps: 0,
      walkDistance: 0,
      cosmetics: p.cosmetics,
      weaponDamage: {},
      stats: { ...DEFAULT_PLAYER_STATS },
    };
    recomputePlayerStats(baseState, []);
    baseState.hp = baseState.maxHp;
    return baseState;
  });

  const firstDuration = params.mode === 'tutorial' ? 50 : 62;
  const state: GameState = {
    seed,
    mode: params.mode,
    district: params.district,
    phase: 'combat',
    wave: 1,
    maxWaves: params.mode === 'endless' ? 999 : 12,
    waveTimer: firstDuration,
    waveDuration: firstDuration,
    safehouseTimer: 45,
    getawayTimer: 30,
    getawayZone: layout.getawayZone,
    mapWidth: MAP_WIDTH,
    mapHeight: MAP_HEIGHT,
    sharedXp: 0,
    sharedXpToNext: 45,
    crewLevel: 1,
    heat: 0,
    heatTier: 0,
    lockdownActive: false,
    crewRush: 0,
    crewRushTimer: 0,
    elapsedSeconds: 0,
    attackTokens: 4,
    maxAttackTokens: 4,
    hitstopTimer: 0,
    screenShakeTrauma: 0,
    players: playerStates,
    enemies: [],
    projectiles: [],
    hazards: [],
    pickups: [],
    obstacles: layout.obstacles,
    businesses: layout.businesses,
    activeHeist: null,
    pings: [],
    floatingTexts: [],
    banners: [
      {
        id: 'banner_start',
        text:
          params.mode === 'tutorial'
            ? 'TRAINING CONTRACT: Move with WASD, Dodge with Space, Ability with Q.'
            : `${DISTRICTS[params.district].name.toUpperCase()} — WAVE 1`,
        tone: 'amber',
        timer: 4.5,
      },
    ],
    heatVote: null,
    spawnAccumulator: 0.6,
    captainSpawnedThisWave: false,
    bossSpawnedThisWave: false,
    waveSummaryText: '',
    totalCashEarned: 0,
    totalHeistsDone: 0,
    totalCombos: 0,
    tutorialStep: 0,
    nextEntityId: 100,
    eventId: params.eventId ?? null,
    customRules: params.customRules,
    teamScores: {},
    roundNumber: 1,
    maxRounds: 1,
    roundTimer: 0,
    attackerTeam: 'syndicate',
    isCompetitive: params.isCompetitive ?? false,
    friendlyFireEnabled: params.customRules?.friendlyFire ?? false,
    botBackfillCount: 0,
  };

  initModeSpecificState(state, Boolean(params.botBackfill));
  if (state.mode !== 'ranked_arena') {
    spawnWaveSquad(state, state.mode === 'boss_rush' ? 2 : 3);
  }
  return state;
}

export function nextId(state: GameState, prefix: string): string {
  state.nextEntityId += 1;
  return `${prefix}_${state.nextEntityId}`;
}

export function addBanner(
  state: GameState,
  text: string,
  tone: 'amber' | 'crimson' | 'emerald' | 'cyan' = 'amber',
  timer = 3.5
): void {
  state.banners.push({
    id: nextId(state, 'ban'),
    text,
    tone,
    timer,
  });
  if (state.banners.length > 4) {
    state.banners.shift();
  }
}

export function addFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color = '#f8fafc',
  scale = 1
): void {
  if (state.floatingTexts.length > 45) {
    state.floatingTexts.shift();
  }
  state.floatingTexts.push({
    id: nextId(state, 'ft'),
    x,
    y,
    text,
    color,
    timer: 0.75,
    scale,
  });
}

export function computeHeatTier(heat: number): 0 | 1 | 2 | 3 | 4 {
  if (heat >= 100) return 4;
  if (heat >= 75) return 3;
  if (heat >= 50) return 2;
  if (heat >= 25) return 1;
  return 0;
}

export function getHeatCashMultiplier(heatTier: number): number {
  if (heatTier >= 3) return 1.35;
  if (heatTier === 2) return 1.2;
  if (heatTier === 1) return 1.1;
  return 1;
}

export function recomputePlayerStats(
  player: PlayerState,
  businesses: GameState['businesses']
): void {
  const charDef = CHARACTERS[player.characterId];
  const stats: PlayerStats = {
    ...DEFAULT_PLAYER_STATS,
    maxHp: charDef.baseHp,
    moveSpeed: charDef.baseSpeed,
  };

  if (charDef.bonuses.damageMult) stats.damageMult += charDef.bonuses.damageMult - 1;
  if (charDef.bonuses.fireRateMult) stats.fireRateMult += charDef.bonuses.fireRateMult - 1;
  if (charDef.bonuses.critChance) stats.critChance += charDef.bonuses.critChance;
  if (charDef.bonuses.armor) stats.armor += charDef.bonuses.armor;
  if (charDef.bonuses.dodgeCdMult) stats.dodgeCdMult *= charDef.bonuses.dodgeCdMult;
  if (charDef.bonuses.areaMult) stats.areaMult *= charDef.bonuses.areaMult;
  if (charDef.bonuses.statusDurationMult)
    stats.statusDurationMult *= charDef.bonuses.statusDurationMult;
  if (charDef.bonuses.cashBonusMult) stats.cashBonusMult += charDef.bonuses.cashBonusMult - 1;
  if (charDef.bonuses.hpRegen) stats.hpRegen += charDef.bonuses.hpRegen;
  if (charDef.bonuses.lifesteal) stats.lifesteal += charDef.bonuses.lifesteal;

  for (const eq of player.passives) {
    const def = PASSIVES[eq.id];
    if (!def) continue;
    for (let s = 0; s < eq.stacks; s++) {
      const fx = def.effects;
      if (fx.maxHp) stats.maxHp += fx.maxHp;
      if (fx.moveSpeed) stats.moveSpeed += fx.moveSpeed;
      if (fx.damageMult) stats.damageMult += fx.damageMult;
      if (fx.fireRateMult) stats.fireRateMult += fx.fireRateMult;
      if (fx.critChance) stats.critChance += fx.critChance;
      if (fx.critMult) stats.critMult += fx.critMult;
      if (fx.armor) stats.armor += fx.armor;
      if (fx.pickupRadius) stats.pickupRadius += fx.pickupRadius;
      if (fx.dodgeCdMult) stats.dodgeCdMult += fx.dodgeCdMult;
      if (fx.abilityCdMult) stats.abilityCdMult += fx.abilityCdMult;
      if (fx.areaMult) stats.areaMult += fx.areaMult;
      if (fx.statusDurationMult) stats.statusDurationMult += fx.statusDurationMult;
      if (fx.cashBonusMult) stats.cashBonusMult += fx.cashBonusMult;
      if (fx.hpRegen) stats.hpRegen += fx.hpRegen;
      if (fx.lifesteal) stats.lifesteal += fx.lifesteal;
    }
  }

  for (const b of businesses) {
    if (b.captureState !== 'active') continue;
    if (b.kind === 'diner') stats.hpRegen += 2.5;
    if (b.kind === 'garage') {
      stats.moveSpeed *= 1.22;
      stats.dodgeCdMult *= 0.75;
    }
    if (b.kind === 'pawnshop') stats.cashBonusMult += 0.3;
    if (b.kind === 'speakeasy') {
      stats.fireRateMult += 0.2;
      stats.damageMult += 0.15;
    }
  }

  if (player.activeFavor && !player.activeFavor.failed) {
    stats.damageMult += player.activeFavor.buffDamageBonus;
    stats.moveSpeed += player.activeFavor.buffSpeedBonus;
    stats.critChance += player.activeFavor.buffCritBonus;
  }

  stats.dodgeCdMult = Math.max(0.45, stats.dodgeCdMult);
  stats.abilityCdMult = Math.max(0.45, stats.abilityCdMult);
  stats.critChance = Math.min(0.85, stats.critChance);

  const hpDelta = stats.maxHp - player.maxHp;
  player.maxHp = Math.round(stats.maxHp);
  if (hpDelta > 0) {
    player.hp = Math.min(player.maxHp, player.hp + hpDelta);
  } else {
    player.hp = Math.min(player.maxHp, player.hp);
  }
  player.dodgeMaxCooldown = 4 * stats.dodgeCdMult;
  player.abilityMaxCooldown = charDef.abilityCooldown * stats.abilityCdMult;
  player.stats = stats;
}

function applyCustomAndEventStatOverrides(state: GameState, player: PlayerState): void {
  if (state.customRules) {
    player.stats.moveSpeed *= state.customRules.moveSpeedMult;
    player.stats.damageMult *= state.customRules.damageMult;
  }
  if (hasActiveModifier(state, 'one_shot')) {
    player.maxHp = 30;
    player.hp = Math.min(player.hp, 30);
    player.stats.damageMult *= 3;
  }
  if (hasActiveModifier(state, 'golden_city')) {
    player.stats.cashBonusMult += 1;
  }
}

export function stepGameState(
  state: GameState,
  inputs: Record<string, PlayerInput>,
  rawDt: number,
  callbacks?: SimCallbacks
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.phase === 'victory' || state.phase === 'defeat') {
    return;
  }

  state.screenShakeTrauma = Math.max(0, state.screenShakeTrauma - dt * 1.9);
  for (let i = state.banners.length - 1; i >= 0; i--) {
    state.banners[i].timer -= dt;
    if (state.banners[i].timer <= 0) state.banners.splice(i, 1);
  }
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    state.floatingTexts[i].timer -= dt;
    state.floatingTexts[i].y -= dt * 26;
    if (state.floatingTexts[i].timer <= 0) state.floatingTexts.splice(i, 1);
  }
  for (let i = state.pings.length - 1; i >= 0; i--) {
    state.pings[i].timer -= dt;
    if (state.pings[i].timer <= 0) state.pings.splice(i, 1);
  }

  if (state.phase === 'safehouse') {
    state.safehouseTimer -= dt;
    const allReady =
      state.players.length > 0 &&
      state.players.every((p) => !p.connected || p.readyInSafehouse);
    if (allReady || state.safehouseTimer <= 0) {
      startNextWave(state);
    }
    return;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    if (state.hitstopTimer > 0) {
      return;
    }
  }

  state.elapsedSeconds += dt;

  if (state.crewRushTimer > 0) {
    state.crewRushTimer = Math.max(0, state.crewRushTimer - dt);
  }

  if (state.heatVote && state.heatVote.active) {
    state.heatVote.timer -= dt;
    const connectedCount = state.players.filter((p) => p.connected).length || 1;
    const yesCount = Object.values(state.heatVote.votes).filter((v) => v === 'yes').length;
    if (yesCount >= Math.ceil(connectedCount / 2) || state.heatVote.timer <= 0) {
      if (yesCount >= Math.ceil(connectedCount / 2)) {
        applyHeatDelta(state, state.heatVote.heatDelta, callbacks);
        for (const p of state.players) {
          p.cash += state.heatVote!.cashBonus;
        }
        state.totalCashEarned += state.heatVote.cashBonus * state.players.length;
        addBanner(
          state,
          `CREW VOTED YES: +${state.heatVote.heatDelta} Heat for $${state.heatVote.cashBonus} each!`,
          'amber'
        );
      } else {
        addBanner(state, 'Heat Escalation Vote declined.', 'cyan');
      }
      state.heatVote = null;
    }
  }

  const effectiveInputs: Record<string, PlayerInput> = {};
  for (const player of state.players) {
    recomputePlayerStats(player, state.businesses);
    applyCustomAndEventStatOverrides(state, player);
    const input = player.isBot
      ? computeBotInput(state, player)
      : (inputs[player.id] ?? {
          moveX: 0,
          moveY: 0,
          aimX: player.x + 100,
          aimY: player.y,
          manualAim: false,
          dodgePressed: false,
          abilityPressed: false,
          interactHeld: false,
          interactPressed: false,
          throwBagPressed: false,
          pingPressed: false,
        });
    effectiveInputs[player.id] = input;
    stepPlayer(state, player, input, dt, callbacks);
  }

  stepRevives(state, effectiveInputs, dt);

  if (!isPvPMode(state.mode)) {
    const allDowned = state.players.length > 0 && state.players.every((p) => p.downed);
    if (allDowned) {
      state.phase = 'defeat';
      state.waveSummaryText = `Crew wiped on Wave ${state.wave}.`;
      return;
    }
  }

  for (const player of state.players) {
    if (!player.downed && !player.eliminated && !player.extracted) {
      stepPlayerWeapons(state, player, effectiveInputs[player.id], dt, callbacks);
    }
  }

  stepProjectiles(state, dt, callbacks);
  stepHazards(state, dt, callbacks);
  stepEnemies(state, dt, callbacks);
  stepPickups(state, dt, callbacks);
  stepBusinesses(state, dt);
  stepHeist(state, effectiveInputs, dt, callbacks);
  stepModeSpecificTick(state, dt);

  if (state.phase === 'combat') {
    stepCombatWave(state, dt, callbacks);
  } else if (state.phase === 'getaway') {
    stepGetawayPhase(state, dt, callbacks);
  }
}

function stepPlayer(
  state: GameState,
  player: PlayerState,
  input: PlayerInput,
  dt: number,
  callbacks?: SimCallbacks
): void {
  player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  player.dodgeCooldown = Math.max(0, player.dodgeCooldown - dt);
  player.abilityCooldown = Math.max(0, player.abilityCooldown - dt);
  player.abilityActiveTimer = Math.max(0, player.abilityActiveTimer - dt);
  player.emoteTimer = Math.max(0, player.emoteTimer - dt);
  if (player.emoteTimer <= 0) player.activeEmote = null;

  if (input.emotePressed) {
    player.activeEmote = player.cosmetics?.emoteId || 'emote_fedora';
    player.emoteTimer = 2.6;
  }
  if (input.quickComm) {
    addFloatingText(state, player.x, player.y - 38, input.quickComm, '#fde047', 1.05);
  }

  if (player.downed || player.eliminated || player.extracted) {
    if (player.downed) player.bleedoutTimer -= dt;
    if (player.carryingBagId && state.activeHeist?.bagCarrierId === player.id) {
      dropLootBag(state, player, 0, 0);
    }
    return;
  }

  if (player.stats.hpRegen > 0 && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + player.stats.hpRegen * dt);
  }

  if (input.manualAim) {
    player.aimAngle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
  } else {
    const enemyTarget = findNearestEnemy(state, player.x, player.y, 650, false);
    let pvpTarget: PlayerState | null = null;
    if (isPvPMode(state.mode)) {
      let bestD = 650;
      for (const other of state.players) {
        if (!isHostilePlayer(state, player, other)) continue;
        const d = Math.hypot(other.x - player.x, other.y - player.y);
        if (d < bestD) {
          bestD = d;
          pvpTarget = other;
        }
      }
    }
    if (pvpTarget && (!enemyTarget || Math.hypot(pvpTarget.x - player.x, pvpTarget.y - player.y) < Math.hypot(enemyTarget.x - player.x, enemyTarget.y - player.y))) {
      player.aimAngle = Math.atan2(pvpTarget.y - player.y, pvpTarget.x - player.x);
    } else if (enemyTarget) {
      player.aimAngle = Math.atan2(enemyTarget.y - player.y, enemyTarget.x - player.x);
    } else if (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1) {
      player.aimAngle = Math.atan2(input.moveY, input.moveX);
    }
  }

  if (input.pingPressed) {
    const px = input.manualAim ? input.aimX : player.x + Math.cos(player.aimAngle) * 140;
    const py = input.manualAim ? input.aimY : player.y + Math.sin(player.aimAngle) * 140;
    let label = 'REGROUP';
    if (state.activeHeist && Math.hypot(px - state.activeHeist.x, py - state.activeHeist.y) < 120) {
      label = 'HEIST';
    } else {
      for (const b of state.businesses) {
        if (Math.hypot(px - b.x, py - b.y) < 110) {
          label = b.name.toUpperCase();
          break;
        }
      }
    }
    state.pings.push({
      id: nextId(state, 'ping'),
      playerId: player.id,
      playerName: player.name,
      label,
      x: px,
      y: py,
      timer: 4,
      color: CHARACTERS[player.characterId].accentColor,
    });
  }

  if (input.dodgePressed && player.dodgeCooldown <= 0 && player.dodgeActiveTimer <= 0) {
    let dx = input.moveX;
    let dy = input.moveY;
    const len = Math.hypot(dx, dy);
    if (len < 0.1) {
      dx = Math.cos(player.aimAngle);
      dy = Math.sin(player.aimAngle);
    } else {
      dx /= len;
      dy /= len;
    }
    player.dodgeDirX = dx;
    player.dodgeDirY = dy;
    player.dodgeActiveTimer = 0.24;
    player.invulnTimer = Math.max(player.invulnTimer, 0.34);
    player.dodgeCooldown = player.dodgeMaxCooldown;
    callbacks?.onSfx?.({ type: 'dodge', x: player.x, y: player.y });
    addFloatingText(state, player.x, player.y - 22, 'DODGE', '#94a3b8', 0.85);
  }

  if (input.abilityPressed && player.abilityCooldown <= 0) {
    triggerCharacterAbility(state, player, callbacks);
  }

  if (input.throwBagPressed && player.carryingBagId) {
    dropLootBag(state, player, Math.cos(player.aimAngle) * 440, Math.sin(player.aimAngle) * 440);
  }

  const rushMult = state.crewRushTimer > 0 ? 1.25 : 1;
  const bagPenalty = player.carryingBagId ? 0.9 : 1;
  const speed = player.stats.moveSpeed * rushMult * bagPenalty;

  if (player.dodgeActiveTimer > 0) {
    player.dodgeActiveTimer = Math.max(0, player.dodgeActiveTimer - dt);
    const dashSpeed = speed * 2.55;
    player.vx = player.dodgeDirX * dashSpeed;
    player.vy = player.dodgeDirY * dashSpeed;
  } else {
    const mx = input.moveX;
    const my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 0.05) {
      const nx = mx / Math.max(1, len);
      const ny = my / Math.max(1, len);
      player.vx = nx * speed;
      player.vy = ny * speed;
      player.walkDistance += speed * dt;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const r = 16;
  player.x = Math.max(28 + r, Math.min(state.mapWidth - 28 - r, player.x));
  player.y = Math.max(28 + r, Math.min(state.mapHeight - 28 - r, player.y));

  for (const obs of state.obstacles) {
    if (obs.hp <= 0) continue;
    const res = resolveCircleRect(player.x, player.y, r, obs.x, obs.y, obs.w, obs.h);
    if (res.collided) {
      player.x = res.x;
      player.y = res.y;
    }
  }
}

function triggerCharacterAbility(
  state: GameState,
  player: PlayerState,
  callbacks?: SimCallbacks
): void {
  player.abilityCooldown = player.abilityMaxCooldown;
  player.abilityActiveTimer = 3.5;
  callbacks?.onSfx?.({ type: 'ability', x: player.x, y: player.y });

  const dmgMult = player.stats.damageMult;
  switch (player.characterId) {
    case 'rook': {
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        state.projectiles.push({
          id: nextId(state, 'proj'),
          ownerId: player.id,
          weaponId: 'twin_pistols',
          fromEnemy: false,
          x: player.x,
          y: player.y,
          vx: Math.cos(angle) * 760,
          vy: Math.sin(angle) * 760,
          radius: 5,
          damage: 30 * dmgMult,
          knockback: 95,
          pierceLeft: 3,
          bouncesLeft: 0,
          aoeRadius: 0,
          heavyHit: false,
          isCrit: false,
          pierceCover: false,
          statusChance: 0,
          life: 0.65,
          maxLife: 0.65,
          color: '#f59e0b',
          hitIds: [],
        });
      }
      addFloatingText(state, player.x, player.y - 26, 'LEAD FAN!', '#f59e0b', 1.15);
      break;
    }
    case 'brick': {
      player.shield = Math.min(50, player.shield + 35);
      player.dodgeDirX = Math.cos(player.aimAngle);
      player.dodgeDirY = Math.sin(player.aimAngle);
      player.dodgeActiveTimer = 0.28;
      player.invulnTimer = Math.max(player.invulnTimer, 0.45);
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) < 155) {
          applyStatus(e, 'pinned', 3, player.id, player.stats.statusDurationMult);
          damageEnemy(state, e, 52 * dmgMult, player, false, true, true, callbacks);
        }
      }
      addFloatingText(state, player.x, player.y - 26, 'SHOULDER CHECK!', '#ef4444', 1.15);
      break;
    }
    case 'vee': {
      const radius = 250 * player.stats.areaMult;
      state.hazards.push({
        id: nextId(state, 'haz'),
        ownerId: player.id,
        fromEnemy: false,
        kind: 'smoke',
        x: player.x,
        y: player.y,
        radius,
        timer: 4.5,
        maxTimer: 4.5,
        dps: 4,
        tickTimer: 0.25,
        statusInflict: 'marked',
        color: '#38bdf8',
      });
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= radius) {
          applyStatus(e, 'marked', 7, player.id, player.stats.statusDurationMult);
        }
      }
      addFloatingText(state, player.x, player.y - 26, 'SPOTTER FLARE!', '#38bdf8', 1.15);
      break;
    }
    case 'stitch': {
      const radius = 190 * player.stats.areaMult;
      state.hazards.push({
        id: nextId(state, 'haz'),
        ownerId: player.id,
        fromEnemy: false,
        kind: 'heal_ring',
        x: player.x,
        y: player.y,
        radius,
        timer: 4,
        maxTimer: 4,
        dps: 0,
        tickTimer: 0.5,
        color: '#10b981',
      });
      for (const p of state.players) {
        if (!p.downed && Math.hypot(p.x - player.x, p.y - player.y) <= radius) {
          p.hp = Math.min(p.maxHp, p.hp + 35);
          addFloatingText(state, p.x, p.y - 22, '+35 HP', '#10b981', 1);
        }
      }
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= radius) {
          applyStatus(e, 'shocked', 4, player.id, player.stats.statusDurationMult);
          damageEnemy(state, e, 24 * dmgMult, player, false, false, false, callbacks);
        }
      }
      addFloatingText(state, player.x, player.y - 26, 'MED STASH!', '#10b981', 1.15);
      break;
    }
    case 'fuse': {
      for (let i = -2; i <= 2; i++) {
        const angle = player.aimAngle + i * 0.24;
        state.projectiles.push({
          id: nextId(state, 'proj'),
          ownerId: player.id,
          weaponId: 'grenade_launcher',
          fromEnemy: false,
          x: player.x,
          y: player.y,
          vx: Math.cos(angle) * 460,
          vy: Math.sin(angle) * 460,
          radius: 7,
          damage: 45 * dmgMult,
          knockback: 140,
          pierceLeft: 1,
          bouncesLeft: 0,
          aoeRadius: 110 * player.stats.areaMult,
          heavyHit: true,
          isCrit: false,
          pierceCover: false,
          statusInflict: 'oiled',
          statusDuration: 5,
          statusChance: 1,
          life: 0.72,
          maxLife: 0.72,
          color: '#fb923c',
          hitIds: [],
        });
      }
      addFloatingText(state, player.x, player.y - 26, 'NITRO BARRAGE!', '#fb923c', 1.15);
      break;
    }
    case 'lark': {
      player.invulnTimer = Math.max(player.invulnTimer, 1.4);
      const radius = 165 * player.stats.areaMult;
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= radius) {
          damageEnemy(state, e, 60 * dmgMult, player, false, false, true, callbacks);
        }
      }
      addFloatingText(state, player.x, player.y - 26, 'BLADE CYCLONE!', '#c084fc', 1.15);
      break;
    }
  }
}

function stepRevives(
  state: GameState,
  inputs: Record<string, PlayerInput>,
  dt: number
): void {
  for (const downedPlayer of state.players) {
    if (!downedPlayer.downed) continue;
    let beingRevived = false;
    for (const helper of state.players) {
      if (helper.id === downedPlayer.id || helper.downed) continue;
      const inp = inputs[helper.id];
      const holding = inp?.interactHeld ?? false;
      if (holding && Math.hypot(helper.x - downedPlayer.x, helper.y - downedPlayer.y) <= 78) {
        beingRevived = true;
        downedPlayer.reviveProgress += dt;
        if (downedPlayer.reviveProgress >= 2.2) {
          downedPlayer.downed = false;
          downedPlayer.hp = Math.round(downedPlayer.maxHp * 0.45);
          downedPlayer.bleedoutTimer = 18;
          downedPlayer.reviveProgress = 0;
          downedPlayer.invulnTimer = 2.0;
          helper.revives += 1;
          addFloatingText(state, downedPlayer.x, downedPlayer.y - 24, 'REVIVED!', '#10b981', 1.2);
          addBanner(state, `${helper.name} revived ${downedPlayer.name}!`, 'emerald', 3);
        }
      }
    }
    if (!beingRevived) {
      downedPlayer.reviveProgress = Math.max(0, downedPlayer.reviveProgress - dt * 0.8);
    }
  }
}

function stepPlayerWeapons(
  state: GameState,
  player: PlayerState,
  input: PlayerInput | undefined,
  dt: number,
  callbacks?: SimCallbacks
): void {
  const rushFireBonus = state.crewRushTimer > 0 ? 1.3 : 1;
  const abilityBoost = player.characterId === 'rook' && player.abilityActiveTimer > 0 ? 1.35 : 1;
  const fireRate = player.stats.fireRateMult * rushFireBonus * abilityBoost;
  const manualAim = input?.manualAim ?? false;

  for (const eq of player.weapons) {
    const def = WEAPONS[eq.id];
    if (!def) continue;
    eq.recoilTimer = Math.max(0, eq.recoilTimer - dt);
    eq.orbitAngle = (eq.orbitAngle + dt * (player.characterId === 'lark' && player.abilityActiveTimer > 0 ? 7.5 : 4.2)) % (Math.PI * 2);

    eq.cooldownTimer -= dt * fireRate;
    if (eq.cooldownTimer > 0) continue;

    const levelScale = 1 + (eq.level - 1) * 0.22;
    const dmg = def.baseDamage * levelScale * player.stats.damageMult;

    if (def.id === 'switchblades') {
      const bladeRadius = def.range * player.stats.areaMult;
      let hitAny = false;
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= bladeRadius + e.radius) {
          const isCrit = Math.random() < player.stats.critChance;
          damageEnemy(
            state,
            e,
            dmg * (isCrit ? player.stats.critMult : 1),
            player,
            isCrit,
            def.heavyHit,
            true,
            callbacks,
            def.id
          );
          hitAny = true;
        }
      }
      if (isPvPMode(state.mode) || state.friendlyFireEnabled) {
        for (const other of state.players) {
          if (!isHostilePlayer(state, player, other) || other.invulnTimer > 0) continue;
          if (Math.hypot(other.x - player.x, other.y - player.y) <= bladeRadius + 16) {
            const pvpDmg = Math.max(4, Math.round(dmg * 0.55));
            player.damageDealt += pvpDmg;
            player.weaponDamage[def.id] = (player.weaponDamage[def.id] || 0) + pvpDmg;
            damagePlayer(state, other, pvpDmg, callbacks, player);
            hitAny = true;
          }
        }
      }
      if (hitAny) {
        eq.cooldownTimer = def.cooldown;
        eq.recoilTimer = 0.1;
      } else {
        eq.cooldownTimer = 0.12;
      }
      continue;
    }

    let aimAngle = player.aimAngle;
    let hasTarget = false;

    if (manualAim && input) {
      aimAngle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
      hasTarget = true;
    } else {
      const target = findNearestEnemy(
        state,
        player.x,
        player.y,
        def.range,
        !def.pierceCover && !def.isMelee
      );
      let hostilePlayer: PlayerState | null = null;
      if (isPvPMode(state.mode) || state.friendlyFireEnabled) {
        let bestD = def.range;
        for (const other of state.players) {
          if (!isHostilePlayer(state, player, other)) continue;
          const d = Math.hypot(other.x - player.x, other.y - player.y);
          if (d <= bestD) {
            if (!def.pierceCover && !def.isMelee && !hasLineOfSight(player.x, player.y, other.x, other.y, state.obstacles)) {
              continue;
            }
            bestD = d;
            hostilePlayer = other;
          }
        }
      }
      if (hostilePlayer && (!target || Math.hypot(hostilePlayer.x - player.x, hostilePlayer.y - player.y) <= Math.hypot(target.x - player.x, target.y - player.y))) {
        aimAngle = Math.atan2(hostilePlayer.y - player.y, hostilePlayer.x - player.x);
        hasTarget = true;
      } else if (target) {
        aimAngle = Math.atan2(target.y - player.y, target.x - player.x);
        hasTarget = true;
      }
    }

    if (!hasTarget) {
      eq.cooldownTimer = 0.08;
      continue;
    }

    eq.cooldownTimer = def.cooldown;
    eq.recoilTimer = 0.12;
    callbacks?.onSfx?.({
      type: 'shoot',
      x: player.x,
      y: player.y,
      pitch: 0.92 + Math.random() * 0.16,
    });

    if (def.isMelee) {
      const reach = (def.range + def.aoeRadius * 0.4) * player.stats.areaMult;
      for (const e of state.enemies) {
        if (e.state === 'ko') continue;
        const dist = Math.hypot(e.x - player.x, e.y - player.y);
        if (dist > reach + e.radius) continue;
        const angleToE = Math.atan2(e.y - player.y, e.x - player.x);
        const diff = Math.abs(normalizeAngle(angleToE - aimAngle));
        if (diff <= 1.25 || dist < 38) {
          const isCrit = Math.random() < player.stats.critChance;
          const finalDmg = dmg * (isCrit ? player.stats.critMult : 1);
          damageEnemy(state, e, finalDmg, player, isCrit, def.heavyHit, true, callbacks, def.id);
          if (!e.isBoss) {
            const kDist = Math.max(1, dist);
            e.x += ((e.x - player.x) / kDist) * def.knockback * 0.28;
            e.y += ((e.y - player.y) / kDist) * def.knockback * 0.28;
          }
          if (def.statusInflict && Math.random() < def.statusChance) {
            applyStatus(
              e,
              def.statusInflict,
              def.statusDuration ?? 2.5,
              player.id,
              player.stats.statusDurationMult
            );
          }
        }
      }
      if (isPvPMode(state.mode) || state.friendlyFireEnabled) {
        for (const other of state.players) {
          if (!isHostilePlayer(state, player, other) || other.invulnTimer > 0) continue;
          const dist = Math.hypot(other.x - player.x, other.y - player.y);
          if (dist > reach + 16) continue;
          const angleToO = Math.atan2(other.y - player.y, other.x - player.x);
          const diff = Math.abs(normalizeAngle(angleToO - aimAngle));
          if (diff <= 1.25 || dist < 42) {
            const pvpDmg = Math.max(4, Math.round(dmg * 0.55));
            player.damageDealt += pvpDmg;
            player.weaponDamage[def.id] = (player.weaponDamage[def.id] || 0) + pvpDmg;
            damagePlayer(state, other, pvpDmg, callbacks, player);
          }
        }
      }
      continue;
    }

    const pellets = def.pelletCount;
    for (let i = 0; i < pellets; i++) {
      const spread =
        pellets === 1
          ? (Math.random() - 0.5) * def.spreadRad
          : -def.spreadRad / 2 + (def.spreadRad * i) / Math.max(1, pellets - 1) + (Math.random() - 0.5) * 0.04;
      const shotAngle = aimAngle + spread;
      const isCrit = Math.random() < player.stats.critChance;
      const life = def.range / Math.max(1, def.projectileSpeed);
      state.projectiles.push({
        id: nextId(state, 'proj'),
        ownerId: player.id,
        weaponId: def.id,
        fromEnemy: false,
        x: player.x + Math.cos(shotAngle) * 16,
        y: player.y + Math.sin(shotAngle) * 16,
        vx: Math.cos(shotAngle) * def.projectileSpeed,
        vy: Math.sin(shotAngle) * def.projectileSpeed,
        radius: def.aoeRadius > 0 ? 7 : def.heavyHit ? 5 : 4,
        damage: dmg * (isCrit ? player.stats.critMult : 1),
        knockback: def.knockback,
        pierceLeft: def.pierce,
        bouncesLeft: def.bounces,
        aoeRadius: def.aoeRadius * player.stats.areaMult,
        heavyHit: def.heavyHit,
        isCrit,
        pierceCover: Boolean(def.pierceCover),
        statusInflict: def.statusInflict,
        statusDuration: def.statusDuration,
        statusChance: def.statusChance,
        life,
        maxLife: life,
        color: def.color,
        hitIds: [],
      });
    }
  }
}

function stepProjectiles(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.x < 24 || p.x > state.mapWidth - 24 || p.y < 24 || p.y > state.mapHeight - 24) {
      if (p.aoeRadius > 0 && !p.fromEnemy) {
        detonateProjectile(state, p, callbacks);
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    let removedByObstacle = false;
    for (let oi = state.obstacles.length - 1; oi >= 0; oi--) {
      const ob = state.obstacles[oi];
      if (ob.hp <= 0) continue;
      if (circleIntersectsRect(p.x, p.y, p.radius, ob.x, ob.y, ob.w, ob.h)) {
        if (!p.fromEnemy && ob.destructible) {
          ob.hp -= p.damage;
          ob.hitFlashTimer = 0.08;
          if (ob.hp <= 0) {
            if (ob.explosive) {
              triggerBarrelExplosion(state, ob.x + ob.w / 2, ob.y + ob.h / 2, p.ownerId, callbacks);
            } else {
              addFloatingText(state, ob.x + ob.w / 2, ob.y, 'COVER BROKEN', '#cbd5e1', 0.85);
            }
          }
        }
        if (p.pierceCover) continue;
        if (p.bouncesLeft > 0) {
          p.bouncesLeft -= 1;
          const cx = ob.x + ob.w / 2;
          const cy = ob.y + ob.h / 2;
          if (Math.abs(p.x - cx) / ob.w > Math.abs(p.y - cy) / ob.h) {
            p.vx = -p.vx;
          } else {
            p.vy = -p.vy;
          }
          p.x += p.vx * dt * 2;
          p.y += p.vy * dt * 2;
          break;
        } else {
          if (p.aoeRadius > 0 && !p.fromEnemy) {
            detonateProjectile(state, p, callbacks);
          }
          removedByObstacle = true;
          break;
        }
      }
    }

    if (removedByObstacle) {
      state.projectiles.splice(i, 1);
      continue;
    }

    if (p.fromEnemy) {
      let hitPlayer = false;
      for (const pl of state.players) {
        if (pl.downed || pl.invulnTimer > 0) continue;
        if (Math.hypot(pl.x - p.x, pl.y - p.y) <= p.radius + 15) {
          damagePlayer(state, pl, p.damage, callbacks);
          hitPlayer = true;
          break;
        }
      }
      if (hitPlayer || p.life <= 0) {
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    const owner = state.players.find((pl) => pl.id === p.ownerId);
    let consumed = false;

    // PvP / Friendly-Fire projectile check against hostile players
    if (owner && (isPvPMode(state.mode) || state.friendlyFireEnabled)) {
      for (const targetPl of state.players) {
        if (!isHostilePlayer(state, owner, targetPl)) continue;
        if (targetPl.invulnTimer > 0 || p.hitIds.includes(targetPl.id)) continue;
        if (Math.hypot(targetPl.x - p.x, targetPl.y - p.y) <= p.radius + 16) {
          p.hitIds.push(targetPl.id);
          const pvpDmg = Math.max(4, Math.round(p.damage * 0.55));
          owner.damageDealt += pvpDmg;
          owner.weaponDamage[p.weaponId] = (owner.weaponDamage[p.weaponId] || 0) + pvpDmg;
          damagePlayer(state, targetPl, pvpDmg, callbacks, owner);
          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
    }

    if (!consumed) {
      for (const e of state.enemies) {
        if (e.state === 'ko' || p.hitIds.includes(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= p.radius + e.radius) {
          p.hitIds.push(e.id);
          if (p.aoeRadius > 0) {
            detonateProjectile(state, p, callbacks);
            consumed = true;
            break;
          }

          let dmg = p.damage;
          if (e.kind === 'shield_guard') {
            const hitAngle = Math.atan2(p.y - e.y, p.x - e.x);
            if (Math.abs(normalizeAngle(hitAngle - e.shieldFacingAngle)) < 1.15 && !p.pierceCover) {
              dmg *= 0.35;
              addFloatingText(state, e.x, e.y - 20, 'SHIELD', '#94a3b8', 0.75);
            }
          }

          if (owner) {
            damageEnemy(state, e, dmg, owner, p.isCrit, p.heavyHit, false, callbacks, p.weaponId);
            if (p.statusInflict && Math.random() < p.statusChance) {
              applyStatus(
                e,
                p.statusInflict,
                p.statusDuration ?? 3,
                owner.id,
                owner.stats.statusDurationMult
              );
            }
            if (p.bouncesLeft > 0) {
              tryTriggerCombo(state, e, 'shocked_ricochet', owner, callbacks);
            }
          }

        if (!e.isBoss && e.hp > 0) {
          const spd = Math.hypot(p.vx, p.vy) || 1;
          e.x += (p.vx / spd) * p.knockback * 0.14;
          e.y += (p.vy / spd) * p.knockback * 0.14;
        }

        p.pierceLeft -= 1;
        if (p.bouncesLeft > 0) {
          p.bouncesLeft -= 1;
          const nextTarget = state.enemies.find(
            (other) =>
              other.id !== e.id &&
              other.state !== 'ko' &&
              !p.hitIds.includes(other.id) &&
              Math.hypot(other.x - e.x, other.y - e.y) < 280
          );
          if (nextTarget) {
            const spd = Math.hypot(p.vx, p.vy);
            const ang = Math.atan2(nextTarget.y - e.y, nextTarget.x - e.x);
            p.vx = Math.cos(ang) * spd;
            p.vy = Math.sin(ang) * spd;
            p.pierceLeft = Math.max(1, p.pierceLeft);
          }
        }

        if (p.pierceLeft <= 0 && p.bouncesLeft <= 0) {
          consumed = true;
          break;
        }
      }
      }
    }

    if (consumed || p.life <= 0) {
      if (!consumed && p.aoeRadius > 0 && !p.fromEnemy) {
        detonateProjectile(state, p, callbacks);
      }
      state.projectiles.splice(i, 1);
    }
  }
}

function detonateProjectile(
  state: GameState,
  p: ProjectileState,
  callbacks?: SimCallbacks
): void {
  const owner = state.players.find((pl) => pl.id === p.ownerId);
  callbacks?.onSfx?.({ type: 'explosion', x: p.x, y: p.y });
  state.screenShakeTrauma = Math.min(1, state.screenShakeTrauma + 0.25);

  const isFire = p.weaponId === 'molotov' || p.weaponId === 'block_burner';
  state.hazards.push({
    id: nextId(state, 'haz'),
    ownerId: p.ownerId,
    fromEnemy: false,
    kind: isFire ? 'fire' : 'blast_telegraph',
    x: p.x,
    y: p.y,
    radius: p.aoeRadius,
    timer: isFire ? 3.8 : 0.28,
    maxTimer: isFire ? 3.8 : 0.28,
    dps: isFire ? p.damage * 0.48 : 0,
    tickTimer: 0.35,
    statusInflict: isFire ? 'burning' : undefined,
    color: isFire ? '#f97316' : '#fbbf24',
  });

  if (owner) {
    for (const e of state.enemies) {
      if (e.state === 'ko') continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) <= p.aoeRadius + e.radius) {
        damageEnemy(state, e, p.damage, owner, p.isCrit, p.heavyHit, false, callbacks);
        if (p.statusInflict && Math.random() < p.statusChance) {
          applyStatus(
            e,
            p.statusInflict,
            p.statusDuration ?? 3.5,
            owner.id,
            owner.stats.statusDurationMult
          );
        }
        if (isFire) {
          tryTriggerCombo(state, e, 'oiled_fire', owner, callbacks);
        }
      }
    }
  }
}

function triggerBarrelExplosion(
  state: GameState,
  x: number,
  y: number,
  ownerId: string,
  callbacks?: SimCallbacks
): void {
  callbacks?.onSfx?.({ type: 'explosion', x, y });
  state.screenShakeTrauma = Math.min(1, state.screenShakeTrauma + 0.45);
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.04);
  state.hazards.push({
    id: nextId(state, 'haz'),
    ownerId,
    fromEnemy: false,
    kind: 'fire',
    x,
    y,
    radius: 135,
    timer: 3.5,
    maxTimer: 3.5,
    dps: 18,
    tickTimer: 0.3,
    statusInflict: 'burning',
    color: '#ef4444',
  });
  const owner = state.players.find((p) => p.id === ownerId) ?? state.players[0];
  for (const e of state.enemies) {
    if (e.state === 'ko') continue;
    if (Math.hypot(e.x - x, e.y - y) <= 135 + e.radius) {
      damageEnemy(state, e, 95, owner, true, true, false, callbacks);
    }
  }
  addFloatingText(state, x, y - 16, 'BOOM!', '#fb923c', 1.3);
}

function stepHazards(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    const h = state.hazards[i];
    h.timer -= dt;
    h.tickTimer -= dt;
    if (h.tickTimer <= 0) {
      h.tickTimer = 0.42;
      if (h.kind === 'heal_ring') {
        for (const p of state.players) {
          if (!p.downed && Math.hypot(p.x - h.x, p.y - h.y) <= h.radius) {
            p.hp = Math.min(p.maxHp, p.hp + 6);
          }
        }
      } else if (!h.fromEnemy && h.dps > 0) {
        const owner = state.players.find((pl) => pl.id === h.ownerId) ?? state.players[0];
        for (const e of state.enemies) {
          if (e.state === 'ko') continue;
          if (Math.hypot(e.x - h.x, e.y - h.y) <= h.radius + e.radius) {
            damageEnemy(state, e, h.dps * 0.42, owner, false, false, false, callbacks);
            if (h.statusInflict) {
              applyStatus(e, h.statusInflict, 2.5, owner.id, owner.stats.statusDurationMult);
              if (h.statusInflict === 'burning') {
                tryTriggerCombo(state, e, 'oiled_fire', owner, callbacks);
              }
            }
          }
        }
      }
    }

    if (h.timer <= 0) {
      state.hazards.splice(i, 1);
    }
  }
}

export function applyStatus(
  enemy: EnemyState,
  type: StatusType,
  duration: number,
  sourceId: string,
  durationMult = 1
): void {
  if (enemy.state === 'ko') return;
  const effectiveDuration = enemy.isBoss ? duration * 0.55 * durationMult : duration * durationMult;
  const existing = enemy.statuses.find((s) => s.type === type);
  if (existing) {
    existing.timer = Math.max(existing.timer, effectiveDuration);
    existing.sourceId = sourceId;
  } else {
    enemy.statuses.push({
      type,
      timer: effectiveDuration,
      sourceId,
      tickTimer: 0.45,
    });
  }
}

export function tryTriggerCombo(
  state: GameState,
  enemy: EnemyState,
  combo: ComboType,
  triggerPlayer: PlayerState,
  callbacks?: SimCallbacks
): boolean {
  if (enemy.state === 'ko' || enemy.hp <= 0) return false;
  if ((enemy.comboCooldowns[combo] ?? 0) > 0) return false;

  let requiredStatus: StatusType | null = null;
  if (combo === 'marked_heavy') requiredStatus = 'marked';
  if (combo === 'pinned_melee') requiredStatus = 'pinned';
  if (combo === 'oiled_fire') requiredStatus = 'oiled';
  if (combo === 'shocked_ricochet') requiredStatus = 'shocked';

  const statusIdx = enemy.statuses.findIndex((s) => s.type === requiredStatus);
  if (statusIdx === -1) return false;

  enemy.comboCooldowns[combo] = 2.6;
  enemy.statuses.splice(statusIdx, 1);

  triggerPlayer.combosTriggered += 1;
  state.totalCombos += 1;
  if (triggerPlayer.activeFavor?.id === 'trigger_combos' && !triggerPlayer.activeFavor.failed) {
    triggerPlayer.activeFavor.progress += 1;
    if (triggerPlayer.activeFavor.progress >= triggerPlayer.activeFavor.targetCount) {
      triggerPlayer.activeFavor.completed = true;
    }
  }

  state.crewRush = Math.min(100, state.crewRush + 18);
  if (state.crewRush >= 100) {
    state.crewRush = 0;
    state.crewRushTimer = 8;
    addBanner(state, 'CREW RUSH ACTIVE! +25% Speed & +30% Fire Rate for 8s!', 'cyan', 3.5);
  }

  callbacks?.onSfx?.({ type: 'combo', x: enemy.x, y: enemy.y });
  const comboDmg = Math.round(
    (enemy.isBoss ? 85 : 55) * triggerPlayer.stats.damageMult
  );
  enemy.hp -= comboDmg;
  triggerPlayer.damageDealt += comboDmg;
  enemy.hitFlashTimer = 0.08;

  const comboLabels: Record<ComboType, { label: string; color: string }> = {
    marked_heavy: { label: 'EXECUTION!', color: '#f59e0b' },
    pinned_melee: { label: 'CRUSHING BLOW!', color: '#ef4444' },
    oiled_fire: { label: 'INFERNO BURST!', color: '#fb923c' },
    shocked_ricochet: { label: 'ARC CHAIN!', color: '#22d3ee' },
  };
  addFloatingText(
    state,
    enemy.x,
    enemy.y - 26,
    `${comboLabels[combo].label} -${comboDmg}`,
    comboLabels[combo].color,
    1.2
  );

  if (combo === 'oiled_fire') {
    for (const other of state.enemies) {
      if (other.id !== enemy.id && other.state !== 'ko' && Math.hypot(other.x - enemy.x, other.y - enemy.y) < 110) {
        other.hp -= Math.round(comboDmg * 0.5);
        other.hitFlashTimer = 0.06;
        if (other.hp <= 0) handleEnemyKilled(state, other, triggerPlayer, callbacks);
      }
    }
  } else if (combo === 'shocked_ricochet') {
    for (const other of state.enemies) {
      if (other.id !== enemy.id && other.state !== 'ko' && Math.hypot(other.x - enemy.x, other.y - enemy.y) < 180) {
        other.hp -= Math.round(comboDmg * 0.6);
        other.hitFlashTimer = 0.06;
        if (other.hp <= 0) handleEnemyKilled(state, other, triggerPlayer, callbacks);
        break;
      }
    }
  }

  if (enemy.hp <= 0) {
    handleEnemyKilled(state, enemy, triggerPlayer, callbacks);
  }
  return true;
}

export function damageEnemy(
  state: GameState,
  enemy: EnemyState,
  amount: number,
  attacker: PlayerState,
  isCrit: boolean,
  isHeavy: boolean,
  isMelee: boolean,
  callbacks?: SimCallbacks,
  weaponId?: WeaponId
): void {
  if (enemy.state === 'ko' || enemy.hp <= 0) return;

  const dmg = Math.max(1, Math.round(amount));
  enemy.hp -= dmg;
  enemy.hitFlashTimer = 0.055;
  attacker.damageDealt += dmg;
  const wKey = weaponId ?? attacker.weapons[0]?.id ?? 'twin_pistols';
  attacker.weaponDamage[wKey] = (attacker.weaponDamage[wKey] || 0) + dmg;

  if (attacker.stats.lifesteal > 0 && attacker.hp < attacker.maxHp) {
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + dmg * attacker.stats.lifesteal);
  }

  callbacks?.onSfx?.({
    type: isCrit ? 'crit' : 'hit',
    x: enemy.x,
    y: enemy.y,
    pitch: 0.9 + Math.random() * 0.2,
  });

  addFloatingText(
    state,
    enemy.x + (Math.random() - 0.5) * 14,
    enemy.y - enemy.radius - 4,
    isCrit ? `${dmg}!` : `${dmg}`,
    isCrit ? '#fde047' : '#f8fafc',
    isCrit ? 1.15 : 0.9
  );

  if (isHeavy) {
    tryTriggerCombo(state, enemy, 'marked_heavy', attacker, callbacks);
  }
  if (isMelee && enemy.hp > 0) {
    tryTriggerCombo(state, enemy, 'pinned_melee', attacker, callbacks);
  }

  if (enemy.hp <= 0) {
    handleEnemyKilled(state, enemy, attacker, callbacks);
  }
}

function handleEnemyKilled(
  state: GameState,
  enemy: EnemyState,
  killer: PlayerState,
  callbacks?: SimCallbacks
): void {
  if (enemy.state === 'ko') return;
  enemy.hp = 0;
  enemy.state = 'ko';
  enemy.koTimer = 0.35;
  killer.kills += 1;

  if (enemy.carryBagId && state.activeHeist && state.activeHeist.bagCarrierId === enemy.id) {
    state.activeHeist.bagCarrierId = null;
    state.activeHeist.bagStolen = false;
    state.activeHeist.bagX = enemy.x;
    state.activeHeist.bagY = enemy.y;
    addBanner(state, 'Loot Thief dropped the bag! Grab it!', 'amber', 3);
  }

  callbacks?.onSfx?.({ type: 'kill', x: enemy.x, y: enemy.y });
  if (enemy.isElite || enemy.isBoss) {
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.05);
    state.screenShakeTrauma = Math.min(1, state.screenShakeTrauma + 0.35);
  }

  state.pickups.push({
    id: nextId(state, 'pk'),
    kind: 'xp',
    x: enemy.x - 6,
    y: enemy.y,
    vx: (Math.random() - 0.5) * 40,
    vy: (Math.random() - 0.5) * 40,
    value: enemy.xpValue,
    life: 25,
  });

  if (enemy.cashValue > 0) {
    state.pickups.push({
      id: nextId(state, 'pk'),
      kind: 'cash',
      x: enemy.x + 6,
      y: enemy.y,
      vx: (Math.random() - 0.5) * 45,
      vy: (Math.random() - 0.5) * 45,
      value: enemy.cashValue,
      life: 25,
    });
  }

  if (enemy.isElite || Math.random() < 0.04) {
    state.pickups.push({
      id: nextId(state, 'pk'),
      kind: 'medkit',
      x: enemy.x,
      y: enemy.y + 8,
      vx: 0,
      vy: 0,
      value: 20,
      life: 20,
    });
  }

  if (enemy.kind === 'lockdown_captain') {
    state.lockdownActive = false;
    state.heat = 50;
    state.heatTier = computeHeatTier(state.heat);
    addBanner(state, 'LOCKDOWN BROKEN! Heat cooled to 50.', 'emerald', 4);
  }
}

export function damagePlayer(
  state: GameState,
  player: PlayerState,
  rawDamage: number,
  callbacks?: SimCallbacks,
  killerPlayer?: PlayerState
): void {
  if (player.downed || player.invulnTimer > 0) return;

  const mitigated = Math.max(2, Math.round(rawDamage - player.stats.armor));
  let remaining = mitigated;
  if (player.shield > 0) {
    const absorbed = Math.min(player.shield, remaining);
    player.shield -= absorbed;
    remaining -= absorbed;
  }

  player.hp = Math.max(0, player.hp - remaining);
  player.hitFlashTimer = 0.09;
  player.invulnTimer = 0.42;
  state.screenShakeTrauma = Math.min(1, state.screenShakeTrauma + 0.25);
  callbacks?.onSfx?.({ type: 'hurt', x: player.x, y: player.y });
  addFloatingText(state, player.x, player.y - 24, `-${mitigated}`, '#ef4444', 1);

  if (player.hp <= 0) {
    player.downed = true;
    player.bleedoutTimer = 18;
    player.reviveProgress = 0;
    if (isRespawnMode(state.mode)) {
      player.respawnTimer = 3.2;
    } else if (state.mode === 'battle_royale') {
      player.eliminated = true;
    }
    if (killerPlayer && killerPlayer.id !== player.id) {
      handlePvPKill(state, killerPlayer, player);
    } else {
      addBanner(state, `${player.name} IS DOWN! Hold [E] nearby to revive.`, 'crimson', 4);
    }
    for (const p of state.players) {
      if (p.activeFavor?.id === 'no_downed_crew') {
        p.activeFavor.failed = true;
      }
    }
  }
}

function stepEnemies(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  state.attackTokens = state.maxAttackTokens;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    for (const k of Object.keys(e.comboCooldowns) as ComboType[]) {
      const rem = (e.comboCooldowns[k] ?? 0) - dt;
      if (rem <= 0) delete e.comboCooldowns[k];
      else e.comboCooldowns[k] = rem;
    }

    for (let si = e.statuses.length - 1; si >= 0; si--) {
      const st = e.statuses[si];
      st.timer -= dt;
      if (st.type === 'burning') {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 0.5;
          const owner = state.players.find((p) => p.id === st.sourceId) ?? state.players[0];
          damageEnemy(state, e, 10, owner, false, false, false, callbacks);
        }
      }
      if (st.timer <= 0) e.statuses.splice(si, 1);
    }

    if (e.hp <= 0) continue;

    if (e.state === 'ko') {
      e.koTimer -= dt;
      if (e.koTimer <= 0) {
        state.enemies.splice(i, 1);
      }
      continue;
    }

    if (e.state === 'retreat') {
      const dx = e.x - state.mapWidth / 2;
      const dy = e.y - state.mapHeight / 2;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * e.speed * 1.8 * dt;
      e.y += (dy / len) * e.speed * 1.8 * dt;
      if (
        e.x < 40 ||
        e.x > state.mapWidth - 40 ||
        e.y < 40 ||
        e.y > state.mapHeight - 40 ||
        e.stateTimer <= 0
      ) {
        state.enemies.splice(i, 1);
      } else {
        e.stateTimer -= dt;
      }
      continue;
    }

    const pinnedMult = e.statuses.some((s) => s.type === 'pinned') ? 0.35 : 1;
    const targetPlayer = findNearestAlivePlayer(state, e.x, e.y);
    if (!targetPlayer) continue;

    const dx = targetPlayer.x - e.x;
    const dy = targetPlayer.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facingAngle = Math.atan2(dy, dx);

    if (e.state === 'windup') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        executeEnemyAttack(state, e, targetPlayer, callbacks);
      }
      continue;
    }

    if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'chase';
      }
      continue;
    }

    if (e.kind === 'loot_thief' && state.activeHeist && state.activeHeist.bagSpawned) {
      const heist = state.activeHeist;
      if (e.carryBagId) {
        const ex = e.x < state.mapWidth / 2 ? 30 : state.mapWidth - 30;
        const ey = e.y;
        const ang = Math.atan2(ey - e.y, ex - e.x);
        e.x += Math.cos(ang) * e.speed * 0.85 * pinnedMult * dt;
        e.y += Math.sin(ang) * e.speed * 0.85 * pinnedMult * dt;
        heist.bagX = e.x;
        heist.bagY = e.y;
        if (e.x <= 55 || e.x >= state.mapWidth - 55) {
          heist.resolved = 'failed';
          heist.reason = 'Loot Thief escaped the district with the loot bag!';
          addBanner(state, 'HEIST FAILED: Loot Thief escaped with the bag!', 'crimson', 4);
          state.enemies.splice(i, 1);
        }
        continue;
      } else if (!heist.bagCarrierId) {
        const bDist = Math.hypot(heist.bagX - e.x, heist.bagY - e.y);
        const ang = Math.atan2(heist.bagY - e.y, heist.bagX - e.x);
        e.x += Math.cos(ang) * e.speed * pinnedMult * dt;
        e.y += Math.sin(ang) * e.speed * pinnedMult * dt;
        if (bDist < 28) {
          heist.bagCarrierId = e.id;
          heist.bagStolen = true;
          e.carryBagId = heist.id;
          addBanner(state, 'ALERT: Loot Thief stole the bag! Intercept them!', 'crimson', 4);
        }
        continue;
      }
    }

    if (e.kind === 'gang_medic') {
      e.healTimer -= dt;
      if (e.healTimer <= 0) {
        e.healTimer = 3.2;
        for (const ally of state.enemies) {
          if (ally.state !== 'ko' && ally.hp < ally.maxHp && Math.hypot(ally.x - e.x, ally.y - e.y) < 170) {
            ally.hp = Math.min(ally.maxHp, ally.hp + 26);
          }
        }
        addFloatingText(state, e.x, e.y - 22, '+CREW HEAL', '#34d399', 0.8);
      }
    }

    const isRanged =
      e.kind === 'pistol_grunt' ||
      e.kind === 'shotgun_enforcer' ||
      e.kind === 'sniper' ||
      e.isBoss ||
      e.kind === 'lockdown_captain' ||
      e.kind === 'captain_enforcer' ||
      e.kind === 'captain_chemist';

    if (isRanged) {
      const preferredDist = e.kind === 'sniper' ? 370 : e.kind === 'shotgun_enforcer' ? 190 : 265;
      if (dist > preferredDist + 30) {
        e.x += (dx / dist) * e.speed * pinnedMult * dt;
        e.y += (dy / dist) * e.speed * pinnedMult * dt;
      } else if (dist < preferredDist - 55) {
        e.x -= (dx / dist) * e.speed * 0.65 * pinnedMult * dt;
        e.y -= (dy / dist) * e.speed * 0.65 * pinnedMult * dt;
      }

      if (e.attackCooldown <= 0 && (state.attackTokens > 0 || e.isBoss || e.isElite)) {
        if (!e.isBoss && !e.isElite) state.attackTokens -= 1;
        e.state = 'windup';
        e.stateTimer = e.kind === 'sniper' ? 0.72 : e.isBoss ? 0.55 : 0.42;
        e.telegraphAngle = e.facingAngle;
        e.telegraphX = targetPlayer.x;
        e.telegraphY = targetPlayer.y;
        e.telegraphRadius = e.isBoss ? 95 : 0;
        continue;
      }
    } else if (e.kind === 'bomb_carrier') {
      e.x += (dx / dist) * e.speed * pinnedMult * dt;
      e.y += (dy / dist) * e.speed * pinnedMult * dt;
      if (dist <= 64) {
        e.state = 'windup';
        e.stateTimer = 0.58;
        e.telegraphX = e.x;
        e.telegraphY = e.y;
        e.telegraphRadius = 92;
        continue;
      }
    } else {
      if (e.kind === 'shield_guard') {
        e.shieldFacingAngle = e.facingAngle;
      }
      const flankOffset = e.kind === 'runner' ? Math.sin(state.elapsedSeconds * 3 + i) * 0.45 : 0;
      const moveAngle = e.facingAngle + flankOffset;
      e.x += Math.cos(moveAngle) * e.speed * pinnedMult * dt;
      e.y += Math.sin(moveAngle) * e.speed * pinnedMult * dt;

      if (dist <= e.radius + 20 && e.attackCooldown <= 0) {
        e.state = 'windup';
        e.stateTimer = e.kind === 'armored_raider' ? 0.48 : 0.3;
        e.telegraphAngle = e.facingAngle;
        continue;
      }
    }

    e.x = Math.max(30 + e.radius, Math.min(state.mapWidth - 30 - e.radius, e.x));
    e.y = Math.max(30 + e.radius, Math.min(state.mapHeight - 30 - e.radius, e.y));
    for (const ob of state.obstacles) {
      if (ob.hp <= 0) continue;
      const res = resolveCircleRect(e.x, e.y, e.radius, ob.x, ob.y, ob.w, ob.h);
      if (res.collided) {
        e.x = res.x;
        e.y = res.y;
      }
    }
  }
}

function executeEnemyAttack(
  state: GameState,
  e: EnemyState,
  target: PlayerState,
  callbacks?: SimCallbacks
): void {
  e.state = 'recover';
  e.stateTimer = 0.32;
  e.attackCooldown = e.isBoss ? 1.55 : e.kind === 'sniper' ? 2.4 : 1.75;

  if (e.kind === 'bomb_carrier') {
    callbacks?.onSfx?.({ type: 'explosion', x: e.x, y: e.y });
    state.screenShakeTrauma = Math.min(1, state.screenShakeTrauma + 0.3);
    for (const p of state.players) {
      if (!p.downed && Math.hypot(p.x - e.x, p.y - e.y) <= 95) {
        damagePlayer(state, p, e.damage, callbacks);
      }
    }
    e.hp = 0;
    e.state = 'ko';
    e.koTimer = 0.25;
    return;
  }

  if (
    e.kind === 'pistol_grunt' ||
    e.kind === 'shotgun_enforcer' ||
    e.kind === 'sniper' ||
    e.kind === 'lockdown_captain' ||
    e.kind === 'captain_enforcer' ||
    e.kind === 'captain_chemist' ||
    e.isBoss
  ) {
    const pellets =
      e.kind === 'shotgun_enforcer' ? 4 : e.isBoss ? 7 : e.isElite ? 3 : 1;
    const spread = e.kind === 'shotgun_enforcer' ? 0.5 : e.isBoss ? 1.15 : 0.28;
    const projSpeed = e.kind === 'sniper' ? 720 : e.isBoss ? 410 : 350;

    for (let i = 0; i < pellets; i++) {
      const ang =
        pellets === 1
          ? e.telegraphAngle
          : e.telegraphAngle - spread / 2 + (spread * i) / Math.max(1, pellets - 1);
      state.projectiles.push({
        id: nextId(state, 'eproj'),
        ownerId: e.id,
        weaponId: 'twin_pistols',
        fromEnemy: true,
        x: e.x + Math.cos(ang) * (e.radius + 6),
        y: e.y + Math.sin(ang) * (e.radius + 6),
        vx: Math.cos(ang) * projSpeed,
        vy: Math.sin(ang) * projSpeed,
        radius: e.isBoss ? 7 : 5,
        damage: e.damage,
        knockback: 0,
        pierceLeft: 1,
        bouncesLeft: 0,
        aoeRadius: 0,
        heavyHit: false,
        isCrit: false,
        pierceCover: false,
        statusChance: 0,
        life: 2.1,
        maxLife: 2.1,
        color: e.isBoss ? '#f43f5e' : '#fb7185',
        hitIds: [],
      });
    }

    if (e.isBoss && e.bossPhase >= 1) {
      state.hazards.push({
        id: nextId(state, 'ehaz'),
        ownerId: e.id,
        fromEnemy: true,
        kind: 'fire',
        x: e.telegraphX,
        y: e.telegraphY,
        radius: 80,
        timer: 2.4,
        maxTimer: 2.4,
        dps: 14,
        tickTimer: 0.4,
        color: '#f43f5e',
      });
    }
    if (e.isBoss && e.hp < e.maxHp * 0.5 && e.bossPhase === 0) {
      e.bossPhase = 1;
      e.speed *= 1.18;
      addBanner(state, `${e.name} ENRAGED — Phase 2!`, 'crimson', 3.5);
    }
    return;
  }

  if (Math.hypot(target.x - e.x, target.y - e.y) <= e.radius + 32) {
    damagePlayer(state, target, e.damage, callbacks);
  }
}

function stepPickups(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.life -= dt;
    if (pk.life <= 0) {
      state.pickups.splice(i, 1);
      continue;
    }

    let nearest: PlayerState | null = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.downed) continue;
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (d < p.stats.pickupRadius && d < bestD) {
        bestD = d;
        nearest = p;
      }
    }

    if (nearest) {
      const ang = Math.atan2(nearest.y - pk.y, nearest.x - pk.x);
      pk.x += Math.cos(ang) * 420 * dt;
      pk.y += Math.sin(ang) * 420 * dt;
      if (bestD < 24) {
        collectPickup(state, pk, nearest, callbacks);
        state.pickups.splice(i, 1);
      }
    }
  }
}

function collectPickup(
  state: GameState,
  pk: GameState['pickups'][number],
  collector: PlayerState,
  callbacks?: SimCallbacks
): void {
  callbacks?.onSfx?.({ type: 'pickup', x: pk.x, y: pk.y });
  if (pk.kind === 'xp') {
    state.sharedXp += pk.value;
    while (state.sharedXp >= state.sharedXpToNext) {
      state.sharedXp -= state.sharedXpToNext;
      state.crewLevel += 1;
      state.sharedXpToNext = Math.round(state.sharedXpToNext * 1.24 + 18);
      for (const p of state.players) {
        p.pendingLevelUps += 1;
      }
      callbacks?.onSfx?.({ type: 'level_up', x: collector.x, y: collector.y });
      addBanner(state, `CREW LEVEL ${state.crewLevel}! Choose a bonus.`, 'amber', 3);
    }
  } else if (pk.kind === 'cash') {
    const heatMult = getHeatCashMultiplier(state.heatTier);
    const amount = Math.round(pk.value * heatMult * collector.stats.cashBonusMult);
    collector.cash += amount;
    state.totalCashEarned += amount;
    addFloatingText(state, collector.x, collector.y - 20, `+$${amount}`, '#fde047', 0.9);
  } else if (pk.kind === 'medkit') {
    collector.hp = Math.min(collector.maxHp, collector.hp + pk.value);
    addFloatingText(state, collector.x, collector.y - 20, `+${pk.value} HP`, '#10b981', 0.95);
  }
}

function stepBusinesses(state: GameState, dt: number): void {
  for (const b of state.businesses) {
    if (b.captureState === 'active') {
      b.activeTimer -= dt;
      if (b.activeTimer <= 0) {
        b.captureState = 'cooldown';
        b.cooldownTimer = 45;
        addBanner(state, `${b.name} bonus expired (45s cooldown).`, 'cyan', 2.8);
      }
      continue;
    }
    if (b.captureState === 'cooldown') {
      b.cooldownTimer -= dt;
      if (b.cooldownTimer <= 0) {
        b.captureState = 'idle';
        b.captureProgress = 0;
      }
      continue;
    }

    const playerInside = state.players.some(
      (p) => !p.downed && Math.hypot(p.x - b.x, p.y - b.y) <= b.radius
    );
    const enemyInside = state.enemies.some(
      (e) => e.state !== 'ko' && Math.hypot(e.x - b.x, e.y - b.y) <= b.radius
    );

    if (playerInside && enemyInside) {
      b.captureState = 'contested';
    } else if (playerInside) {
      b.captureState = 'capturing';
      b.captureProgress += dt;
      if (b.captureProgress >= 6) {
        b.captureState = 'active';
        b.activeTimer = 60;
        b.captureProgress = 6;
        for (const p of state.players) {
          if (p.activeFavor?.id === 'capture_business') {
            p.activeFavor.completed = true;
            p.activeFavor.progress = 1;
          }
        }
        addBanner(state, `${b.name} CAPTURED! (${b.buffDesc})`, 'emerald', 3.5);
      }
    } else {
      b.captureState = 'idle';
      b.captureProgress = Math.max(0, b.captureProgress - dt * 0.45);
    }
  }
}

function stepHeist(
  state: GameState,
  inputs: Record<string, PlayerInput>,
  dt: number,
  callbacks?: SimCallbacks
): void {
  const h = state.activeHeist;
  if (!h || h.resolved !== 'active') return;

  if (!h.bagSpawned) {
    const cracker = state.players.find(
      (p) => !p.downed && Math.hypot(p.x - h.x, p.y - h.y) <= 85
    );
    if (cracker) {
      h.progress += dt;
      if (h.progress >= h.maxProgress) {
        h.bagSpawned = true;
        h.bagX = h.x;
        h.bagY = h.y;
        addBanner(state, `${h.title}: Vault cracked! Grab the Loot Bag [E]!`, 'amber', 4);
      }
    }
    return;
  }

  if (!h.bagCarrierId && (Math.abs(h.bagVx) > 5 || Math.abs(h.bagVy) > 5)) {
    h.bagX += h.bagVx * dt;
    h.bagY += h.bagVy * dt;
    h.bagVx *= Math.pow(0.05, dt);
    h.bagVy *= Math.pow(0.05, dt);
    h.bagX = Math.max(50, Math.min(state.mapWidth - 50, h.bagX));
    h.bagY = Math.max(50, Math.min(state.mapHeight - 50, h.bagY));
  }

  if (!h.bagCarrierId) {
    for (const p of state.players) {
      if (p.downed || p.carryingBagId) continue;
      const inp = inputs[p.id];
      const d = Math.hypot(p.x - h.bagX, p.y - h.bagY);
      if (d <= 52 && (inp?.interactPressed || inp?.interactHeld || d <= 28)) {
        h.bagCarrierId = p.id;
        h.bagStolen = false;
        p.carryingBagId = h.id;
        addFloatingText(state, p.x, p.y - 24, 'GOT LOOT BAG!', '#fde047', 1.1);
        break;
      }
    }
  } else {
    const carrier = state.players.find((p) => p.id === h.bagCarrierId);
    if (carrier) {
      h.bagX = carrier.x;
      h.bagY = carrier.y;
      if (Math.hypot(carrier.x - h.dropoffX, carrier.y - h.dropoffY) <= 78) {
        h.resolved = 'success';
        h.reason = 'Loot bag delivered cleanly to the drop van.';
        carrier.carryingBagId = null;
        carrier.heistsCompleted += 1;
        state.totalHeistsDone += 1;
        callbacks?.onSfx?.({ type: 'heist_done', x: h.dropoffX, y: h.dropoffY });

        const heatMult = getHeatCashMultiplier(state.heatTier);
        const perPlayerCash = Math.round(h.cashReward * heatMult);
        for (const p of state.players) {
          p.cash += perPlayerCash;
          if (p.activeFavor?.id === 'deliver_bag_unharmed') {
            p.activeFavor.completed = true;
            p.activeFavor.progress = 1;
          }
        }
        state.totalCashEarned += perPlayerCash * state.players.length;
        applyHeatDelta(state, h.heatGain, callbacks);
        addBanner(
          state,
          `HEIST COMPLETE! +$${perPlayerCash} EACH (+${h.heatGain} Heat)`,
          'emerald',
          4.5
        );
      }
    }
  }
}

export function dropLootBag(
  state: GameState,
  player: PlayerState,
  vx: number,
  vy: number
): void {
  if (!player.carryingBagId || !state.activeHeist) return;
  if (state.activeHeist.bagCarrierId === player.id) {
    state.activeHeist.bagCarrierId = null;
    state.activeHeist.bagX = player.x;
    state.activeHeist.bagY = player.y;
    state.activeHeist.bagVx = vx;
    state.activeHeist.bagVy = vy;
    addFloatingText(state, player.x, player.y - 22, 'BAG THROWN!', '#fbbf24', 0.95);
  }
  player.carryingBagId = null;
}

function stepCombatWave(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  // Competitive / Timed PvP modes manage their own round & victory transitions
  if (isPvPMode(state.mode)) {
    const cap = state.mode === 'ranked_arena' ? 0 : 12;
    if (cap > 0) {
      state.spawnAccumulator -= dt;
      if (state.spawnAccumulator <= 0 && state.enemies.length < cap) {
        state.spawnAccumulator = 2.6;
        spawnWaveSquad(state, 1);
      }
    }
    return;
  }

  const bossFreq = state.customRules?.bossFrequency ?? 4;
  const isBossRush = state.mode === 'boss_rush';
  const isCaptainWave = !isBossRush && (state.wave === 4 || state.wave === 8 || (state.mode === 'custom' && bossFreq > 0 && state.wave % bossFreq === 0));
  const isBossWave = isBossRush || state.wave === 12;

  if (isCaptainWave && !state.captainSpawnedThisWave) {
    state.captainSpawnedThisWave = true;
    const capKind: EnemyKind = state.wave === 4 ? 'captain_enforcer' : 'captain_chemist';
    spawnEnemy(state, capKind, state.mapWidth - 180, state.mapHeight / 2);
    if (hasActiveModifier(state, 'double_trouble')) {
      spawnEnemy(state, capKind === 'captain_enforcer' ? 'captain_chemist' : 'captain_enforcer', 180, state.mapHeight / 2);
    }
    addBanner(state, `ELITE CAPTAIN ARRIVED: ${ENEMY_TEMPLATES[capKind].name}!`, 'crimson', 4.5);
  }

  if (isBossWave && !state.bossSpawnedThisWave) {
    state.bossSpawnedThisWave = true;
    const bossKind = isBossRush ? getBossKindForBossRush(state.wave, state.district) : DISTRICTS[state.district].bossId;
    spawnEnemy(state, bossKind, state.mapWidth - 200, state.mapHeight / 2);
    if (hasActiveModifier(state, 'double_trouble')) {
      spawnEnemy(state, bossKind === 'boss_collector' ? 'boss_iron_captain' : 'boss_collector', 200, state.mapHeight / 2);
    }
    addBanner(state, `DISTRICT BOSS: ${ENEMY_TEMPLATES[bossKind].name.toUpperCase()}!`, 'crimson', 5);
  }

  if (!state.activeHeist && state.wave >= 2 && !isBossWave && state.waveTimer < state.waveDuration - 6) {
    spawnWaveHeist(state);
  }

  if (
    !state.heatVote &&
    (state.wave === 3 || state.wave === 6 || state.wave === 9) &&
    state.waveTimer < state.waveDuration * 0.55 &&
    state.waveTimer > state.waveDuration * 0.45
  ) {
    state.heatVote = {
      active: true,
      title: 'Contraband Shipment (+20 Heat, +$45 Each)',
      heatDelta: 20,
      cashBonus: 45,
      timer: 10,
      votes: {},
    };
  }

  const purgeScale = hasActiveModifier(state, 'the_purge') || hasActiveModifier(state, 'mob_uprising') ? 0.65 : 1;
  const spawnInterval = Math.max(0.45, (2.25 - state.wave * 0.12 - state.heatTier * 0.14) * purgeScale);
  state.spawnAccumulator -= dt;
  const enemyCap = 18 + state.wave * 3 + state.players.length * 4;
  if (state.spawnAccumulator <= 0 && state.enemies.length < enemyCap) {
    state.spawnAccumulator = spawnInterval;
    const count = 1 + (state.wave >= 5 ? 1 : 0) + (state.players.length >= 3 ? 1 : 0);
    spawnWaveSquad(state, count);
  }

  if (isBossWave) {
    const bossAlive = state.enemies.some((e) => e.isBoss && e.state !== 'ko');
    if (!bossAlive && state.bossSpawnedThisWave) {
      if (isBossRush && state.wave < state.maxWaves) {
        finishWaveToSafehouse(state, callbacks);
        state.safehouseTimer = 15;
        return;
      }
      state.phase = 'getaway';
      state.getawayTimer = 30;
      for (const e of state.enemies) {
        if (e.state !== 'ko') {
          e.state = 'retreat';
          e.stateTimer = 4;
        }
      }
      addBanner(
        state,
        'BOSS DEFEATED! SURVIVE THE 30s GETAWAY & REACH THE EXTRACTION CAR!',
        'emerald',
        5.5
      );
      callbacks?.onSfx?.({ type: 'wave_clear', x: state.mapWidth / 2, y: state.mapHeight / 2 });
    }
    return;
  }

  state.waveTimer = Math.max(0, state.waveTimer - dt);
  if (isCaptainWave) {
    const captainAlive = state.enemies.some(
      (e) =>
        (e.kind === 'captain_enforcer' || e.kind === 'captain_chemist') && e.state !== 'ko'
    );
    if (!captainAlive && state.captainSpawnedThisWave) {
      finishWaveToSafehouse(state, callbacks);
    }
  } else if (state.waveTimer <= 0) {
    finishWaveToSafehouse(state, callbacks);
  }
}

function stepGetawayPhase(
  state: GameState,
  dt: number,
  callbacks?: SimCallbacks
): void {
  state.getawayTimer = Math.max(0, state.getawayTimer - dt);
  state.spawnAccumulator -= dt;
  if (state.spawnAccumulator <= 0 && state.enemies.length < 28) {
    state.spawnAccumulator = 1.1;
    spawnWaveSquad(state, 2);
  }

  const someoneAtCar = state.players.some(
    (p) =>
      !p.downed &&
      Math.hypot(p.x - state.getawayZone.x, p.y - state.getawayZone.y) <= state.getawayZone.radius
  );

  if (state.getawayTimer <= 0 && someoneAtCar) {
    state.phase = 'victory';
    state.waveSummaryText = `Getaway completed in ${Math.round(state.elapsedSeconds)}s!`;
    callbacks?.onSfx?.({ type: 'wave_clear', x: state.getawayZone.x, y: state.getawayZone.y });
  }
}

export function finishWaveToSafehouse(
  state: GameState,
  callbacks?: SimCallbacks
): void {
  let heistSummary = '';
  if (state.activeHeist && state.activeHeist.resolved === 'active') {
    state.activeHeist.resolved = 'failed';
    state.activeHeist.reason = 'Wave ended before the Loot Bag reached the drop van.';
    heistSummary = ` Heist failed: ${state.activeHeist.reason}`;
  } else if (state.activeHeist && state.activeHeist.resolved === 'success') {
    heistSummary = ` Heist succeeded (+$${state.activeHeist.cashReward} base).`;
  }

  for (const p of state.players) {
    p.carryingBagId = null;
  }

  for (const pk of state.pickups) {
    if (pk.kind === 'xp') {
      state.sharedXp += pk.value;
    } else if (pk.kind === 'cash') {
      const share = Math.max(1, Math.round(pk.value / state.players.length));
      for (const p of state.players) p.cash += share;
      state.totalCashEarned += pk.value;
    }
  }
  state.pickups = [];

  while (state.sharedXp >= state.sharedXpToNext) {
    state.sharedXp -= state.sharedXpToNext;
    state.crewLevel += 1;
    state.sharedXpToNext = Math.round(state.sharedXpToNext * 1.24 + 18);
    for (const p of state.players) p.pendingLevelUps += 1;
  }

  for (const p of state.players) {
    if (p.activeFavor) {
      const f = p.activeFavor;
      if (f.id === 'clear_heat_fast' && state.heat <= 50) f.completed = true;
      if (f.id === 'no_downed_crew' && !f.failed) f.completed = true;
      if (
        f.id === 'capture_business' &&
        state.businesses.some((b) => b.captureState === 'active')
      ) {
        f.completed = true;
      }

      if (f.completed && !f.failed) {
        p.cash += f.cashReward;
        state.totalCashEarned += f.cashReward;
        addBanner(state, `${p.name} completed Favor "${f.title}" (+$${f.cashReward})!`, 'emerald', 3.5);
      } else {
        f.failed = true;
        p.activeFavor = null;
        addBanner(state, `${p.name} failed Favor "${f.title}" — buff lost.`, 'crimson', 3.5);
      }
    }

    if (p.downed) {
      p.downed = false;
      p.hp = Math.round(p.maxHp * 0.45);
      p.bleedoutTimer = 18;
    } else {
      p.hp = Math.min(p.maxHp, Math.round(p.hp + p.maxHp * 0.25));
    }

    p.readyInSafehouse = false;
    p.shopRerolls = 0;
    refreshShopOffers(state, p, true);

    if (state.wave === 4 || state.wave === 8) {
      const favorKeys = Object.keys(FAVOR_CATALOG) as FavorKind[];
      const shuffled = favorKeys.sort(() => Math.random() - 0.5).slice(0, 2);
      p.pendingFavorChoices = shuffled.map((k) => ({
        id: k,
        ...FAVOR_CATALOG[k],
        progress: 0,
        completed: false,
        failed: false,
      }));
    }
  }

  state.projectiles = [];
  state.hazards = [];
  state.enemies = [];

  state.phase = 'safehouse';
  state.safehouseTimer = 45;
  state.waveSummaryText = `Wave ${state.wave} Cleared.${heistSummary}`;
  callbacks?.onSfx?.({ type: 'wave_clear', x: state.mapWidth / 2, y: state.mapHeight / 2 });
}

export function startNextWave(state: GameState): void {
  state.wave += 1;
  state.phase = 'combat';
  const duration = Math.min(75, 60 + Math.floor(state.wave * 1.2));
  state.waveTimer = duration;
  state.waveDuration = duration;
  state.captainSpawnedThisWave = false;
  state.bossSpawnedThisWave = false;
  state.activeHeist = null;
  state.spawnAccumulator = 0.7;

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    p.readyInSafehouse = false;
    p.invulnTimer = 1.5;
    p.pendingFavorChoices = [];
    recomputePlayerStats(p, state.businesses);
    applyCustomAndEventStatOverrides(state, p);
  }

  const waveLabel =
    state.wave === 12
      ? `FINAL BOSS WAVE — ${DISTRICTS[state.district].bossName.toUpperCase()}`
      : state.wave === 4 || state.wave === 8
        ? `WAVE ${state.wave} — CAPTAIN ENCOUNTER`
        : `WAVE ${state.wave}`;
  addBanner(state, waveLabel, state.wave === 12 ? 'crimson' : 'amber', 4);
  spawnWaveSquad(state, 3 + Math.min(4, Math.floor(state.wave / 2)));
}

export function refreshShopOffers(
  state: GameState,
  player: PlayerState,
  preserveLocked: boolean
): void {
  const rng = createSeededRng(state.seed + state.wave * 31 + player.shopRerolls * 17 + player.name.length);
  const existingLocked = preserveLocked
    ? player.shopOffers.filter((o) => o.locked && !o.sold)
    : [];

  const nextOffers: ShopOffer[] = [...existingLocked];
  while (nextOffers.length < 4) {
    const pickWeapon = rng() < 0.48;
    if (pickWeapon) {
      const wid = BASE_WEAPON_IDS[Math.floor(rng() * BASE_WEAPON_IDS.length)];
      const def = WEAPONS[wid];
      nextOffers.push({
        offerId: nextId(state, 'off'),
        kind: 'weapon',
        itemId: wid,
        cost: Math.round(def.shopCost * (1 + (state.wave - 1) * 0.08)),
        locked: false,
        sold: false,
      });
    } else {
      const pid = ALL_PASSIVE_IDS[Math.floor(rng() * ALL_PASSIVE_IDS.length)];
      const def = PASSIVES[pid];
      nextOffers.push({
        offerId: nextId(state, 'off'),
        kind: 'passive',
        itemId: pid,
        cost: Math.round(def.shopCost * (1 + (state.wave - 1) * 0.08)),
        locked: false,
        sold: false,
      });
    }
  }
  player.shopOffers = nextOffers;
}

export function applyShopAction(
  state: GameState,
  playerId: string,
  action: ShopAction
): { ok: boolean; error?: string } {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Player not found' };

  if (action.type === 'ready') {
    player.readyInSafehouse = !player.readyInSafehouse;
    return { ok: true };
  }

  if (state.phase !== 'safehouse') {
    return { ok: false, error: 'Shop only available in safehouse' };
  }

  if (action.type === 'bribe_heat') {
    const cost = 35 + state.wave * 4;
    if (state.heat <= 0) return { ok: false, error: 'Heat is already 0' };
    if (player.cash < cost) return { ok: false, error: 'Not enough cash' };
    player.cash -= cost;
    state.heat = Math.max(0, state.heat - 20);
    state.heatTier = computeHeatTier(state.heat);
    state.lockdownActive = false;
    addBanner(state, `${player.name} bribed precinct (-20 Heat).`, 'cyan', 3);
    return { ok: true };
  }

  if (action.type === 'reroll') {
    const cost = 15 + player.shopRerolls * 8;
    if (player.cash < cost) return { ok: false, error: 'Not enough cash to reroll' };
    player.cash -= cost;
    player.shopRerolls += 1;
    refreshShopOffers(state, player, true);
    return { ok: true };
  }

  if (action.type === 'lock') {
    const offer = player.shopOffers.find((o) => o.offerId === action.offerId);
    if (!offer || offer.sold) return { ok: false, error: 'Offer unavailable' };
    offer.locked = !offer.locked;
    return { ok: true };
  }

  if (action.type === 'sell_weapon') {
    if (player.weapons.length <= 1) {
      return { ok: false, error: 'Must keep at least 1 weapon' };
    }
    const removed = player.weapons.splice(action.slotIndex, 1)[0];
    if (!removed) return { ok: false, error: 'Invalid weapon slot' };
    const refund = Math.round((WEAPONS[removed.id]?.shopCost ?? 35) * 0.55 * removed.level);
    player.cash += refund;
    return { ok: true };
  }

  if (action.type === 'buy') {
    const offer = player.shopOffers.find((o) => o.offerId === action.offerId);
    if (!offer || offer.sold) return { ok: false, error: 'Offer already sold' };
    if (player.cash < offer.cost) return { ok: false, error: 'Not enough cash' };

    if (offer.kind === 'weapon') {
      const wid = offer.itemId as WeaponId;
      const existing = player.weapons.find((w) => w.id === wid);
      if (existing) {
        if (existing.level >= 5) {
          return { ok: false, error: 'Weapon already max level (5)' };
        }
        existing.level += 1;
      } else {
        if (player.weapons.length >= 4) {
          return { ok: false, error: 'Weapon slots full (4/4). Sell one first.' };
        }
        player.weapons.push({
          id: wid,
          level: 1,
          cooldownTimer: 0.2,
          recoilTimer: 0,
          orbitAngle: 0,
        });
      }
      player.cash -= offer.cost;
      offer.sold = true;
      offer.locked = false;
      checkWeaponEvolutions(state, player);
      return { ok: true };
    } else {
      const pid = offer.itemId as PassiveId;
      const def = PASSIVES[pid];
      const existing = player.passives.find((p) => p.id === pid);
      if (existing) {
        if (existing.stacks >= def.maxStacks) {
          return { ok: false, error: 'Passive at max stacks' };
        }
        existing.stacks += 1;
      } else {
        if (player.passives.length >= 8) {
          return { ok: false, error: 'Passive slots full (8/8)' };
        }
        player.passives.push({ id: pid, stacks: 1 });
      }
      player.cash -= offer.cost;
      offer.sold = true;
      offer.locked = false;
      recomputePlayerStats(player, state.businesses);
      applyCustomAndEventStatOverrides(state, player);
      checkWeaponEvolutions(state, player);
      return { ok: true };
    }
  }

  return { ok: false, error: 'Unknown shop action' };
}

export function checkWeaponEvolutions(state: GameState, player: PlayerState): WeaponId | null {
  for (const recipe of EVOLUTION_RECIPES) {
    const wSlot = player.weapons.find((w) => w.id === recipe.weapon && w.level >= 5);
    const hasPassive = player.passives.some((p) => p.id === recipe.passive && p.stacks >= 1);
    if (wSlot && hasPassive) {
      wSlot.id = recipe.result;
      wSlot.level = 5;
      addBanner(
        state,
        `WEAPON EVOLVED! ${player.name} forged ${WEAPONS[recipe.result].name}!`,
        'amber',
        5
      );
      return recipe.result;
    }
  }
  return null;
}

export function applyLevelChoice(
  state: GameState,
  playerId: string,
  choiceIndex: number
): boolean {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.pendingLevelUps <= 0) return false;
  const choice = LEVEL_UP_POOL[choiceIndex % LEVEL_UP_POOL.length];
  if (!choice) return false;

  player.pendingLevelUps -= 1;
  if (choice.statKey === 'maxHp') {
    player.maxHp += choice.amount;
    player.hp = Math.min(player.maxHp, player.hp + choice.amount);
  } else {
    const mapToPassive: Record<string, PassiveId> = {
      damageMult: 'hollow_points',
      fireRateMult: 'espresso_shot',
      moveSpeed: 'wingtip_shoes',
      critChance: 'leather_gloves',
      cashBonusMult: 'gold_tooth',
      dodgeCdMult: 'brass_watch',
      areaMult: 'nitro_lighter',
    };
    const pid = mapToPassive[choice.statKey];
    if (pid) {
      const existing = player.passives.find((p) => p.id === pid);
      if (existing) existing.stacks += 1;
      else if (player.passives.length < 8) player.passives.push({ id: pid, stacks: 1 });
    }
  }
  recomputePlayerStats(player, state.businesses);
  applyCustomAndEventStatOverrides(state, player);
  return true;
}

export function applyFavorChoice(
  state: GameState,
  playerId: string,
  favorId: FavorKind
): boolean {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;
  const chosen = player.pendingFavorChoices.find((f) => f.id === favorId);
  if (!chosen) return false;
  player.activeFavor = { ...chosen };
  player.pendingFavorChoices = [];
  recomputePlayerStats(player, state.businesses);
  applyCustomAndEventStatOverrides(state, player);
  addBanner(state, `${player.name} accepted Favor: ${chosen.title}`, 'cyan', 3);
  return true;
}

export function applyHeatDelta(
  state: GameState,
  delta: number,
  callbacks?: SimCallbacks
): void {
  state.heat = Math.max(0, Math.min(100, state.heat + delta));
  state.heatTier = computeHeatTier(state.heat);

  if (state.heat >= 100 && !state.lockdownActive) {
    state.lockdownActive = true;
    callbacks?.onSfx?.({ type: 'lockdown', x: state.mapWidth / 2, y: state.mapHeight / 2 });
    if (state.wave === 12) {
      spawnEnemy(state, 'armored_raider', 120, state.mapHeight / 2);
      spawnEnemy(state, 'sniper', state.mapWidth - 120, 140);
      addBanner(state, '100 HEAT LOCKDOWN: Boss Reinforcements deployed!', 'crimson', 5);
    } else {
      spawnEnemy(state, 'lockdown_captain', state.mapWidth / 2, 110);
      addBanner(state, '100 HEAT LOCKDOWN! Defeat the Lockdown Captain!', 'crimson', 5);
    }
  }
}

export function spawnWaveHeist(state: GameState): void {
  const kinds: HeistKind[] = ['crack_safe', 'van_ambush', 'stash_raid'];
  const kind = kinds[state.wave % kinds.length];
  const titles: Record<HeistKind, string> = {
    crack_safe: 'Crack the Syndicate Safe',
    van_ambush: 'Armored Van Ambush',
    stash_raid: 'Back-Alley Stash Raid',
  };
  const side = state.wave % 2 === 0;
  const hx = side ? 320 : state.mapWidth - 340;
  const hy = state.wave % 3 === 0 ? 290 : state.mapHeight - 290;
  const dx = side ? state.mapWidth - 260 : 260;
  const dy = state.mapHeight / 2;

  state.activeHeist = {
    id: nextId(state, 'heist'),
    kind,
    title: titles[kind],
    x: hx,
    y: hy,
    dropoffX: dx,
    dropoffY: dy,
    progress: 0,
    maxProgress: 4.5,
    bagSpawned: false,
    bagX: hx,
    bagY: hy,
    bagVx: 0,
    bagVy: 0,
    bagCarrierId: null,
    bagStolen: false,
    heatGain: 15,
    cashReward: 40 + state.wave * 6,
    resolved: 'active',
    reason: '',
  };
  addBanner(state, `HEIST AVAILABLE: ${titles[kind]}!`, 'amber', 4);
}

export function spawnWaveSquad(state: GameState, count: number): void {
  const pool: EnemyKind[] = ['runner', 'brawler', 'pistol_grunt'];
  if (state.wave >= 2 || state.heatTier >= 1) pool.push('shotgun_enforcer', 'bomb_carrier');
  if (state.wave >= 3 || state.heatTier >= 2) pool.push('shield_guard', 'sniper');
  if (state.wave >= 4 || state.heatTier >= 2) pool.push('gang_medic');
  if (state.activeHeist?.bagSpawned && !state.activeHeist.bagCarrierId && Math.random() < 0.38) {
    pool.push('loot_thief');
  }
  if (state.wave >= 6 || state.heatTier >= 3) pool.push('armored_raider');

  for (let i = 0; i < count; i++) {
    const kind = pool[Math.floor(Math.random() * pool.length)];
    const edge = Math.floor(Math.random() * 4);
    let x = 80;
    let y = 80;
    if (edge === 0) {
      x = 80 + Math.random() * (state.mapWidth - 160);
      y = 70;
    } else if (edge === 1) {
      x = 80 + Math.random() * (state.mapWidth - 160);
      y = state.mapHeight - 70;
    } else if (edge === 2) {
      x = 70;
      y = 80 + Math.random() * (state.mapHeight - 160);
    } else {
      x = state.mapWidth - 70;
      y = 80 + Math.random() * (state.mapHeight - 160);
    }
    spawnEnemy(state, kind, x, y);
  }
}

export function spawnEnemy(
  state: GameState,
  kind: EnemyKind,
  x: number,
  y: number
): EnemyState {
  const tpl = ENEMY_TEMPLATES[kind];
  const waveMult = 1 + (state.wave - 1) * 0.14;
  const crewScale = 1 + (state.players.length - 1) * 0.35;
  const diffScale = state.customRules?.difficultyMult ?? 1;
  const oneShotScale = !tpl.isBoss && hasActiveModifier(state, 'one_shot') ? 0.25 : 1;
  const hp = Math.max(8, Math.round(tpl.hp * waveMult * crewScale * diffScale * oneShotScale));
  const purgeSpeedBonus = hasActiveModifier(state, 'the_purge') ? 32 : 0;

  const enemy: EnemyState = {
    id: nextId(state, 'en'),
    kind,
    name: tpl.name,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: tpl.radius,
    hp,
    maxHp: hp,
    speed: tpl.speed + Math.min(35, state.wave * 2 + state.heatTier * 5) + purgeSpeedBonus,
    damage: Math.round(tpl.damage * (1 + (state.wave - 1) * 0.08) * diffScale),
    xpValue: tpl.xp,
    cashValue: tpl.cash,
    isElite: tpl.isElite,
    isBoss: tpl.isBoss,
    state: 'chase',
    stateTimer: 0,
    facingAngle: 0,
    telegraphAngle: 0,
    telegraphX: x,
    telegraphY: y,
    telegraphRadius: 0,
    attackCooldown: 0.9,
    hitFlashTimer: 0,
    koTimer: 0,
    statuses: [],
    comboCooldowns: {},
    shieldFacingAngle: 0,
    targetBagId: null,
    carryBagId: null,
    healTimer: 2.5,
    bossPhase: 0,
  };
  state.enemies.push(enemy);
  return enemy;
}

function findNearestEnemy(
  state: GameState,
  x: number,
  y: number,
  maxRange: number,
  requireLos: boolean
): EnemyState | null {
  let best: EnemyState | null = null;
  let bestDist = maxRange;
  for (const e of state.enemies) {
    if (e.state === 'ko' || e.state === 'retreat') continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d <= bestDist) {
      if (requireLos && !hasLineOfSight(x, y, e.x, e.y, state.obstacles)) continue;
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function findNearestAlivePlayer(
  state: GameState,
  x: number,
  y: number
): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.downed) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function applyDevCommand(
  state: GameState,
  cmd: 'jump_wave_4' | 'jump_wave_12' | 'trigger_lockdown' | 'spawn_heist' | 'trigger_getaway' | 'complete_safehouse'
): void {
  if (cmd === 'jump_wave_4') {
    state.wave = 3;
    startNextWave(state);
  } else if (cmd === 'jump_wave_12') {
    state.wave = 11;
    startNextWave(state);
  } else if (cmd === 'trigger_lockdown') {
    state.lockdownActive = false;
    applyHeatDelta(state, 100);
  } else if (cmd === 'spawn_heist') {
    spawnWaveHeist(state);
  } else if (cmd === 'complete_safehouse') {
    if (state.phase === 'safehouse') startNextWave(state);
    else finishWaveToSafehouse(state);
  } else if (cmd === 'trigger_getaway') {
    state.wave = 12;
    state.phase = 'getaway';
    state.getawayTimer = 4;
    state.enemies = [];
    for (const p of state.players) {
      p.x = state.getawayZone.x;
      p.y = state.getawayZone.y;
    }
  }
}

export type { EquippedWeapon };
