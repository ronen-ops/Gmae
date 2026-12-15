export type DistrictId = 'downtown' | 'docks' | 'golden';

export type CharacterId = 'rook' | 'brick' | 'vee' | 'stitch' | 'fuse' | 'lark';

export type WeaponId =
  | 'twin_pistols'
  | 'sawed_off'
  | 'silenced_smg'
  | 'magnum_revolver'
  | 'grenade_launcher'
  | 'switchblades'
  | 'tommy_gun'
  | 'molotov'
  | 'shock_briefcase'
  | 'brass_knuckles'
  | 'long_rifle'
  | 'baseball_bat'
  // 5 Evolutions
  | 'payroll_ripper'
  | 'door_kicker'
  | 'block_burner'
  | 'blackout_case'
  | 'loaded_six';

export type PassiveId =
  | 'drum_magazine'
  | 'knockback_vest'
  | 'oil_flask'
  | 'spare_battery'
  | 'lucky_coin'
  | 'kevlar_lining'
  | 'wingtip_shoes'
  | 'hollow_points'
  | 'espresso_shot'
  | 'brass_watch'
  | 'gold_tooth'
  | 'trench_coat'
  | 'magnet_ring'
  | 'leather_gloves'
  | 'smoke_filter'
  | 'poker_chip'
  | 'iron_buckle'
  | 'nitro_lighter'
  | 'wire_cutters'
  | 'velvet_holster'
  | 'adrenaline_vial'
  | 'padded_sole'
  | 'silver_flask'
  | 'brass_knuckle_strap';

export type StatusType = 'marked' | 'pinned' | 'oiled' | 'shocked' | 'burning';

export type ComboType = 'marked_heavy' | 'pinned_melee' | 'oiled_fire' | 'shocked_ricochet';

export type EnemyKind =
  | 'runner'
  | 'brawler'
  | 'pistol_grunt'
  | 'shotgun_enforcer'
  | 'shield_guard'
  | 'bomb_carrier'
  | 'sniper'
  | 'gang_medic'
  | 'loot_thief'
  | 'armored_raider'
  | 'lockdown_captain'
  | 'captain_enforcer'
  | 'captain_chemist'
  | 'boss_collector'
  | 'boss_iron_captain'
  | 'boss_lady_luck';

export type BusinessKind = 'diner' | 'garage' | 'pawnshop' | 'speakeasy';

export type HeistKind = 'crack_safe' | 'van_ambush' | 'stash_raid';

export type FavorKind =
  | 'clear_heat_fast'
  | 'deliver_bag_unharmed'
  | 'trigger_combos'
  | 'no_downed_crew'
  | 'capture_business';

export type MatchPhase =
  | 'combat'
  | 'safehouse'
  | 'getaway'
  | 'victory'
  | 'defeat';

export type GameMode =
  | 'standard'
  | 'endless'
  | 'tutorial'
  | 'battle_royale'
  | 'gang_wars'
  | 'heist_pvp'
  | 'boss_rush'
  | 'extraction'
  | 'gun_game'
  | 'ranked_arena'
  | 'custom';

export type LiveEventId =
  | 'the_purge'
  | 'double_trouble'
  | 'one_shot'
  | 'golden_city'
  | 'the_blackout'
  | 'mob_uprising'
  | 'weapon_roulette'
  | 'most_wanted';

export type ServerRegion = 'na-east' | 'eu-west' | 'ap-tokyo' | 'sa-east';

export interface CustomGameRules {
  difficultyMult: number;
  maxPlayers: number;
  startingWeapon: WeaponId | 'character_default';
  friendlyFire: boolean;
  waveLengthSec: number;
  bossFrequency: number;
  moveSpeedMult: number;
  damageMult: number;
  startingCash: number;
  modifiers: LiveEventId[];
}

export interface CosmeticLoadout {
  outfitId: string;
  weaponSkinId: string;
  bannerId: string;
  titleId: string;
  elimEffectId: string;
  victoryAnimId: string;
  emoteId: string;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  description: string;
  startingWeapon: WeaponId;
  abilityName: string;
  abilityDesc: string;
  abilityCooldown: number;
  baseHp: number;
  baseSpeed: number;
  accentColor: string;
  unlockCostRep: number;
  unlockHint: string;
  bonuses: Partial<PlayerStats>;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'ballistic' | 'heavy' | 'melee' | 'fire' | 'shock';
  description: string;
  isEvolution?: boolean;
  evolvesFrom?: WeaponId;
  evolutionPassive?: PassiveId;
  baseDamage: number;
  cooldown: number;
  range: number;
  projectileSpeed: number;
  pelletCount: number;
  spreadRad: number;
  pierce: number;
  bounces: number;
  aoeRadius: number;
  knockback: number;
  heavyHit: boolean;
  isMelee: boolean;
  statusInflict?: StatusType;
  statusDuration?: number;
  statusChance: number;
  shopCost: number;
  color: string;
  pierceCover?: boolean;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  shopCost: number;
  maxStacks: number;
  category: 'offense' | 'defense' | 'utility' | 'economy';
  effects: Partial<PlayerStats>;
}

export interface PlayerStats {
  maxHp: number;
  moveSpeed: number;
  damageMult: number;
  fireRateMult: number;
  critChance: number;
  critMult: number;
  armor: number;
  pickupRadius: number;
  dodgeCdMult: number;
  abilityCdMult: number;
  areaMult: number;
  statusDurationMult: number;
  cashBonusMult: number;
  hpRegen: number;
  lifesteal: number;
}

export interface EquippedWeapon {
  id: WeaponId;
  level: number;
  cooldownTimer: number;
  recoilTimer: number;
  orbitAngle: number;
}

export interface EquippedPassive {
  id: PassiveId;
  stacks: number;
}

export interface ShopOffer {
  offerId: string;
  kind: 'weapon' | 'passive';
  itemId: WeaponId | PassiveId;
  cost: number;
  locked: boolean;
  sold: boolean;
}

export interface MobFavor {
  id: FavorKind;
  title: string;
  description: string;
  buffLabel: string;
  targetCount: number;
  progress: number;
  cashReward: number;
  completed: boolean;
  failed: boolean;
  buffDamageBonus: number;
  buffSpeedBonus: number;
  buffCritBonus: number;
}

export interface PlayerInput {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  manualAim: boolean;
  dodgePressed: boolean;
  abilityPressed: boolean;
  interactHeld: boolean;
  interactPressed: boolean;
  throwBagPressed: boolean;
  pingPressed: boolean;
  emotePressed?: boolean;
  quickComm?: string;
}

export interface PlayerState {
  id: string;
  userId?: string;
  name: string;
  characterId: CharacterId;
  connected: boolean;
  isHost: boolean;
  isBot?: boolean;
  team: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  cash: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  combosTriggered: number;
  heistsCompleted: number;
  revives: number;
  weapons: EquippedWeapon[];
  passives: EquippedPassive[];
  dodgeCooldown: number;
  dodgeMaxCooldown: number;
  dodgeActiveTimer: number;
  dodgeDirX: number;
  dodgeDirY: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityActiveTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  downed: boolean;
  bleedoutTimer: number;
  reviveProgress: number;
  respawnTimer: number;
  eliminated: boolean;
  livesLeft: number;
  gunGameTier: number;
  extractedCash: number;
  extracted: boolean;
  bounty: number;
  activeEmote: string | null;
  emoteTimer: number;
  carryingBagId: string | null;
  activeFavor: MobFavor | null;
  pendingFavorChoices: MobFavor[];
  shopOffers: ShopOffer[];
  shopRerolls: number;
  readyInSafehouse: boolean;
  pendingLevelUps: number;
  walkDistance: number;
  cosmetics?: CosmeticLoadout;
  weaponDamage: Record<string, number>;
  stats: PlayerStats;
}

export interface EnemyStatus {
  type: StatusType;
  timer: number;
  sourceId: string;
  tickTimer: number;
}

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  cashValue: number;
  isElite: boolean;
  isBoss: boolean;
  state: 'chase' | 'windup' | 'attack' | 'recover' | 'retreat' | 'ko' | 'steal';
  stateTimer: number;
  facingAngle: number;
  telegraphAngle: number;
  telegraphX: number;
  telegraphY: number;
  telegraphRadius: number;
  attackCooldown: number;
  hitFlashTimer: number;
  koTimer: number;
  statuses: EnemyStatus[];
  comboCooldowns: Partial<Record<ComboType, number>>;
  shieldFacingAngle: number;
  targetBagId: string | null;
  carryBagId: string | null;
  healTimer: number;
  bossPhase: number;
}

export interface ProjectileState {
  id: string;
  ownerId: string;
  weaponId: WeaponId;
  fromEnemy: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  pierceLeft: number;
  bouncesLeft: number;
  aoeRadius: number;
  heavyHit: boolean;
  isCrit: boolean;
  pierceCover: boolean;
  statusInflict?: StatusType;
  statusDuration?: number;
  statusChance: number;
  life: number;
  maxLife: number;
  color: string;
  hitIds: string[];
}

export interface HazardZone {
  id: string;
  ownerId: string;
  fromEnemy: boolean;
  kind: 'fire' | 'shock' | 'oil' | 'blast_telegraph' | 'smoke' | 'heal_ring';
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  dps: number;
  tickTimer: number;
  statusInflict?: StatusType;
  color: string;
}

export interface PickupEntity {
  id: string;
  kind: 'xp' | 'cash' | 'medkit' | 'ammo_boost';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
}

export interface MapObstacle {
  id: string;
  kind: 'wall' | 'car' | 'crate' | 'barrel' | 'pillar';
  x: number;
  y: number;
  w: number;
  h: number;
  destructible: boolean;
  explosive: boolean;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  color: string;
}

export interface BusinessNode {
  id: string;
  kind: BusinessKind;
  name: string;
  buffDesc: string;
  x: number;
  y: number;
  radius: number;
  captureProgress: number;
  captureState: 'idle' | 'capturing' | 'contested' | 'active' | 'cooldown';
  activeTimer: number;
  cooldownTimer: number;
}

export interface HeistObjective {
  id: string;
  kind: HeistKind;
  title: string;
  x: number;
  y: number;
  dropoffX: number;
  dropoffY: number;
  progress: number;
  maxProgress: number;
  bagSpawned: boolean;
  bagX: number;
  bagY: number;
  bagVx: number;
  bagVy: number;
  bagCarrierId: string | null;
  bagStolen: boolean;
  heatGain: number;
  cashReward: number;
  resolved: 'active' | 'success' | 'failed';
  reason: string;
}

export interface PingMarker {
  id: string;
  playerId: string;
  playerName: string;
  label: string;
  x: number;
  y: number;
  timer: number;
  color: string;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  scale: number;
}

export interface HeatVote {
  active: boolean;
  title: string;
  heatDelta: number;
  cashBonus: number;
  timer: number;
  votes: Record<string, 'yes' | 'no'>;
}

export interface LevelUpChoice {
  id: string;
  title: string;
  desc: string;
  statKey: keyof PlayerStats | 'heal_full';
  amount: number;
}

export interface GameEventBanner {
  id: string;
  text: string;
  tone: 'amber' | 'crimson' | 'emerald' | 'cyan';
  timer: number;
}

export interface GameState {
  seed: number;
  mode: GameMode;
  district: DistrictId;
  phase: MatchPhase;
  wave: number;
  maxWaves: number;
  waveTimer: number;
  waveDuration: number;
  safehouseTimer: number;
  getawayTimer: number;
  getawayZone: { x: number; y: number; radius: number };
  mapWidth: number;
  mapHeight: number;
  sharedXp: number;
  sharedXpToNext: number;
  crewLevel: number;
  heat: number;
  heatTier: 0 | 1 | 2 | 3 | 4;
  lockdownActive: boolean;
  crewRush: number;
  crewRushTimer: number;
  elapsedSeconds: number;
  attackTokens: number;
  maxAttackTokens: number;
  hitstopTimer: number;
  screenShakeTrauma: number;
  players: PlayerState[];
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  hazards: HazardZone[];
  pickups: PickupEntity[];
  obstacles: MapObstacle[];
  businesses: BusinessNode[];
  activeHeist: HeistObjective | null;
  pings: PingMarker[];
  floatingTexts: FloatingText[];
  banners: GameEventBanner[];
  heatVote: HeatVote | null;
  spawnAccumulator: number;
  captainSpawnedThisWave: boolean;
  bossSpawnedThisWave: boolean;
  waveSummaryText: string;
  totalCashEarned: number;
  totalHeistsDone: number;
  totalCombos: number;
  tutorialStep: number;
  nextEntityId: number;
  // Multiplayer / Mode extensions
  eventId?: LiveEventId | null;
  customRules?: CustomGameRules;
  teamScores: Record<string, number>;
  roundNumber: number;
  maxRounds: number;
  roundTimer: number;
  attackerTeam: string;
  dangerZone?: { x: number; y: number; radius: number; targetRadius: number; dps: number };
  extractionTimer?: number;
  rouletteTimer?: number;
  winnerTeam?: string;
  winnerPlayerId?: string;
  isCompetitive?: boolean;
  friendlyFireEnabled?: boolean;
  botBackfillCount?: number;
}

export interface MetaProgress {
  reputation: number;
  unlockedCharacters: CharacterId[];
  unlockedDistricts: DistrictId[];
  endlessUnlocked: boolean;
  runsCompleted: number;
  runsAttempted: number;
  bestWave: number;
  totalKills: number;
  totalHeists: number;
  totalCombos: number;
  discoveredEvolutions: WeaponId[];
  achievements: string[];
}

export interface KeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  dodge: string;
  ability: string;
  interact: string;
  throwBag: string;
  ping: string;
  overlay: string;
  pause: string;
}

export interface UserSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  screenShake: number;
  manualAimDefault: boolean;
  showDamageNumbers: boolean;
  touchControlsMode: 'auto' | 'always' | 'off';
  appearOffline: boolean;
  allowDms: 'all' | 'friends' | 'none';
  allowInvites: 'all' | 'friends' | 'none';
  profanityFilter: boolean;
  voiceChatEnabled: boolean;
  keyBindings: KeyBindings;
}

export type RankTierId =
  | 'street_rookie'
  | 'hustler'
  | 'enforcer'
  | 'made_man'
  | 'capo'
  | 'underboss'
  | 'don'
  | 'godfather'
  | 'most_wanted';

export type ProfileVisibility = 'public' | 'friends' | 'private';

export interface PublicProfile {
  userId: string;
  username: string;
  avatarId: string;
  bio: string;
  visibility: ProfileVisibility;
  accountLevel: number;
  accountXp: number;
  reputation: number;
  rankTier: RankTierId;
  rankPoints: number;
  placementPlayed: number;
  wins: number;
  losses: number;
  eliminations: number;
  highestWave: number;
  fastestBossSec: number | null;
  highestHeatCleared: number;
  heistsCompleted: number;
  favoriteCharacter: CharacterId;
  clanId: string | null;
  clanName: string | null;
  clanTag: string | null;
  clanEmblemId: string | null;
  cosmetics: CosmeticLoadout;
  unlockedCosmetics: string[];
  unlockedCharacters: CharacterId[];
  achievements: string[];
  characterXp: Record<string, number>;
  weaponXp: Record<string, number>;
  seasonXp: number;
  seasonClaimed: number[];
  loginStreak: number;
  onlineStatus?: 'online' | 'in_match' | 'searching' | 'offline';
  currentMode?: GameMode | null;
  currentRoomCode?: string | null;
}

export interface AuthenticatedUser extends PublicProfile {
  email: string;
  appearOffline: boolean;
  allowDms: 'all' | 'friends' | 'none';
  allowInvites: 'all' | 'friends' | 'none';
  missions: MissionProgress[];
  dailyLoginClaimedToday: boolean;
}

export interface MissionProgress {
  id: string;
  scope: 'daily' | 'weekly' | 'seasonal';
  title: string;
  description: string;
  metric: 'kills' | 'wins' | 'waves' | 'heists' | 'combos' | 'matches';
  progress: number;
  target: number;
  rewardRep: number;
  rewardSeasonXp: number;
  claimed: boolean;
}

export interface FriendEntry {
  userId: string;
  username: string;
  avatarId: string;
  rankTier: RankTierId;
  accountLevel: number;
  onlineStatus: 'online' | 'in_match' | 'searching' | 'offline';
  currentMode: GameMode | null;
  currentPartyCode: string | null;
  partyPublic: boolean;
  clanTag: string | null;
  unreadDms: number;
}

export interface FriendRequestEntry {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatarId: string;
  toUserId: string;
  toUsername: string;
  createdAt: number;
}

export interface DirectMessageEntry {
  id: string;
  senderId: string;
  receiverId: string;
  senderName: string;
  body: string;
  createdAt: number;
}

export interface ClanMemberInfo {
  userId: string;
  username: string;
  avatarId: string;
  role: 'leader' | 'officer' | 'member';
  rankTier: RankTierId;
  onlineStatus: 'online' | 'in_match' | 'searching' | 'offline';
  joinedAt: number;
}

export interface ClanInfo {
  id: string;
  name: string;
  tag: string;
  emblemId: string;
  motto: string;
  leaderId: string;
  level: number;
  xp: number;
  wins: number;
  weeklyProgress: number;
  weeklyTarget: number;
  memberCount: number;
  members: ClanMemberInfo[];
  achievements: string[];
}

export interface ClanSummary {
  id: string;
  name: string;
  tag: string;
  emblemId: string;
  motto: string;
  level: number;
  xp: number;
  wins: number;
  memberCount: number;
}

export interface MatchHistoryPlayerRow {
  userId: string | null;
  displayName: string;
  isBot: boolean;
  characterId: CharacterId;
  team: string;
  kills: number;
  deaths: number;
  damageDealt: number;
  heists: number;
  rankDelta: number;
  placement: number;
  weaponBreakdown: Record<string, number>;
}

export interface MatchHistoryRecord {
  id: string;
  mode: GameMode;
  district: DistrictId;
  region: ServerRegion;
  winnerTeam: string;
  durationSec: number;
  wavesCleared: number;
  createdAt: number;
  players: MatchHistoryPlayerRow[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarId: string;
  clanTag: string | null;
  rankTier: RankTierId;
  score: number;
  secondaryLabel: string;
}

export interface ChatMessageEntry {
  id: string;
  channel: 'global' | 'party' | 'team' | 'clan';
  senderId: string;
  senderName: string;
  clanTag?: string | null;
  body: string;
  createdAt: number;
}

export interface PartyInviteNotification {
  id: string;
  fromUserId: string;
  fromUsername: string;
  roomCode: string;
  mode: GameMode;
  district: DistrictId;
  createdAt: number;
}

export interface OnlineDashboardSnapshot {
  totalOnline: number;
  inMatch: number;
  searching: number;
  available: number;
  players: Array<{
    userId: string;
    username: string;
    avatarId: string;
    accountLevel: number;
    rankTier: RankTierId;
    status: 'online' | 'in_match' | 'searching';
    mode: GameMode | null;
    roomCode: string | null;
    partyPublic: boolean;
    clanTag: string | null;
  }>;
}

export interface PublicRoomSummary {
  roomCode: string;
  hostName: string;
  mode: GameMode;
  district: DistrictId;
  region: ServerRegion;
  playerCount: number;
  maxPlayers: number;
  isRanked: boolean;
  eventId?: LiveEventId | null;
}

export interface LobbyMember {
  playerId: string;
  userId?: string;
  name: string;
  characterId: CharacterId;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  team?: string;
  rankTier?: RankTierId;
  cosmetics?: CosmeticLoadout;
  clanTag?: string | null;
}

export interface LobbyState {
  roomCode: string;
  district: DistrictId;
  mode: GameMode;
  region: ServerRegion;
  isPublic: boolean;
  isRanked: boolean;
  botBackfill: boolean;
  maxPlayers: number;
  started: boolean;
  eventId?: LiveEventId | null;
  customRules?: CustomGameRules;
  members: LobbyMember[];
}

export interface MatchmakingStatus {
  searching: boolean;
  mode: GameMode;
  ranked: boolean;
  region: ServerRegion;
  queuedCount: number;
  estimatedWaitSec: number;
  startedAt: number;
}

export type ClientMessage =
  | { type: 'authenticate'; token: string | null; guestName?: string; characterId?: CharacterId; appearOffline?: boolean }
  | {
      type: 'create_room';
      name: string;
      characterId: CharacterId;
      district: DistrictId;
      mode: GameMode;
      isPublic?: boolean;
      isRanked?: boolean;
      region?: ServerRegion;
      botBackfill?: boolean;
      eventId?: LiveEventId | null;
      customRules?: CustomGameRules;
      cosmetics?: CosmeticLoadout;
    }
  | { type: 'join_room'; roomCode: string; name: string; characterId: CharacterId; cosmetics?: CosmeticLoadout }
  | { type: 'leave_room' }
  | { type: 'spectate_room'; roomCode: string }
  | { type: 'stop_spectate' }
  | { type: 'reconnect_room'; roomCode: string; sessionToken: string }
  | {
      type: 'update_lobby';
      characterId?: CharacterId;
      ready?: boolean;
      district?: DistrictId;
      mode?: GameMode;
      isPublic?: boolean;
      region?: ServerRegion;
      botBackfill?: boolean;
      eventId?: LiveEventId | null;
      customRules?: CustomGameRules;
      team?: string;
    }
  | { type: 'kick_member'; targetPlayerId: string }
  | { type: 'start_match' }
  | { type: 'restart_match' }
  | { type: 'start_matchmaking'; mode: GameMode; district: DistrictId; ranked: boolean; region: ServerRegion; characterId: CharacterId; fillBots?: boolean }
  | { type: 'cancel_matchmaking' }
  | { type: 'invite_friend'; targetUserId: string }
  | { type: 'chat_send'; channel: 'global' | 'party' | 'team' | 'clan'; body: string }
  | { type: 'voice_signal'; targetPlayerId: string; signalType: 'offer' | 'answer' | 'ice' | 'join' | 'leave'; payload: unknown }
  | { type: 'input'; input: PlayerInput }
  | { type: 'shop_action'; action: ShopAction }
  | { type: 'vote_heat'; choice: 'yes' | 'no' }
  | { type: 'level_choice'; choiceIndex: number }
  | { type: 'favor_choice'; favorId: FavorKind }
  | { type: 'toggle_manual_aim'; manualAim: boolean }
  | { type: 'ping_server'; sentAt?: number };

export type ShopAction =
  | { type: 'buy'; offerId: string }
  | { type: 'lock'; offerId: string }
  | { type: 'reroll' }
  | { type: 'sell_weapon'; slotIndex: number }
  | { type: 'bribe_heat' }
  | { type: 'ready' };

export type ServerMessage =
  | { type: 'welcome'; playerId: string; sessionToken: string; roomCode: string; lobby: LobbyState }
  | { type: 'lobby_update'; lobby: LobbyState }
  | { type: 'left_room' }
  | { type: 'match_started'; state: GameState }
  | { type: 'state_snapshot'; state: GameState }
  | { type: 'spectate_state'; roomCode: string; state: GameState; restricted: boolean }
  | { type: 'presence_update'; dashboard: OnlineDashboardSnapshot; publicRooms: PublicRoomSummary[] }
  | { type: 'matchmaking_update'; status: MatchmakingStatus }
  | { type: 'party_invite'; invite: PartyInviteNotification }
  | { type: 'chat_message'; message: ChatMessageEntry }
  | { type: 'dm_received'; message: DirectMessageEntry }
  | { type: 'friend_update' }
  | { type: 'progression_updated'; rankDelta?: number; promotedTo?: RankTierId | null; unlockedAchievements?: string[] }
  | { type: 'voice_signal'; fromPlayerId: string; fromName: string; signalType: 'offer' | 'answer' | 'ice' | 'join' | 'leave'; payload: unknown }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong'; sentAt?: number };

