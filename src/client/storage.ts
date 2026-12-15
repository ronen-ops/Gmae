import { CharacterId, MetaProgress, UserSettings, WeaponId } from '../shared/types';

const META_KEY = 'mafias_shot_meta_v1';
const SETTINGS_KEY = 'mafias_shot_settings_v1';
const SESSION_KEY = 'mafias_shot_coop_session_v1';

export const DEFAULT_META: MetaProgress = {
  reputation: 0,
  unlockedCharacters: ['rook', 'brick', 'vee'],
  unlockedDistricts: ['downtown', 'docks', 'golden'],
  endlessUnlocked: false,
  runsCompleted: 0,
  runsAttempted: 0,
  bestWave: 0,
  totalKills: 0,
  totalHeists: 0,
  totalCombos: 0,
  discoveredEvolutions: [],
  achievements: [],
};

export const DEFAULT_SETTINGS: UserSettings = {
  masterVolume: 0.7,
  musicVolume: 0.45,
  sfxVolume: 0.8,
  screenShake: 0.8,
  manualAimDefault: false,
  showDamageNumbers: true,
  touchControlsMode: 'auto',
  appearOffline: false,
  allowDms: 'all',
  allowInvites: 'all',
  profanityFilter: true,
  voiceChatEnabled: false,
  keyBindings: {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    dodge: 'Space',
    ability: 'KeyQ',
    interact: 'KeyE',
    throwBag: 'KeyR',
    ping: 'KeyG',
    overlay: 'Tab',
    pause: 'Escape',
  },
};

export function loadMetaProgress(): MetaProgress {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ...DEFAULT_META };
    const parsed = JSON.parse(raw) as Partial<MetaProgress>;
    return {
      ...DEFAULT_META,
      ...parsed,
      unlockedCharacters: Array.from(
        new Set<CharacterId>([
          'rook',
          'brick',
          'vee',
          ...(parsed.unlockedCharacters ?? []),
        ])
      ),
      unlockedDistricts: ['downtown', 'docks', 'golden'],
      discoveredEvolutions: parsed.discoveredEvolutions ?? [],
      achievements: parsed.achievements ?? [],
    };
  } catch {
    return { ...DEFAULT_META };
  }
}

export function saveMetaProgress(meta: MetaProgress): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      keyBindings: {
        ...DEFAULT_SETTINGS.keyBindings,
        ...(parsed.keyBindings ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function recordRunResult(
  current: MetaProgress,
  summary: {
    victory: boolean;
    wave: number;
    kills: number;
    heists: number;
    combos: number;
    evolutions: WeaponId[];
  }
): MetaProgress {
  const repGain =
    summary.wave * 15 +
    summary.heists * 20 +
    summary.combos * 5 +
    (summary.victory ? 120 : 0);

  const nextAch = new Set(current.achievements);
  if (summary.heists >= 1) nextAch.add('First Score');
  if (summary.combos >= 5) nextAch.add('Crew Synergy');
  if (summary.victory) nextAch.add('Clean Getaway');
  if (summary.evolutions.length >= 1) nextAch.add('Syndicate Armorer');

  const unlockedChars = new Set<CharacterId>(current.unlockedCharacters);
  if (summary.victory) {
    unlockedChars.add('stitch');
  }

  const next: MetaProgress = {
    ...current,
    reputation: current.reputation + repGain,
    unlockedCharacters: Array.from(unlockedChars),
    endlessUnlocked: current.endlessUnlocked || summary.victory,
    runsCompleted: current.runsCompleted + (summary.victory ? 1 : 0),
    runsAttempted: current.runsAttempted + 1,
    bestWave: Math.max(current.bestWave, summary.wave),
    totalKills: current.totalKills + summary.kills,
    totalHeists: current.totalHeists + summary.heists,
    totalCombos: current.totalCombos + summary.combos,
    discoveredEvolutions: Array.from(
      new Set([...current.discoveredEvolutions, ...summary.evolutions])
    ),
    achievements: Array.from(nextAch),
  };

  saveMetaProgress(next);
  return next;
}

export function saveCoopSession(roomCode: string, sessionToken: string, name: string): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomCode, sessionToken, name }));
  } catch {
    // ignore
  }
}

export function loadCoopSession(): { roomCode: string; sessionToken: string; name: string } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearCoopSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
