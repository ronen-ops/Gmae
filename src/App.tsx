import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getAuthToken, setAuthToken, socialApi } from './client/api';
import { soundEngine } from './client/audio';
import { networkClient } from './client/network';
import { GameRenderer } from './client/renderer';
import {
  clearCoopSession,
  loadCoopSession,
  loadMetaProgress,
  loadSettings,
  recordRunResult,
  saveCoopSession,
  saveMetaProgress,
  saveSettings,
} from './client/storage';
import { partyVoice } from './client/voice';
import { AuthModal } from './components/AuthModal';
import { CombatHud } from './components/CombatHud';
import { BuildOverlay, PauseModal, ResultsModal } from './components/MatchOverlays';
import { MetaModals } from './components/MetaModals';
import { HubTab, MultiplayerHub } from './components/MultiplayerHub';
import { SafehouseModal } from './components/SafehouseModal';
import { PublicProfileModal } from './components/SocialPanels';
import {
  CHARACTERS,
  COSMETICS_CATALOG,
  DEFAULT_CUSTOM_RULES,
  WEAPONS,
} from './shared/content';
import {
  applyDevCommand,
  applyFavorChoice,
  applyLevelChoice,
  applyShopAction,
  createInitialGameState,
  stepGameState,
} from './shared/engine';
import {
  AuthenticatedUser,
  CharacterId,
  ChatMessageEntry,
  CustomGameRules,
  DirectMessageEntry,
  DistrictId,
  FavorKind,
  GameMode,
  GameState,
  LiveEventId,
  LobbyState,
  MatchmakingStatus,
  MetaProgress,
  OnlineDashboardSnapshot,
  PartyInviteNotification,
  PlayerInput,
  PublicProfile,
  PublicRoomSummary,
  RankTierId,
  ServerRegion,
  ShopAction,
  UserSettings,
  WeaponId,
} from './shared/types';

type AppScreen = 'hub' | 'playing';

export default function App() {
  const queryParams = new URLSearchParams(window.location.search);
  const autoStart = queryParams.get('autostart') === '1';
  const devEnabled = queryParams.get('dev') === '1';

  const [meta, setMeta] = useState<MetaProgress>(() => loadMetaProgress());
  const [settings, setSettings] = useState<UserSettings>(() => {
    const s = loadSettings();
    soundEngine.updateSettings(s);
    return s;
  });

  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfile | null>(null);

  const [screen, setScreen] = useState<AppScreen>('hub');
  const [hubTab, setHubTab] = useState<HubTab>('play');
  const [selectedChar, setSelectedChar] = useState<CharacterId>('rook');
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId>('downtown');
  const [selectedMode, setSelectedMode] = useState<GameMode>('standard');
  const [selectedRegion, setSelectedRegion] = useState<ServerRegion>('na-east');
  const [selectedEventId, setSelectedEventId] = useState<LiveEventId | null>(null);
  const [customRules, setCustomRules] = useState<CustomGameRules>({ ...DEFAULT_CUSTOM_RULES });
  const [playerName, setPlayerName] = useState<string>('Operative');

  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<OnlineDashboardSnapshot>({
    totalOnline: 0,
    inMatch: 0,
    searching: 0,
    available: 0,
    players: [],
  });
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string>('p1');
  const [isMultiplayer, setIsMultiplayer] = useState<boolean>(false);
  const [isSpectating, setIsSpectating] = useState<boolean>(false);
  const [spectateRestricted, setSpectateRestricted] = useState<boolean>(false);
  const [matchmaking, setMatchmaking] = useState<MatchmakingStatus | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessageEntry[]>([]);
  const [incomingDms, setIncomingDms] = useState<DirectMessageEntry[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PartyInviteNotification[]>([]);
  const [friendsRefreshSignal, setFriendsRefreshSignal] = useState<number>(0);
  const [mutedSenderIds, setMutedSenderIds] = useState<string[]>([]);
  const [voiceActive, setVoiceActive] = useState<boolean>(false);
  const [voiceMuted, setVoiceMuted] = useState<boolean>(false);

  const [hudState, setHudState] = useState<GameState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [paused, setPaused] = useState<boolean>(false);
  const [showBuildOverlay, setShowBuildOverlay] = useState<boolean>(false);
  const [activeMetaModal, setActiveMetaModal] = useState<
    'characters' | 'armory' | 'progression' | 'settings' | 'howto' | null
  >(null);
  const [manualAim, setManualAim] = useState<boolean>(settings.manualAimDefault);
  const [muted, setMuted] = useState<boolean>(false);
  const [repEarned, setRepEarned] = useState<number>(0);
  const [rankDelta, setRankDelta] = useState<number>(0);
  const [promotedTo, setPromotedTo] = useState<RankTierId | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GameRenderer>(new GameRenderer());
  const gameStateRef = useRef<GameState | null>(null);
  const screenRef = useRef<AppScreen>(screen);
  const pausedRef = useRef<boolean>(paused);
  const isMultiplayerRef = useRef<boolean>(isMultiplayer);
  const isSpectatingRef = useRef<boolean>(isSpectating);
  const localPlayerIdRef = useRef<string>(localPlayerId);
  const manualAimRef = useRef<boolean>(manualAim);
  const settingsRef = useRef<UserSettings>(settings);
  const resultRecordedRef = useRef<boolean>(false);
  const userRef = useRef<AuthenticatedUser | null>(user);

  const keysHeldRef = useRef<Set<string>>(new Set());
  const edgePressRef = useRef({
    dodge: false,
    ability: false,
    interact: false,
    throwBag: false,
    ping: false,
    emote: false,
    quickComm: undefined as string | undefined,
  });
  const touchMoveRef = useRef({ x: 0, y: 0 });
  const mouseClientRef = useRef({ x: 720, y: 450, active: false });

  screenRef.current = screen;
  pausedRef.current = paused;
  isMultiplayerRef.current = isMultiplayer;
  isSpectatingRef.current = isSpectating;
  localPlayerIdRef.current = localPlayerId;
  manualAimRef.current = manualAim;
  settingsRef.current = settings;
  userRef.current = user;

  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  const showTouchControls =
    settings.touchControlsMode === 'always' ||
    (settings.touchControlsMode === 'auto' && isTouchDevice);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  useEffect(() => {
    if (screen === 'hub') {
      document.body.dataset.state = 'title';
    } else if (hudState?.phase === 'victory' || hudState?.phase === 'defeat') {
      document.body.dataset.state = 'gameover';
    } else if (paused) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [screen, paused, hudState?.phase]);

  // Connect WebSocket hub on load for live online dashboard, rooms & chat
  useEffect(() => {
    if (autoStart) return;
    const unsubStatus = networkClient.subscribeStatus((conn, rtt) => {
      setWsConnected(conn);
      setLatencyMs(rtt);
    });
    networkClient
      .connect()
      .then(() => {
        networkClient.send({
          type: 'authenticate',
          token: getAuthToken(),
          guestName: playerName,
          characterId: selectedChar,
          appearOffline: userRef.current?.appearOffline ?? false,
        });
        const saved = loadCoopSession();
        if (saved) {
          networkClient.send({
            type: 'reconnect_room',
            roomCode: saved.roomCode,
            sessionToken: saved.sessionToken,
          });
        }
      })
      .catch(() => {
        clearCoopSession();
      });

    return () => {
      unsubStatus();
    };
  }, [autoStart]);

  // Handle end-of-run progression recording once per match
  useEffect(() => {
    if (!hudState) return;
    if ((hudState.phase === 'victory' || hudState.phase === 'defeat') && !resultRecordedRef.current) {
      resultRecordedRef.current = true;
      const totalKills = hudState.players.reduce((s, p) => s + p.kills, 0);
      const evolutions: WeaponId[] = [];
      for (const p of hudState.players) {
        for (const w of p.weapons) {
          if (WEAPONS[w.id]?.isEvolution) evolutions.push(w.id);
        }
      }
      const prevRep = meta.reputation;
      const updated = recordRunResult(meta, {
        victory: hudState.phase === 'victory',
        wave: hudState.wave,
        kills: totalKills,
        heists: hudState.totalHeistsDone,
        combos: hudState.totalCombos,
        evolutions,
      });
      setMeta(updated);
      setRepEarned(updated.reputation - prevRep);
      soundEngine.stopMusic();

      // If solo match while signed in, persist match & progression to server DB
      if (!isMultiplayerRef.current && !isSpectatingRef.current && userRef.current) {
        const lp = hudState.players.find((p) => p.id === localPlayerIdRef.current) ?? hudState.players[0];
        if (lp) {
          socialApi
            .recordSoloMatch({
              won: hudState.phase === 'victory',
              kills: lp.kills,
              deaths: lp.deaths,
              wavesCleared: hudState.wave,
              heists: lp.heistsCompleted,
              combos: lp.combosTriggered,
              damageDealt: lp.damageDealt,
              characterId: lp.characterId,
              weaponDamage: lp.weaponDamage || {},
              elapsedSec: hudState.elapsedSeconds,
              mode: hudState.mode,
              district: hudState.district,
              heat: hudState.heat,
            })
            .then((res) => {
              setUser(res.user);
            })
            .catch(() => {});
        }
      }
    }
  }, [hudState, meta]);

  const startSoloGame = useCallback(
    (modeOverride?: GameMode, districtOverride?: DistrictId, eventOverride?: LiveEventId | null) => {
      const mode = modeOverride ?? selectedMode;
      const district = districtOverride ?? selectedDistrict;
      const eventId = eventOverride !== undefined ? eventOverride : selectedEventId;
      const initial = createInitialGameState({
        mode,
        district,
        eventId,
        customRules: mode === 'custom' ? customRules : undefined,
        botBackfill: true,
        players: [
          {
            id: 'p1',
            userId: user?.userId,
            name: user?.username || playerName.trim() || CHARACTERS[selectedChar].name,
            characterId: selectedChar,
            isHost: true,
            cosmetics: user?.cosmetics,
          },
        ],
      });
      gameStateRef.current = initial;
      resultRecordedRef.current = false;
      setLocalPlayerId('p1');
      setIsMultiplayer(false);
      setIsSpectating(false);
      setRankDelta(0);
      setPromotedTo(null);
      setPaused(false);
      setShowBuildOverlay(false);
      setErrorMsg(null);
      setHudState(structuredClone(initial));
      setScreen('playing');
      soundEngine.startMusic();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [customRules, playerName, selectedChar, selectedDistrict, selectedEventId, selectedMode, user]
  );

  // ?autostart=1 support
  useEffect(() => {
    if (autoStart) {
      startSoloGame('standard', 'downtown', null);
    }
  }, [autoStart, startSoloGame]);

  // Subscribe to WebSocket multiplayer & social events
  useEffect(() => {
    const unsub = networkClient.subscribe((msg) => {
      if (msg.type === 'welcome') {
        setLocalPlayerId(msg.playerId);
        setLobby(msg.lobby);
        setIsMultiplayer(true);
        setIsSpectating(false);
        setMatchmaking(null);
        setErrorMsg(null);
        saveCoopSession(msg.roomCode, msg.sessionToken, userRef.current?.username || playerName);
        setHubTab('play');
      } else if (msg.type === 'lobby_update') {
        setLobby(msg.lobby);
      } else if (msg.type === 'left_room') {
        setLobby(null);
        setIsMultiplayer(false);
        clearCoopSession();
      } else if (msg.type === 'match_started') {
        gameStateRef.current = msg.state;
        resultRecordedRef.current = false;
        setMatchmaking(null);
        setRankDelta(0);
        setPromotedTo(null);
        setPaused(false);
        setShowBuildOverlay(false);
        setIsSpectating(false);
        setHudState(msg.state);
        setScreen('playing');
        soundEngine.startMusic();
      } else if (msg.type === 'state_snapshot') {
        if (!isSpectatingRef.current) {
          gameStateRef.current = msg.state;
          setHudState(msg.state);
        }
      } else if (msg.type === 'spectate_state') {
        gameStateRef.current = msg.state;
        setIsSpectating(true);
        setSpectateRestricted(msg.restricted);
        setHudState(msg.state);
        setScreen('playing');
      } else if (msg.type === 'presence_update') {
        setDashboard(msg.dashboard);
        setPublicRooms(msg.publicRooms);
      } else if (msg.type === 'matchmaking_update') {
        setMatchmaking(msg.status.searching ? msg.status : null);
      } else if (msg.type === 'party_invite') {
        setPendingInvites((prev) => [msg.invite, ...prev].slice(0, 5));
      } else if (msg.type === 'chat_message') {
        setChatMessages((prev) => [...prev.slice(-80), msg.message]);
      } else if (msg.type === 'dm_received') {
        setIncomingDms((prev) => [...prev.slice(-40), msg.message]);
        showToast(`New message from ${msg.message.senderName}`);
      } else if (msg.type === 'friend_update') {
        setFriendsRefreshSignal((n) => n + 1);
      } else if (msg.type === 'progression_updated') {
        setRankDelta(msg.rankDelta || 0);
        setPromotedTo(msg.promotedTo ?? null);
        if (getAuthToken()) {
          socialApi
            .me()
            .then((res) => setUser(res.user))
            .catch(() => {});
        }
      } else if (msg.type === 'voice_signal') {
        partyVoice.handleSignal(msg.fromPlayerId, msg.signalType, msg.payload);
      } else if (msg.type === 'error') {
        setErrorMsg(msg.message);
        if (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'SESSION_INVALID') {
          clearCoopSession();
        }
      }
    });
    return () => {
      unsub();
    };
  }, [playerName, showToast]);

  // Global keyboard & mouse listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (activeMetaModal) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setActiveMetaModal(null);
        }
        return;
      }

      if (screenRef.current !== 'playing') return;

      const kb = settingsRef.current.keyBindings;
      if (e.code === kb.pause || e.code === 'KeyP') {
        e.preventDefault();
        if (showBuildOverlay) {
          setShowBuildOverlay(false);
        } else {
          setPaused((prev) => !prev);
        }
        return;
      }

      if (e.code === kb.overlay) {
        e.preventDefault();
        setShowBuildOverlay((prev) => !prev);
        return;
      }

      if (e.code === kb.dodge) {
        e.preventDefault();
        edgePressRef.current.dodge = true;
      }
      if (e.code === kb.ability) edgePressRef.current.ability = true;
      if (e.code === kb.interact) edgePressRef.current.interact = true;
      if (e.code === kb.throwBag) edgePressRef.current.throwBag = true;
      if (e.code === kb.ping) edgePressRef.current.ping = true;
      if (e.code === 'KeyT') edgePressRef.current.emote = true;

      keysHeldRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onMouseMove = (e: MouseEvent) => {
      mouseClientRef.current = { x: e.clientX, y: e.clientY, active: true };
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1 && screenRef.current === 'playing') {
        e.preventDefault();
        edgePressRef.current.ping = true;
      }
    };

    const onBlur = () => {
      keysHeldRef.current.clear();
      touchMoveRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
    };
  }, [activeMetaModal, showBuildOverlay]);

  // Main 60Hz Canvas render & simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let netSendAccum = 0;

    const buildInput = (): PlayerInput => {
      const kb = settingsRef.current.keyBindings;
      const held = keysHeldRef.current;
      let moveX = touchMoveRef.current.x;
      let moveY = touchMoveRef.current.y;
      if (held.has(kb.left) || held.has('ArrowLeft')) moveX -= 1;
      if (held.has(kb.right) || held.has('ArrowRight')) moveX += 1;
      if (held.has(kb.up) || held.has('ArrowUp')) moveY -= 1;
      if (held.has(kb.down) || held.has('ArrowDown')) moveY += 1;

      const rect = canvas.getBoundingClientRect();
      const worldAimX =
        rendererRef.current.cameraX + (mouseClientRef.current.x - rect.left - rect.width / 2);
      const worldAimY =
        rendererRef.current.cameraY + (mouseClientRef.current.y - rect.top - rect.height / 2);

      const input: PlayerInput = {
        moveX,
        moveY,
        aimX: worldAimX,
        aimY: worldAimY,
        manualAim: manualAimRef.current,
        dodgePressed: edgePressRef.current.dodge,
        abilityPressed: edgePressRef.current.ability,
        interactHeld: held.has(kb.interact),
        interactPressed: edgePressRef.current.interact,
        throwBagPressed: edgePressRef.current.throwBag,
        pingPressed: edgePressRef.current.ping,
        emotePressed: edgePressRef.current.emote,
        quickComm: edgePressRef.current.quickComm,
      };
      edgePressRef.current.dodge = false;
      edgePressRef.current.ability = false;
      edgePressRef.current.interact = false;
      edgePressRef.current.throwBag = false;
      edgePressRef.current.ping = false;
      edgePressRef.current.emote = false;
      edgePressRef.current.quickComm = undefined;
      return input;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const rect = canvas.getBoundingClientRect();

      if (screenRef.current === 'hub') {
        rendererRef.current.renderTitleBackdrop(ctx, rect.width, rect.height, now / 1000);
      } else if (screenRef.current === 'playing' && gameStateRef.current) {
        const gs = gameStateRef.current;

        if (isMultiplayerRef.current && !isSpectatingRef.current) {
          netSendAccum += dt;
          if (netSendAccum >= 0.033) {
            netSendAccum = 0;
            const inp = buildInput();
            networkClient.send({ type: 'input', input: inp });
          }
        } else if (!isSpectatingRef.current && !pausedRef.current) {
          const inp = buildInput();
          stepGameState(gs, { [localPlayerIdRef.current]: inp }, dt, {
            onSfx: (ev) => soundEngine.playSfx(ev.type, ev.pitch),
          });
          hudSyncAccum += dt;
          if (hudSyncAccum >= 0.08) {
            hudSyncAccum = 0;
            setHudState(structuredClone(gs));
          }
        }

        if (gs.phase !== 'safehouse') {
          const aimWorldX =
            rendererRef.current.cameraX + (mouseClientRef.current.x - rect.left - rect.width / 2);
          const aimWorldY =
            rendererRef.current.cameraY + (mouseClientRef.current.y - rect.top - rect.height / 2);

          rendererRef.current.renderGame(
            ctx,
            gs,
            localPlayerIdRef.current,
            rect.width,
            rect.height,
            dt,
            settingsRef.current.screenShake,
            settingsRef.current.showDamageNumbers,
            { x: aimWorldX, y: aimWorldY, active: manualAimRef.current }
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const ensureSocketAuthed = async () => {
    await networkClient.connect();
    networkClient.send({
      type: 'authenticate',
      token: getAuthToken(),
      guestName: user?.username || playerName,
      characterId: selectedChar,
      appearOffline: user?.appearOffline ?? false,
    });
  };

  const handleAuthenticated = async (token: string, authedUser: AuthenticatedUser) => {
    setAuthToken(token);
    setUser(authedUser);
    setPlayerName(authedUser.username);
    setAuthModal(null);
    showToast(`Signed in as ${authedUser.username}`);
    try {
      await networkClient.connect();
      networkClient.send({
        type: 'authenticate',
        token,
        characterId: selectedChar,
        appearOffline: authedUser.appearOffline,
      });
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    try {
      await socialApi.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    networkClient.send({
      type: 'authenticate',
      token: null,
      guestName: 'Operative',
      characterId: selectedChar,
    });
    showToast('Signed out.');
  };

  const handleCreateParty = async (isPublic: boolean, botBackfill: boolean, isRanked: boolean) => {
    try {
      setErrorMsg(null);
      await ensureSocketAuthed();
      networkClient.send({
        type: 'create_room',
        name: user?.username || playerName.trim() || CHARACTERS[selectedChar].name,
        characterId: selectedChar,
        district: selectedDistrict,
        mode: selectedMode,
        isPublic,
        isRanked,
        region: selectedRegion,
        botBackfill,
        eventId: selectedEventId,
        customRules: selectedMode === 'custom' ? customRules : undefined,
        cosmetics: user?.cosmetics,
      });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not reach server.');
    }
  };

  const handleJoinParty = async (roomCode: string) => {
    try {
      setErrorMsg(null);
      await ensureSocketAuthed();
      networkClient.send({
        type: 'join_room',
        roomCode,
        name: user?.username || playerName.trim() || CHARACTERS[selectedChar].name,
        characterId: selectedChar,
        cosmetics: user?.cosmetics,
      });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not join party.');
    }
  };

  const handleStartMatchmaking = async (ranked: boolean, fillBots: boolean) => {
    try {
      setErrorMsg(null);
      await ensureSocketAuthed();
      networkClient.send({
        type: 'start_matchmaking',
        mode: selectedMode,
        district: selectedDistrict,
        ranked,
        region: selectedRegion,
        characterId: selectedChar,
        fillBots,
      });
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleSpectateRoom = async (roomCode: string) => {
    try {
      setErrorMsg(null);
      await ensureSocketAuthed();
      networkClient.send({ type: 'spectate_room', roomCode });
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleShopAction = (action: ShopAction) => {
    if (isMultiplayer) {
      networkClient.send({ type: 'shop_action', action });
    } else if (gameStateRef.current) {
      const res = applyShopAction(gameStateRef.current, localPlayerId, action);
      if (!res.ok && res.error) setErrorMsg(res.error);
      else setErrorMsg(null);
      setHudState(structuredClone(gameStateRef.current));
    }
  };

  const handleLevelChoice = (idx: number) => {
    if (isMultiplayer) {
      networkClient.send({ type: 'level_choice', choiceIndex: idx });
    } else if (gameStateRef.current) {
      applyLevelChoice(gameStateRef.current, localPlayerId, idx);
      setHudState(structuredClone(gameStateRef.current));
    }
  };

  const handleFavorChoice = (favorId: FavorKind) => {
    if (isMultiplayer) {
      networkClient.send({ type: 'favor_choice', favorId });
    } else if (gameStateRef.current) {
      applyFavorChoice(gameStateRef.current, localPlayerId, favorId);
      setHudState(structuredClone(gameStateRef.current));
    }
  };

  const handleVoteHeat = (choice: 'yes' | 'no') => {
    if (isMultiplayer) {
      networkClient.send({ type: 'vote_heat', choice });
    } else if (gameStateRef.current?.heatVote) {
      gameStateRef.current.heatVote.votes[localPlayerId] = choice;
      setHudState(structuredClone(gameStateRef.current));
    }
  };

  const handleUnlockChar = (cid: CharacterId) => {
    const cost = CHARACTERS[cid].unlockCostRep;
    if (meta.reputation < cost || meta.unlockedCharacters.includes(cid)) return;
    const next: MetaProgress = {
      ...meta,
      reputation: meta.reputation - cost,
      unlockedCharacters: [...meta.unlockedCharacters, cid],
    };
    saveMetaProgress(next);
    setMeta(next);
  };

  const handleReturnHub = () => {
    soundEngine.stopMusic();
    if (isSpectating) {
      networkClient.send({ type: 'stop_spectate' });
      setIsSpectating(false);
    }
    if (isMultiplayer) {
      if (voiceActive && lobby) {
        partyVoice.leave(lobby.members.map((m) => m.playerId), localPlayerId);
        setVoiceActive(false);
      }
      networkClient.send({ type: 'leave_room' });
      clearCoopSession();
    }
    gameStateRef.current = null;
    setHudState(null);
    setLobby(null);
    setIsMultiplayer(false);
    setPaused(false);
    setScreen('hub');
  };

  const handleViewProfile = async (uid: string) => {
    try {
      const res = await socialApi.getPublicProfile(uid);
      setViewedProfile(res.profile);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const isHost = Boolean(hudState?.players.find((p) => p.id === localPlayerId)?.isHost);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0e14]">
      <canvas ref={canvasRef} data-testid="game-canvas" className="block w-full h-full" />

      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-50 bg-[#131a29] border border-amber-500/70 text-amber-200 px-4 py-2 rounded-md text-xs font-semibold shadow-2xl">
          {toastMsg}
        </div>
      )}

      {screen === 'hub' && (
        <MultiplayerHub
          activeTab={hubTab}
          onChangeTab={setHubTab}
          user={user}
          meta={meta}
          settings={settings}
          selectedChar={selectedChar}
          selectedDistrict={selectedDistrict}
          selectedMode={selectedMode}
          selectedRegion={selectedRegion}
          selectedEventId={selectedEventId}
          customRules={customRules}
          playerName={playerName}
          wsConnected={wsConnected}
          latencyMs={latencyMs}
          dashboard={dashboard}
          publicRooms={publicRooms}
          lobby={lobby}
          localPlayerId={localPlayerId}
          matchmaking={matchmaking}
          chatMessages={chatMessages}
          mutedSenderIds={mutedSenderIds}
          voiceActive={voiceActive}
          voiceMuted={voiceMuted}
          pendingInvites={pendingInvites}
          friendsRefreshSignal={friendsRefreshSignal}
          incomingDms={incomingDms}
          errorMsg={errorMsg}
          onSelectChar={setSelectedChar}
          onUnlockChar={handleUnlockChar}
          onSelectDistrict={setSelectedDistrict}
          onSelectMode={setSelectedMode}
          onSelectRegion={setSelectedRegion}
          onSelectEventId={setSelectedEventId}
          onChangeCustomRules={setCustomRules}
          onChangeName={setPlayerName}
          onUpdateSettings={(next) => {
            setSettings(next);
            saveSettings(next);
            soundEngine.updateSettings(next);
          }}
          onUserUpdated={(u) => {
            setUser(u);
            networkClient.send({
              type: 'authenticate',
              token: getAuthToken(),
              characterId: selectedChar,
              appearOffline: u.appearOffline,
            });
          }}
          onLogout={handleLogout}
          onOpenAuth={(m) => setAuthModal(m || 'login')}
          onStartSolo={startSoloGame}
          onCreateParty={handleCreateParty}
          onJoinParty={handleJoinParty}
          onLeaveParty={() => {
            if (voiceActive && lobby) {
              partyVoice.leave(lobby.members.map((m) => m.playerId), localPlayerId);
              setVoiceActive(false);
            }
            networkClient.send({ type: 'leave_room' });
          }}
          onUpdateLobby={(patch) => networkClient.send({ type: 'update_lobby', ...patch })}
          onKickMember={(pid) => networkClient.send({ type: 'kick_member', targetPlayerId: pid })}
          onStartPartyMatch={() => networkClient.send({ type: 'start_match' })}
          onStartMatchmaking={handleStartMatchmaking}
          onCancelMatchmaking={() => networkClient.send({ type: 'cancel_matchmaking' })}
          onSpectateRoom={handleSpectateRoom}
          onInviteFriend={(uid) => {
            networkClient.send({ type: 'invite_friend', targetUserId: uid });
            showToast('Party invitation sent.');
          }}
          onDismissInvite={(id) => setPendingInvites((prev) => prev.filter((i) => i.id !== id))}
          onSendChat={(channel, body) => networkClient.send({ type: 'chat_send', channel, body })}
          onMuteSender={(sid) => {
            setMutedSenderIds((prev) => [...prev, sid]);
            showToast('Player muted in chat.');
          }}
          onReportPlayer={async (uid, name) => {
            if (!user) {
              setAuthModal('login');
              return;
            }
            await socialApi.reportPlayer({ reportedUserId: uid, reason: 'Inappropriate chat / behavior' });
            showToast(`Report submitted for ${name}.`);
          }}
          onToggleVoice={async () => {
            if (!lobby) return;
            const ids = lobby.members.map((m) => m.playerId);
            if (voiceActive) {
              partyVoice.leave(ids, localPlayerId);
              setVoiceActive(false);
              setVoiceMuted(false);
            } else {
              const ok = await partyVoice.join(ids, localPlayerId);
              if (!ok) showToast('Microphone access denied or unavailable.');
              setVoiceActive(ok);
            }
          }}
          onToggleVoiceMute={() => setVoiceMuted(partyVoice.toggleMute())}
          onViewProfile={handleViewProfile}
          onNotify={showToast}
          onClearError={() => setErrorMsg(null)}
        />
      )}

      {screen === 'playing' && hudState && (
        <>
          <CombatHud
            state={hudState}
            localPlayerId={localPlayerId}
            manualAim={manualAim}
            muted={muted}
            showTouchControls={showTouchControls}
            isSpectating={isSpectating}
            spectateRestricted={spectateRestricted}
            isMultiplayer={isMultiplayer}
            chatMessages={chatMessages}
            onExitSpectate={handleReturnHub}
            onTriggerEmote={() => {
              edgePressRef.current.emote = true;
            }}
            onQuickComm={(text) => {
              edgePressRef.current.quickComm = text;
            }}
            onSendChat={(channel, body) => networkClient.send({ type: 'chat_send', channel, body })}
            onToggleManualAim={() => setManualAim((m) => !m)}
            onToggleMute={() => {
              const next = !muted;
              soundEngine.setMuted(next);
              setMuted(next);
            }}
            onToggleBuildOverlay={() => setShowBuildOverlay((b) => !b)}
            onPause={() => setPaused(true)}
            onVoteHeat={handleVoteHeat}
            onLevelChoice={handleLevelChoice}
            onFavorChoice={handleFavorChoice}
            onTouchMove={(x, y) => {
              touchMoveRef.current = { x, y };
            }}
            onTouchAction={(action) => {
              if (action === 'dodge') edgePressRef.current.dodge = true;
              if (action === 'ability') edgePressRef.current.ability = true;
              if (action === 'interact') edgePressRef.current.interact = true;
              if (action === 'throw') edgePressRef.current.throwBag = true;
            }}
          />

          <SafehouseModal
            state={hudState}
            localPlayerId={localPlayerId}
            errorMsg={errorMsg}
            onShopAction={handleShopAction}
            onFavorChoice={handleFavorChoice}
          />

          {showBuildOverlay && (
            <BuildOverlay
              state={hudState}
              localPlayerId={localPlayerId}
              onClose={() => setShowBuildOverlay(false)}
            />
          )}

          {paused && (
            <PauseModal
              isMultiplayer={isMultiplayer}
              onResume={() => setPaused(false)}
              onRestart={() => startSoloGame()}
              onOpenSettings={() => setActiveMetaModal('settings')}
              onOpenHowTo={() => setActiveMetaModal('howto')}
              onQuit={handleReturnHub}
            />
          )}

          <ResultsModal
            state={hudState}
            localPlayerId={localPlayerId}
            isMultiplayer={isMultiplayer}
            isHost={isHost}
            repEarned={repEarned}
            currentUserId={user?.userId}
            rankDelta={rankDelta}
            promotedTo={promotedTo}
            onAddFriend={async (uid, name) => {
              try {
                await socialApi.sendFriendRequest(uid);
                showToast(`Friend request sent to ${name}.`);
              } catch (err) {
                showToast((err as Error).message);
              }
            }}
            onReportPlayer={async (uid, name) => {
              try {
                await socialApi.reportPlayer({ reportedUserId: uid, reason: 'Post-match report' });
                showToast(`Reported ${name}.`);
              } catch (err) {
                showToast((err as Error).message);
              }
            }}
            onPlayAgain={() => {
              if (isMultiplayer) {
                networkClient.send({ type: 'restart_match' });
              } else {
                startSoloGame();
              }
            }}
            onReturnTitle={handleReturnHub}
          />

          {devEnabled &&
            !isMultiplayer &&
            gameStateRef.current &&
            hudState.phase !== 'victory' &&
            hudState.phase !== 'defeat' && (
              <div className="fixed bottom-2 left-2 z-50 flex gap-1.5 bg-black/80 p-1.5 rounded border border-slate-700 text-[10px]">
                {(
                  [
                    ['jump_wave_4', 'W4 Captain'],
                    ['jump_wave_12', 'W12 Boss'],
                    ['spawn_heist', 'Heist'],
                    ['trigger_lockdown', '100 Heat'],
                    ['complete_safehouse', 'Safehouse'],
                    ['trigger_getaway', 'Getaway'],
                  ] as const
                ).map(([cmd, label]) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => {
                      if (!gameStateRef.current) return;
                      applyDevCommand(gameStateRef.current, cmd);
                      setHudState(structuredClone(gameStateRef.current));
                    }}
                    className="px-2 py-1 bg-slate-800 hover:bg-amber-500 hover:text-black rounded cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
        </>
      )}

      {activeMetaModal && (
        <MetaModals
          modal={activeMetaModal}
          meta={meta}
          settings={settings}
          selectedChar={selectedChar}
          onSelectChar={setSelectedChar}
          onUnlockChar={handleUnlockChar}
          onUpdateSettings={(next) => {
            setSettings(next);
            saveSettings(next);
            soundEngine.updateSettings(next);
          }}
          onClose={() => setActiveMetaModal(null)}
        />
      )}

      {authModal && (
        <AuthModal
          guestMeta={meta}
          initialMode={authModal}
          onAuthenticated={handleAuthenticated}
          onClose={() => setAuthModal(null)}
        />
      )}

      {viewedProfile && (
        <PublicProfileModal
          profile={viewedProfile}
          currentUserId={user?.userId}
          onClose={() => setViewedProfile(null)}
          onAddFriend={async (uid) => {
            await socialApi.sendFriendRequest(uid);
            showToast('Friend request sent.');
          }}
          onBlockPlayer={async (uid) => {
            await socialApi.blockPlayer(uid);
            setViewedProfile(null);
            setFriendsRefreshSignal((n) => n + 1);
            showToast('Player blocked.');
          }}
          onReportPlayer={async (uid, name) => {
            await socialApi.reportPlayer({ reportedUserId: uid, reason: 'Profile report' });
            showToast(`Reported ${name}.`);
          }}
        />
      )}
    </div>
  );
}
