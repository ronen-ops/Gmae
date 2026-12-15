import {
  BASE_WEAPON_IDS,
  CHARACTERS,
  DEFAULT_COSMETICS,
  DISTRICTS,
  GUN_GAME_ROTATION,
  WEAPONS,
} from './content';
import {
  CharacterId,
  DistrictId,
  EnemyKind,
  GameMode,
  GameState,
  LiveEventId,
  PlayerInput,
  PlayerState,
  WeaponId,
} from './types';

export function isPvPMode(mode: GameMode): boolean {
  return (
    mode === 'battle_royale' ||
    mode === 'gang_wars' ||
    mode === 'heist_pvp' ||
    mode === 'extraction' ||
    mode === 'gun_game' ||
    mode === 'ranked_arena'
  );
}

export function isTeamPvPMode(mode: GameMode): boolean {
  return (
    mode === 'gang_wars' ||
    mode === 'heist_pvp' ||
    mode === 'extraction' ||
    mode === 'ranked_arena'
  );
}

export function isRespawnMode(mode: GameMode): boolean {
  return mode === 'gang_wars' || mode === 'heist_pvp' || mode === 'gun_game';
}

export function hasActiveModifier(state: GameState, mod: LiveEventId): boolean {
  if (state.eventId === mod) return true;
  return Boolean(state.customRules?.modifiers?.includes(mod));
}

export function isHostilePlayer(
  state: GameState,
  attacker: PlayerState,
  target: PlayerState
): boolean {
  if (attacker.id === target.id) return false;
  if (target.downed || target.eliminated || target.extracted) return false;
  if (isPvPMode(state.mode)) {
    return attacker.team !== target.team;
  }
  return Boolean(state.friendlyFireEnabled);
}

export function getSpawnPositionForTeam(
  state: GameState,
  team: string,
  index: number,
  totalSlots?: number
): { x: number; y: number } {
  const pad = 180;
  if (state.mode === 'battle_royale' || state.mode === 'gun_game') {
    const count = Math.max(1, totalSlots ?? state.players.length);
    const angle = (index / count) * Math.PI * 2;
    const rx = state.mapWidth / 2 + Math.cos(angle) * (state.mapWidth * 0.34);
    const ry = state.mapHeight / 2 + Math.sin(angle) * (state.mapHeight * 0.34);
    return {
      x: Math.max(pad, Math.min(state.mapWidth - pad, rx)),
      y: Math.max(pad, Math.min(state.mapHeight - pad, ry)),
    };
  }
  if (team === 'cartel') {
    return {
      x: state.mapWidth - pad - (index % 3) * 55,
      y: state.mapHeight / 2 + ((index % 4) - 1.5) * 65,
    };
  }
  return {
    x: pad + (index % 3) * 55,
    y: state.mapHeight / 2 + ((index % 4) - 1.5) * 65,
  };
}

export function createBotPlayer(
  state: GameState,
  botIndex: number,
  team: string,
  namePrefix = '[BOT]'
): PlayerState {
  const charIds: CharacterId[] = ['rook', 'brick', 'vee', 'stitch', 'fuse', 'lark'];
  const cid = charIds[botIndex % charIds.length];
  const charDef = CHARACTERS[cid];
  const botNames = [
    'Slick', 'Knuckles', 'Domino', 'Viper', 'Ace', 'Buster',
    'Sal', 'Rocco', 'Gina', 'Moxie', 'Trigger', 'Cinder',
    'Bruno', 'Velvet', 'Scar', 'Echo', 'Dante', 'Jinx', 'Kilo',
  ];
  const botName = `${namePrefix} ${botNames[botIndex % botNames.length]}`;
  const spawn = getSpawnPositionForTeam(state, team, botIndex + 1);
  const startWeapon: WeaponId =
    state.mode === 'gun_game'
      ? GUN_GAME_ROTATION[0]
      : state.mode === 'battle_royale'
        ? 'twin_pistols'
        : charDef.startingWeapon;

  return {
    id: `bot_${botIndex}_${state.nextEntityId++}`,
    name: botName,
    characterId: cid,
    connected: true,
    isHost: false,
    isBot: true,
    team,
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    aimAngle: 0,
    hp: charDef.baseHp,
    maxHp: charDef.baseHp,
    shield: 0,
    cash: state.customRules?.startingCash ?? 25,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    combosTriggered: 0,
    heistsCompleted: 0,
    revives: 0,
    weapons: [
      {
        id: startWeapon,
        level: 1,
        cooldownTimer: 0.35,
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
    bleedoutTimer: 12,
    reviveProgress: 0,
    respawnTimer: 0,
    eliminated: false,
    livesLeft: state.mode === 'ranked_arena' ? 1 : 99,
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
    readyInSafehouse: true,
    pendingLevelUps: 0,
    walkDistance: 0,
    cosmetics: { ...DEFAULT_COSMETICS },
    weaponDamage: {},
    stats: {
      maxHp: charDef.baseHp,
      moveSpeed: charDef.baseSpeed * 0.92,
      damageMult: 1,
      fireRateMult: 0.9,
      critChance: 0.08,
      critMult: 1.75,
      armor: 0,
      pickupRadius: 95,
      dodgeCdMult: 1,
      abilityCdMult: 1,
      areaMult: 1,
      statusDurationMult: 1,
      cashBonusMult: 1,
      hpRegen: 0,
      lifesteal: 0,
    },
  };
}

export function initModeSpecificState(
  state: GameState,
  botBackfill: boolean
): void {
  // Apply custom rules if present
  if (state.customRules) {
    state.friendlyFireEnabled = state.customRules.friendlyFire;
    state.waveDuration = state.customRules.waveLengthSec;
    state.waveTimer = state.customRules.waveLengthSec;
    for (const p of state.players) {
      p.cash = state.customRules.startingCash;
      p.stats.moveSpeed *= state.customRules.moveSpeedMult;
      p.stats.damageMult *= state.customRules.damageMult;
      if (state.customRules.startingWeapon !== 'character_default') {
        p.weapons = [
          {
            id: state.customRules.startingWeapon,
            level: 1,
            cooldownTimer: 0.25,
            recoilTimer: 0,
            orbitAngle: 0,
          },
        ];
      }
    }
  }

  // Team & Bot setup for PvP / large modes
  if (state.mode === 'battle_royale') {
    state.isCompetitive = true;
    state.maxWaves = 1;
    state.dangerZone = {
      x: state.mapWidth / 2,
      y: state.mapHeight / 2,
      radius: 1380,
      targetRadius: 190,
      dps: 14,
    };
    // Each human player is their own team in BR
    const desiredTotal = botBackfill ? Math.max(state.players.length, 10) : state.players.length;
    state.players.forEach((p) => {
      p.team = p.id;
      p.weapons = [
        { id: 'twin_pistols', level: 1, cooldownTimer: 0.25, recoilTimer: 0, orbitAngle: 0 },
      ];
    });
    for (let i = state.players.length; i < desiredTotal; i++) {
      const bot = createBotPlayer(state, i, `bot_team_${i}`);
      state.players.push(bot);
    }
    state.players.forEach((p, idx) => {
      const pos = getSpawnPositionForTeam(state, p.team, idx, state.players.length);
      p.x = pos.x;
      p.y = pos.y;
    });
    state.botBackfillCount = desiredTotal - state.players.filter((p) => !p.isBot).length;
    spawnModeLootPickups(state, 24);
    if (state.banners[0]) {
      state.banners[0].text = 'BATTLE ROYALE — LAST OPERATIVE STANDING';
    }
  } else if (state.mode === 'gun_game') {
    state.maxWaves = 1;
    state.players.forEach((p) => {
      p.team = p.id;
      p.gunGameTier = 0;
      p.weapons = [
        { id: GUN_GAME_ROTATION[0], level: 2, cooldownTimer: 0.2, recoilTimer: 0, orbitAngle: 0 },
      ];
    });
    if (botBackfill && state.players.length < 6) {
      for (let i = state.players.length; i < 6; i++) {
        const bot = createBotPlayer(state, i, `bot_gg_${i}`);
        state.players.push(bot);
      }
    }
    state.players.forEach((p, idx) => {
      const pos = getSpawnPositionForTeam(state, p.team, idx, state.players.length);
      p.x = pos.x;
      p.y = pos.y;
    });
    if (state.banners[0]) {
      state.banners[0].text = 'GUN GAME — 10 WEAPON TIERS TO VICTORY';
    }
  } else if (state.mode === 'gang_wars') {
    state.teamScores = { syndicate: 0, cartel: 0 };
    state.roundTimer = 180;
    state.maxWaves = 1;
    assignBalancedTeams(state, botBackfill ? 8 : state.players.length);
  } else if (state.mode === 'heist_pvp') {
    state.teamScores = { syndicate: 0, cartel: 0 };
    state.roundNumber = 1;
    state.maxRounds = 2;
    state.roundTimer = 95;
    state.attackerTeam = 'syndicate';
    state.maxWaves = 1;
    assignBalancedTeams(state, botBackfill ? 6 : state.players.length);
  } else if (state.mode === 'ranked_arena') {
    state.isCompetitive = true;
    state.teamScores = { syndicate: 0, cartel: 0 };
    state.roundNumber = 1;
    state.maxRounds = 5;
    state.roundTimer = 75;
    state.maxWaves = 1;
    assignBalancedTeams(state, botBackfill ? 6 : state.players.length);
    for (const p of state.players) {
      p.livesLeft = 1;
      p.weapons = [
        { id: 'twin_pistols', level: 2, cooldownTimer: 0.2, recoilTimer: 0, orbitAngle: 0 },
        { id: 'silenced_smg', level: 1, cooldownTimer: 0.2, recoilTimer: 0, orbitAngle: 0 },
      ];
    }
  } else if (state.mode === 'extraction') {
    state.extractionTimer = 180;
    state.maxWaves = 1;
    state.players.forEach((p, idx) => {
      if (!p.team || p.team === 'crew') p.team = `squad_${idx % 4}`;
      const pos = getSpawnPositionForTeam(state, p.team, idx);
      p.x = pos.x;
      p.y = pos.y;
    });
    if (botBackfill && state.players.length < 8) {
      for (let i = state.players.length; i < 8; i++) {
        const bot = createBotPlayer(state, i, `squad_${i % 4}`);
        const pos = getSpawnPositionForTeam(state, bot.team, i);
        bot.x = pos.x;
        bot.y = pos.y;
        state.players.push(bot);
      }
    }
    spawnModeLootPickups(state, 30);
  } else if (state.mode === 'boss_rush') {
    state.maxWaves = 4;
    state.waveDuration = 120;
    state.waveTimer = 120;
    for (const p of state.players) {
      p.cash = 120;
      p.weapons.push({
        id: 'silenced_smg',
        level: 2,
        cooldownTimer: 0.2,
        recoilTimer: 0,
        orbitAngle: 0,
      });
    }
  }

  // Apply Live Event start effects
  if (hasActiveModifier(state, 'golden_city')) {
    for (const p of state.players) {
      p.cash *= 2;
      p.stats.cashBonusMult += 1;
    }
  }
  if (hasActiveModifier(state, 'weapon_roulette')) {
    state.rouletteTimer = 20;
  }
  if (hasActiveModifier(state, 'one_shot')) {
    for (const p of state.players) {
      p.maxHp = 30;
      p.hp = 30;
      p.stats.maxHp = 30;
      p.stats.damageMult *= 3;
    }
  }
}

function assignBalancedTeams(state: GameState, desiredTotal: number): void {
  state.players.forEach((p, idx) => {
    if (p.team !== 'syndicate' && p.team !== 'cartel') {
      p.team = idx % 2 === 0 ? 'syndicate' : 'cartel';
    }
    const pos = getSpawnPositionForTeam(state, p.team, idx);
    p.x = pos.x;
    p.y = pos.y;
  });
  while (state.players.length < desiredTotal) {
    const synCount = state.players.filter((p) => p.team === 'syndicate').length;
    const carCount = state.players.filter((p) => p.team === 'cartel').length;
    const team = synCount <= carCount ? 'syndicate' : 'cartel';
    const bot = createBotPlayer(state, state.players.length, team);
    const pos = getSpawnPositionForTeam(state, team, state.players.length);
    bot.x = pos.x;
    bot.y = pos.y;
    state.players.push(bot);
  }
  state.botBackfillCount = state.players.filter((p) => p.isBot).length;
}

function spawnModeLootPickups(state: GameState, count: number): void {
  for (let i = 0; i < count; i++) {
    state.nextEntityId += 1;
    const kind = i % 5 === 0 ? 'medkit' : i % 3 === 0 ? 'ammo_boost' : 'cash';
    state.pickups.push({
      id: `mloot_${state.nextEntityId}`,
      kind,
      x: 140 + ((i * 293 + state.seed) % (state.mapWidth - 280)),
      y: 140 + ((i * 197 + state.seed * 3) % (state.mapHeight - 280)),
      vx: 0,
      vy: 0,
      value: kind === 'cash' ? 35 : 25,
      life: 180,
    });
  }
}

export function computeBotInput(state: GameState, bot: PlayerState): PlayerInput {
  const input: PlayerInput = {
    moveX: 0,
    moveY: 0,
    aimX: bot.x + 100,
    aimY: bot.y,
    manualAim: false,
    dodgePressed: false,
    abilityPressed: false,
    interactHeld: false,
    interactPressed: false,
    throwBagPressed: false,
    pingPressed: false,
  };
  if (bot.downed || bot.eliminated || bot.extracted) return input;

  // 1. Stay inside Battle Royale danger zone if shrinking
  if (state.dangerZone) {
    const distFromCenter = Math.hypot(bot.x - state.dangerZone.x, bot.y - state.dangerZone.y);
    if (distFromCenter > state.dangerZone.radius - 70) {
      const ang = Math.atan2(state.dangerZone.y - bot.y, state.dangerZone.x - bot.x);
      input.moveX = Math.cos(ang);
      input.moveY = Math.sin(ang);
      return input;
    }
  }

  // 2. Extraction mode: head to extraction car once carrying >= $80 or timer < 35s
  if (
    state.mode === 'extraction' &&
    (bot.cash >= 90 || (state.extractionTimer ?? 999) < 35)
  ) {
    const ang = Math.atan2(state.getawayZone.y - bot.y, state.getawayZone.x - bot.x);
    input.moveX = Math.cos(ang);
    input.moveY = Math.sin(ang);
    return input;
  }

  // 3. Look for nearest hostile player or enemy
  let targetX = state.mapWidth / 2;
  let targetY = state.mapHeight / 2;
  let bestDist = Infinity;

  for (const other of state.players) {
    if (!isHostilePlayer(state, bot, other)) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < bestDist) {
      bestDist = d;
      targetX = other.x;
      targetY = other.y;
    }
  }

  if (bestDist > 420) {
    for (const e of state.enemies) {
      if (e.state === 'ko') continue;
      const d = Math.hypot(e.x - bot.x, e.y - bot.y);
      if (d < bestDist) {
        bestDist = d;
        targetX = e.x;
        targetY = e.y;
      }
    }
  }

  // 4. Gang Wars: move toward uncaptured business if no close duel
  if (state.mode === 'gang_wars' && bestDist > 340 && state.businesses.length > 0) {
    const b = state.businesses[(bot.kills + state.players.indexOf(bot)) % state.businesses.length];
    targetX = b.x;
    targetY = b.y;
    bestDist = Math.hypot(b.x - bot.x, b.y - bot.y);
  }

  const ang = Math.atan2(targetY - bot.y, targetX - bot.x);
  if (bestDist > 210) {
    input.moveX = Math.cos(ang);
    input.moveY = Math.sin(ang);
  } else if (bestDist < 120) {
    input.moveX = -Math.cos(ang);
    input.moveY = -Math.sin(ang);
  } else {
    // Strafe around target
    const strafe = state.elapsedSeconds % 4 < 2 ? 1 : -1;
    input.moveX = -Math.sin(ang) * strafe;
    input.moveY = Math.cos(ang) * strafe;
  }

  input.aimX = targetX;
  input.aimY = targetY;

  if (bot.hp < bot.maxHp * 0.45 && bot.dodgeCooldown <= 0) {
    input.dodgePressed = true;
  }
  if (bestDist < 260 && bot.abilityCooldown <= 0) {
    input.abilityPressed = true;
  }
  return input;
}

export function handlePvPKill(
  state: GameState,
  killer: PlayerState,
  victim: PlayerState
): void {
  killer.kills += 1;
  victim.deaths += 1;
  killer.bounty += 25;

  if (state.mode === 'gun_game') {
    killer.gunGameTier += 1;
    if (killer.gunGameTier >= GUN_GAME_ROTATION.length) {
      state.winnerPlayerId = killer.id;
      state.winnerTeam = killer.team;
      state.phase = 'victory';
      state.waveSummaryText = `${killer.name} completed all 10 Gun Game weapons!`;
      return;
    }
    const nextW = GUN_GAME_ROTATION[killer.gunGameTier];
    killer.weapons = [
      { id: nextW, level: 2, cooldownTimer: 0.15, recoilTimer: 0, orbitAngle: 0 },
    ];
    state.banners.push({
      id: `gg_${++state.nextEntityId}`,
      text: `${killer.name} advanced to Tier ${killer.gunGameTier + 1}: ${WEAPONS[nextW].name}!`,
      tone: 'cyan',
      timer: 2.5,
    });
  }

  if (state.mode === 'gang_wars') {
    state.teamScores[killer.team] = (state.teamScores[killer.team] || 0) + 10;
  }

  if (state.mode === 'extraction') {
    state.pickups.push({
      id: `drop_${++state.nextEntityId}`,
      kind: 'cash',
      x: victim.x,
      y: victim.y,
      vx: 0,
      vy: 0,
      value: Math.max(25, Math.round(victim.cash * 0.7)),
      life: 45,
    });
    victim.cash = Math.round(victim.cash * 0.3);
  }
}

export function stepModeSpecificTick(
  state: GameState,
  dt: number
): void {
  // Weapon Roulette modifier
  if (hasActiveModifier(state, 'weapon_roulette')) {
    state.rouletteTimer = (state.rouletteTimer ?? 20) - dt;
    if (state.rouletteTimer <= 0) {
      state.rouletteTimer = 20;
      for (const p of state.players) {
        if (p.downed || p.eliminated) continue;
        const nextW = BASE_WEAPON_IDS[Math.floor(Math.random() * BASE_WEAPON_IDS.length)];
        if (p.weapons[0]) {
          p.weapons[0].id = nextW;
        }
      }
      state.banners.push({
        id: `roul_${++state.nextEntityId}`,
        text: 'WEAPON ROULETTE: Arsenals shuffled!',
        tone: 'cyan',
        timer: 2.8,
      });
    }
  }

  // Handle respawn timers in respawn PvP modes
  if (isRespawnMode(state.mode)) {
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (p.downed) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.downed = false;
          p.hp = p.maxHp;
          p.invulnTimer = 2.0;
          const sp = getSpawnPositionForTeam(state, p.team, i);
          p.x = sp.x;
          p.y = sp.y;
        }
      }
    }
  }

  // Battle Royale: shrinking danger zone + last survivor check
  if (state.mode === 'battle_royale' && state.dangerZone) {
    state.dangerZone.radius = Math.max(
      state.dangerZone.targetRadius,
      state.dangerZone.radius - dt * 11
    );
    for (const p of state.players) {
      if (p.downed || p.eliminated) continue;
      const dist = Math.hypot(p.x - state.dangerZone.x, p.y - state.dangerZone.y);
      if (dist > state.dangerZone.radius) {
        p.hp = Math.max(0, p.hp - state.dangerZone.dps * dt);
        if (p.hp <= 0) {
          p.downed = true;
          p.eliminated = true;
        }
      }
    }
    const alive = state.players.filter((p) => !p.downed && !p.eliminated);
    if (alive.length <= 1 && state.players.length > 1) {
      const champ = alive[0];
      state.winnerPlayerId = champ?.id;
      state.winnerTeam = champ?.team;
      state.phase = 'victory';
      state.waveSummaryText = champ
        ? `${champ.name} survived the Battle Royale!`
        : 'Battle Royale ended in mutual elimination.';
    }
  }

  // Gang Wars: business tick & score win
  if (state.mode === 'gang_wars') {
    state.roundTimer = Math.max(0, state.roundTimer - dt);
    for (const b of state.businesses) {
      const synInside = state.players.filter(
        (p) => !p.downed && p.team === 'syndicate' && Math.hypot(p.x - b.x, p.y - b.y) <= b.radius
      ).length;
      const carInside = state.players.filter(
        (p) => !p.downed && p.team === 'cartel' && Math.hypot(p.x - b.x, p.y - b.y) <= b.radius
      ).length;
      if (synInside > carInside) {
        state.teamScores.syndicate = (state.teamScores.syndicate || 0) + dt * 3;
      } else if (carInside > synInside) {
        state.teamScores.cartel = (state.teamScores.cartel || 0) + dt * 3;
      }
    }
    const synScore = Math.floor(state.teamScores.syndicate || 0);
    const carScore = Math.floor(state.teamScores.cartel || 0);
    if (synScore >= 150 || carScore >= 150 || state.roundTimer <= 0) {
      const winner = synScore >= carScore ? 'syndicate' : 'cartel';
      state.winnerTeam = winner;
      state.phase = 'victory';
      state.waveSummaryText = `${winner.toUpperCase()} won Gang Wars (${synScore} - ${carScore})!`;
    }
  }

  // Heist PvP: 2 rounds with team role swap
  if (state.mode === 'heist_pvp') {
    state.roundTimer = Math.max(0, state.roundTimer - dt);
    if (!state.activeHeist) {
      state.nextEntityId += 1;
      state.activeHeist = {
        id: `hpvp_${state.nextEntityId}`,
        kind: 'crack_safe',
        title: `${state.attackerTeam.toUpperCase()} Safe Extraction`,
        x: state.mapWidth / 2,
        y: state.mapHeight / 2 - 80,
        dropoffX: state.attackerTeam === 'syndicate' ? 220 : state.mapWidth - 220,
        dropoffY: state.mapHeight / 2,
        progress: 0,
        maxProgress: 5,
        bagSpawned: false,
        bagX: state.mapWidth / 2,
        bagY: state.mapHeight / 2 - 80,
        bagVx: 0,
        bagVy: 0,
        bagCarrierId: null,
        bagStolen: false,
        heatGain: 10,
        cashReward: 100,
        resolved: 'active',
        reason: '',
      };
    }
    if (state.activeHeist && state.activeHeist.resolved === 'success') {
      state.teamScores[state.attackerTeam] = (state.teamScores[state.attackerTeam] || 0) + 1;
      state.activeHeist = null;
    }
    if (state.roundTimer <= 0) {
      if (state.roundNumber < state.maxRounds) {
        state.roundNumber += 1;
        state.roundTimer = 95;
        state.attackerTeam = state.attackerTeam === 'syndicate' ? 'cartel' : 'syndicate';
        state.activeHeist = null;
        state.players.forEach((p, idx) => {
          p.downed = false;
          p.hp = p.maxHp;
          p.carryingBagId = null;
          const sp = getSpawnPositionForTeam(state, p.team, idx);
          p.x = sp.x;
          p.y = sp.y;
        });
        state.banners.push({
          id: `hr_${++state.nextEntityId}`,
          text: `ROUND ${state.roundNumber}: Roles Swapped! ${state.attackerTeam.toUpperCase()} Attacks!`,
          tone: 'amber',
          timer: 4,
        });
      } else {
        const syn = state.teamScores.syndicate || 0;
        const car = state.teamScores.cartel || 0;
        state.winnerTeam = syn >= car ? 'syndicate' : 'cartel';
        state.phase = 'victory';
        state.waveSummaryText = `Heist PvP Complete (${syn} - ${car})`;
      }
    }
  }

  // Ranked Arena: Best of 5 elimination rounds
  if (state.mode === 'ranked_arena') {
    state.roundTimer = Math.max(0, state.roundTimer - dt);
    const synAlive = state.players.some((p) => p.team === 'syndicate' && !p.downed);
    const carAlive = state.players.some((p) => p.team === 'cartel' && !p.downed);
    if (!synAlive || !carAlive || state.roundTimer <= 0) {
      const roundWinner = synAlive && !carAlive ? 'syndicate' : carAlive && !synAlive ? 'cartel' : 'syndicate';
      state.teamScores[roundWinner] = (state.teamScores[roundWinner] || 0) + 1;
      const synRounds = state.teamScores.syndicate || 0;
      const carRounds = state.teamScores.cartel || 0;
      if (synRounds >= 3 || carRounds >= 3 || state.roundNumber >= state.maxRounds) {
        state.winnerTeam = synRounds >= carRounds ? 'syndicate' : 'cartel';
        state.phase = 'victory';
        state.waveSummaryText = `Ranked Arena Complete (${synRounds} - ${carRounds})`;
      } else {
        state.roundNumber += 1;
        state.roundTimer = 75;
        state.players.forEach((p, idx) => {
          p.downed = false;
          p.hp = p.maxHp;
          p.shield = 0;
          const sp = getSpawnPositionForTeam(state, p.team, idx);
          p.x = sp.x;
          p.y = sp.y;
        });
        state.banners.push({
          id: `ra_${++state.nextEntityId}`,
          text: `ROUND ${state.roundNumber}: ${roundWinner.toUpperCase()} took the round!`,
          tone: 'amber',
          timer: 3.5,
        });
      }
    }
  }

  // Extraction: countdown + extraction car pickup
  if (state.mode === 'extraction') {
    state.extractionTimer = Math.max(0, (state.extractionTimer ?? 180) - dt);
    for (const p of state.players) {
      if (p.downed || p.extracted) continue;
      if (Math.hypot(p.x - state.getawayZone.x, p.y - state.getawayZone.y) <= state.getawayZone.radius) {
        if (!p.isBot && state.elapsedSeconds > 15) {
          p.extracted = true;
          p.extractedCash = p.cash;
          state.banners.push({
            id: `ext_${++state.nextEntityId}`,
            text: `${p.name} extracted with $${p.extractedCash}!`,
            tone: 'emerald',
            timer: 3.5,
          });
        }
      }
    }
    const humansRemaining = state.players.filter((p) => !p.isBot && !p.downed && !p.extracted).length;
    if (humansRemaining === 0 || (state.extractionTimer ?? 0) <= 0) {
      state.phase = 'victory';
      state.waveSummaryText = `Extraction finished!`;
    }
  }
}

export function getBossKindForBossRush(wave: number, district: DistrictId): EnemyKind {
  if (wave === 1) return 'boss_collector';
  if (wave === 2) return 'boss_iron_captain';
  if (wave === 3) return 'boss_lady_luck';
  return DISTRICTS[district].bossId;
}
