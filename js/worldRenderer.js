import {placePawns, pawnAt, drawPawn, drawTether} from './boardPlayers.js';
import {World3D} from './world3d/world.js';
import {castleTier} from './world3d/build.js';
import {elementOf, elementOfColor} from './spellArt.js';
import {paintRelicCast} from './relicMotion.js';
import {activeCompanion} from './companionArt.js';
import {summonMark} from './companionMotion.js';
// ============================================================================
// ZINDANPOLY: board and battle presentation.
// The board is the WebGL island in world3d/; this class owns input, timing, the 2D overlay and the
// battle arena. Without WebGL2 it falls back to the older 2D board below.
// ============================================================================
import { FxManager, FX, AMB } from './fx.js';
import { buildBackground, lightFor, drawWallpaperExtensions, W as BG_W, H as BG_H, GROUND_Y } from './bg.js';
import { ALL_BIOMES } from './world.js';
import { combatReach } from './chibi.js';
import { bossHall, impactTime, finisher, scatterLoot, CONTACT, attackPlan, samplePose, paintMotion, paintPower } from './combatMotion.js';
import { monsterSprite } from './monsterMotion.js';
import { drawCharHD, bodySpan } from './chars.js';

// The hour of the evening a match has reached, by its leader: day, sunset in the middle, night, and then the waking island
function hourOf(state) {
  if (state.awake || state.finalRound) return 3;
  const share = (Math.max(...state.players.map((p) => p.level)) - 1) / Math.max(1, state.winLevel - 2);
  return Math.min(2, share < 0.5 ? share * 2 : 1 + (share - 0.5) / 0.35);
}
// What a blow throws around in the battle ground, by element
const STRIKES = {
  steel: { color: '#ffb457', sparks: 16, up: 2.6, wide: 2.8 },
  fire: { color: '#ff6a1c', sparks: 30, up: 3.4, wide: 3, light: 1.5, size: 0.1, life: 0.6 },
  ice: { color: '#7fdcff', sparks: 22, up: 2, wide: 2.4, fall: 6, size: 0.09, light: 1.1 },
  storm: { color: '#9db4ff', sparks: 26, up: 2.6, wide: 4, light: 2.2, beam: 1.1, life: 0.34 },
  holy: { color: '#ffd25a', sparks: 24, up: 3.6, wide: 1.8, fall: 2.4, light: 1.5, beam: 1.5, life: 0.6 },
  shadow: { color: '#b468ff', sparks: 20, up: 1.8, wide: 1.8, fall: 1, light: 1.1, life: 0.55 },
  poison: { color: '#8fe83a', sparks: 20, up: 1.8, wide: 1.6, fall: 1.4, light: 0.9 },
  nature: { color: '#7df06a', sparks: 20, up: 2.2, wide: 2, fall: 3, light: 0.9 },
  arcane: { color: '#7aa8ff', sparks: 22, up: 2.2, wide: 2.8, fall: 2.4, light: 1.3 },
  sound: { color: '#ff8adb', sparks: 18, up: 2, wide: 2.6, fall: 2.4, light: 1 }
};
const SKY = { thunder: 0.34, meteor: 0.26, smite: 0.22 }; // how much a spell lights up the whole screen
// Portions the last dragon has been given so far
const portions = (c) => Object.values(c.feast?.fed || {}).reduce((sum, n) => sum + n, 0);

export function getBiomeIdForTile(tile) {
  if (!tile) return 'meadow';
  if (tile.type === 'corner') {
    if (tile.subtype === 'start') return 'meadow';
    if (tile.subtype === 'jail') return 'wasteland';
    if (tile.subtype === 'tavern') return 'cherry';
    if (tile.subtype === 'gotojail') return 'graveyard';
  }
  if (tile.sprite === 'monster_mummy') return 'desert';
  if (tile.sprite === 'comp_phoenix') return 'tundra';
  if (tile.type === 'chest') return 'desert';
  if (tile.type === 'curse') return 'graveyard';
  if (tile.type === 'trap') return 'wasteland';
  if (tile.type === 'event') return 'cherry';
  if (tile.type === 'item') return 'desert';
  if (tile.type === 'companion') return 'highland';

  switch (tile.group) {
    case 'brown': return 'swamp';
    case 'cyan': return 'highland';
    case 'purple': return 'graveyard';
    case 'orange': return 'autumn';
    case 'ice': return 'tundra';
    case 'red': return 'volcano';
    case 'gold': return 'wasteland';
    case 'green': return 'swamp';
    case 'black': return 'graveyard';
    default: return 'meadow';
  }
}

import { SETTLE, RETURN, journeyLayout, route, stepAt, flight, paintDie, paintTray } from './boardMotion.js';
import { fortress, paintSets, flame, paintTile, paintLandmark, rim, locationSign, routeArrow } from './boardArt.js';

// Which impact sound a battle action makes
const ELEMENT = { fireball: 'fire', meteor: 'fire', thunder: 'lightning', poison: 'poison', ice_lance: 'ice', shield: 'ice', smite: 'holy', heal: 'holy', drain: 'shadow', attack: null };
function soundOf(a, m) {
  if (ELEMENT[a.step]) return ELEMENT[a.step];
  const fx = String(a.fx || '');
  for (const k of ['fire', 'ice', 'lightning', 'poison', 'holy']) if (fx.includes(k)) return k;
  if (fx === 'drain') return 'shadow';
  if (fx === 'heavy' || fx === 'cleave' || m.style === 'crush') return 'crush';
  return 'slash';
}

const CAMERA_KEY = 'zindanpoly.camera';
export const CAMERAS = {
  follow: { icon: '🦸', name: 'Kahramanı takip' },
  map: { icon: '🗺️', name: 'Tüm harita' },
  iso: { icon: '🏝️', name: 'Ada manzarası' }
};

export class ZindanVisualEngine {
  constructor({ stageCanvas, boardCanvas, worldCanvas, onSelectTile, onSelectHero, onArrive, onDiceSettled, onRollDiceClick, canRollDice }) {
    this.stageCanvas = stageCanvas;
    this.sctx = stageCanvas.getContext('2d');
    this.boardCanvas = boardCanvas;
    this.bctx = boardCanvas.getContext('2d');
    this.world = worldCanvas ? World3D.create(worldCanvas) : null;
    if (worldCanvas) worldCanvas.style.display = this.world ? 'block' : 'none';
    this.boardCanvas.classList.toggle('over-world', Boolean(this.world));
    document.body.classList.toggle('world-3d', Boolean(this.world));
    this.diceHint = false; // while the roll button is hovered or held
    this.onSelectTile = onSelectTile;
    this.onSelectHero = onSelectHero;
    this.onArrive = onArrive;
    this.onDiceSettled = onDiceSettled;
    this.onRollDiceClick = onRollDiceClick;
    this.canRollDice = canRollDice || (() => false);

    this.fxm = new FxManager();
    this.hall = new Image();
    this.hall.src = 'assets/banners/moonhall.webp';
    this.abyss = new Image();
    this.abyss.src = 'assets/banners/abyss.webp';
    this.arenaBackdrop = document.createElement('canvas');
    this.arenaBackdrop.width = 0;
    this.time = 0;
    this.scrollX = 0;
    this.stageShake = 0;

    // Sprite image cache for high-detail props & items

    // Biome cache & smooth transition cross-fade for IdleHero side stage
    this.bgCache = new Map();
    this.currentBiomeId = 'meadow';
    this.prevBiomeId = 'meadow';
    this.biomeTransitionAlpha = 1.0;
    this.lastAmbientKey = '';
    this.lastMysteryId = null;
    this.activeBanner = null; // { title, subtitle, color, age, maxAge }

    // Ensure offscreen stage buffer has crisp fixed dimensions for larger center blending
    this.stageCanvas.width = 960;
    this.stageCanvas.height = 380;

    // Stage combat entities
    this.stageMode = 'explore';
    this.projectiles = [];
    this.loots = [];
    this.floatingTexts = [];
    this.skirmishTimer = 0;
    // Turn-based battle choreography (driven by real server rounds)
    this.battle = { heroLunge: 0, monLunge: 0, heroFlash: 0, monFlash: 0, heroCast: 0, monHpShown: null, monHpGhost: null, heroHpShown: null, heroHpGhost: null, screenFlash: 0, punch: 0, queue: [], lastSeq: 0, hitTargetId: null, monStun: 0, shieldGlow: 0 };
    this.combatFocus = 0; // 0..1 eased cinematic zoom while a battle is on
    this.cineSnap = null; // last combat snapshot so the scene can fade out after the fight
    this.lastCombatId = null;
    this.lastInterventionCount = 0;

    // 2.5D Isometric World Board State
    this.state = null;
    this.config = null;
    this.selectedTileIndex = -1;
    this.hoveredTileIndex = -1;
    this.hoveredPlayerId = null;
    this.hoveringCenterDice = false;
    this.cameraMode = 'iso'; // 'iso' | 'map' | 'follow'
    try {
      const kept = localStorage.getItem(CAMERA_KEY);
      if (CAMERAS[kept]) { this.cameraMode = kept; this.cameraPicked = true; }
    } catch { /* private browser */ }
    this.camX = 0;
    this.camY = 0;
    this.camZoom = 1.0;
    this.userPanX = 0;
    this.userPanY = 0;
    this.userZoom = 1.0;
    this.isDraggingMap = false;
    this.dragMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragLastX = 0;
    this.dragLastY = 0;

    this.playerAnim = {};
    this.tileBounce = [];
    this.tileGlow = [];
    this.dustParticles = [];
    this.boardHitCenters = []; // { index, sx, sy, r }
    this.playerHitBoxes = []; // { playerId, sx, sy, r }
    this.centerDiceHitBox = { sx: 450, sy: 260, r: 58 };
    this.boardPopups = [];

    this.dice3D = {
      rolling: false,
      t: 0,
      d1: 1,
      d2: 1,
      disp1: 1,
      disp2: 1,
      rot1: 0,
      hasResult: false,
      shockwave: 0,
      fly: -1,
      awaiting: false, // our own throw is tumbling until the server sends the faces
      decayT: 0,
      holdUntil: Infinity, // fly-time when the dice start flying back to the tray
      from: null // where a dragged throw left the finger
    };
    this.diceGrab = null; // { x, y } while the player holds the dice

    this.setupBoardInteraction();
    this.startLoop();
  }

  // Ensures both canvases render at crisp native High-DPI resolution!
  syncCanvasResolution(canvas) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2800000 / (rect.width * rect.height)));
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (Math.abs(canvas.width - targetW) > 2 || Math.abs(canvas.height - targetH) > 2) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  // The camera one tap away. A phone switches between the hero and the whole map.
  get nextCamera() {
    const order = this.isPortrait ? ['follow', 'map'] : ['iso', 'map', 'follow'];
    return order[(order.indexOf(this.cameraMode) + 1) % order.length];
  }
  setCamera(mode) {
    this.cameraPicked = true;
    this.cameraMode = mode;
    this.resetView();
    if (mode === 'follow' && !this.isPortrait) this.userZoom = 1.42;
    try { localStorage.setItem(CAMERA_KEY, mode); } catch { /* private browser */ }
    this.activeBanner = { title: `${CAMERAS[mode].icon} ${CAMERAS[mode].name}`, subtitle: '', color: '#a9c6ff', age: 0, maxAge: 1.3 };
    this.onCamera?.();
  }
  resetView() {
    this.userZoom = 1;
    this.userPanX = this.userPanY = 0;
  }
  // `raw` is what the fingers or the wheel at `pt` ask for. Pinching out past the hero opens the map.
  zoomTo(raw, pt) {
    const map = this.cameraMode === 'map', was = this.userZoom;
    if (this.cameraMode === 'follow' && this.isPortrait && raw < 0.6) { this.setCamera('map'); return false; }
    this.userZoom = Math.max(map ? 1 : 0.62, Math.min(map ? 3.2 : 2.65, raw));
    if (map) {
      // what lies under the fingers stays under them
      const grow = this.userZoom / was, { top = 0, bottom = 1 } = this.arenaSpace || {};
      const x = pt.x - this.boardCanvas.width / 2, y = pt.y - this.boardCanvas.height * (top + bottom) / 2;
      this.userPanX = x - (x - this.userPanX) * grow;
      this.userPanY = y - (y - this.userPanY) * grow;
      this.panBy(0, 0);
    }
    return true;
  }
  panBy(dx, dy) {
    let across = 950, down = 650;
    if (this.cameraMode === 'map') {
      // the island never leaves the screen, and at its full size there is nowhere to pan to
      across = this.boardCanvas.width * 0.5 * (this.userZoom - 1);
      down = this.boardCanvas.height * 0.3 * (this.userZoom - 1);
    }
    const x = this.userPanX + dx;
    this.userPanX = this.journey ? x : Math.max(-across, Math.min(across, x));
    this.userPanY = Math.max(-down, Math.min(down, this.userPanY + dy));
  }

  getBgForBiome(biomeId) {
    const phaseMap = {
      meadow: { phase: 'day', cond: 'clear', sunT: 0.45 },
      cherry: { phase: 'dawn', cond: 'clear', sunT: 0.25 },
      highland: { phase: 'day', cond: 'cloudy', sunT: 0.5 },
      autumn: { phase: 'dusk', cond: 'clear', sunT: 0.8 },
      swamp: { phase: 'dusk', cond: 'rain', sunT: 0.7 },
      desert: { phase: 'day', cond: 'clear', sunT: 0.55 },
      tundra: { phase: 'day', cond: 'snow', sunT: 0.4 },
      wasteland: { phase: 'night', cond: 'storm', sunT: 0.5 },
      graveyard: { phase: 'night', cond: 'fog', sunT: 0.6 },
      volcano: { phase: 'night', cond: 'clear', sunT: 0.35 }
    };
    const cfg = phaseMap[biomeId] || phaseMap.meadow;
    const key = `${biomeId}_${cfg.phase}_${cfg.cond}`;
    if (!this.bgCache.has(key)) {
      const worldObj = {
        cond: cfg.cond,
        phase: cfg.phase,
        sunT: cfg.sunT,
        isDaySky: cfg.phase !== 'night',
        biome: ALL_BIOMES[biomeId] || ALL_BIOMES.meadow
      };
      this.bgCache.set(key, {
        bg: buildBackground(worldObj),
        light: lightFor(worldObj)
      });
    }
    return this.bgCache.get(key);
  }

  updateAmbientWeatherForTile(tile, biomeId) {
    const key = `${tile?.index ?? 0}_${biomeId}`;
    if (this.lastAmbientKey === key) return;
    this.lastAmbientKey = key;

    // Do NOT load 320x180 bounded AMB weather modules into fxm (they draw a 320x180 dark box on larger stages).
    // Full-width weather (rain, snow, fog, leaves, blossoms, embers, sunbeams) is rendered natively across 0..vw!
    try {
      this.fxm.setAmbient([]);
    } catch (e) {
      // ignore ambient init errors
    }
  }

  syncState(newState, config, selectedTileIndex) {
    const prevState = this.state;
    if (prevState?.roomId !== newState?.roomId) {
      this.followingId = null;
      this.boardMoment = null;
      this.playerAnim = {};
      this.tileBounce = [];
      this.tileGlow = [];
      this.boardCanvas.classList.remove('rolling');
      Object.assign(this.dice3D,{rolling:false,fly:-1,awaiting:false,hasResult:false});
      this.battle.lastSeq = newState?.lastCombatRound?.seq || 0;
      this.battle.queue = [];
      this.lastSetSeq = newState?.lastSet?.seq || 0;
      this.lastCastleSeq = newState?.lastCastle?.seq || 0;
      this.festival = null;
      this.cineSnap = this.finishingCombat = null;
      this.combatFocus = 0;
      this.lastCombatId = null;
    }
    this.state = newState;
    this.config = config;
    this.selectedTileIndex = selectedTileIndex;

    if (!newState || !config || !config.boardTiles) return;
    if (this.world) this.syncWorld(prevState, newState, config);

    if(prevState?.roomId===newState.roomId && prevState?.boardState) {
      for(const tile of config.boardTiles) {
        const i=tile.index, before=prevState.boardState[i], now=newState.boardState?.[i];
        if(now?.ownerId && before && (now.ownerId!==before.ownerId || now.level>before.level)) {
          this.boardMoment={i,start:null};
        }
      }
    }
    if (newState.lastDice) {
      this.dice3D.d1 = newState.lastDice[0];
      this.dice3D.d2 = newState.lastDice[1] || 1;
      if (!this.dice3D.rolling || !this.dice3D.awaiting) this.dice3D.single = !newState.lastDice[1];
      if (prevState && prevState.phase === 'PRE_ROLL' && newState.phase !== 'PRE_ROLL') {
        if (this.dice3D.rolling && this.dice3D.awaiting) this.dice3D.awaiting = false; // our throw: faces arrived
        else if (this.dice3D.fly < 0) this.triggerDiceRollAnim(); // someone else's throw
      } else if (!this.dice3D.rolling) {
        this.dice3D.disp1 = newState.lastDice[0];
        this.dice3D.disp2 = newState.lastDice[1] || 1;
      }
    }

    newState.players.forEach((p) => {
      if (!this.playerAnim[p.id]) {
        this.playerAnim[p.id] = {
          currPos: p.position,
          targetPos: p.position,
          walking: false,
          lift: 0
        };
      } else {
        const anim = this.playerAnim[p.id];
        if (anim.targetPos !== p.position) {
          const jailIdx = this.config.boardTiles.findIndex((t) => t.subtype === 'jail');
          const travel=route(anim.currPos,p.position,this.getTotalTiles());
          // Portals and jail transfers are immediate, not a long run around the perimeter.
          if ((p.position === jailIdx && p.inJail) || travel.length > 12.01 ||
              (prevState?.phase === 'TILE_CHOICE' && newState.phase === 'POST_ACTION')) {
            anim.currPos = anim.targetPos = p.position;
            anim.walking = false;
            this.tileBounce[p.position] = 4;
            this.tileGlow[p.position] = 1.25;
          } else {
            anim.path = travel;
            anim.targetPos = p.position;
            anim.walking = true;
            anim.lift = 0;
            anim.passed = 0;
          }
        }
      }

      if (prevState) {
        const oldP = prevState.players.find((op) => op.id === p.id);
        if (oldP) {
          if (p.skillUsedThisTurn && !oldP.skillUsedThisTurn) {
            this.powerBurst = { actor: p.id, sprite: p.sprite, start: this.time, combat: newState.activeCombat?.id };
          }
          const gDiff = p.gold - oldP.gold;
          const show = (text, color) => this.world3d ? this.later(this.arrivalDelay(oldP, p), () => this.addBoardPopup(p.position, text, color)) : this.addBoardPopup(p.position, text, color);
          if (gDiff > 0) show(`+${gDiff}G`, '#4ade80');
          else if (gDiff < 0) show(`${gDiff}G`, '#f87171');

          if (p.level > oldP.level && !prevState.activeCombat) {
            show(`SEVİYE ${p.level}!`, '#facc15');
            this.spawnStageText(165, 68, `⭐ SEVİYE ${p.level}!`, '#fde047', true);
            this.safeSpawnFx(FX.confetti, { x: 165, y: 100 });
          }
        }
      }
    });

    if (newState.lastSet && newState.lastSet.seq !== this.lastSetSeq) {
      this.lastSetSeq = newState.lastSet.seq;
      this.celebrateSet(newState.lastSet, Boolean(prevState?.activeCombat));
    }
    if (newState.lastCastle && newState.lastCastle.seq !== this.lastCastleSeq) {
      this.lastCastleSeq = newState.lastCastle.seq;
      this.celebrateCastle(newState.lastCastle, newState);
    }

    // Trigger animated banner & FX when an Unknown Mystery Event appears or resolves!
    if (newState.lastMysteryEvent && newState.lastMysteryEvent.id !== this.lastMysteryId) {
      this.lastMysteryId = newState.lastMysteryEvent.id;
      const me = newState.lastMysteryEvent;
      if (me.stage==='resolved') this.activeBanner = {
        title: me.title,
        subtitle: me.outcomeText || me.desc || '',
        color: me.color || '#c084fc',
        age: 0,
        maxAge: 3.6
      };
      this.tileBounce[me.tileIndex ?? 0] = 9;
      this.tileGlow[me.tileIndex ?? 0] = 1.4;
      this.safeSpawnFx(FX.holyPillar, { x: 180, y: GROUND_Y });
      this.safeSpawnFx(FX.confetti, { x: 180, y: 95 });
    }

    // Trigger animated banner when any player passes Start and ALL Dungeon Monsters get stronger!
    if (newState.lastWorldScaleEvent && newState.lastWorldScaleEvent.id !== this.lastWorldScaleId) {
      this.lastWorldScaleId = newState.lastWorldScaleEvent.id;
      const ws = newState.lastWorldScaleEvent;
      if (!this.activeBanner) {
        this.activeBanner = {
          title: `Canavarlar güçlendi · +${ws.monsterScaleBonus} güç`,
          subtitle: '',
          color: '#ef4444',
          age: 0,
          maxAge: 3.4
        };
      }
      this.safeSpawnFx(FX.lightningStrike, { x: 248, y: GROUND_Y });
    }

    const roundEv = newState.lastCombatRound;
    // remember the last roster so the final (combat-ending) round still knows where everyone stood
    if (newState.activeCombat && newState.activeCombat.units) this.lastTeamCombat = newState.activeCombat;
    if (roundEv && roundEv.seq && roundEv.seq !== this.battle.lastSeq) {
      const firstSync = this.battle.lastSeq === 0 && !prevState;
      this.battle.lastSeq = roundEv.seq;
      if (!firstSync) {
        if (roundEv.kind === 'team') this.playTeamRound(roundEv, newState);
        else this.playBattleRound(roundEv, newState);
      }
    }

    if (newState.activeCombat && (newState.phase === 'COMBAT_NEGOTIATION' || newState.phase === 'COMBAT_ESCAPE')) {
      this.stageMode = 'combat';
      const c = newState.activeCombat;
      if (this.lastCombatId !== c.id) {
        this.lastCombatId = c.id;
        this.lastInterventionCount = prevState ? 0 : (c.interventions?.length || 0);
        this.relicBursts = [];
        this.loots = [];
        this.skirmishTimer = 0.25;
        this.finishingCombat = null;
        const hp = newState.players.find((p) => p.id === c.fighterId)?.hp;
        Object.assign(this.battle, {
          monHpShown: c.monsterHp, monHpGhost: c.monsterHp, monTarget: c.monsterHp,
          heroHpShown: hp, heroHpGhost: hp, heroTarget: hp, monKO: false, finale:null, burst:null, entered:this.time,
          phase: c.dragonPhase || 1, phaseAt: 0, fly: 0, fed: portions(c), feedings: [],
          queue: [], motion: null, hits: {}, pendingDeaths: new Set(), heroFlash: 0, monFlash: 0, heroLunge: 0, monLunge: 0
        });
        this.framing = null;
        this.activeBanner = null;
        this.floatingTexts = [];
        this.stageShake = 0.12;
        this.fxm.clearAll(); // nothing from the board follows into the arena
        this.fxOn(FX.thunderclap, this.roster(c), 'monster', { grow: .6 });
      }
      if (c.interventions && c.interventions.length > this.lastInterventionCount) {
        for (let i = this.lastInterventionCount; i < c.interventions.length; i++) {
          const iv = c.interventions[i];
          if (iv.cardId) {
            const enemy = iv.type === 'sabotage';
            const x = this.teamUnitX(c,enemy ? 'monster' : c.fighterId);
            const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this.relicBursts.push({ id:iv.cardId, enemy, reduced, start:this.time, x });
            continue;
          }
          if (iv.feed) { this.feedDragonScene(c, i - this.lastInterventionCount); continue; }
          if (iv.offerOf || this.powerBurst?.start === this.time) continue; // a proposal has no combat effect until accepted
          // on whoever joined, or on the side a power strengthens
          const all = this.roster(c), joined = newState.players.find((p) => p.name === iv.playerName)?.id, foe = iv.type === 'sabotage';
          const uid = all.units.some((u) => u.uid === joined && (u.side === 'monster') === foe) ? joined : foe ? 'monster' : c.fighterId;
          if (foe) {
            this.fxOn(FX.lightningStrike, all, uid, { skip: .75, grow: .5 });
            this.stageShake = 0.3;
          } else this.fxOn(FX.holyPillar, all, uid, { skip: .5, grow: .7 });
          this.spawnStageText(this.teamUnitX(all, uid), GROUND_Y - this.bodyAt(all, uid).top - 8, foe ? '👹 KÖSTEK!' : '🛡️ DESTEK!', foe ? '#ef4444' : '#4ade80', true);
        }
        this.lastInterventionCount = c.interventions.length;
      }
    } else {
      if (this.stageMode === 'combat' && prevState?.activeCombat) {
        if (roundEv?.combatId === prevState.activeCombat.id && roundEv.monsterHp <= 0) {
          // The server has already awarded the loot. Keep the real combatants through the killing blow.
          this.finishingCombat = prevState.activeCombat;
          const end = Math.max(0, ...this.battle.queue.map((q) => q.t));
          this.battleAt(end + 0.17, () => {
            this.battle.monKO = true;
            window.retroAudio?.fall?.();
            this.triggerStageVictoryBurst();
          });
          this.battleAt(end + (prevState.activeCombat.boss ? 1.27 : .99), () => { this.finishingCombat = null; });
        }
      }
      this.stageMode = 'explore';
      this.lastCombatId = null;
      // projectiles in flight finish on their own so the final blow still lands
    }
  }

  // Queue a timed step of the battle choreography
  battleAt(delay, fn) {
    this.battle.queue.push({ t: delay, fn });
  }

  // A completed colour set: the camera circles the region while its castle rises.
  celebrateSet(set, afterFight) {
    const owner = this.state.players.find((p) => p.id === set.playerId), w = this.world;
    const tiles = this.config.boardTiles.filter((t) => t.type === 'dungeon' && t.group === set.group).map((t) => t.index);
    if (!owner || !tiles.length) return;
    this.boardMoment = null;
    if (!w) { this.activeBanner = { title: `👑 ${owner.name} seti tamamladı`, subtitle: '', color: owner.color, age: 0, maxAge: 2.6 }; return; }
    this.later(afterFight ? 0.5 : 0.1, () => {
      this.festival = { i: w.keeps[set.group], start: this.time };
      this.activeBanner = { title: `👑 ${owner.name.replace(/ \(Bot\)$/, '')} seti tamamladı`, subtitle: 'Haraç %50 arttı · Canavarlar +4 güç', color: owner.color, age: 0, maxAge: 2.6 };
      window.retroAudio?.setDone?.();
    });
    tiles.forEach((i, j) => this.later((afterFight ? 0.8 : 0.4) + j * 0.22, () => { w.beam(i, owner.color, 1.5, 1.2); w.coins(i, 9); }));
    this.later(afterFight ? 2.2 : 1.8, () => { w.shake = 1; w.burst(w.keeps[set.group], '#ffd54a', 30, 1.2); w.coins(w.keeps[set.group], 22); });
  }

  // Somebody rolling or walking keeps the camera, and the whole map stays the whole map: both scenes can be seen from there.
  mayCelebrate() {
    return !this.dice3D.rolling && !this.travelling && this.cameraMode !== 'map';
  }

  // A deed has become a castle: the same look around it, a little shorter.
  celebrateCastle({ playerId, tileIndex: i, great }, state) {
    const owner = state.players.find((p) => p.id === playerId), w = this.world;
    if (!owner) return;
    this.boardMoment = null;
    const banner = { title: `🏰 ${owner.name.replace(/ \(Bot\)$/, '')} ${great ? 'büyük kale' : 'kale'} kurdu`, subtitle: `Haraç artık ${state.boardState[i].metrics.toll}G`, color: owner.color, age: 0, maxAge: 2.4 };
    if (!w) { this.activeBanner = banner; return; }
    if (this.mayCelebrate()) this.festival = { i, start: this.time };
    this.activeBanner = banner;
    window.retroAudio?.setDone?.();
    this.later(1.5, () => { w.shake = 0.8; w.burst(i, '#ffd54a', 30, 1.2); w.coins(i, great ? 22 : 12); });
  }

  // Two fighters alone stand closer together on a tall screen, so the camera can come nearer.
  isDuel(c) {
    if (!this.isPortrait || c.boss) return false;
    if (this.duel?.c !== c) {
      const more = c.helpers?.length || c.saboteurIds?.length || c.summons?.length || (c.units || []).some((u) => u.kind === 'pet') ||
        (!c.units && activeCompanion(this.state, this.config.boardTiles, c.fighterId));
      this.duel = { c, yes: !more };
    }
    return this.duel.yes;
  }

  // The strip of the stage a tall screen shows: everyone in the fight and nothing more. Eased as people join.
  frameTeam(c, snap) {
    const wide = snap.boss ? 54 : /hydra|golem|treant|wolf|troll|spider/.test(snap.sprite) ? 43 : 35;
    const ids = c ? [c.fighterId, ...(c.helpers || []).map((h) => h.helperId), ...(c.saboteurIds || [])] : [];
    let left = 134, right = 250 + wide;
    if (c) {
      const all = this.roster(c), xs = ids.map((id) => this.teamUnitX(all, id));
      left = Math.min(...xs);
      right = Math.max(this.teamUnitX(all, 'monster') + wide, ...xs.map((x) => x + 24));
    }
    left -= 32;
    const mid = (left + right) / 2, span = Math.max(146, right - left);
    const f = this.framing || (this.framing = { mid, span });
    f.mid += (mid - f.mid) * 0.12;
    f.span += (span - f.span) * 0.12;
    return f;
  }

  // Stage x of a combatant (stable slots: fighter, helpers to its left, monster, saboteurs to its right)
  teamUnitX(combat, uid) {
    if (uid === 'monster') return this.isDuel(combat) ? 240 : 250;
    if (uid === combat.fighterId) return this.isDuel(combat) ? 147 : 134;
    if (String(uid).startsWith('pet_')) {
      // companions and summoned creatures stand in front of the fighter
      const pi = (combat.units || []).filter((u) => u.kind === 'pet').findIndex((u) => u.uid === uid);
      return 168 + Math.max(0, pi) * 22;
    }
    const units = combat.units || [];
    const hi = units.filter((u) => u.side === 'hero' && u.kind !== 'pet' && u.uid !== combat.fighterId).findIndex((u) => u.uid === uid);
    if (hi >= 0) return 100 - hi * 24;
    const si = units.filter((u) => u.side === 'monster' && u.kind === 'player').findIndex((u) => u.uid === uid);
    if (si >= 0) return 296 + si * 24;
    return 190;
  }

  combatScale(c, uid) {
    if (uid === c.fighterId) return 1.58;
    if (uid === 'monster' && c.mode==='final_boss') return 1.65 * (1 + 0.022 * (this.battle.fed || 0));
    if (uid === 'monster') return /dragon|hydra|treant|golem/.test(monsterSprite(c)) ? 1.52 : 1.78;
    if(String(uid).startsWith('pet_')){
      const pets=c.units?.filter(u=>u.kind==='pet') || [];
      return pets.length>1 ? 1 : 1.12;
    }
    return 1.12;
  }

  // Everyone on the stage. Before the battle starts the server only names them.
  roster(combat) {
    if (combat.units) return combat;
    const leadPet = activeCompanion(this.state, this.config.boardTiles, combat.fighterId);
    return { ...combat, units: [
      { uid: combat.fighterId, side: 'hero' },
      ...(combat.helpers || []).map((h) => ({ uid: h.helperId, side: 'hero' })),
      ...(leadPet ? [{ uid: 'pet_' + combat.fighterId, sprite: leadPet.tile.sprite, side: 'hero', kind: 'pet', preview: true }] : []),
      ...(combat.summons || []).map((sm, i) => ({ uid: 'pet_sum_' + sm.ownerId + '_' + (i + 1), sprite: sm.sprite, side: 'hero', kind: 'pet', summon: true, preview: true })),
      { uid: 'monster', side: 'monster' },
      ...(combat.saboteurIds || []).map((uid) => ({ uid, kind: 'player', side: 'monster' }))
    ] };
  }

  // The body of a combatant above the floor, in stage units: its top and its middle, where blows land.
  bodyAt(c, uid) {
    const unit = c.units?.find((u) => u.uid === uid), monster = uid === 'monster';
    const span = bodySpan(monster ? monsterSprite(c) : unit?.sprite || this.state.players.find((p) => p.id === uid)?.sprite);
    const k = this.combatScale(c, uid), fly = monster && this.battle.phase > 1 ? this.battle.fly : 0;
    return { top: span.top * k + fly, mid: span.mid * k + fly, fly };
  }
  // Light and sparks of a blow in the 3D battle ground behind the fighters. height: stage units over the floor
  strikeLight(c, uid, element, power = 1) {
    if (!this.world3d || this.combatFocus < 0.5) return;
    const how = STRIKES[element] || STRIKES.steel, unit = 0.0273, mid = this.arenaRect?.mid ?? 190;
    this.world.strike((this.teamUnitX(c, uid) - mid) * unit, this.bodyAt(c, uid).mid * unit * 0.62, how.color, { ...how, light: (how.light || 1) * power, sparks: Math.round(how.sparks * power) });
  }

  // An effect on a combatant stands on the same floor and is as big as the body it surrounds.
  fxOn(mod, c, uid, opts = {}) {
    const { top, fly } = this.bodyAt(c, uid), foe = uid === 'monster' || c.units?.find((u) => u.uid === uid)?.side === 'monster';
    this.safeSpawnFx(mod, { x: this.teamUnitX(c, uid), y: GROUND_Y - fly, scale: Math.max(1, (top - fly) / 34) * (opts.grow || 1), flip: foe, ...opts });
  }

  // Server actions are authoritative. Spend any spare time between deadlines on the follow-through.
  playTeamRound(ev, state) {
    const B = this.battle;
    const c = state.activeCombat?.units ? state.activeCombat : this.lastTeamCombat;
    if (!c || c.id !== ev.combatId) return;
    const base = (ev.actionMs || 430) / 1000;
    const budget = ev.playMs ? ev.playMs / 1000 : state.activeCombat?.stage === 'BATTLE' ? (c.nextActionAt - ev.at - 70) / 1000 : 0;
    const step = Math.max(base, Math.min(.73, (budget || 0) / Math.max(1, ev.actions.length)));
    // Skip stale beats after resuming a suspended tab.
    B.queue = [];
    B.motion = null;
    B.pendingDeaths = new Set(ev.actions.flatMap(a => a.hits.filter(h => h.killed).map(h => h.uid)));
    const beats = ev.actions.flatMap(a => {
      // Double strikes may roll two different victims. Keep the original server deadline.
      if ((a.fx === 'double' || a.target === 'double') && a.hits.length === 2) {
        return a.hits.map((hit, j) => ({ ...a, hits: [hit], split: true, first: !j }));
      }
      return [a];
    });
    let offset = 0, midpoint;
    beats.forEach(a => {
      const duration = a.split ? step / 2 : step;
      const start = offset;
      offset += duration;
      const ax = this.teamUnitX(c, a.actor);
      const sprite = a.actor === 'monster' ? monsterSprite(c) : c.units.find(u => u.uid === a.actor)?.sprite;
      const targets = a.hits.length ? a.hits.map(h => this.teamUnitX(c, h.uid)) : [ax];
      const victim = a.hits[0]?.uid ?? a.actor;
      const height = this.bodyAt(c, victim).mid;
      const passive = ['poison_tick', 'stunned', 'flee'].includes(a.step);
      const m = attackPlan(sprite, a, ax, targets, this.combatScale(c, a.actor), combatReach(sprite), height);
      if(a.split && m.signature && !m.companion){
        if(a.first) midpoint=m.midpoint;
        else m.midpoint=midpoint;
      }
      m.heights=a.hits.map(h=>this.bodyAt(c,h.uid).mid);
      m.hover=this.bodyAt(c,a.actor).fly;
      const killing = a.hits.some(h=>h.uid==='monster' && h.killed);
      if(killing) m.critical=true;
      this.battleAt(start, late => {
        B.motion = passive ? null : { ...m, start: this.time - late, duration };
        const label = (a.combo?.team ? 'Takım · ' : '') + (a.combo?.name || '') || (a.step !== 'attack' && a.actor !== 'monster' && a.step !== 'poison_tick' ? a.name : '');
        if (label && (!a.split || a.first)) this.spawnStageText(ax, GROUND_Y - 62, label, a.combo?.team ? '#ffe27a' : m.color, true);
        if (a.combo?.team) { B.skillFlash = { a: 0.45, col: m.color }; this.fxOn(FX.holyPillar, c, a.actor, { skip: .5, grow: .8 }); }
        if (!passive && SKY[m.style]) B.skillFlash = { a: SKY[m.style], col: m.color }; // the sky answers
        if (!passive && !m.self) window.retroAudio?.playSwing?.(!m.close);
        else if (a.step === 'defend' || a.step === 'shield') window.retroAudio?.block?.();
      });
      this.battleAt(start + CONTACT * duration, () => {
        if(killing) B.finale={start:this.time,sprite:passive ? c.units.find(u=>u.uid===c.fighterId)?.sprite : sprite};
        if (B.motion) B.motion.contactFrame = this.time;
        if (!a.first && Number.isFinite(a.heroHp)) B.heroTarget = a.heroHp;
        if (!a.first && Number.isFinite(a.monsterHp)) B.monTarget = a.monsterHp;
        let damage = false;
        if (a.perfect) {
          this.spawnStageText(ax, GROUND_Y - 80, 'TAM İSABET', '#ffe27a', true);
          window.retroAudio?.perfect?.();
          B.punch = Math.max(B.punch, .7);
        }
        for (const h of a.hits) {
          const x = this.teamUnitX(c, h.uid);
          if (h.killed) B.pendingDeaths.delete(h.uid);
          if (h.countered) {
            // the guard turns the blow back on the monster
            this.fxOn(FX.shieldBlock, c, h.uid, { grow: .8 });
            this.spawnStageText(x + 6, GROUND_Y - 66, 'KARŞILADI!', '#ffe27a', true);
            this.spawnStageText(ax, GROUND_Y - 76, 'Sersem', '#fde047');
            B.hits.monster = { at: this.time, force: 1.9 };
            B.screenFlash = .16;
            B.punch = 1;
            this.stageShake = .28;
            this.buzz([20, 30, 60]);
            window.retroAudio?.block?.();
            window.retroAudio?.hit?.('crush', true, 1.2);
            continue;
          }
          if (h.heal || h.blocked || h.shield) {
            if (h.heal) window.retroAudio?.heal?.();
            this.strikeLight(c, h.uid, h.heal ? (m.style === 'regrowth' ? 'nature' : 'holy') : 'ice', .55);
            if (h.blocked) window.retroAudio?.block?.();
            if (h.heal) this.spawnStageText(x, GROUND_Y - 46, '+' + h.heal, '#4ade80');
            if (h.revived) {
              this.fxOn(FX.holyPillar, c, h.uid, { skip: .3, grow: 1 });
              this.spawnStageText(x, GROUND_Y - 72, 'DİRİLDİ!', '#ffcf6a', true);
              B.screenFlash = .16;
              this.buzz([30, 40, 80]);
              window.retroAudio?.levelUp?.();
            }
            if (h.blocked) {
              this.fxOn(FX.shieldBlock, c, h.uid, { grow: .8 });
              this.spawnStageText(x, GROUND_Y - 50, 'ENGEL', '#7dd3fc', true);
            }
            continue;
          }
          if (!h.dmg) continue;
          damage = true;
          this.strikeLight(c, h.uid, passive ? 'poison' : m.signature ? elementOfColor(m.color) : elementOf(m.style), passive ? .4 : m.critical ? 1.5 : 1);
          if (h.drained) this.spawnStageText(ax, GROUND_Y - 44, '+' + h.drained, '#63e8b4');
          if (h.poisoned || passive) this.fxOn(FX.poisonCloud, c, h.uid, { skip: .35, grow: .6, maxAge: .6 });
          const tint = passive ? '#86efac' : h.crit ? '#ffe36b' : a.side === 'hero' ? '#fff' : '#ff8e84';
          this.spawnStageText(x + (a.first ? -10 : a.split ? 10 : 0), GROUND_Y - this.bodyAt(c, h.uid).mid - 27, '-' + h.dmg + (h.crit ? '!' : ''), tint, true);
          if (h.stunned) this.spawnStageText(x, GROUND_Y - 66, 'Sersem', '#fde047');
          B.hits[h.uid] = { at: this.time, force: passive ? .25 : h.crit ? 1.45 : 1, killed: h.killed };
          if (h.killed && h.uid !== 'monster') this.fxOn(FX.poof, c, h.uid);
        }
        if (a.selfHeal) this.spawnStageText(ax, GROUND_Y - 42, '+' + a.selfHeal, '#63e8b4');
        if (damage && !passive) {
          B.punch = Math.max(B.punch, m.critical ? .9 : .42);
          this.stageShake = Math.max(this.stageShake, m.critical ? .15 : .075);
          this.buzz(m.critical ? [24, 40, 30] : 14);
          window.retroAudio?.hit?.(soundOf(a, m), m.critical, m.scale > 1.45 ? 1.1 : 0.95);
        } else if (damage) window.retroAudio?.hit?.('poison', false, 0.5);
      });
    });
    if (ev.phase) this.battleAt(offset + 0.12, () => {
      B.phase = ev.phase;
      B.phaseAt = this.time;
      this.stageShake = .4;
      B.screenFlash = .2;
      this.buzz([60, 40, 90]);
      window.retroAudio?.dragon?.();
    });
  }

  // Plays one real combat round: hero action -> impact -> monster counter-attack
  playBattleRound(ev, state) {
    const B = this.battle;
    const heroX = 134;
    const monX = 250;
    const gy = GROUND_Y;
    const actor = state.players.find((p) => p.id === ev.actorId);
    const cls = actor ? actor.heroClass : 'warrior';
    const isAssist = ev.action === 'assist';
    const srcX = isAssist ? 100 : heroX;

    if (ev.action === 'flee') {
      this.spawnStageText(heroX, gy - 52, '🏃 GERİ ÇEKİL!', '#fbbf24', true);
      this.safeSpawnFx(FX.poof, { x: heroX, y: gy - 6 });
      return;
    }

    // --- 1. Hero side ---
    const SKILL_TINT = { fire: '#f97316', lightning: '#7dd3fc', poison: '#4ade80', shield: '#38bdf8', heal: '#fde68a', rage: '#ef4444' };
    if (ev.skillId) {
      B.heroCast = 0.55;
      this.spawnStageText(srcX, gy - 58, `${ev.icon || '✨'} ${ev.skillName}`, '#e9d5ff', true);
      this.safeSpawnFx(FX.spellCharge, { x: srcX + 10, y: gy - 24, maxAge: 0.5 });
      const tint = SKILL_TINT[ev.skillId] || SKILL_TINT[ev.fx];
      if (tint) B.skillFlash = { col: tint, a: 0.32 };
    }
    if (ev.action === 'defend') {
      B.shieldGlow = 1.1;
      this.safeSpawnFx(FX.divineShield, { x: heroX, y: gy - 10 });
      this.safeSpawnFx(FX.shieldBlock, { x: heroX + 14, y: gy - 16 });
      this.spawnStageText(heroX, gy - 50, '🛡️ SAVUNMA +6', '#93c5fd');
    }
    if (ev.healed && ev.action !== 'defend') {
      this.battleAt(0.2, () => {
        this.safeSpawnFx(FX.healAoe, { x: heroX - 10, y: gy });
        this.safeSpawnFx(FX.healingBloom, { x: heroX, y: gy });
        if (ev.skillId === 'heal') this.safeSpawnFx(FX.blessing, { x: heroX, y: gy, maxAge: 1.4 });
        this.spawnStageText(heroX, gy - 44, `+${ev.healed} CAN`, '#4ade80', true);
      });
    }
    if (ev.skillId === 'rage') {
      this.safeSpawnFx(FX.burning, { x: srcX, y: gy - 8 });
      this.safeSpawnFx(FX.shadowFlames, { x: srcX, y: gy, maxAge: 1.2 });
      this.battleAt(0.15, () => {
        this.safeSpawnFx(FX.heavyLanding, { x: srcX, y: gy });
        this.stageShake = Math.max(this.stageShake, 0.22);
      });
      this.spawnStageText(srcX, gy - 44, '🩸 ÖFKE!', '#f87171');
    }
    if (ev.shield && ev.skillId === 'shield') {
      B.shieldGlow = 1.6;
      this.safeSpawnFx(FX.frozen, { x: heroX, y: gy - 8 });
      this.safeSpawnFx(FX.frostNova, { x: heroX, y: gy - 4, maxAge: 1.5 });
    }

    if (ev.heroDmg > 0) {
      const dmgTxt = `${ev.crit ? '💥 KRİTİK ' : ''}-${ev.heroDmg}`;
      const land = (fx) => {
        this.safeSpawnFx(fx, { x: monX - 6, y: gy - 10 });
        if (ev.crit) {
          this.safeSpawnFx(FX.critHit, { x: monX - 4, y: gy - 14 });
          this.safeSpawnFx(FX.cartoonPow, { x: monX + 6, y: gy - 34 });
          this.safeSpawnFx(FX.impactFrame, { x: 190, y: 70 });
        }
        if (ev.fx === 'fire') {
          this.safeSpawnFx(FX.fireRing, { x: monX, y: gy, maxAge: 1.2 });
          this.safeSpawnFx(FX.flamePillar, { x: monX, y: gy, maxAge: 1.0 });
        } else if (ev.fx === 'lightning') {
          this.safeSpawnFx(FX.electrified, { x: monX, y: gy - 14, maxAge: 1.1 });
        } else if (ev.fx === 'poison') {
          this.safeSpawnFx(FX.acidSplash, { x: monX, y: gy - 4 });
          this.safeSpawnFx(FX.poisonCloud, { x: monX, y: gy, maxAge: 1.5 });
        }
        this.spawnStageText(monX + (Math.random() - 0.5) * 10, gy - 54, dmgTxt, ev.crit ? '#fde047' : '#ffffff', true);
        B.monFlash = 0.28;
        B.punch = ev.crit ? 1 : 0.55;
        this.buzz(ev.crit ? [28, 40, 36] : 18);
        if (ev.crit) B.screenFlash = 0.22;
        this.stageShake = ev.crit ? 0.32 : 0.16;
        if (window.retroAudio && window.retroAudio.playDamage) window.retroAudio.playDamage();
      };
      const fxBySkill = { fire: FX.fireball, lightning: FX.lightningStrike, poison: FX.critHit };
      if (ev.fx === 'lightning') {
        this.safeSpawnFx(FX.sparkArc, { x: srcX + 14, y: gy - 22, maxAge: 0.4 });
        this.battleAt(0.22, () => land(FX.lightningStrike));
      } else if (ev.fx === 'fire' || (!ev.skillId && cls === 'mage')) {
        this.battleAt(0.12, () => {
          this.projectiles.push({ type: 'fire', x: srcX + 12, y: gy - 18, tx: monX - 6, ty: gy - 18, speed: 300, hitFx: FX.fireball, onHit: () => land(FX.plasmaExplosion) });
        });
      } else if (!ev.skillId && cls === 'rogue' && !isAssist) {
        this.battleAt(0.1, () => {
          this.projectiles.push({ type: 'arrow', x: srcX + 12, y: gy - 16, tx: monX - 6, ty: gy - 16, speed: 360, hitFx: FX.hitSpark, onHit: () => land(FX.hitSpark) });
        });
      } else if (!ev.skillId && cls === 'paladin' && !isAssist) {
        B.heroLunge = 0.5;
        this.battleAt(0.24, () => {
          this.safeSpawnFx(FX.smite, { x: monX, y: gy });
          land(FX.holyPillar);
        });
      } else {
        if (!isAssist) B.heroLunge = 0.5;
        this.battleAt(0.24, () => land(fxBySkill[ev.fx] || (ev.crit ? FX.spinSlash : FX.swordSlash)));
      }
    }
    if (ev.poisonDmg) {
      this.battleAt(0.62, () => {
        this.spawnStageText(monX + 14, gy - 40, `☠️ -${ev.poisonDmg}`, '#86efac');
        B.monFlash = 0.15;
      });
    }

    // --- 2. Monster side ---
    if (ev.monsterHp !== undefined && ev.monsterHp <= 0) {
      this.battleAt(0.55, () => {
        this.safeSpawnFx(FX.shatterDeath, { x: monX, y: gy - 8 });
        this.safeSpawnFx(FX.soulRise, { x: monX, y: gy - 12 });
        const mk = state.activeCombat?.monster?.sprite || '';
        if (/dragon|demon|hydra|lich/.test(mk)) {
          this.safeSpawnFx(FX.darkExplosion, { x: monX, y: gy, maxAge: 1.6 });
          B.screenFlash = 0.3;
        }
        this.stageShake = 0.4;
      });
      return;
    }
    if (ev.stunned) {
      this.battleAt(0.7, () => {
        B.monStun = 1.6;
        this.spawnStageText(monX, gy - 62, '💫 SERSEMLEDİ!', '#fde047', true);
      });
    } else if (ev.targetId) {
      const targetIsFighter = !state.activeCombat || ev.targetId === state.activeCombat.fighterId || ev.fainted;
      const tx = targetIsFighter ? heroX : 100;
      const mk = state.activeCombat?.monster?.sprite || '';
      const style = /dragon|demon/.test(mk) ? 'breath' : /lich|wraith|vampire/.test(mk) ? 'drain' : /spider|slime|mushroom/.test(mk) ? 'spit' : /golem|troll|treant|orc/.test(mk) ? 'quake' : 'melee';
      this.battleAt(0.85, () => {
        B.monLunge = style === 'melee' || style === 'quake' ? 0.5 : 0.25;
        if (style === 'breath') this.safeSpawnFx(FX.fireBreath, { x: monX - 16, y: gy - 26, flip: true, maxAge: 0.75 });
        if (style === 'drain') this.safeSpawnFx(FX.soulDrain, { x: monX - 12, y: gy - 22, flip: true, maxAge: 0.85 });
      });
      this.battleAt(1.1, () => {
        if (ev.blocked) {
          this.safeSpawnFx(FX.iceShatter, { x: tx + 10, y: gy - 12 });
          this.spawnStageText(tx, gy - 50, '🧊 ENGELLENDİ!', '#7dd3fc', true);
        } else {
          this.safeSpawnFx(FX.bluntHit, { x: tx, y: gy - 10 });
          if (style === 'spit') this.safeSpawnFx(FX.acidSplash, { x: tx, y: gy - 4 });
          if (style === 'quake') {
            this.safeSpawnFx(FX.quake, { x: tx + 20, y: gy, maxAge: 1.0 });
            this.stageShake = 0.38;
          }
          if (style === 'breath') this.safeSpawnFx(FX.burning, { x: tx, y: gy - 8 });
          this.spawnStageText(tx + (Math.random() - 0.5) * 10, gy - 50, `-${ev.monsterDmg}`, '#f87171', true);
          B.heroFlash = 0.28;
          this.buzz(ev.fainted ? [40, 60, 80] : 26);
          B.punch = 0.6;
          B.hitTargetId = ev.targetId;
          this.stageShake = Math.max(this.stageShake, 0.2);
          if (ev.fainted) {
            this.safeSpawnFx(FX.groundSlam, { x: tx, y: gy });
            this.spawnStageText(tx, gy - 66, '💀 BAYILDI!', '#ef4444', true);
          }
        }
      });
    }
  }

  // Short haptic taps on phones (no-op where unsupported) so hits and dice are felt, not only seen
  buzz(pattern) {
    try {
      if (this.isPortrait && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(pattern);
    } catch (e) {
      // vibration is optional
    }
  }

  safeSpawnFx(mod, opts = {}) {
    if (!mod) return;
    try {
      this.fxm.spawn(mod, opts);
    } catch (e) {
      // Prevent any single FX error from interrupting the animation loop
    }
  }

  // One throw = tumble (until the result is known) -> land -> stay big in the middle -> back to the tray.
  // `local` throws start before the server answers, so they keep tumbling until syncState clears `awaiting`.
  triggerDiceRollAnim(opts = {}) {
    const d = this.dice3D;
    if (d.fly >= 0 && (d.rolling || d.fly < d.holdUntil)) return; // already on screen: never restart
    this.festival = null; // whoever rolls wants to see the dice, not the end of a celebration
    d.start1 = d.disp1;
    d.start2 = d.disp2;
    d.rolling = true;
    this.boardCanvas.classList.add('rolling');
    d.t = 0;
    d.decayT = 0;
    d.shockwave = 0;
    d.fly = 0;
    d.holdUntil = Infinity;
    d.awaiting = Boolean(opts.local);
    d.single = opts.local ? Boolean(opts.single) : !this.state?.lastDice?.[1];
    d.from = opts.from || null;
  }

  triggerStageVictoryBurst() {
    this.buzz([20, 50, 20, 50, 60]);
    const c=this.finishingCombat;
    const x=this.teamUnitX(c,'monster'), y=GROUND_Y-36-this.bodyAt(c,'monster').fly;
    // Break the very same sprite into shards, without reading pixels from the stage.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=240;
    const g=canvas.getContext('2d');
    g.scale(2,2);
    (c.elite ? this.drawGolden.bind(this) : drawCharHD)(g,monsterSprite(c),{x:60,y:96,face:-1,scale:this.combatScale(c,'monster'),t:this.time+x*.01});
    this.battle.burst={start:this.time,canvas,x,y,floor:GROUND_Y,duration:c.boss?1.1:.82};
    this.spawnStageText(184, GROUND_Y - 44, 'ZAFER!', '#fde047', true);
    this.loots = [];
  }

  addBoardPopup(tileIndex, text, color = '#facc15') {
    this.boardPopups.push({ tileIndex, text, color, age: 0 });
  }

  spawnStageText(x, y, txt, color = '#ffffff', big = false) {
    // Stack above any still-fresh text near the same spot instead of overprinting it
    for (let guard = 0; guard < 5; guard++) {
      const clash = this.floatingTexts.find((ft) => ft.age < 0.9 && Math.abs(ft.x - x) < 70 && Math.abs(ft.y - y) < 12);
      if (!clash) break;
      y = clash.y - 13;
    }
    this.floatingTexts.push({ x, y, txt, color, big, age: 0 });
  }

  spawnLandingDust(sx, sy, color = 'rgba(255, 248, 220, 0.85)') {
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      this.dustParticles.push({
        x: sx + Math.cos(ang) * 4,
        y: sy + Math.sin(ang) * 2,
        vx: Math.cos(ang) * 25,
        vy: Math.sin(ang) * 12 - 10,
        color,
        age: 0,
        maxAge: 0.42
      });
    }
  }

  getTotalTiles() {
    return this.config?.boardTiles?.length || 36;
  }

  getActiveStageTile() {
    if (!this.state || !this.config || !this.config.boardTiles) return null;
    if (this.state.activeCombat && (this.state.phase === 'COMBAT_NEGOTIATION' || this.state.phase === 'COMBAT_ESCAPE')) {
      return this.config.boardTiles[this.state.activeCombat.tileIndex] || this.config.boardTiles[0];
    }
    const activeTurnPlayer = this.state.players[this.state.turnIndex];
    if (!activeTurnPlayer) return this.config.boardTiles[0];
    const anim = this.playerAnim[activeTurnPlayer.id];
    // Show departure and destination, avoiding a biome change on every step.
    const leaving = anim?.walking && anim.path.elapsed < anim.path.duration * .44;
    const index = leaving ? Math.round(anim.path.from) % this.getTotalTiles() : activeTurnPlayer.position;
    const choice=this.state.pendingChoice;
    if (choice?.type==='mystery_choice' && choice.tileIndex===index) {
      return {index,type:'event',sprite:'tile_event',name:'Gizemli olay'};
    }
    return this.config.boardTiles[index] || this.config.boardTiles[0];
  }

  setupBoardInteraction() {
    const getCanvasPos = (e) => {
      const rect = this.boardCanvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (this.boardCanvas.width / Math.max(1, rect.width)),
        y: (e.clientY - rect.top) * (this.boardCanvas.height / Math.max(1, rect.height)),
        cssX: e.clientX - rect.left,
        cssY: e.clientY - rect.top,
        rectW: rect.width,
        rectH: rect.height
      };
    };

    // ---- Touch: one finger pans, two fingers pinch-zoom, a tap selects (the click event follows) ----
    this.lastTouchAt = 0;
    const touches = new Map();
    let pinch = null;
    const touchDist = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    // Dice: press on the tray to pick them up, drag, let go to throw (a plain tap throws too)
    this.boardCanvas.addEventListener('pointerdown', (e) => {
      if (this.diceGrab || e.button > 0) return;
      const pt = getCanvasPos(e);
      if (!this.diceAt(pt) || !this.canRollDice() || this.dice3D.fly >= 0 ||
          pawnAt(this.playerHitBoxes,pt,this.boardHitCenters)) return;
      this.diceGrab = { x: pt.x, y: pt.y, sx: pt.x, sy: pt.y, id: e.pointerId };
      this.diceGrabbedAt = Date.now();
      try { this.boardCanvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
      if (window.retroAudio && window.retroAudio.playStep) window.retroAudio.playStep();
      this.buzz(8);
    });
    this.boardCanvas.addEventListener('pointermove', (e) => {
      if (!this.diceGrab || e.pointerId !== this.diceGrab.id) return;
      const pt = getCanvasPos(e);
      this.diceGrab.x = pt.x;
      this.diceGrab.y = pt.y;
    });
    const releaseDice = (e, cancelled) => {
      if (!this.diceGrab || e.pointerId !== this.diceGrab.id) return;
      const g = this.diceGrab;
      this.diceGrab = null;
      this.suppressClickUntil = Date.now() + 400;
      this.isDraggingMap = false;
      this.dragMoved = false;
      if (cancelled || !this.canRollDice()) return;
      this.diceThrowFrom = { x: g.x, y: g.y };
      if (this.onRollDiceClick) this.onRollDiceClick();
    };
    this.boardCanvas.addEventListener('pointerup', (e) => releaseDice(e, false));
    this.boardCanvas.addEventListener('pointercancel', (e) => releaseDice(e, true));

    this.boardCanvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || this.diceGrab) return;
      this.lastTouchAt = Date.now();
      const pt = getCanvasPos(e);
      touches.set(e.pointerId, pt);
      if (touches.size === 1) {
        this.isDraggingMap = true;
        this.dragMoved = false;
        this.dragStartX = this.dragLastX = pt.x;
        this.dragStartY = this.dragLastY = pt.y;
        this.updateHoverAt(pt);
      } else if (touches.size === 2) {
        pinch = { d: Math.max(1, touchDist()), zoom: this.userZoom };
        this.dragMoved = true;
      }
    });
    this.boardCanvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || !touches.has(e.pointerId) || this.diceGrab) return;
      this.lastTouchAt = Date.now();
      const pt = getCanvasPos(e);
      touches.set(e.pointerId, pt);
      if (touches.size >= 2 && pinch) {
        const [a, b] = [...touches.values()];
        if (!this.zoomTo(pinch.zoom * (touchDist() / pinch.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) pinch = null;
        return;
      }
      const dx = pt.x - this.dragLastX;
      const dy = pt.y - this.dragLastY;
      this.dragLastX = pt.x;
      this.dragLastY = pt.y;
      if (Math.hypot(pt.x - this.dragStartX, pt.y - this.dragStartY) > 12) this.dragMoved = true;
      if (this.dragMoved) this.panBy(dx, dy);
    });
    const touchEnd = (e) => {
      if (e.pointerType !== 'touch') return;
      this.lastTouchAt = Date.now();
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
      if (touches.size === 0) this.isDraggingMap = false;
    };
    this.boardCanvas.addEventListener('pointerup', touchEnd);
    this.boardCanvas.addEventListener('pointercancel', touchEnd);
    const fromTouch = () => Date.now() - this.lastTouchAt < 900;

    this.boardCanvas.addEventListener('mousedown', (e) => {
      if (fromTouch() || this.diceGrab) return;
      if (e.button !== 0 && e.button !== 1) return;
      const pt = getCanvasPos(e);
      this.isDraggingMap = true;
      this.dragMoved = false;
      this.dragStartX = pt.x;
      this.dragStartY = pt.y;
      this.dragLastX = pt.x;
      this.dragLastY = pt.y;
    });

    window.addEventListener('mouseup', () => {
      if (this.isDraggingMap) {
        this.isDraggingMap = false;
      }
    });

    this.boardCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
        this.zoomTo(this.userZoom * zoomFactor, getCanvasPos(e));
      },
      { passive: false }
    );

    this.boardCanvas.addEventListener('mousemove', (e) => {
      if (fromTouch()) return;
      const pt = getCanvasPos(e);

      // Handle Mouse Hold & Drag Panning (works in Follow mode & all camera modes!)
      if (this.isDraggingMap) {
        const dx = pt.x - this.dragLastX;
        const dy = pt.y - this.dragLastY;
        this.dragLastX = pt.x;
        this.dragLastY = pt.y;
        if (Math.hypot(pt.x - this.dragStartX, pt.y - this.dragStartY) > 6) {
          this.dragMoved = true;
        }
        if (this.dragMoved) {
          this.panBy(dx, dy);
          this.boardCanvas.style.cursor = 'grabbing';
          return;
        }
      }

      this.updateHoverAt(pt);
    });

    this.boardCanvas.addEventListener('mouseleave', () => {
      if (fromTouch()) return;
      this.hoveredTileIndex = -1;
      this.isDraggingMap = false;
      if (this.hoveredPlayerId !== null) {
        this.hoveredPlayerId = null;
      }
    });

    this.boardCanvas.addEventListener('click', (e) => {
      if (this.suppressClickUntil && Date.now() < this.suppressClickUntil) return; // the dice release already threw
      if (this.dragMoved) {
        this.dragMoved = false;
        return;
      }
      const pt = getCanvasPos(e);
      this.updateHoverAt(pt);
      if (this.hoveredPlayerId) {
        this.onSelectHero?.(this.hoveredPlayerId,pt.cssX,pt.cssY);
        return;
      }
      if (this.hoveringCenterDice && this.onRollDiceClick && this.canRollDice()) {
        this.onRollDiceClick();
      } else if (this.hoveredTileIndex !== -1 && this.onSelectTile) {
        const hc = this.boardHitCenters.find((h) => h.index === this.hoveredTileIndex);
        const cssX = hc ? (hc.sx / this.boardCanvas.width) * pt.rectW : pt.cssX;
        const cssY = hc ? (hc.sy / this.boardCanvas.height) * pt.rectH : pt.cssY;
        this.onSelectTile(this.hoveredTileIndex, cssX, cssY);
      } else if (this.onSelectTile) {
        // Clicking empty space closes tile popup
        this.onSelectTile(-1, 0, 0);
      }
    });
  }

  // Hit-tests heroes, the dice tray and tiles at a canvas point (mouse hover and touch taps share it)
  updateHoverAt(pt) {
    if (this.state?.activeCombat || this.finishingCombat) {
      this.hoveredPlayerId = null;
      this.hoveringCenterDice = false;
      this.hoveredTileIndex = -1;
      this.boardCanvas.style.cursor = 'default';
      return;
    }
    const foundHero = pawnAt(this.playerHitBoxes,pt,this.boardHitCenters);
    this.hoveredPlayerId = foundHero?.playerId ?? null;

    // 2. Check if hovering over Corner 3D Dice Tray first
    this.hoveringCenterDice = this.diceAt(pt);

    // 3. Check if hovering over any 3D Tile Slab
    let bestIdx = -1;
    let bestDist = 999;
    if (!foundHero && !this.hoveringCenterDice) {
      for (const hc of this.boardHitCenters) {
        const d = Math.hypot(pt.x - hc.sx, pt.y - hc.sy);
        if (d <= hc.r && d < bestDist) {
          bestDist = d;
          bestIdx = hc.index;
        }
      }
    }
    this.hoveredTileIndex = bestIdx;

    this.boardCanvas.style.cursor =
      foundHero || bestIdx !== -1 || this.hoveringCenterDice ? 'pointer' : 'grab';
  }

  startLoop() {
    let last = performance.now();
    const frame = (now) => {
      if (!this.state || document.hidden) {
        last = now;
        requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      try {
        this.syncCanvasResolution(this.boardCanvas);
        this.update(dt);
        if (this.world3d) this.renderWorld(dt);
        else {
          this.renderStage(dt);
          this.renderBoard25D();
        }
      } catch (err) {
        console.error('[ZindanVisualEngine frame error]:', err);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // the WebGL board is usable (context alive, tiles loaded)
  get world3d() {
    return Boolean(this.world && !this.world.lost && this.world.track);
  }

  syncWorld(prev, next, config) {
    const w = this.world;
    if (!w.track || w.tiles.length !== config.boardTiles.length) w.load(config.boardTiles);
    if (prev?.roomId !== next.roomId) { w.slots.clear(); w.builds.clear(); w.structureKey = ''; w.cam = null; w.focus.pos = null; }
    w.setMood(next.omen?.id || 'calm');
    w.setHour(hourOf(next), !prev || prev.roomId !== next.roomId);
    if (!prev || prev.roomId !== next.roomId) return;
    if (next.omen && next.omen.round !== prev.omen?.round) {
      this.activeBanner = { title: `${next.omen.icon} ${next.omen.name}`, subtitle: next.omen.desc, color: next.omen.color, age: 0, maxAge: 3.4 };
      w.shake = 1;
      window.retroAudio?.omen?.(next.omen.id);
    }
    if (next.awake && !prev.awake && !prev.finalRound) {
      const lead = next.players.find((p) => p.id === next.awake.playerId);
      this.activeBanner = { title: '🌋 Ada uyanıyor', subtitle: `${lead?.name.replace(/ \(Bot\)$/, '')} hedefe bir seviye uzakta`, color: '#ff8a4a', age: 0, maxAge: 3 };
      if (this.mayCelebrate()) this.festival = { peak: true, start: this.time };
      this.later(0.5, () => { w.erupt(1); window.retroAudio?.dragon?.(); });
    }
    for (const p of next.players) {
      const old = prev.players.find((q) => q.id === p.id);
      if (!old) continue;
      const when = this.arrivalDelay(old, p);
      if (p.gold > old.gold) this.later(when, () => w.coins(p.position, 6 + (p.gold - old.gold) / 14));
      if (p.level > old.level) this.later(when + 0.1, () => { window.retroAudio?.levelUp?.(); w.beam(p.position, '#ffe27a'); w.burst(p.position, '#ffd54a', 46, 0.4); w.fades.set(p.id, 1); });
      if (p.level < old.level) this.later(when, () => w.burst(p.position, '#8b5cf6', 26, 0.4));
      if (p.hp < old.hp && !next.activeCombat && !prev.activeCombat) this.later(when, () => { w.fades.set(p.id, 0.9); w.shake = 1.2; });
    }
    for (const i of Object.keys(next.boardState)) {
      const a = prev.boardState[i], b = next.boardState[i];
      if (a && b.ownerId && (a.ownerId !== b.ownerId || b.level > a.level)) {
        const color = next.players.find((p) => p.id === b.ownerId)?.color || '#ffd54a';
        this.later(0.12, () => { w.beam(+i, color, 1.3, 2.4); w.burst(+i, color, 40, 0.8); w.shake = 0.7; });
      }
    }
  }
  // seconds until a hero who just rolled stands on the new tile
  arrivalDelay(old, p) {
    if (old.position === p.position) return 0.05;
    const n = this.getTotalTiles(), steps = (p.position - old.position + n) % n;
    return steps > 12 ? 0.3 : 0.85 + steps * 0.106;
  }
  later(delay, fn) {
    (this.timers ||= []).push({ t: delay, fn });
  }

  // Tiles the coming roll can reach, weighted by how likely they are.
  reachable() {
    const s = this.state, me = s.players[s.turnIndex];
    if (s.phase !== 'PRE_ROLL' || !me || me.inJail || !this.canRollDice() || this.travelling) return [];
    const n = this.getTotalTiles(), out = [], hint = this.diceHint;
    const single = Boolean(me.shackled);
    for (let d = single ? 1 : 2; d <= (single ? 6 : 12); d++) {
      out.push({ i: (me.position + d) % n, weight: hint ? (single ? 0.6 : (6 - Math.abs(7 - d)) / 6) : 0.12, color: single ? '#8fd6ff' : '#ffd45c', beam: hint });
    }
    return out;
  }

  worldView() {
    const cw = this.boardCanvas.width, ch = this.boardCanvas.height, portrait = ch > cw * 1.05;
    if (portrait !== this.isPortrait) {
      this.isPortrait = portrait;
      if (!this.cameraPicked) { this.cameraMode = portrait ? 'follow' : 'iso'; this.resetView(); }
      this.onCamera?.();
    }
    this.journey = null;
    const s = this.state, p = s.players[s.turnIndex], anim = this.playerAnim[p?.id];
    const walking = Boolean(anim?.walking), mine = p && !p.isBot, map = this.cameraMode === 'map';
    if (map) {
      // a closer look at the map ends when somebody sets off
      if (walking && !this.wasWalking && !this.isDraggingMap) this.resetView();
    } else if (this.followingId !== p?.id || walking) {
      this.followingId = p?.id;
      this.userPanX *= 0.8;
      this.userPanY *= 0.8;
    }
    this.wasWalking = walking;
    this.camZoom += (this.userZoom - this.camZoom) * this.camEase;
    this.camX += (this.userPanX - this.camX) * this.camEase;
    this.camY += (this.userPanY - this.camY) * this.camEase;
    const deciding = s.phase === 'TILE_CHOICE' && !walking && !this.travelling;
    let close = 0;
    if (s.activeCombat || this.finishingCombat) close = 1;
    else if (map) close = 0;
    else if (portrait) close = deciding ? 0.85 : walking ? 0.25 : 0;
    else if (this.cameraMode === 'iso') close = deciding ? (mine ? 0.8 : 0.42) : walking ? (mine ? 0.55 : 0.36) : 0;
    const follow = this.cameraMode === 'follow' && portrait, moment = this.boardMoment;
    if (moment && this.combatFocus < 0.1 && !this.dice3D.rolling) {
      moment.start ??= this.time;
      moment.progress = (this.time - moment.start) / 1.25;
      if (moment.progress >= 1) this.boardMoment = null;
    }
    return {
      walking, mode: this.cameraMode, portrait, pos: anim?.currPos ?? p?.position ?? 0, close, zoom: this.camZoom,
      scout: follow ? (this.camY / ch) * 20 : 0, orbit: follow ? (-this.camX / cw) * 1.7 : 0,
      panX: this.camX, panY: this.camY, top: this.arenaSpace?.top, bottom: this.arenaSpace?.bottom,
      // the deed under the hammer stays in view until it is sold
      fest: this.festivalView() || (s.auction?.stage === 'BID' && !map ? { i: s.auction.tileIndex, progress: 0.5 + 0.05 * Math.sin(this.time * 0.7) } : null),
      moment: !map && this.boardMoment?.progress !== undefined && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? this.boardMoment : null
    };
  }

  festivalView() {
    const f = this.festival;
    if (!f) return null;
    const progress = (this.time - f.start) / 2.5;
    if (progress >= 1 || this.combatFocus > 0.4) this.festival = null;
    return !this.festival || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { i: f.i, peak: f.peak, progress };
  }

  renderWorld(dt) {
    if (!this.state || !this.config?.boardTiles) return;
    const outro = Boolean(!this.state.activeCombat && this.combatFocus > 0.5);
    const party = Boolean(this.festival);
    if (party !== this.party) { this.party = party; document.body.classList.toggle('set-scene', party); }
    if (outro !== this.outro) { this.outro = outro; document.body.classList.toggle('battle-outro', outro); }
    // board effects wait until the battle ground has closed, then play where they can be seen
    if (this.timers?.length && this.combatFocus < 0.35) {
      for (const q of this.timers) q.t -= dt;
      const due = this.timers.filter((q) => q.t <= 0);
      this.timers = this.timers.filter((q) => q.t > 0);
      for (const q of due) q.fn();
    }
    const ctx = this.bctx, W = this.boardCanvas.width, H = this.boardCanvas.height, w = this.world;
    const fight = this.state.activeCombat || this.finishingCombat;
    if (fight || this.combatFocus > 0.02) this.renderStage(dt);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    // Past the middle of the transition the camera has left the island for the battle ground.
    const cut = 0.5, showing = this.combatFocus > cut && this.cineSnap?.tileIndex !== undefined;
    if (showing) {
      const c = this.state.activeCombat || this.finishingCombat, A = this.arenaRect, q = this.cineSnap;
      const unit = 0.0273, mid = A?.mid ?? 190; // world units per stage unit, stage x in the middle of the screen
      const casters = !c ? [] : this.roster(c).units.filter((n) => !n.down && n.hp !== 0).map((n) => ({
        x: (this.teamUnitX(this.roster(c), n.uid) - mid) * unit, size: n.uid === 'monster' ? 2.25 : 1.05 * this.combatScale(c, n.uid) * 1.12,
        face: n.uid === 'monster' || n.side === 'monster' ? -1 : 1,
        sprite: n.uid === 'monster' ? monsterSprite(c) : n.sprite || this.state.players.find((p) => p.id === n.uid)?.sprite
      })).filter((n) => n.sprite && !(this.battle.monKO && n.face < 0));
      w.frameArena(dt, {
        key: q.final ? 'finale' + (this.battle.phase >= 3 ? 3 : 1) : 'tile' + q.tileIndex, phase: q.final ? this.battle.phase : 1, tile: this.config.boardTiles[q.tileIndex], finale: q.final, portrait: H > W * 1.05,
        feet: A ? (A.y + A.h * 0.853) / H : 0.55, unit: A ? (A.h * 0.0665 * (1 + A.zoom)) / (H * 0.0273 * 10) : 0.12, casters,
        hit: this.battle.punch, hitX: ((this.battle.motion?.target ?? mid) - mid) * unit
      });
      this.drawCombatCinematic(ctx);
      const veil = 1 - Math.min(1, (this.combatFocus - cut) / 0.3);
      if (veil > 0) { ctx.fillStyle = `rgba(9,5,20,${veil})`; ctx.fillRect(0, 0, W, H); }
      this.boardHitCenters = [];
      this.playerHitBoxes = [];
      return;
    }
    const view = this.worldView();
    w.frame(dt, {
      state: this.state, anims: this.playerAnim, view, hover: this.travelling || fight ? -1 : this.hoveredTileIndex,
      select: this.state.auction ? this.state.auction.tileIndex : this.selectedTileIndex, targets: fight ? [] : this.reachable(), glow: this.tileGlow, bounce: this.tileBounce,
      finale: Boolean(this.state.finalRound), roll: fight ? null : this.rollScene()
    });
    const ratio = W / Math.max(1, this.boardCanvas.clientWidth);
    this.boardHitCenters = [];
    for (const t of w.track.tiles) {
      const pt = w.project([t.x, t.y + 0.2, t.z], W, H);
      if (!pt || pt.sx < -40 || pt.sx > W + 40 || pt.sy < -40 || pt.sy > H + 40) continue;
      this.boardHitCenters.push({ index: t.i, sx: pt.sx, sy: pt.sy, baseY: pt.sy, r: Math.max(pt.unit * t.r * 0.95, 15 * ratio) });
    }
    this.playerHitBoxes = [];
    for (const h of w.heroes) {
      const pt = w.project([h.ground[0], h.ground[1] + h.size * 0.36, h.ground[2]], W, H);
      if (pt) this.playerHitBoxes.push({ playerId: h.player.id, sx: pt.sx, sy: pt.sy, r: Math.max(pt.unit * 0.42, 14 * ratio), radius: pt.unit * 0.36, hero: h });
    }
    if (!fight) {
      if (view.mode === 'map') this.drawMapPieces(ctx, W, H, ratio);
      this.drawWorldLabels(ctx, W, H, ratio, view);
      if (this.dice3D.fly < 0 || this.diceGrab) this.drawCornerDiceTray(ctx);
      this.drawRollTotal(ctx, W, H, ratio);
      this.drawWorldBanner(ctx, W, H, ratio);
    }
    if (this.combatFocus > 0.02) { ctx.fillStyle = `rgba(9,5,20,${Math.min(1, this.combatFocus / cut)})`; ctx.fillRect(0, 0, W, H); }
  }

  // The throw as the 3D scene needs it
  rollScene() {
    const d = this.dice3D;
    if (d.fly < 0) return null;
    const W = this.boardCanvas.width, H = this.boardCanvas.height, thrower = this.state.players[this.state.turnIndex];
    const phase = d.rolling ? (d.awaiting ? 'shake' : 'throw') : d.fly < d.holdUntil ? 'rest' : 'leave';
    return {
      phase, single: d.single, d1: d.d1 || 1, d2: d.d2 || 1, look: this.diceLook || thrower?.look?.dice || 'ivory',
      t: phase === 'throw' ? d.decayT / SETTLE : phase === 'leave' ? (d.fly - d.holdUntil) / RETURN : 1,
      from: d.from ? [d.from.x / W, d.from.y / H] : null
    };
  }

  // "4 + 3" and the total beside the resting dice
  drawRollTotal(ctx, W, H, ratio) {
    const d = this.dice3D;
    if (d.fly < 0 || d.rolling || !d.hasResult) return;
    const pt = this.world.diceAnchor(W, H);
    if (!pt) return;
    const leave = d.fly >= d.holdUntil ? Math.max(0, 1 - (d.fly - d.holdUntil) / RETURN) : 1, k = Math.min(1, (1 - d.shockwave) * 5) * leave;
    const sum = d.d1 + (d.single ? 0 : d.d2), double = !d.single && d.d1 === d.d2, r = 25 * ratio * (0.6 + 0.4 * k), y = pt.sy + this.world.throwAt.size * pt.unit * 0.95 + r;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.shadowColor = double ? '#ffe27a' : 'rgba(0,0,0,.7)';
    ctx.shadowBlur = (double ? 22 : 10) * ratio;
    const g = ctx.createRadialGradient(pt.sx - r * 0.3, y - r * 0.35, 1, pt.sx, y, r);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(0.6, '#f5b942'); g.addColorStop(1, '#a16207');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pt.sx, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2 * ratio; ctx.strokeStyle = '#3b2606'; ctx.stroke();
    ctx.fillStyle = '#2a1803'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(r * 1.1)}px "Chakra Petch", system-ui, sans-serif`;
    ctx.fillText(String(sum), pt.sx, y + 1);
    if (double) this.drawHighResText(ctx, 'ÇİFT!', pt.sx, y + r + 15 * ratio, '#fde047', Math.round(18 * ratio));
    ctx.restore();
  }

  // On the map people are pieces: a portrait on the lake side of the road, tied to the tile it stands
  // on, and every deed carries its owner's colour and its level.
  drawMapPieces(ctx, W, H, ratio) {
    const w = this.world, s = this.state, T = w.track, grow = Math.min(1.7, Math.sqrt(this.camZoom));
    const spot = (x, y, z) => w.project([x, y, z], W, H);
    const owners = new Map(s.players.map((p) => [p.id, p.color]));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of T.tiles) {
      const st = s.boardState[t.i], color = st?.ownerId && owners.get(st.ownerId);
      const pt = color && spot(t.x - t.m[0] * 1.02, t.y + 0.25, t.z - t.m[1] * 1.02);
      if (!pt) continue;
      const r = 6.6 * ratio * grow;
      ctx.fillStyle = '#100d23';
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, r + 1.4 * ratio, 0, 7); ctx.fill();
      const keep = castleTier(s, this.config.boardTiles[t.i], st);
      if (keep) { // battlements on top of the disc
        const u = r / 3.1;
        ctx.fillStyle = '#100d23';
        ctx.fillRect(pt.sx - u * 3.4, pt.sy - r - u * 2.4, u * 6.8, u * 4);
        ctx.fillStyle = keep > 1 ? '#ffd23d' : '#fff1c9';
        for (const j of [-1, 0, 1]) ctx.fillRect(pt.sx + j * u * 2.2 - u * 0.75, pt.sy - r - u * 1.7, u * 1.5, u * 2);
        ctx.fillRect(pt.sx - u * 2.95, pt.sy - r - u * 0.5, u * 5.9, u * 1.6);
      }
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy, r, 0, 7); ctx.fill();
      ctx.font = `800 ${Math.round(9.5 * ratio * grow)}px "Chakra Petch", system-ui, sans-serif`;
      ctx.lineWidth = 2.4 * ratio;
      ctx.strokeStyle = 'rgba(16,13,35,.85)';
      ctx.strokeText(st.level, pt.sx, pt.sy + 0.5 * ratio);
      ctx.fillStyle = '#fff';
      ctx.fillText(st.level, pt.sx, pt.sy + 0.5 * ratio);
    }
    const pins = w.heroes.map((h) => {
      const at = spot(...h.ground), len = Math.hypot(h.ground[0], h.ground[2]) || 1, k = 1 - (4.1 / Math.sqrt(grow)) / len;
      const to = spot(h.ground[0] * k, h.ground[1] + 0.4, h.ground[2] * k), active = h.player.id === s.players[s.turnIndex]?.id;
      if (!at || !to) return null;
      return { player: h.player, idx: h.idx, active, x: at.sx, y: at.sy, sx: to.sx, sy: to.sy, k: 0, radius: (active ? 16 : 13.5) * ratio * grow, hero: h };
    }).filter(Boolean);
    // pieces that share a tile spread out until every face can be seen
    for (let step = 0; step < 14; step++) for (const a of pins) for (const b of pins) {
      if (a.idx >= b.idx) continue;
      const dx = b.sx - a.sx, dy = b.sy - a.sy, d = Math.hypot(dx, dy), gap = a.radius + b.radius + 3 * ratio - d;
      if (gap <= 0) continue;
      const ux = d > 0.5 ? dx / d : 0.8, uy = d > 0.5 ? dy / d : 0.6;
      a.sx -= ux * gap / 2; a.sy -= uy * gap / 2; b.sx += ux * gap / 2; b.sy += uy * gap / 2;
    }
    pins.sort((a, b) => a.active - b.active);
    for (const pin of pins) drawTether(ctx, pin);
    for (const pin of pins) {
      drawPawn(ctx, pin, this.time, this.hoveredPlayerId === pin.player.id);
      this.playerHitBoxes.push({ playerId: pin.player.id, sx: pin.sx, sy: pin.sy, r: Math.max(pin.radius, 18 * ratio), radius: pin.radius, hero: pin.hero });
    }
  }

  drawWorldLabels(ctx, W, H, ratio, view) {
    const w = this.world, s = this.state;
    // name over the hovered or focused hero only: the ring colour already tells them apart
    const focus = this.hoveredPlayerId || this.focusedHeroId;
    const tagged = w.heroes.find((h) => h.player.id === focus);
    if (tagged) {
      const pt = w.project(tagged.head, W, H);
      if (pt) this.drawHighResBadge(ctx, tagged.player.name, pt.sx, pt.sy - 14 * ratio, '#ffecaa', '#100b23', Math.round(12 * ratio));
    }
    for (const pop of this.boardPopups) {
      const t = w.track.tiles[pop.tileIndex];
      const pt = t && w.project([t.x + t.n[0] * 0.2, t.y + 1.75 + pop.age * 0.9, t.z + t.n[1] * 0.2], W, H);
      if (!pt) continue;
      this.drawBattleText(ctx, { txt: pop.text, age: pop.age, color: pop.color, big: true }, pt.sx, pt.sy, { grow: ratio * .8, life: 1.6, view: { x0: 0, x1: W } });
    }
    const i = this.hoveredTileIndex;
    if (i >= 0 && this.selectedTileIndex < 0 && !this.travelling && !this.isDraggingMap && Date.now() - this.lastTouchAt > 700) {
      const tile = this.config.boardTiles[i], st = s.boardState[i], hc = this.boardHitCenters.find((h) => h.index === i);
      if (hc) {
        const power = tile.type === 'dungeon' ? st?.metrics?.monsterPower : null;
        const info = power ? ' · Güç ' + power : tile.price ? ' · ' + tile.price + 'G' : '';
        const pad = Math.min(160 * ratio, W * 0.5);
        this.drawHighResBadge(ctx, tile.name + info, Math.max(pad, Math.min(W - pad, hc.sx)), hc.sy + hc.r + 12 * ratio, '#ffe3a2', '#141026', Math.round(13 * ratio));
      }
    }
  }

  // One line of news across the island, below the top controls.
  drawWorldBanner(ctx, W, H, ratio) {
    const b = this.activeBanner;
    if (!b) return;
    const show = Math.min(1, b.age * 5), hide = Math.min(1, Math.max(0, b.maxAge - b.age) * 3), k = show * hide;
    const y = H * (this.arenaSpace?.top ?? 0.12) + 34 * ratio - (1 - show) * 16 * ratio;
    const size = Math.round(15 * ratio), sub = Math.round(12.5 * ratio);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.font = `700 ${size}px "Chakra Petch", system-ui, sans-serif`;
    const lines = [];
    ctx.font = `500 ${sub}px "Chakra Petch", system-ui, sans-serif`;
    const limit = Math.min(W - 48 * ratio, 520 * ratio);
    for (const word of String(b.subtitle || '').replace(/\*\*/g, '').split(' ').filter(Boolean)) {
      const line = lines[lines.length - 1];
      if (line !== undefined && ctx.measureText(line + ' ' + word).width < limit) lines[lines.length - 1] = line + ' ' + word;
      else lines.push(word);
    }
    lines.length = Math.min(lines.length, 2);
    let wide = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
    ctx.font = `700 ${size}px "Chakra Petch", system-ui, sans-serif`;
    wide = Math.max(wide, ctx.measureText(b.title).width) + 40 * ratio;
    const tall = (30 + lines.length * 17) * ratio, x = W / 2 - wide / 2;
    const g = ctx.createLinearGradient(x, 0, x + wide, 0);
    g.addColorStop(0, 'rgba(14,9,32,0)'); g.addColorStop(0.14, 'rgba(14,9,32,.92)'); g.addColorStop(0.86, 'rgba(14,9,32,.92)'); g.addColorStop(1, 'rgba(14,9,32,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y - 17 * ratio, wide, tall);
    ctx.fillStyle = b.color || '#ffd54a';
    ctx.fillRect(W / 2 - wide * 0.3, y - 17 * ratio, wide * 0.6, 2 * ratio);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff4d6';
    ctx.fillText(b.title, W / 2, y - 1 * ratio);
    ctx.font = `500 ${sub}px "Chakra Petch", system-ui, sans-serif`;
    ctx.fillStyle = '#cfc3ea';
    lines.forEach((l, j) => ctx.fillText(l, W / 2, y + (18 + j * 17) * ratio));
    ctx.restore();
  }

  get travelling() {
    return this.dice3D.rolling || this.dice3D.fly >= 0 ||
      Object.values(this.playerAnim).some(anim => anim.walking);
  }

  update(dt) {
    const wasTravelling = this.travelling;
    this.time += dt;
    this.camEase = 1 - Math.exp(-dt * 11);
    if (this.stageShake > 0) this.stageShake = Math.max(0, this.stageShake - dt);
    if (this.biomeTransitionAlpha < 1.0) {
      this.biomeTransitionAlpha = Math.min(1.0, this.biomeTransitionAlpha + dt * 1.65);
    }
    if (this.activeBanner) {
      this.activeBanner.age += dt;
      if (this.activeBanner.age >= this.activeBanner.maxAge) {
        this.activeBanner = null;
      }
    }

    // 3D Dice bounce & tumble physics
    const dd = this.dice3D;
    if (this.diceGrab) dd.rot1 += dt * 10;
    if (dd.rolling) {
      dd.t += dt;
      if (dd.t > 3) dd.awaiting = false;
      if (!dd.awaiting) dd.decayT += dt;
      if (dd.decayT >= SETTLE) {
        dd.rolling = false;
        this.boardCanvas.classList.remove('rolling');
        dd.hasResult = true;
        dd.disp1 = dd.d1;
        dd.disp2 = dd.d2;
        dd.shockwave = 1;
        dd.holdUntil = dd.fly + (this.world3d ? .34 : .26);
        this.onDiceSettled?.();
        this.buzz(14);
        if (dd.d1 === dd.d2 && !dd.single) window.retroAudio?.doubles?.();
      }
    }
    if (dd.fly >= 0) {
      dd.fly += dt;
      if (dd.fly > dd.holdUntil + RETURN) {
        dd.fly = -1;
        dd.from = null;
      }
    }
    if (this.dice3D.shockwave > 0) {
      this.dice3D.shockwave = Math.max(0, this.dice3D.shockwave - dt * 2.2);
    }

    const totalTiles = this.getTotalTiles();
    for (let i = 0; i < totalTiles; i++) {
      if (this.tileBounce[i] > 0) {
        this.tileBounce[i] = Math.max(0, this.tileBounce[i] - dt * 18);
      }
      if (this.tileGlow[i] > 0) {
        this.tileGlow[i] = Math.max(0, this.tileGlow[i] - dt * 1.2);
      }
    }

    let anyPlayerWalking = false;
    for (const anim of Object.values(this.playerAnim)) {
      if (!anim.walking) continue;
      if (dd.rolling || (dd.fly >= 0 && dd.fly < dd.holdUntil - .21)) continue;
      const m=anim.path;
      m.elapsed += dt;
      const frame=stepAt(m,m.elapsed);
      anim.currPos=frame.pos;
      anim.lift=frame.lift;
      anim.walking=!frame.done;
      anyPlayerWalking ||= anim.walking;
      if (Math.floor(frame.travelled)>anim.passed || frame.done) {
        anim.passed=Math.floor(frame.travelled);
        const i=frame.done?m.to:Math.round(m.from+Math.sign(m.distance)*anim.passed+totalTiles)%totalTiles;
        this.tileBounce[i]=frame.done?3.4:1.7;
        this.tileGlow[i]=frame.done?1:.65;
        const {col,row}=this.getGridCoords(i);
        const pt=this.journey?.at(i,8) ?? this.project3D(col+.5,row+.5,8);
        if(this.world3d){ this.world.dust(i,frame.done?'#ffe9a8':'#e8cfa0'); if(frame.done){ this.world.shake=.8; this.world.burst(i,'#ffd866',12,.05); } }
        else if(frame.done||anim.passed%2===0)this.spawnLandingDust(pt.sx,pt.sy,frame.done?'#ffe780':'#e5b776');
        window.retroAudio?.footstep?.(this.world?.track?.tiles[i]?.zone);
      }
    }

    if (wasTravelling && !this.travelling) this.onArrive?.();
    if (anyPlayerWalking) {
      this.scrollX += dt * 48;
    } else if (this.stageMode === 'explore') {
      this.scrollX += dt * 8;
    }

    const stageTile = this.getActiveStageTile();
    if (stageTile) {
      const nextBiome = getBiomeIdForTile(stageTile);
      if (nextBiome !== this.currentBiomeId) {
        this.prevBiomeId = this.currentBiomeId;
        this.currentBiomeId = nextBiome;
        this.biomeTransitionAlpha = 0.0;
      }
      this.updateAmbientWeatherForTile(stageTile, this.currentBiomeId);
    }

    for (const dp of this.dustParticles) {
      dp.age += dt;
      dp.x += dp.vx * dt;
      dp.y += dp.vy * dt;
    }
    this.dustParticles = this.dustParticles.filter((dp) => dp.age < dp.maxAge);

    {
      const B = this.battle;
      for (const step of B.queue) step.t -= dt;
      const due = B.queue.filter((st) => st.t <= 0);
      B.queue = B.queue.filter((st) => st.t > 0);
      for (const st of due) {
        try {
          st.fn(-st.t);
        } catch (e) {
          /* a failed effect must never break the loop */
        }
      }
      B.heroLunge = Math.max(0, B.heroLunge - dt);
      B.monLunge = Math.max(0, B.monLunge - dt);
      B.heroFlash = Math.max(0, B.heroFlash - dt);
      B.monFlash = Math.max(0, B.monFlash - dt);
      B.heroCast = Math.max(0, B.heroCast - dt);
      B.monStun = Math.max(0, B.monStun - dt);
      B.shieldGlow = Math.max(0, B.shieldGlow - dt);
      const c = this.state?.activeCombat || this.finishingCombat;
      if (c && c.monsterHp !== undefined) {
        if (!B.queue.length && !this.finishingCombat) {
          B.monTarget = c.monsterHp;
          B.heroTarget = c.fighterDown ? 0 : this.state.players.find((p) => p.id === c.fighterId)?.hp;
        }
        for (const side of ['hero','mon']) {
          const shown = side + 'HpShown', ghost = side + 'HpGhost';
          B[shown] += (B[side + 'Target'] - B[shown]) * Math.min(1, dt * 17);
          B[ghost] = Math.max(B[shown], B[ghost] + (B[shown] - B[ghost]) * Math.min(1, dt * 3));
        }
      }
      B.screenFlash = Math.max(0, B.screenFlash - dt);
      if (B.skillFlash) B.skillFlash.a = Math.max(0, B.skillFlash.a - dt * 0.55);
      B.punch = Math.max(0, B.punch - dt * 4);
      {
        const inCombat = Boolean(c);
        const target = inCombat ? 1 : 0;
        // linger a moment after the fight so the final blow is seen at full size
        if (!inCombat && B.queue.length > 0) this.combatFocus = Math.max(this.combatFocus, 0.999);
        else this.combatFocus += (target - this.combatFocus) * Math.min(1, dt * (inCombat ? 8 : 6));
        if (c) {
          const fp = this.state.players.find((p) => p.id === c.fighterId);
          this.cineSnap = {
            boss:c.boss, final:c.mode==='final_boss', elite:c.elite, fighterName: c.fighterName, fighterColor: fp ? fp.color : '#4ade80', heroMax: fp ? fp.maxHp : 100,
            monsterName: c.monster.name, sprite:monsterSprite(c), monMax: c.monsterMaxHp, round: Math.min(c.round || 1, c.maxRounds || 8), rounds: c.maxRounds || 8,
            heroTotal: c.totals ? c.totals.heroTotal : 0, monsterTotal: c.totals ? c.totals.monsterTotal : 0,
            poison: c.units?.find((u) => u.kind === 'monster')?.poison, shield: Boolean(c.units?.find((u) => u.uid === c.fighterId)?.shield),
            helpers: (c.helpers || []).map((h) => h.helperName), fed: portions(c) * (c.feast?.power || 0), sabotage: (c.monsterCardBuffs || 0) - portions(c) * (c.feast?.power || 0), tileName: c.tileName, tileIndex: c.tileIndex
          };
        }
      }
      // legacy servers without rounds keep the old cosmetic exchange
      if (this.stageMode === 'combat' && c && c.monsterMaxHp === undefined) {
        this.skirmishTimer -= dt;
        if (this.skirmishTimer <= 0) {
          this.skirmishTimer = 0.85;
          this.triggerSkirmishExchange();
        }
      }
    }

    for (const p of this.projectiles) {
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (dist <= step + 4) {
        p.done = true;
        this.safeSpawnFx(p.hitFx || FX.hitSpark, { x: p.tx, y: p.ty + 6 });
        if (p.onHit) {
          try {
            p.onHit();
          } catch (e) {
            /* ignore */
          }
        }
        if (p.dmgText) {
          this.spawnStageText(p.tx + (Math.random() - 0.5) * 14, p.ty - 14, p.dmgText, p.dmgCol || '#ffffff');
        }
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.done);

    for (const l of this.loots) l.t += dt;
    for (const ft of this.floatingTexts) {
      ft.age += dt;
      ft.y -= dt * 18;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.age < (this.combatFocus > 0.1 ? 0.84 : 1.35));

    for (const bp of this.boardPopups) bp.age += dt;
    this.boardPopups = this.boardPopups.filter((bp) => bp.age < 1.6);

    try {
      this.fxm.update(dt);
    } catch (e) {
      this.fxm.clearAll();
    }
  }

  triggerSkirmishExchange() {
    const c = this.state?.activeCombat;
    if (!c) return;
    const fighter = this.state.players.find((p) => p.id === c.fighterId);
    if (!fighter) return;

    const heroX = 126;
    const monsterX = 252;
    const groundY = GROUND_Y;

    if (fighter.heroClass === 'warrior') {
      this.safeSpawnFx(FX.swordSlash, { x: monsterX - 18, y: groundY - 4 });
      this.spawnStageText(monsterX, groundY - 36, `⚔️ ${c.totals.heroTotal}`, '#4ade80');
    } else if (fighter.heroClass === 'mage') {
      this.projectiles.push({
        type: 'fire',
        x: heroX + 12,
        y: groundY - 18,
        tx: monsterX - 6,
        ty: groundY - 18,
        speed: 220,
        hitFx: FX.fireball,
        dmgText: `🔥 ${c.totals.heroTotal}`,
        dmgCol: '#38bdf8'
      });
    } else if (fighter.heroClass === 'rogue') {
      this.projectiles.push({
        type: 'arrow',
        x: heroX + 12,
        y: groundY - 16,
        tx: monsterX - 6,
        ty: groundY - 16,
        speed: 265,
        hitFx: FX.critHit,
        dmgText: `🗡️ ${c.totals.heroTotal}`,
        dmgCol: '#4ade80'
      });
    } else {
      this.projectiles.push({
        type: 'holy',
        x: heroX + 12,
        y: groundY - 20,
        tx: monsterX - 6,
        ty: groundY - 18,
        speed: 215,
        hitFx: FX.heal,
        dmgText: `☀️ ${c.totals.heroTotal}`,
        dmgCol: '#facc15'
      });
    }

    setTimeout(() => {
      if (this.stageMode !== 'combat') return;
      this.projectiles.push({
        type: 'eorb',
        x: monsterX - 14,
        y: groundY - 22,
        tx: heroX + 6,
        ty: groundY - 14,
        speed: 195,
        hitFx: FX.bluntHit,
        dmgText: `👹 ${c.totals.monsterTotal}`,
        dmgCol: '#f87171'
      });
    }, 360);
  }

  // ==========================================================================
  // 1. HIGH-RES IDLEHERO SIDE-VIEW LIVE BATTLE & LOCATION-REACTIVE STAGE
  // ==========================================================================
  renderStage(dt) {
    const vctx = this.sctx;
    const vw = this.stageCanvas.width;
    const vh = this.stageCanvas.height;
    vctx.clearRect(0, 0, vw, vh);
    vctx.imageSmoothingEnabled = false;

    const stageTile = this.getActiveStageTile();
    const { bg, light } = this.getBgForBiome(this.currentBiomeId);

    // Scale so ground sits nicely at the lower third and characters are crisp & large
    const s = Math.max(1.75, vh / 150);
    const shakeX = this.stageShake > 0 ? Math.round((Math.random() - 0.5) * 6) : 0;
    const shakeY = this.stageShake > 0 ? Math.round((Math.random() - 0.5) * 4) : 0;
    const stageCenterX = Math.round((vw - 380 * s) * 0.5) + shakeX;
    const L = { s, ox: stageCenterX, oy: Math.round(vh - GROUND_Y * s - 22 * s) + shakeY };

    const fight = this.state?.activeCombat || this.finishingCombat;
    const guild = stageTile?.subtype === 'start';
    if (this.world3d) {
      // the 3D battle ground shows through
    } else if ((fight || guild) && this.hall.naturalWidth) {
      vctx.drawImage(this.hall, 0, 0, vw, vh);
      for (let i = 0; i < 44; i++) {
        const t = (i * 0.39 + this.time * 0.34) % 1;
        vctx.fillStyle = `rgba(255,183,83,${Math.sin(t * Math.PI) * 0.8})`;
        vctx.fillRect((i * 173) % vw + 8 * Math.sin(t * 6 + i), vh * (0.9 - t * 0.55), 3, 3);
      }
    } else if (this.biomeTransitionAlpha < 0.99 && this.prevBiomeId && this.prevBiomeId !== this.currentBiomeId) {
      const prev = this.getBgForBiome(this.prevBiomeId);
      drawWallpaperExtensions(vctx, prev.bg, L, this.scrollX, this.time, prev.light);
      vctx.save();
      vctx.globalAlpha = this.biomeTransitionAlpha;
      drawWallpaperExtensions(vctx, bg, L, this.scrollX, this.time, light);
      vctx.restore();
    } else {
      drawWallpaperExtensions(vctx, bg, L, this.scrollX, this.time, light);
    }

    // Collect High-DPI UI labels to render at native resolution after scaled pixel art!
    const uiLabels = [];

    vctx.save();
    vctx.translate(L.ox, L.oy);
    vctx.scale(s, s);

    if (this.state && this.config) {
      if (fight) {
        if(fight.boss && !this.world3d) bossHall(vctx,this.time,GROUND_Y,this.battle.monHpShown<fight.monsterMaxHp*.5);
        this.drawCombatStageEntities(vctx, fight, stageTile, uiLabels);
      } else {
        this.drawExploreStageEntities(vctx, stageTile);
      }
    }

    const power = this.powerBurst;
    if (power && this.time - power.start < .95 && power.combat === fight?.id) {
      const partySize = this.state.players.filter(p => p.position === stageTile?.index).length;
      const x = fight ? this.teamUnitX(this.roster(fight), power.actor) : guild ? 190 - (partySize - 1) * 24 : 122;
      vctx.save();
      vctx.translate(0, GROUND_Y);
      paintPower(vctx, power.sprite, x, (this.time - power.start) / .95, fight ? this.teamUnitX(fight, 'monster') : null);
      vctx.restore();
    }

    // Projectiles
    for (const p of this.projectiles) {
      const px = Math.round(p.x), py = Math.round(p.y);
      if (p.type === 'arrow') {
        vctx.fillStyle = '#fde047';
        vctx.fillRect(px - 6, py, 7, 1);
        vctx.fillStyle = '#ffffff';
        vctx.fillRect(px + 1, py - 1, 2, 3);
      } else if (p.type === 'fire') {
        vctx.fillStyle = '#ea580c';
        vctx.fillRect(px - 5, py - 2, 6, 5);
        vctx.fillStyle = '#facc15';
        vctx.fillRect(px - 2, py - 1, 4, 3);
      } else if (p.type === 'holy') {
        vctx.fillStyle = '#ffd84a';
        vctx.fillRect(px - 2, py - 2, 5, 5);
        vctx.fillStyle = '#ffffff';
        vctx.fillRect(px - 1, py - 1, 3, 3);
      } else {
        vctx.fillStyle = '#c084fc';
        vctx.fillRect(px - 3, py - 3, 6, 6);
        vctx.fillStyle = '#f3e8ff';
        vctx.fillRect(px - 1, py - 1, 3, 3);
      }
    }

    vctx.restore();

    // Render PixelFX layer (point spell / slash / hit effects)
    try {
      const fxCanvas = this.fxm.render(dt);
      vctx.drawImage(fxCanvas, 0, 0, 540, 180, L.ox, L.oy, Math.round(540 * s), Math.round(180 * s));
      vctx.save();
      vctx.translate(L.ox, L.oy);
      vctx.scale(s, s);
      this.fxm.drawFitted(vctx);
      vctx.restore();
    } catch (e) {
      // ignore fx composite error
    }

    // Full-stage seamless sunbeams for sunny biomes (no 320x180 box seam!)
    if (!fight && !guild && (this.currentBiomeId === 'meadow' || this.currentBiomeId === 'cherry')) {
      vctx.save();
      const beamCount = 5;
      for (let i = 0; i < beamCount; i++) {
        const pulse = 0.045 + 0.025 * Math.sin(this.time * 1.4 + i * 1.3);
        const topX = vw * (0.12 + i * 0.16) + Math.sin(this.time * 0.5 + i) * 14;
        const topW = 34 + (i % 2) * 18;
        const botX = topX + vh * 0.55;
        const botW = topW * 2.1;
        const beamGrad = vctx.createLinearGradient(topX, 0, botX, vh);
        beamGrad.addColorStop(0, `rgba(255, 248, 200, ${pulse * 1.5})`);
        beamGrad.addColorStop(0.65, `rgba(255, 244, 180, ${pulse})`);
        beamGrad.addColorStop(1, 'rgba(255, 244, 180, 0)');
        vctx.fillStyle = beamGrad;
        vctx.beginPath();
        vctx.moveTo(topX, 0);
        vctx.lineTo(topX + topW, 0);
        vctx.lineTo(botX + botW, vh);
        vctx.lineTo(botX, vh);
        vctx.closePath();
        vctx.fill();
      }
      vctx.restore();
    }

    if (!fight) this.maskCourtyard(vctx, vw, vh);

    // Now render ALL Unit Health Bars, Names & Floating Damage Numbers in NATIVE HIGH-DPI SPACE!
    // The action dock carries the encounter stats. Reserve overhead labels for battle.
    for (const u of uiLabels) {
      const sx = L.ox + u.x * s;
      const sy = L.oy + u.y * s;
      if (u.type === 'unitBar') {
        this.drawHighResUnitBar(vctx, sx, sy, u.hp, u.maxHp, u.label, u.color);
      } else if (u.type === 'tag') {
        this.drawHighResBadge(vctx, u.label, sx, sy, u.color, 'rgba(12, 9, 20, 0.9)', 13);
      }
    }

    for (const ft of this.floatingTexts) {
      const sx = L.ox + ft.x * s;
      const sy = L.oy + ft.y * s;
      if (fight) this.drawBattleText(vctx, ft, sx, sy);
      else this.drawHighResText(vctx, ft.txt, sx, sy, ft.color, ft.big ? 17 : 16);
    }
  }

  maskCourtyard(vctx, vw, vh) {
    // Apply Soft Elliptical Radial Feather Mask (`destination-in`) so the stage blends seamlessly into the 2.5D board!
    vctx.save();
    vctx.globalCompositeOperation = 'destination-in';
    vctx.translate(vw * 0.5, vh * 0.52);
    vctx.scale(1, vh / vw);
    const maskR = vw * 0.49;
    const maskGrad = vctx.createRadialGradient(0, 0, maskR * 0.48, 0, 0, maskR);
    maskGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    maskGrad.addColorStop(0.66, 'rgba(0, 0, 0, 0.96)');
    maskGrad.addColorStop(0.84, 'rgba(0, 0, 0, 0.52)');
    maskGrad.addColorStop(0.95, 'rgba(0, 0, 0, 0.14)');
    maskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    vctx.fillStyle = maskGrad;
    vctx.beginPath();
    vctx.arc(0, 0, maskR * 1.1, 0, Math.PI * 2);
    vctx.fill();
    vctx.restore();

  }

  drawHighResStageBanner(ctx, x, y, text, borderColor) {
    ctx.save();
    ctx.font = `700 13px 'Chakra Petch', sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + 22;
    const h = 28;
    ctx.fillStyle = 'rgba(13, 10, 22, 0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor || '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#fde047';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 11, y + h / 2 + 1);
    ctx.restore();
  }

  drawHighResUnitBar(ctx, cx, y, hp, maxHp, label, barCol) {
    ctx.save();
    ctx.font = `700 12.5px 'Chakra Petch', sans-serif`;
    const textW = Math.ceil(ctx.measureText(label).width);
    const pillW = Math.max(88, textW + 16);
    const pillH = 26;
    const px = Math.round(cx - pillW / 2);
    const py = Math.round(y - pillH);

    // Sleek dark backdrop plate
    ctx.fillStyle = 'rgba(12, 9, 20, 0.88)';
    ctx.fillRect(px, py, pillW, pillH);
    ctx.strokeStyle = barCol || '#4ade80';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, pillW, pillH);

    // Crisp Name & Power Text
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, cx, py + 3);

    // Crisp HP Bar inside bottom of pill
    const barW = pillW - 10;
    const barX = px + 5;
    const barY = py + 18;
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.fillStyle = '#261019';
    ctx.fillRect(barX, barY, barW, 5);
    ctx.fillStyle = barCol || '#4ade80';
    ctx.fillRect(barX, barY, Math.round(barW * ratio), 5);
    ctx.restore();
  }

  drawHighResBadge(ctx, text, cx, cy, textColor = '#fde047', bgColor = 'rgba(12, 9, 20, 0.88)', fontSize = 12) {
    ctx.save();
    ctx.font = `700 ${fontSize}px 'Chakra Petch', sans-serif`;
    const w = Math.ceil(ctx.measureText(text).width) + 12;
    const h = fontSize + 8;
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy - h / 2);
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, y + h / 2 + 0.5);
    ctx.restore();
  }

  // Words and numbers in a fight: they pop up, stay readable on any ground and never leave the visible part of the stage.
  drawBattleText(ctx, ft, x, y, { grow = 1, life = .84, view = this.stageView } = {}) {
    const number = /^[+-]\d/.test(ft.txt), crit = ft.txt.endsWith('!') && number, k = ft.age;
    const size = (crit ? 44 : number ? (ft.big ? 34 : 28) : ft.big ? 27 : 22) * grow;
    const pop = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : k < .1 ? .45 + 8.5 * k : k < .2 ? 1.3 - 3 * (k - .1) : 1;
    ctx.save();
    ctx.font = `800 ${size}px 'Chakra Petch', sans-serif`;
    const half = (ctx.measureText(ft.txt).width / 2) * 1.04 + 10 * grow, reach = half * Math.max(1, pop);
    if (view && view.x1 - view.x0 > reach * 2) x = Math.max(view.x0 + reach, Math.min(view.x1 - reach, x));
    ctx.globalAlpha *= Math.max(0, Math.min(1, (life - k) * 6));
    ctx.translate(x, Math.max(size * .8, y));
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (crit) { // a jagged star behind it
      ctx.fillStyle = '#c2260e';
      ctx.beginPath();
      for (let i = 0; i < 24; i++) { const r = (i % 2 ? .62 : 1) * (half + 6), a = (i / 24) * Math.PI * 2 + .1; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * .62); }
      ctx.fill();
    }
    ctx.lineWidth = size * .3;
    ctx.strokeStyle = '#150a1c';
    ctx.strokeText(ft.txt, 0, 0);
    const shine = ctx.createLinearGradient(0, -size * .5, 0, size * .5);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(.5, ft.color);
    shine.addColorStop(1, ft.color);
    ctx.fillStyle = number || ft.big ? shine : ft.color;
    ctx.fillText(ft.txt, 0, 0);
    ctx.restore();
  }

  drawHighResText(ctx, txt, x, y, color = '#ffffff', size = 13, align = 'center') {
    ctx.save();
    ctx.font = `700 ${size}px 'Chakra Petch', sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090612';
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y);
    ctx.restore();
  }

  drawLocationSpecificStageBackdrop() {
    // Removed blocky procedural rectangle structures; bg.js already renders rich pixel-art biomes!
  }

  drawExploreStageEntities(g, stageTile) {
    const currPlayer = this.state.players[this.state.turnIndex];
    if (!currPlayer) return;
    const anim = this.playerAnim[currPlayer.id] || { walking: false, currPos: currPlayer.position };
    const isWalking = anim.walking && anim.path.elapsed > 0;
    const tile = stageTile || this.config.boardTiles[currPlayer.position];
    const st = this.state.boardState[tile?.index ?? currPlayer.position];

    if (tile?.subtype === 'start') {
      const party = [currPlayer, ...this.state.players.filter((p) => p !== currPlayer && p.position === tile.index)];
      const spacing = 48;
      party.forEach((p, i) => {
        const x = 190 + (i - (party.length - 1) / 2) * spacing;
        drawCharHD(g, p.sprite, {
          x, y: GROUND_Y, t: this.time + i * 0.4, face: x > 190 ? -1 : 1, walk: !i && isWalking,
          scale: i ? 1.25 : 1.53, crown: !i
        });
      });
      return;
    }

    // Owned Companions marching behind Hero
    const ownedCompanions = Object.keys(this.state.boardState)
      .map(Number)
      .filter((idx) => this.state.boardState[idx].ownerId === currPlayer.id && this.config.boardTiles[idx].type === 'companion');

    const leadPet=activeCompanion(this.state,this.config.boardTiles,currPlayer.id);
    if(leadPet) ownedCompanions.sort((a,b)=>Number(b===leadPet.tile.index)-Number(a===leadPet.tile.index));
    ownedCompanions.forEach((cIdx, i) => {
      const cTile = this.config.boardTiles[cIdx];
      drawCharHD(g, cTile.sprite, {
        x: 85 - (i % 3) * 28 + Math.floor(i/3)*7,
        y: GROUND_Y - Math.floor(i/3)*25,
        face: 1,
        t: this.time + i * 0.7,
        walk: isWalking,
        scale: i===0 ? 1.05 : .83
      });
    });

    // Active Hero
    drawCharHD(g, currPlayer.sprite, {
      x: 122,
      y: GROUND_Y + 1,
      face: 1,
      t: this.time * (isWalking ? 1.35 : 1.0),
      walk: isWalking,
      scale: 1.24,
      crown: currPlayer.level >= 8
    });

    if (tile) {
      const progress = isWalking ? anim.path.elapsed / anim.path.duration : 1;
      const approach = progress < .44 ? progress / .44 : (1-progress) / .56;
      const encounterX = 256 + 43 * approach * approach;
      const offered=this.state.conquest?.tileIndex===tile.index;
      if (tile.type==='dungeon' && (st?.ownerId===currPlayer.id || offered)) {
        const owner=this.state.players.find(p=>p.id===st.ownerId);
        const rise=this.boardMoment?.i===tile.index ? this.boardMoment.progress : 0;
        const size=1.46+.13*Math.sin((rise || 0)*Math.PI);
        g.save();
        g.translate(encounterX,GROUND_Y-4);
        g.scale(size,size);
        fortress(g,st.level,owner?.color || '#bc524e',this.time);
        g.restore();
      } else if (tile.type === 'dungeon') {
        drawCharHD(g, tile.sprite, {
          x: encounterX,
          y: GROUND_Y + 1,
          face: -1,
          t: this.time,
          walk: false,
          scale: 1.38,
          crown: true
        });
      } else if (tile.type === 'companion') {
        drawCharHD(g, tile.sprite, {
          x: encounterX - 4,
          y: GROUND_Y + 1,
          face: -1,
          t: this.time,
          walk: false,
          scale: 1.18
        });
      } else {
        this.drawLandmarkProp(g, encounterX, GROUND_Y, tile);
      }
    }
  }

  getBossMinionSprite(bossSprite) {
    const map = {
      monster_rat: 'slime',
      monster_slime: 'mushroom',
      monster_mushroom: 'slime',
      monster_goblin: 'goblin_archer',
      monster_wolf: 'goblin',
      monster_orc: 'goblin_archer',
      monster_skeleton: 'bat',
      monster_wraith: 'skeleton',
      monster_mummy: 'skeleton',
      monster_spider: 'bat',
      monster_treant: 'mushroom',
      monster_troll: 'wolf',
      monster_hydra: 'slime',
      monster_vampire: 'bat',
      monster_golem: 'orc',
      monster_demon: 'bat',
      monster_lich: 'skeleton',
      monster_dragon: 'demon',
      monster_kobold: 'goblin',
      monster_witch: 'bat',
      monster_minotaur: 'orc',
      monster_dark_knight: 'skeleton'
    };
    return map[bossSprite] || 'goblin_archer';
  }

  drawCombatStageEntities(g, combat, stageTile, uiLabels) {
    const B = this.battle;
    const c = this.roster(combat);
    const m = B.motion;
    const raw = m?.contactFrame === this.time ? CONTACT : m ? (this.time - m.start) / m.duration : 1;
    const t=m?.critical ? impactTime(raw) : raw;
    const active = t < 1 ? m : null;
    // Draw the moving actor in front as it crosses allies on the way to its target.
    const drawUnit = u => {
      const id = u.uid, monster = id === 'monster', leader = monster || id === c.fighterId;
      const player = this.state.players.find(p => p.id === id);
      const sprite = monster ? monsterSprite(c) : u.sprite || player?.sprite;
      if (!sprite || (monster && B.monKO)) return;
      const hit = B.hits?.[id];
      const age = hit ? this.time - hit.at : Infinity;
      if (!monster && !B.pendingDeaths?.has(id) && (u.alive === false || hit?.killed) && age > .16) return;
      const recoil = age < .24 ? Math.sin(Math.PI * Math.pow(age / .24, .58)) * hit.force : 0;
      const pose = active?.actor === id ? samplePose(m, t) : null;
      const fly = monster && B.phase > 1 ? (B.fly += ((B.phase === 2 ? 17 : 9) - B.fly) * .06) + Math.sin(this.time * 2.6) * 2.4 : 0;
      const face = u.side === 'hero' ? 1 : -1;
      const home = this.teamUnitX(c, id);
      const x = (pose?.x ?? home) - face * 9 * recoil;
      const scale = this.combatScale(c, id);
      if (pose?.trail > .05) {
        g.save();
        g.globalAlpha = pose.trail * .72;
        for (let j = 0; j < 5; j++) {
          g.fillStyle = j % 2 ? m.color : '#fff8d4';
          g.fillRect(x - face * 6, GROUND_Y - 4 - j * 6 - pose.lift * scale, -face * pose.trail * (14 + (j * 11) % 19), 1.3);
        }
        g.restore();
      }
      if(u.summon) summonMark(g,x,GROUND_Y,this.time,sprite);
      if (monster && c.intent?.heavy && c.stage === 'BATTLE' && !active && !u.stun) this.drawWindup(g, x, scale, this.bodyAt(c, id).mid);
      (monster && c.elite ? this.drawGolden.bind(this) : drawCharHD)(g, sprite, { x, y: GROUND_Y - fly, face, t: this.time + home * .01,
        pose, recoil, scale, flash: age < .13 ? .33 * (1 - age / .13) * Math.min(1.2, hit.force) : 0,
        crown: false, burn: monster && c.monsterCardBuffs > 0, slow: u.stun });
      if (!leader && !u.preview && !pose && age > .24) {
        const hp = player?.hp ?? u.hp;
        uiLabels.push({ type: 'unitBar', x, y: GROUND_Y - 44, hp,
          maxHp: player?.maxHp ?? u.maxHp, label: player?.name || u.name,
          color: face < 0 ? '#ff8787' : u.kind === 'pet' ? '#a3e635' : '#67e8f9' });
      }
    };
    for (const u of c.units) if (u.uid !== active?.actor) drawUnit(u);
    if (c.intent?.targetUid && c.stage === 'BATTLE' && !active && !c.units.find((u) => u.kind === 'monster')?.stun) this.drawAimed(g, this.teamUnitX(c, c.intent.targetUid), this.combatScale(c, c.intent.targetUid));
    if (active) {
      const actor = c.units.find(u => u.uid === m.actor);
      if (actor) drawUnit(actor);
      g.save();
      g.translate(0, GROUND_Y);
      m.clock=this.time + m.origin*.01;
      paintMotion(g, m, t);
      g.restore();
    }
    if (c.feast) {
      B.fed += (portions(c) - B.fed) * .05;
      this.drawFeedings(g, c);
    }
    if(this.relicBursts?.length) {
      this.relicBursts = this.relicBursts.filter(b=>this.time-b.start < (b.reduced ? .44 : .78));
      for (const enemy of [false,true]) {
        const group = this.relicBursts.filter(b=>b.enemy===enemy);
        const cols = Math.min(3,group.length);
        const scale = group.length>3 ? .36 : cols===3 ? .46 : cols===2 ? .56 : .68;
        // the card is used on the body, not over the head
        const mid = this.bodyAt(c, enemy ? 'monster' : c.fighterId).mid, rows = Math.ceil(group.length/cols);
        group.forEach((b,i)=>{
          const age=(this.time-b.start)/.78;
          const col = i%cols - (cols-1)/2;
          g.save();
          g.translate(b.x + col*29, GROUND_Y-mid+(Math.floor(i/cols)-(rows-1)/2)*20);
          g.scale(scale,scale);
          paintRelicCast(g,b.id,b.reduced ? .54 : age);
          g.restore();
        });
      }
    }
    if(B.finale) {
      g.save();
      g.translate(0,GROUND_Y);
      finisher(g,B.finale.sprite,this.teamUnitX(c,'monster'),-this.bodyAt(c,'monster').mid,(this.time-B.finale.start)/.68);
      g.restore();
    }
    if(B.burst) scatterLoot(g,B.burst,this.time-B.burst.start);
  }

  // Gold flies into the dragon's mouth, and with every portion it grows a little.
  feedDragonScene(c, order) {
    const wait = order * .22;
    this.battle.feedings.push({ start: this.time + wait });
    this.battleAt(wait + .62, () => {
      const B = this.battle, mine = B.meals = (B.meals || 0) + 1;
      B.meal = (B.meal || 0) + (c.feast?.power || 0);
      this.stageShake = Math.max(this.stageShake, .14);
      this.battleAt(.3, () => {
        if (B.meals !== mine) return; // the next portion is already on its way down: one sum for all of them
        this.spawnStageText(this.teamUnitX(c, 'monster') - 34, GROUND_Y - this.bodyAt(c, 'monster').top * .72, `+${B.meal} GÜÇ`, '#ffb14a', true);
        B.meal = 0;
        this.fxOn(FX.fireRing, c, 'monster', { grow: .55, maxAge: .8 });
        this.stageShake = Math.max(this.stageShake, .22);
        window.retroAudio?.dragon?.();
      });
    });
  }
  drawFeedings(g, c) {
    const B = this.battle, x1 = this.teamUnitX(c, 'monster') - 12, y1 = GROUND_Y - this.bodyAt(c, 'monster').top * .82;
    B.feedings = B.feedings.filter((f) => this.time - f.start < .8);
    for (const f of B.feedings) for (let j = 0; j < 9; j++) {
      const t = (this.time - f.start - j * .025) / .6;
      if (t <= 0 || t >= 1) continue;
      const x = 150 + (j % 3) * 5 + (x1 - 150 - (j % 3) * 5) * t, y = GROUND_Y - 6 + (y1 - GROUND_Y + 6) * t - Math.sin(t * Math.PI) * (34 + j * 3), w = .8 + 2.2 * Math.abs(Math.cos(t * 15 + j));
      g.fillStyle = '#a8590f'; g.fillRect(x - w, y - 2, w * 2, 6);
      g.fillStyle = j % 2 ? '#ffd23d' : '#ffe88a'; g.fillRect(x - w, y - 3, w * 2, 5);
    }
  }

  // The harder monster of a dungeon: the same drawing turned to gold, in a glow with rising sparks.
  drawGolden(g, sprite, o) {
    const k = Math.max(1, Math.abs(g.getTransform().a)), size = 210, cx = size / 2, cy = size * .8;
    const [a, b] = this.goldSheets ||= [0, 1].map(() => document.createElement('canvas'));
    const px = Math.ceil(size * k);
    for (const s of [a, b]) if (s.width !== px) s.width = s.height = px;
    const ga = a.getContext('2d'), gb = b.getContext('2d');
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.clearRect(0, 0, px, px); ga.setTransform(k, 0, 0, k, 0, 0);
    drawCharHD(ga, sprite, { ...o, x: cx, y: cy });
    gb.setTransform(1, 0, 0, 1, 0, 0);
    gb.globalCompositeOperation = 'copy'; gb.drawImage(a, 0, 0);
    gb.globalCompositeOperation = 'lighter'; gb.fillStyle = '#2a251d'; gb.fillRect(0, 0, px, px); // dark coats shine too
    gb.globalCompositeOperation = 'color'; gb.fillStyle = '#ffb52a'; gb.fillRect(0, 0, px, px);
    gb.globalCompositeOperation = 'overlay'; gb.fillStyle = 'rgba(255,222,120,.45)'; gb.fillRect(0, 0, px, px);
    gb.globalCompositeOperation = 'destination-in'; gb.drawImage(a, 0, 0);
    gb.globalCompositeOperation = 'source-over';
    const x = Math.round(o.x), y = Math.round(o.y), mid = 26 * o.scale, beat = .5 + .5 * Math.sin(this.time * 3);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const r = 46 * o.scale, glow = g.createRadialGradient(x, y - mid, 4, x, y - mid, r);
    glow.addColorStop(0, `rgba(255,190,60,${.42 + .14 * beat})`);
    glow.addColorStop(1, 'rgba(255,150,20,0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - mid - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(b, x - cx, y - cy, size, size);
    for (let j = 0; j < 10; j++) {
      const t = (this.time * .55 + j * .173) % 1, s = 1 + (j % 3) * .5;
      g.globalAlpha = Math.sin(t * Math.PI);
      g.fillStyle = j % 2 ? '#fff3b0' : '#ffc22e';
      g.fillRect(x + Math.sin(j * 2.4 + this.time * .6) * 20 * o.scale, y - 4 - t * 58 * o.scale, s, s);
    }
    g.restore();
  }

  // The monster gathers itself for a heavy blow
  drawWindup(g, x, scale, mid) {
    const beat = .5 + .5 * Math.sin(this.time * 9), y = GROUND_Y - mid;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(x, y, 2, x, y, 34 * scale);
    glow.addColorStop(0, `rgba(255,96,40,${.34 + .22 * beat})`);
    glow.addColorStop(1, 'rgba(255,60,20,0)');
    g.fillStyle = glow;
    g.fillRect(x - 40 * scale, y - 40 * scale, 80 * scale, 80 * scale);
    for (let j = 0; j < 9; j++) {
      const t = (this.time * 1.3 + j * .37) % 1, a = j * 2.4, r = (1 - t) * 30 * scale;
      g.fillStyle = j % 2 ? '#ffb347' : '#ff6a2f';
      g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 2, 2);
    }
    g.restore();
  }

  // ... and marks the one it is going for
  drawAimed(g, x, scale) {
    const y = GROUND_Y - 43 * scale - 5 + Math.sin(this.time * 7) * 2;
    g.save();
    for (const [grow, color] of [[1.6, '#2a0a10'], [0, '#ff5a3c']]) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x - 5 - grow, y - 6 - grow); g.lineTo(x + 5 + grow, y - 6 - grow); g.lineTo(x, y + 3 + grow * 1.4);
      g.fill();
    }
    g.restore();
  }

  drawLandmarkProp(g, x, y, tile) {
    g.save();
    g.translate(x,y-2);
    g.scale(1.25,1.25);
    paintLandmark(g,tile,this.time);
    g.restore();
  }

  // Board geometry follows the tile count: S tiles per side (9 for 36 tiles, 11 for 44), grid S+1 wide.
  gridSide() {
    return Math.max(9, Math.round(this.getTotalTiles() / 4));
  }
  gridCenter() {
    return (this.gridSide() + 1) / 2;
  }
  // a bigger board is drawn smaller so it still fits the same screen area as the 10x10 one
  boardFit() {
    return 10 / (this.gridSide() + 1);
  }
  // maps a courtyard coordinate written for the 10x10 board onto the current board
  gc(v) {
    return (v * (this.gridSide() + 1)) / 10;
  }
  getGridCoords(index) {
    const S = this.gridSide();
    if (index === 0) return { row: S, col: S };
    if (index >= 1 && index <= S - 1) return { row: S, col: S - index };
    if (index === S) return { row: S, col: 0 };
    if (index > S && index < 2 * S) return { row: 2 * S - index, col: 0 };
    if (index === 2 * S) return { row: 0, col: 0 };
    if (index > 2 * S && index < 3 * S) return { row: 0, col: index - 2 * S };
    if (index === 3 * S) return { row: 0, col: S };
    return { row: index - 3 * S, col: S };
  }

  project3D(col, row, z = 0) {
    const W = this.boardCanvas.width;
    const H = this.boardCanvas.height;
    const scaleRef = Math.min(W / 900, H / 530) * this.boardFit() * (this.boardLens?.scale ?? 1);
    const C = this.gridCenter();
    const dx = col - C;
    const dy = row - C;

    if (this.cameraMode === 'map') {
      const persp = 1 + dy * 0.04;
      const cellW = 72 * scaleRef * this.camZoom;
      const cellH = 31 * scaleRef * this.camZoom;
      return {
        sx: W * 0.5 + dx * cellW * persp + this.camX + (this.boardLens?.x || 0),
        sy: H * 0.495 + dy * cellH - z * scaleRef * this.camZoom + this.camY + (this.boardLens?.y || 0),
        scaleRef
      };
    }

    const isoW = 45 * scaleRef * this.camZoom;
    const isoH = 17.5 * scaleRef * this.camZoom;
    return {
      sx: W * 0.5 + (dx - dy) * isoW + this.camX + (this.boardLens?.x || 0),
      sy: H * 0.465 + (dx + dy) * isoH - z * scaleRef * this.camZoom + this.camY + (this.boardLens?.y || 0),
      scaleRef
    };
  }

  drawRoute(ctx, anim) {
    const {from,distance,length,count}=anim.path;
    const at=i=>{
      const {col,row}=this.getGridCoords((Math.round(from)+Math.sign(distance)*i+count)%count);
      return this.journey?.at(from+Math.sign(distance)*i,9) ?? this.project3D(col+.5,row+.5,9);
    };
    const target=at(Math.round(length));
    const k=target.scaleRef*this.camZoom;
    for(let j=anim.passed;j<length;j++){
      const a=at(j),b=at(j+1);
      if(this.journey && Math.abs(a.sx-b.sx)>this.journey.step*1.5)continue;
      const f=.48+.09*Math.sin(this.time*10-j);
      routeArrow(ctx,a.sx+(b.sx-a.sx)*f,a.sy+(b.sy-a.sy)*f,Math.atan2(b.sy-a.sy,b.sx-a.sx),k);
    }
    if(anim.passed+1<length) routeArrow(ctx,target.sx,target.sy-(43+Math.sin(this.time*7)*3)*k,0,k,true);
  }

  updateCameraFollow() {
    // Phones in portrait: the 2:1 board would be tiny, so default to a close follow-cam
    const cw = this.boardCanvas.width;
    const ch = this.boardCanvas.height;
    const portrait = ch > cw * 1.05;
    if (portrait !== this.isPortrait) {
      this.isPortrait = portrait;
      if (!this.cameraPicked) {
        this.cameraMode = portrait ? 'follow' : 'iso';
        this.userZoom = 1;
        this.userPanX = 0;
        this.userPanY = 0;
      }
    }
    this.journey=null;
    if (this.cameraMode === 'follow' && this.state) {
      const currP = this.state.players[this.state.turnIndex];
      if (currP) {
        const anim = this.playerAnim[currP.id] || { currPos: currP.position };
        if(portrait) {
          if (this.followingId!==currP.id || anim.walking) this.userPanX=this.camX=0;
          this.followingId=currP.id;
          this.userZoom=Math.min(1.4,Math.max(.85,this.userZoom));
          this.camZoom+=(this.userZoom-this.camZoom)*this.camEase;
          this.camX+=(this.userPanX-this.camX)*this.camEase;
          const ratio=cw/Math.max(1,this.boardCanvas.clientWidth);
          this.journey=journeyLayout(cw,ch,ratio,this.arenaSpace?.top ?? .14,
            this.arenaSpace?.bottom ?? .8,this.camZoom,anim.currPos,this.camX,this.getTotalTiles());
          return;
        }
        const pos = anim.currPos;
        const totalTiles = this.getTotalTiles();
        const i0 = Math.floor(pos) % totalTiles;
        const i1 = (i0 + 1) % totalTiles;
        const frac = pos - Math.floor(pos);
        const c0 = this.getGridCoords(i0);
        const c1 = this.getGridCoords(i1);
        const r = c0.row + (c1.row - c0.row) * frac + 0.5;
        const c = c0.col + (c1.col - c0.col) * frac + 0.5;

        this.camZoom += (this.userZoom - this.camZoom) * this.camEase;
        const W = this.boardCanvas.width;
        const H = this.boardCanvas.height;
        const scaleRef = Math.min(W / 900, H / 530) * this.boardFit();
        const C = this.gridCenter();
        const dx = c - C;
        const dy = r - C;
        const isoW = 45 * scaleRef * this.camZoom;
        const isoH = 17.5 * scaleRef * this.camZoom;
        const k = .58;
        // when someone starts moving, drift a manual pan back so the action stays in view
        if (anim.walking) {
          this.userPanX *= 1 - this.camEase * .6;
          this.userPanY *= 1 - this.camEase * .6;
        }
        let targetCamX = -(dx - dy) * isoW * k + this.userPanX;
        let targetCamY = -(dx + dy) * isoH * k + this.userPanY;
        this.camX += (targetCamX - this.camX) * this.camEase;
        this.camY += (targetCamY - this.camY) * this.camEase;
        return;
      }
    }
    this.camZoom += (this.userZoom - this.camZoom) * this.camEase;
    this.camX += (this.userPanX - this.camX) * this.camEase;
    this.camY += (this.userPanY - this.camY) * this.camEase;
  }

  renderBoard25D() {
    if (!this.state || !this.config || !this.config.boardTiles) return;
    this.updateCameraFollow();
    this.boardLens=null;
    const moment=this.boardMoment;
    if(moment && this.combatFocus<.1 && !this.dice3D.rolling) {
      moment.start ??= this.time;
      moment.progress=(this.time-moment.start)/1.12;
      if(moment.progress>=1) this.boardMoment=null;
      else if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const {col,row}=this.getGridCoords(moment.i);
        const pt=this.project3D(col+.5,row+.5,10);
        const w=Math.sin(moment.progress*Math.PI)**2;
        const cx=this.boardCanvas.width*.5, cy=this.boardCanvas.height*(this.cameraMode==='map' ? .495 : .465);
        this.boardLens={scale:1+.10*w,x:((cx-pt.sx)*.19+this.camX*.1)*w,y:((cy-pt.sy)*.19+this.camY*.1)*w};
      }
    }

    const ctx = this.bctx;
    const W = this.boardCanvas.width;
    const H = this.boardCanvas.height;
    ctx.imageSmoothingEnabled = false;

    // Freeze the perimeter behind the close-up. Only the arena needs to animate here.
    const backdrop = this.arenaBackdrop;
    const focused = this.combatFocus > 0.92;
    if (focused && backdrop.width === W && backdrop.height === H && this.abyss.naturalWidth) {
      ctx.drawImage(backdrop, 0, 0);
      this.drawCombatCinematic(ctx);
      return;
    }
    if (!focused && backdrop.width) backdrop.width = 0;
    // 1. Rich Atmospheric Fantasy Sky-Chasm Backdrop
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 50, W * 0.5, H * 0.5, W * 0.68);
    bgGrad.addColorStop(0, '#2a2145');
    bgGrad.addColorStop(0.55, '#151026');
    bgGrad.addColorStop(1, '#080610');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    if (this.abyss.naturalWidth) {
      ctx.globalAlpha = 0.60;
      ctx.drawImage(this.abyss, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 24; i++) {
      const mx = ((i * 97 + this.time * (i % 2 === 0 ? 10 : -7)) % W + W) % W;
      const my = ((i * 61 - this.time * 6) % H + H) % H;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(250, 204, 21, 0.26)' : 'rgba(147, 197, 253, 0.2)';
      ctx.fillRect(Math.round(mx), Math.round(my), i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
    }

    // 2. Draw Sunken 2.5D Stone Courtyard
    if (!this.journey) this.drawIsoCourtyard(ctx);

    // Separate passes prevent adjacent cliffs from covering a miniature's face or value.
    this.boardHitCenters = [];
    this.routeTiles=new Set();
    const moving=Object.values(this.playerAnim).filter(a=>a.walking&&!this.dice3D.rolling);
    for(const a of moving){
      const m=a.path;
      for(let j=a.passed+1;j<=m.length;j++) this.routeTiles.add((Math.round(m.from)+j*Math.sign(m.distance)+m.count)%m.count);
    }
    const cells = this.config.boardTiles.map(tile => this.boardCell(tile)).filter(Boolean).sort((a,b)=>a.y-b.y);
    for (let layer=0;layer<3;layer++) {
      if(layer===1 && this.detailedMap) paintSets(ctx,cells,this.time);
      for (const cell of cells) paintTile(ctx,cell,layer,this.time,drawCharHD);
    }

    // 4. Draw Enlarged Live Biome & Battle Stage in the Exact Center of the Courtyard!
    if (!this.state.activeCombat && !this.finishingCombat) this.drawCenterCourtyardEntities(ctx);

    for(const a of moving)this.drawRoute(ctx,a);

    // Draw the heroes above the route.
    this.drawPlayersOnIsoBoard(ctx);

    // 6. Draw Landing Dust Particles
    for (const dp of this.dustParticles) {
      ctx.fillStyle = dp.color || 'rgba(255, 248, 220, 0.8)';
      ctx.fillRect(Math.round(dp.x), Math.round(dp.y), 3, 3);
    }

    // 7. Draw Floating Gold / Level Popups in Crisp High-Res Font
    for (const pop of this.boardPopups) {
      const { row, col } = this.getGridCoords(pop.tileIndex);
      const pt = this.journey?.at(pop.tileIndex,44+pop.age*30) ?? this.project3D(col + 0.5, row + 0.5, 44 + pop.age * 30);
      this.drawHighResText(ctx, pop.text, pt.sx, pt.sy, pop.color, Math.max(12, Math.round(13 * pt.scaleRef * this.camZoom)));
    }

    const preview=cells.find(c=>c.tile.index===this.hoveredTileIndex);
    if (preview && this.selectedTileIndex<0 && !this.travelling && !this.isDraggingMap &&
        !this.state.activeCombat && Date.now()-this.lastTouchAt>700) {
      const {tile,st,mystery,x,y,k} = preview;
      const name=mystery?'Gizemli olay':tile.name;
      const power=tile.type==='dungeon'?st?.metrics?.monsterPower:null;
      const info=mystery?'':power?' · Güç '+power:tile.price?' · '+tile.price+'G':'';
      const ratio=W/Math.max(1,this.boardCanvas.clientWidth);
      const pad=Math.min(160*ratio,W*.5);
      const px=Math.max(pad,Math.min(W-pad,x));
      const py=y-56*k < H*(this.arenaSpace?.top || 0)+16*ratio ? y+46*k : y-56*k;
      this.drawHighResBadge(ctx,name+info,px,py,'#ffe3a2','#141026',Math.round(13*ratio));
    }

    // The dice fly above both the arena and the perimeter.
    if (!this.state.activeCombat && !this.finishingCombat) this.drawCornerDiceTray(ctx);

    if (focused && this.abyss.naturalWidth) {
      backdrop.width = W;
      backdrop.height = H;
      backdrop.getContext('2d').drawImage(this.boardCanvas, 0, 0);
    }
    // 9. Cinematic battle close-up (dims the board, enlarges the arena, fighting-game HUD)
    this.drawCombatCinematic(ctx);
  }

  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Fighting-game style HP bar. dir = 1 fills left->right, -1 right->left.
  drawFightBar(ctx, x, y, w, h, hp, ghost, max, colA, colB, name, sub, dir, u) {
    const pct = Math.max(0, Math.min(1, hp / Math.max(1, max)));
    const gpct = Math.max(pct, Math.min(1, ghost / Math.max(1, max)));
    ctx.save();
    // plate
    ctx.fillStyle = 'rgba(8, 5, 16, 0.92)';
    this.roundRectPath(ctx, x - 3 * u, y - 3 * u, w + 6 * u, h + 6 * u, 6 * u);
    ctx.fill();
    ctx.strokeStyle = colB;
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    // ghost (recent damage)
    const bx = (p) => (dir === 1 ? x : x + w - w * p);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(bx(gpct), y, w * gpct, h);
    // fill
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, colB);
    grad.addColorStop(1, colA);
    ctx.fillStyle = pct < 0.25 && Math.sin(this.time * 12) > 0 ? '#fde047' : grad;
    ctx.fillRect(bx(pct), y, w * pct, h);
    // gloss + segments
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(bx(pct), y, w * pct, Math.max(2, h * 0.3));
    ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
    for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(x + (w * i) / 10), y, Math.max(1, u), h);
    // labels
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = dir === 1 ? 'left' : 'right';
    const tx = dir === 1 ? x : x + w;
    // on a phone or a tall screen the health stands inside the bar, so the name has the whole width and is not squeezed
    const { clientWidth: cw, clientHeight: ch } = this.boardCanvas, tight = cw <= 760 || ch < 530 || ch > cw, nameW = tight ? w : Math.max(20, w - 78 * u);
    ctx.font = `700 ${Math.round(17 * u)}px 'Chakra Petch', sans-serif`;
    ctx.lineWidth = 4 * u;
    ctx.strokeStyle = 'rgba(8, 5, 16, 0.95)';
    ctx.strokeText(name, tx, y - 9 * u, nameW);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, tx, y - 9 * u, nameW);
    ctx.textAlign = dir === 1 ? 'right' : 'left';
    const hx = tight ? x + w / 2 : dir === 1 ? x + w : x, hy = tight ? y + h / 2 + 0.5 * u : y - 9 * u;
    if (tight) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; }
    ctx.font = `700 ${Math.round((tight ? 15.5 : 14) * u)}px 'Chakra Petch', sans-serif`;
    const hpTxt = `${Math.max(0, Math.round(hp))} / ${max}`;
    ctx.strokeText(hpTxt, hx, hy);
    ctx.fillStyle = tight ? '#ffffff' : colB;
    ctx.fillText(hpTxt, hx, hy);
    ctx.textBaseline = 'alphabetic';
    if (sub) {
      ctx.textAlign = dir === 1 ? 'left' : 'right';
      ctx.font = `600 ${Math.round((tight ? 14 : 12.5) * u)}px 'Chakra Petch', sans-serif`;
      ctx.strokeText(sub, tx, y + h + 17 * u, w);
      ctx.fillStyle = '#e9e2f8';
      ctx.fillText(sub, tx, y + h + 17 * u, w);
    }
    ctx.restore();
  }

  drawCombatCinematic(ctx) {
    const f = this.combatFocus;
    const snap = this.cineSnap;
    if (f < 0.02 || !snap || snap.monMax === undefined) return;
    const B = this.battle;
    const W = this.boardCanvas.width;
    const H = this.boardCanvas.height;
    const portrait = H > W * 1.05;
    // a phone on its side: the bars keep a readable size and the arena takes all the height there is
    const css = W / Math.max(1, this.boardCanvas.clientWidth), compact = !portrait && this.boardCanvas.clientHeight < 530;
    let u = portrait ? W / 500 : Math.max(0.6, compact ? 0.78 * css : 0, Math.min(H / 790, W / 780));
    const ease = f * f * (3 - 2 * f);

    ctx.save();
    const open = this.world3d; // the battle ground fills the screen: no frame, no backdrop
    if (!open) {
      // dim the board so the arena pops
      ctx.fillStyle = `rgba(6, 4, 12, ${(snap.boss?1:.72) * ease})`;
      ctx.fillRect(0, 0, W, H);
    }

    if(snap.boss && !open){
      ctx.save();
      ctx.globalAlpha=ease;
      const glow=ctx.createRadialGradient(W*.5,H*.48,H*.18,W*.5,H*.46,W*.66);
      glow.addColorStop(0,'#9e311f');glow.addColorStop(.68,'#340f20');glow.addColorStop(1,'#0f0918');
      ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
      for(let i=0;i<80;i++){
        const t=(this.time*.18+i*.79)%1;
        ctx.globalAlpha=ease*Math.sin(t*Math.PI)*.8;
        ctx.fillStyle=i%2?'#ff8631':'#ffe0a7';
        ctx.fillRect((i*139.7)%W+18*Math.sin(this.time*2+i),H*(1-t),2*u,4*u);
      }
      ctx.restore();
    }
    // arena rect: as large as fits above the action dock
    // portrait phones: crop the wide stage to the fighters so the arena is tall, not a thin strip
    const srcH = this.stageCanvas.height;
    let srcW = this.stageCanvas.width;
    let srcX = 0;
    let aspect = srcW / srcH, mid = 190;
    if (portrait) {
      const team = this.state.activeCombat || this.finishingCombat;
      const perUnit = this.stageCanvas.width / 380, frame = this.frameTeam(team, snap);
      srcW = Math.min(this.stageCanvas.width, frame.span * perUnit);
      aspect = srcW / srcH;
      srcX = Math.max(0, Math.min(this.stageCanvas.width - srcW, frame.mid * perUnit - srcW / 2));
      mid = (srcX + srcW / 2) / perUnit;
    }
    const live = this.state.activeCombat?.stage === 'BATTLE' || this.finishingCombat;
    let dw = portrait ? Math.min(W * 0.99, H * 0.48 * aspect) : Math.min(W * 0.86, H * (live ? 0.56 : 0.51) * aspect);
    if(snap.boss) dw=portrait ? Math.min(W*.99,H*.46*aspect) : Math.min(W*.99,H*(live ? .636 : .56)*aspect);
    if (compact) dw = Math.min(W * 0.99, H * 0.8 * aspect);
    // the last blow keeps the layout of the fight, although the board's controls are already back
    if (this.state.activeCombat || !this.fightSpace) this.fightSpace = this.arenaSpace;
    const topLimit = H * (this.fightSpace?.top ?? 0);
    const bottomLimit = H * (this.fightSpace?.bottom ?? 1);
    const available = Math.max(H*.25, bottomLimit-topLimit);
    dw = Math.min(dw * (0.72 + 0.28 * ease + 0.012 * B.punch), available*aspect);
    const dh = dw / aspect;
    u = Math.min(u, available / (portrait ? 285 : compact ? 250 : 308));
    const cx = W / 2;
    const targetY = portrait ? H * 0.427 : H * (compact ? 0.32 : live ? 0.41 : 0.39);
    const cy = Math.max(topLimit+dh/2, Math.min(targetY,bottomLimit-dh/2));
    const dx = Math.round(cx - dw / 2);
    const dy = Math.round(cy - dh / 2);
    const r = 14 * u;

    ctx.globalAlpha = Math.min(1, ease * 1.3);
    if (open) this.arenaRect = { x: dx, y: dy, w: dw, h: dh, zoom: 0, mid };
    // outer glow
    if (!open) ctx.save();
    if (!open) {
    ctx.shadowColor = 'rgba(3, 2, 16, 0.95)';
    ctx.shadowBlur = 38 * u;
    ctx.fillStyle = '#0b0713';
    this.roundRectPath(ctx, dx, dy, dw, dh, r);
    ctx.fill();
    ctx.restore();
    }

    // the live arena
    ctx.save();
    if (!open) {
      this.roundRectPath(ctx, dx, dy, dw, dh, r);
      ctx.clip();
    }
    ctx.imageSmoothingEnabled = false;
    const m=B.motion;
    const slow=m?.critical ? Math.max(0,1-Math.abs((this.time-m.start)/m.duration-CONTACT)*2) : 0;
    const zoom=window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : slow*slow*(portrait ? .13 : .135)+(portrait ? .035*Math.min(1,B.punch) : 0);
    const focusX=Math.min(.78,Math.max(.22,.5+((m?.target ?? mid)-mid)/(150*aspect)));
    // what the zoom leaves on the screen: the words of the fight stay inside it
    const seen = srcW / (1 + zoom), x0 = srcX + (srcW - seen) * focusX;
    this.stageView = { x0, x1: x0 + seen };
    ctx.drawImage(this.stageCanvas,srcX,0,srcW,srcH,dx-zoom*dw*focusX,dy-zoom*dh*.66,dw*(1+zoom),dh*(1+zoom));
    if (open) this.arenaRect.zoom = zoom;
    // cinematic letterbox shading
    if (!open) {
    const top = ctx.createLinearGradient(0, dy, 0, dy + dh * 0.3);
    top.addColorStop(0, 'rgba(6, 4, 12, 0.78)');
    top.addColorStop(1, 'rgba(6, 4, 12, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(dx, dy, dw, dh * 0.3);
    const bot = ctx.createLinearGradient(0, dy + dh * 0.84, 0, dy + dh);
    bot.addColorStop(0, 'rgba(6, 4, 12, 0)');
    bot.addColorStop(1, 'rgba(6, 4, 12, 0.7)');
    ctx.fillStyle = bot;
    ctx.fillRect(dx, dy + dh * 0.84, dw, dh * 0.16);
    // vignette
    const vg = ctx.createRadialGradient(cx, cy, dh * 0.35, cx, cy, dw * 0.62);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(dx, dy, dw, dh);
    }
    const area = open ? [0, 0, W, H] : [dx, dy, dw, dh];
    if (B.skillFlash && B.skillFlash.a > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = B.skillFlash.a;
      const sg = ctx.createRadialGradient(cx, cy, dh * 0.1, cx, cy, dw * 0.6);
      sg.addColorStop(0, B.skillFlash.col);
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(...area);
      ctx.restore();
    }
    if (B.screenFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, B.screenFlash * 3.4) * (open ? 0.6 : 1)})`;
      ctx.fillRect(...area);
    }
    ctx.restore();

    // ornate frame
    if (!open) {
    const frame = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
    frame.addColorStop(0, '#ffdd94');
    frame.addColorStop(0.5, '#965238');
    frame.addColorStop(1, '#ffdd94');
    ctx.strokeStyle = frame;
    ctx.lineWidth = 3.5 * u;
    this.roundRectPath(ctx, dx, dy, dw, dh, r);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(8, 5, 16, 0.9)';
    ctx.lineWidth = 1.2 * u;
    this.roundRectPath(ctx, dx + 4 * u, dy + 4 * u, dw - 8 * u, dh - 8 * u, r - 3 * u);
    ctx.stroke();
    }

    // --- fighting-game HUD ---
    const pad = 22 * u;
    const barW = dw * (portrait ? 0.36 : 0.39);
    const barH = 20 * u;
    const by = open ? topLimit + (portrait ? 40 : 34) * u : dy + 46 * u;
    const heroHp = B.heroHpShown ?? snap.heroMax;
    const monHp = B.monHpShown ?? snap.monMax;
    const heroSub = `Güç ${snap.heroTotal}${snap.helpers.length ? '  🛡️ ' + snap.helpers.join(', ') : ''}${snap.shield ? '  🧊 Kalkan' : ''}`;
    const monSub = `${snap.poison ? '☠️ Zehir ' + snap.poison.dmg + '×' + snap.poison.rounds + '  ' : ''}${B.monStun > 0 ? '💫 Sersem  ' : ''}${snap.fed ? '🍖 +' + snap.fed + '  ' : ''}${snap.sabotage ? (snap.sabotage > 0 ? '+' : '') + snap.sabotage + ' Köstek  ' : ''}Güç ${snap.monsterTotal}`;
    this.drawFightBar(ctx, dx + pad, by, barW, barH, heroHp, B.heroHpGhost ?? heroHp, snap.heroMax, '#15803d', '#4ade80', snap.fighterName, heroSub, 1, u);
    this.drawFightBar(ctx, dx + dw - pad - barW, by, barW, barH, monHp, B.monHpGhost ?? monHp, snap.monMax, snap.elite ? '#9a5d0c' : '#991b1b', snap.elite ? '#ffcb45' : '#f87171', snap.monsterName, monSub, -1, u);

    // round medallion
    const mr = 30 * u;
    const my = by + barH / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
    ctx.shadowBlur = 16 * u;
    ctx.fillStyle = '#120d1d';
    ctx.beginPath();
    ctx.arc(cx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(cx, my, mr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a99fc4';
    ctx.font = `700 ${Math.round(10 * u)}px 'Chakra Petch', sans-serif`;
    ctx.fillText('TUR', cx, my - 10 * u);
    ctx.fillStyle = '#fde047';
    ctx.font = `700 ${Math.round(18 * u)}px 'Chakra Petch', sans-serif`;
    ctx.fillText(snap.round + '/' + snap.rounds, cx, my + 7 * u);

    if(snap.boss){
      const age=this.time-B.entered;
      if(age<2.65){
        ctx.save();
        ctx.globalAlpha=ease*Math.min(1,age*3,(2.65-age)*2);
        const title=snap.final?'KADİM EJDERHA':snap.monsterName.toLocaleUpperCase('tr');
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='400 '+Math.round((portrait?36:46)*u)+"px 'Jersey 10', 'Chakra Petch', sans-serif";
        ctx.lineWidth=7*u;ctx.lineJoin='round';ctx.strokeStyle='#280916';ctx.fillStyle='#ffd98a';
        const ty=portrait ? Math.max(my+76*u,dy-27*u) : dy+dh*(compact ? .44 : .322);
        const wide=dw*(portrait ? .84 : .46);
        ctx.strokeText(title,cx,ty,wide);ctx.fillText(title,cx,ty,wide);
        ctx.restore();
      }
    }
    if (B.phaseAt && this.time - B.phaseAt < 1.9) {
      const age = this.time - B.phaseAt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, age * 5, (1.9 - age) * 3);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(48 * u) + "px 'Jersey 10', 'Chakra Petch', sans-serif";
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7 * u; ctx.strokeStyle = '#280916'; ctx.fillStyle = B.phase === 3 ? '#ff9a5a' : '#ffe1a2';
      const text = B.phase === 3 ? 'ZEMİN ÇÖKÜYOR' : 'EJDERHA HAVALANDI', ty = dy + dh * .2;
      ctx.strokeText(text, cx, ty, W * .92); ctx.fillText(text, cx, ty, W * .92);
      ctx.restore();
    }
    // location ribbon under the frame; on a low screen it makes room for the names of the moves once the blows fall
    if (!(compact && live)) this.drawHighResBadge(ctx, String(snap.tileName || '').toLocaleUpperCase('tr'), cx, open ? my + mr + 13 * u : dy + dh - 1, open ? '#ffe2ae' : '#fca5a5', 'rgba(12, 9, 20, 0.95)', Math.round(13 * u));

    // announcement banner (combat start etc.) at arena centre
    if (this.activeBanner) {
      const b = this.activeBanner;
      const fade = b.age > b.maxAge - 0.5 ? Math.max(0, (b.maxAge - b.age) * 2) : Math.min(1, b.age * 5);
      ctx.globalAlpha = fade * ease;
      this.drawHighResBadge(ctx, b.title, cx, cy - dh * 0.06, '#ffffff', 'rgba(127, 29, 29, 0.92)', Math.round(22 * u));
    }
    ctx.restore();
  }

  drawIsoCourtyard(ctx) {
    const zCourt = -6;
    const lo = 1.04;
    const hi = this.gridSide() - 0.04;
    const p00 = this.project3D(lo, lo, zCourt);
    const p10 = this.project3D(hi, lo, zCourt);
    const p11 = this.project3D(hi, hi, zCourt);
    const p01 = this.project3D(lo, hi, zCourt);

    const p01Bot = this.project3D(lo, hi, zCourt - 18);
    const p11Bot = this.project3D(hi, hi, zCourt - 18);
    const p10Bot = this.project3D(hi, lo, zCourt - 18);

    ctx.fillStyle = '#141022';
    ctx.beginPath();
    ctx.moveTo(p01.sx, p01.sy);
    ctx.lineTo(p11.sx, p11.sy);
    ctx.lineTo(p11Bot.sx, p11Bot.sy);
    ctx.lineTo(p01Bot.sx, p01Bot.sy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0d0a17';
    ctx.beginPath();
    ctx.moveTo(p11.sx, p11.sy);
    ctx.lineTo(p10.sx, p10.sy);
    ctx.lineTo(p10Bot.sx, p10Bot.sy);
    ctx.lineTo(p11Bot.sx, p11Bot.sy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#201933';
    ctx.beginPath();
    ctx.moveTo(p00.sx, p00.sy);
    ctx.lineTo(p10.sx, p10.sy);
    ctx.lineTo(p11.sx, p11.sy);
    ctx.lineTo(p01.sx, p01.sy);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#584582';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let g = 2; g <= this.gridSide() - 1; g++) {
      const a = this.project3D(g, 1.1, zCourt);
      const b = this.project3D(g, this.gridSide() - 0.1, zCourt);
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();

      const c = this.project3D(1.1, g, zCourt);
      const d = this.project3D(this.gridSide() - 0.1, g, zCourt);
      ctx.beginPath(); ctx.moveTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy); ctx.stroke();
    }

    const edge=this.gridSide()-0.6;
    const braziers = [[1.6,1.6],[edge,1.6],[1.6,edge],[edge,edge]];
    for (const [bx, by] of braziers) {
      const bp = this.project3D(bx, by, zCourt + 4);
      const r = (20 + Math.sin(this.time * 8 + bx) * 3) * bp.scaleRef;
      const g = ctx.createRadialGradient(bp.sx, bp.sy - 6, 2, bp.sx, bp.sy - 6, r);
      g.addColorStop(0, 'rgba(255, 200, 60, 0.68)');
      g.addColorStop(1, 'rgba(255, 95, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bp.sx, bp.sy - 6, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.fillRect(bp.sx - 4, bp.sy - 5, 8, 7);
      flame(ctx,bp.sx,bp.sy-6,this.time+bx+by*.6,bp.scaleRef*this.camZoom*.86);
    }
  }

  get detailedMap() {
    // On a phone the follow camera is already zoomed to fit the smaller display.
    return this.camZoom > 1.6 && !this.isPortrait;
  }

  boardCell(tile) {
    const i=tile.index, {row,col}=this.getGridCoords(i);
    const st=this.state.boardState[i];
    const owner=st?.ownerId && this.state.players.find(p=>p.id===st.ownerId);
    const highlighted=this.hoveredPlayerId || this.focusedHeroId;
    const focus=this.selectedTileIndex===i || this.hoveredTileIndex===i ||
      (highlighted && this.state.players.some(p=>p.id===highlighted && p.position===i));
    const current=this.state.players[this.state.turnIndex];
    const active=current?.position===i && !this.playerAnim[current.id]?.walking;
    const z=(tile.type==='corner'?11:7)+(focus?3:0)-(this.tileBounce[i]||0);
    const {sx:x,sy:y,scaleRef}=this.journey?.at(i,z) ?? this.project3D(col+.5,row+.5,z);
    if(this.journey && (x < -this.journey.step || x > this.boardCanvas.width+this.journey.step))return null;
    const k=scaleRef*this.camZoom;
    const points=this.journey ? [[-25,-13],[-20,-18],[20,-18],[25,-13],[25,13],[20,18],[-20,18],[-25,13]]
      : [[.015,.015],[.985,.015],[.985,.985],[.015,.985]].map(([dc,dr])=>{
      const pt=this.project3D(col+dc,row+dr,z);
      return [(pt.sx-x)/k,(pt.sy-y)/k];
    });
    this.boardHitCenters.push({index:i,sx:x,sy:y,baseY:y+(z-8)*k,r:30*k});
    const occupied=Object.values(this.playerAnim).some(a=>{
      if(!a.walking || !a.path?.elapsed)return false;
      const delta=Math.abs(a.currPos-i);
      return Math.min(delta,this.getTotalTiles()-delta)<.56;
    });
    const tilt=this.cameraMode==='map';
    const side=tilt && row>0 && row<this.gridSide();
    return {tile,st,owner,x,y,k,points,active,detail:this.detailedMap,dir:col>=row?1:-1,tilt,side,focus,occupied,
      rise:this.boardMoment?.i===i ? this.boardMoment.progress : 0,
      mystery:tile.subtype==='mystery' || (this.state.pendingChoice?.type==='mystery_choice' && this.state.pendingChoice.tileIndex===i)
        || (!active && this.state.mysteryTiles?.includes(i)),
      glow:Math.max(this.tileGlow[i]||0,this.routeTiles.has(i) ? .49 : 0)};
  }

  drawCenterCourtyardEntities(ctx) {
    // EMBEDDED, ENLARGED & SEAMLESSLY BLENDED LIVE BIOME & BATTLE STAGE AT THE EXACT CENTER (5.0, 5.0) OF THE 2.5D COURTYARD!
    const stageAnchor = this.journey ? {
      sx:this.boardCanvas.width/2, sy:this.journey.stageY,
      scaleRef:this.journey.stageWidth*this.boardFit()/(560*.89*this.camZoom)
    } : this.project3D(this.gridCenter(), this.gridCenter(), 2);
    const sr = stageAnchor.scaleRef / this.boardFit(); // the centre stage keeps its size on bigger boards
    const isCombat = this.stageMode === 'combat' && this.state?.activeCombat;
    const combatScale = 0.89;

    const destW = Math.round(560 * sr * this.camZoom * combatScale);
    const destH = Math.round(224 * sr * this.camZoom * combatScale);
    const destX = Math.round(stageAnchor.sx - destW * 0.5);
    const destY = Math.round(stageAnchor.sy - destH * 0.5 - 6 * sr);

    // Ambient Biome Light Glow blending the embedded stage into the stone courtyard floor
    const stageTile = this.getActiveStageTile();
    const glowColor = isCombat
      ? 'rgba(239, 68, 68, 0.36)'
      : 'rgba(168, 85, 247, 0.25)';
    ctx.save();
    const ambGrad = ctx.createRadialGradient(
      stageAnchor.sx,
      stageAnchor.sy,
      destW * 0.14,
      stageAnchor.sx,
      stageAnchor.sy,
      destW * 0.55
    );
    ambGrad.addColorStop(0, glowColor);
    ambGrad.addColorStop(1, 'rgba(13, 10, 23, 0)');
    ctx.fillStyle = ambGrad;
    ctx.beginPath();
    ctx.ellipse(stageAnchor.sx, stageAnchor.sy, destW * 0.55, destH * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw the feathered high-res stage canvas directly into the exact center of the 2.5D board!
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.stageCanvas, destX, destY, destW, destH);
    ctx.imageSmoothingEnabled = false;

    rim(ctx,stageAnchor.sx,stageAnchor.sy-6*sr,destW*.458,destH*.44);
    ctx.restore();

    this.stageSign = {x:stageAnchor.sx,y:destY+12*sr*this.camZoom,halfWidth:destW*.23,halfHeight:destH*.08};
    // Location / Combat Pill at the top rim of the embedded center stage
    // The announcement banner occupies the same rim, so the location pill steps aside while it shows
    const bannerVis = this.activeBanner
      ? Math.min(1, this.activeBanner.age * 5.5, Math.max(0, (this.activeBanner.maxAge - this.activeBanner.age) * 2))
      : 0;
    if (stageTile && (this.isPortrait || bannerVis < 0.98)) {
      ctx.save();
      ctx.globalAlpha = this.isPortrait ? 1 : 1 - bannerVis;
      const heading=stageTile.name;
      locationSign(ctx,heading,stageAnchor.sx,destY+12*sr*this.camZoom,
        Math.round(this.journey ? 13*this.boardCanvas.width/this.boardCanvas.clientWidth : Math.max(11,12*sr*Math.min(1.45,this.camZoom))));
      ctx.restore();
    }

    // Animated Mystery / Combat Announcement Banner above the center stage
    if (this.activeBanner && !this.isPortrait) {
      const b = this.activeBanner;
      const popScale = Math.min(1, b.age * 5.5);
      const fadeOut = b.age > b.maxAge - 0.5 ? Math.max(0, (b.maxAge - b.age) * 2) : 1;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      this.drawHighResBadge(
        ctx,
        b.title,
        stageAnchor.sx,
        destY - 14 * sr * popScale,
        '#ffffff',
        'rgba(59, 7, 100, 0.94)',
        Math.max(12, Math.round(13.5 * sr))
      );
      if (b.subtitle) {
        this.drawHighResText(
          ctx,
          b.subtitle.slice(0, 76),
          stageAnchor.sx,
          destY + 4 * sr,
          '#fde047',
          Math.max(10, Math.round(11.5 * sr))
        );
      }
      ctx.restore();
    }
  }

  diceAt(pt) {
    if(!this.centerDiceHitBox || !this.canRollDice())return false;
    const {sx,sy,r}=this.centerDiceHitBox;
    return Math.hypot(pt.x-sx,(pt.y-sy)*1.72)<=r*1.08;
  }

  drawCornerDiceTray(ctx) {
    const W = this.boardCanvas.width;
    const H = this.boardCanvas.height;
    const portrait = H > W * 1.05;
    const ratio = W / Math.max(1,this.boardCanvas.clientWidth);
    const hs = portrait ? Math.min(W/485,.84*ratio) : Math.max(.68*ratio,Math.min(1.18*ratio,W/1280,H/720));
    // Wide: upper-left pocket, clear of the board's left (Jail) corner and of the player cards.
    // Portrait phones: upper-right, under the round pill (the toasts own the upper-left).
    const trayX = portrait ? Math.round(W - 100 * hs) : Math.round(114 * hs);
    const trayY = portrait
      ? Math.round(Math.max(186 * hs, H * 0.166))
      : Math.round(Math.max(150 * hs, Math.min(H * 0.2, H - 295 * hs)));
    const trayRx = Math.round(84 * hs);
    const trayRy = Math.round(46 * hs);
    const d = this.dice3D;
    const preRoll = this.state.phase === 'PRE_ROLL' && this.canRollDice?.();

    // A single roll control on narrow screens leaves room to see the route.
    const showTray = !portrait && preRoll && this.boardCanvas.clientHeight >= 530;
    this.centerDiceHitBox = showTray ? { sx: trayX, sy: trayY, r: trayRx } : null;
    if (!showTray && d.fly<0 && !this.diceGrab) return;

    ctx.save();

    if(showTray) paintTray(ctx,trayX,trayY,hs,preRoll && !d.rolling,this.hoveringCenterDice,this.time);
    const k=flight(d);
    const cx = W / 2;
    const cy = H * 0.4;
    if (!showTray && !this.diceGrab) ctx.globalAlpha=Math.min(1,k*3);
    const sc = hs * (1 + 1.52 * k);
    const hop = Math.sin(k * Math.PI) * 22 * hs;
    const lerp = (p, q) => p + (q - p) * k;

    // held in the hand: the dice follow the finger and rattle; a dashed ring shows where they will land
    if (this.diceGrab) {
      const g = this.diceGrab;
      const shake = Math.sin(this.time * 46) * 3 * hs;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.setLineDash([6 * hs, 6 * hs]);
      ctx.lineWidth = 2 * hs;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20 * hs, 120 * hs, 52 * hs, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      paintDie(ctx,g.x-26*hs+shake,g.y,hs*1.28,d,-1,true);
      paintDie(ctx,g.x+26*hs-shake,g.y-6*hs,hs*1.28,d,1,true);
      ctx.restore();
      return;
    }
    const backPhase = d.fly >= d.holdUntil;
    const ox = !backPhase && d.from ? d.from.x : trayX;
    const oy = !backPhase && d.from ? d.from.y : trayY;

    if (k > 0.02) {
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 190 * hs);
      glow.addColorStop(0, `rgba(8, 5, 16, ${0.62 * k})`);
      glow.addColorStop(1, 'rgba(8, 5, 16, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 190 * hs, 0, Math.PI * 2);
      ctx.fill();
    }

    const p1 = { x: lerp(ox - 25 * hs, cx - 48 * sc * 0.62), y: lerp(oy + 4 * hs, cy + 6 * hs) - hop };
    const p2 = { x: lerp(ox + 25 * hs, cx + 48 * sc * 0.62), y: lerp(oy - 3 * hs, cy - 6 * hs) - hop };

    if (d.shockwave > 0) {
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 + 16 * sc;
      ctx.strokeStyle = `rgba(250, 204, 21, ${d.shockwave * 0.9})`;
      ctx.lineWidth = 3 * hs;
      const rad = ((1 - d.shockwave) * 80 + 24) * sc;
      ctx.beginPath();
      ctx.ellipse(mx, my, rad, rad * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (d.single && k > .02) paintDie(ctx,(p1.x+p2.x)/2,(p1.y+p2.y)/2,sc*1.12,d,-1);
    else {
      paintDie(ctx,p1.x,p1.y,sc,d,-1);
      paintDie(ctx,p2.x,p2.y,sc,d,1);
    }
    if (!d.rolling && d.hasResult && (k > .02 || !this.world3d)) {
      const sum = (d.disp1 || 1) + (d.single ? 0 : d.disp2 || 1);
      const bx = lerp(trayX + trayRx - 10 * hs, cx);
      const by = lerp(trayY - trayRy + 4 * hs, cy + 96 * hs);
      const br = lerp(13 * hs, 30 * hs);
      if (k > 0.6 && !d.single) {
        // "4 + 3" above the total so the throw reads at a glance
        this.drawHighResText(ctx, `${d.disp1} + ${d.disp2}`, cx, by - br - 14 * hs, '#fef3c7', Math.round(15 * hs));
      }
      const coin = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 1, bx, by, br);
      coin.addColorStop(0, '#fff3b0');
      coin.addColorStop(0.6, '#f5b942');
      coin.addColorStop(1, '#a16207');
      ctx.fillStyle = coin;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3b2606';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#2a1803';
      ctx.font = `900 ${Math.round(br * 1.15)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(sum), bx, by + 1);
      if (!d.single && d.disp1 === d.disp2 && k > 0.5) {
        this.drawHighResText(ctx, 'ÇİFT!', cx, by + br + 18 * hs, '#fde047', Math.round(18 * hs));
      }
    }
    ctx.restore();
  }

  drawPlayersOnIsoBoard(ctx) {
    const count=this.getTotalTiles(), side=this.gridSide();
    const ratio=this.boardCanvas.width/Math.max(1,this.boardCanvas.clientWidth);
    const center=this.journey ? {sx:this.boardCanvas.width/2,sy:this.journey.stageY} : this.project3D(this.gridCenter(),this.gridCenter(),8);
    const standing=[],walking=[];
    this.state.players.forEach((player,idx)=>{
      const anim=this.playerAnim[player.id];
      const pos=anim?.currPos ?? player.position;
      const tile=this.getGridCoords(Math.floor(pos)%count);
      const active=idx===this.state.turnIndex;
      if(anim?.walking && anim.path.elapsed>0) {
        const next=this.getGridCoords((Math.floor(pos)+1)%count);
        const f=pos-Math.floor(pos);
        const col=tile.col+.5+(next.col-tile.col)*f;
        const row=tile.row+.5+(next.row-tile.row)*f;
        const pt=this.journey?.at(pos,11+anim.lift) ?? this.project3D(col,row,11+(anim.lift||0));
        const ground=this.journey?.at(pos,11) ?? this.project3D(col,row,11);
        const k=pt.scaleRef*this.camZoom;
        const dir=this.journey ? 1 : this.project3D(next.col,next.row).sx<this.project3D(tile.col,tile.row).sx?-1:1;
        walking.push({player,idx,k,ground,pt,face:dir*Math.sign(anim.path.distance)});
      } else {
        const pt=this.journey?.at(pos) ?? this.project3D(tile.col+.5,tile.row+.5,8);
        const k=pt.scaleRef*this.camZoom;
        standing.push({player,playerId:player.id,idx,x:pt.sx,y:pt.sy,k,active,
          colEdge:tile.col===0||tile.col===side,rowEdge:tile.row===0||tile.row===side});
      }
    });
    const width=this.boardCanvas.width,height=this.boardCanvas.height;
    const view={width,height,center,ratio,obstacles:this.pawnObstacles,sign:this.stageSign,dice:this.centerDiceHitBox,tilt:this.cameraMode==='map',
      top:12*ratio,
      bottom:height*Math.max(.6,this.arenaSpace?.bottom ?? 1)};
    const pawns=placePawns(standing,this.boardHitCenters,view);
    this.playerHitBoxes=pawns;
    for(const pawn of pawns)drawTether(ctx,pawn);
    for(const pawn of pawns)drawPawn(ctx,pawn,this.time,
      pawn.playerId===this.hoveredPlayerId || pawn.playerId===this.focusedHeroId);
    for(const {player,k,pt,ground,face,idx} of walking) {
      ctx.save();
      ctx.beginPath();ctx.ellipse(ground.sx,ground.sy,13*k,6*k,0,0,Math.PI*2);
      ctx.fillStyle=player.color;ctx.fill();ctx.strokeStyle='#fff3bb';ctx.lineWidth=2*k;ctx.stroke();
      drawCharHD(ctx,player.sprite,{x:pt.sx,y:pt.sy,face,t:this.time*1.25+idx,walk:true,scale:1.32*k,crown:true});
      ctx.restore();
      this.playerHitBoxes.push({playerId:player.id,sx:pt.sx,sy:pt.sy-20*k,r:21*k,radius:18*k});
    }
    const hovered=pawns.find(b=>b.playerId===this.hoveredPlayerId);
    if (hovered && !this.focusedHeroId) {
      const label=hovered.player.name.replace(/\s*\[Bot\]$/,'').trim();
      const x=Math.max(65*ratio,Math.min(width-65*ratio,hovered.sx));
      const y=hovered.sy-hovered.radius-(hovered.active?23:16)*ratio;
      this.drawHighResBadge(ctx,label,x,y,'#ffecaa','#100b23',Math.round(12*ratio));
    }
  }

}
