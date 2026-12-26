import { HERO_CLASSES, BOARD_TILES, MYSTERY_ENCOUNTERS } from './boardData.js';
import { CARDS_POOL, CURSES_POOL, EVENTS_POOL, SKILLS, BASIC_STEPS, findCombo, CLASS_START_SKILL, drawRandomCard } from './cardsData.js';
import { rulesFor } from './monsterRules.js';
import { pickOmen } from './omens.js';
import { cleanLook } from './looks.js';
import { cleanSettings } from './settings.js';

// Turn-based combat tuning
const COMBAT_MAX_ROUNDS = 8;
const FINAL_MAX_ROUNDS = 10; // the three-phase dragon needs room for its scenes
const SEQ_LEN = 4; // steps in a skill sequence
const MAX_SABOTEURS = 2; // players who may join the monster's side in one fight
const COUNCIL_MIN_MS = 1100;
// Three allies can share the spoils without ever charging the fighter's wallet.
const SUPPORT_PERCENT = 30;
function bountyGold(gold) {
  return Math.min(gold, Math.max(SABOTEUR_DEATH_MIN_GOLD, Math.round(gold * SABOTEUR_DEATH_GOLD_PCT)));
}
function councilDuration(humanCount, botFighter, final) {
  if (!humanCount) return 1800;
  // People need time to read both sides, weigh the risk, offer support or play a card.
  // The settled check closes this window as soon as everyone has answered, so a long limit costs nothing.
  if (botFighter || humanCount>1) return final ? 18000 : 15000;
  // Alone against bots the fighter can start at once with the button; this is time to compare their offers and cards.
  // The last fight adds shopping for it, so it keeps the longer window here too.
  return final ? 18000 : SOLO_COUNCIL_MS;
}
const SOLO_COUNCIL_MS = 12000;
const ACTION_MS = 430;
const BOT_ACTION_MS = 330;
const SHOW_ACTION_MS = 730; // the longest a single blow is drawn, see playTeamRound in the renderer
// Time to choose the next move. It starts when the last blow has landed, so watching never eats into it.
const DECIDE_MS = 1500;
const BOSS_DECIDE_MS = 1800;
const PHASE_SCENE_MS = 1700; // the dragon takes off / the ground breaks
// Timed strike: a tap while the needle crosses the gold zone
const GOLD_ZONE_MS = 380;
const TIMED_MUL = 1.25;
const TAP_LAG_MS = 450; // how late a tap may arrive over a phone connection and still count
// Heavy blows are announced one turn ahead together with their target
const WINDUP_EVERY = 3;
const WINDUP_MUL = 1.35;
const COUNTER_REST = 3; // rounds before the same monster can be thrown off balance again
const DRAGON_RAGE = 3;
// Auctions
const AUCTION_EVERY = 2;
const AUCTION_MS = 10000;
const AUCTION_REVEAL_MS = 2600;
const MIN_BID = 40;
const MYSTERY_TILES = 3;
// Castles: a dungeon deed grows into a castle at these levels, and its toll jumps
const CASTLE_LEVEL = 3, GREAT_CASTLE_LEVEL = 5;
const CASTLE_TOLL = 2, GREAT_CASTLE_TOLL = 2.5;
// Companion moves in battle (one per companion tile sprite)
const PET_MOVES = {
  monster_skeleton: { petName: 'İskelet Asker', name: 'Kemik Kılıç', icon: '💀', target: 'single', mul: 0.9, fx: 'slash' },
  monster_wolf: { petName: 'Yaban Kurdu', name: 'Parçala', icon: '🐺', target: 'single', mul: 1, fx: 'slash' },
  comp_dwarf: { petName: 'Cüce Berserker', name: 'Balta Savuruşu', icon: '🪓', target: 'all', mul: 0.6, fx: 'slash' },
  comp_elf: { petName: 'Elf Nişancı', name: 'Çift Ok', icon: '🏹', target: 'double', mul: 0.7, fx: 'slash' },
  comp_fox: { petName: 'Ateş Tilkisi', name: 'Tilki Ateşi', icon: '🦊', target: 'single', mul: 1, poison: 4, fx: 'fire' },
  comp_imp: { petName: 'Gölge İblisi', name: 'Sinsi Pençe', icon: '😈', target: 'single', mul: 1.15, fx: 'poison' },
  comp_phoenix: { petName: 'Buz Ankası', name: 'Anka Işığı', attackName: 'Buz Gagası', icon: '🕊️', target: 'single', mul: 0.8, healEvery: 2, heal: 10, fx: 'holy' },
  comp_wolfpup: { petName: 'Kurt Yavrusu', name: 'Isırık', icon: '🐺', target: 'single', mul: 1, fx: 'slash' },
  comp_spirit: { petName: 'Ruh Rehberi', name: 'Ruh Kalkanı', attackName: 'Ruh Dokunuşu', icon: '👻', target: 'single', mul: 0.8, shieldEvery: 3, fx: 'ice' },
  comp_merc: { petName: 'Paralı Asker', name: 'Ağır Darbe', icon: '🗡️', target: 'single', mul: 1.3, fx: 'slash' }
};
const SABOTEUR_DEATH_GOLD_PCT = 0.25;
const SABOTEUR_DEATH_MIN_GOLD = 40;
const SABOTEUR_DAMAGE_TAKEN = 1.35; // saboteurs stand exposed in the monster's ranks
const MONSTER_HP_BASE = 12;
const MONSTER_HP_PER_POWER = 3;
const MAX_SKILL_SLOTS = 3;
const d6 = () => Math.floor(Math.random() * 6) + 1;

// Later seats in the turn order get extra starting gold (seat i gets i * step) to offset the first-player edge.
const SEAT_GOLD_STEP = 0; // sim: bots hoard-and-pay-toll with extra gold, so a positive step did not help late seats (see balance notes)

// Azim (grit): half of all turns never offer a fight, so landing luck alone used to leave heroes behind.
// Every own turn that ends without a new level fills one mark; a full set is worth a level.
const GRIT_TURNS = 3;

// Whoever plays later starts a little further along the road (seat i stands on tile i * step).
const HEAD_START = 3;
// ... and the last seats begin with some grit already marked, because the race ends before their final turns.
const SEAT_GRIT = [0, 0, 0, 2];

// Rogue passive 'Kara Para': every ROGUE_GOLD_DIV gold in the purse is +1 combat power (max ROGUE_GOLD_CAP).
const ROGUE_GOLD_DIV = 300;
const ROGUE_GOLD_CAP = 3;

// A harder fight by choice: the monster turns golden, the prize grows.
const ELITE = { mul: 1.8, plus: 6, hp: 1.6, gold: 2, cards: 1, levels: 1 };
const elitePower = (power) => Math.round(power * ELITE.mul) + ELITE.plus;

// The last fight is where the gold left in the purses counts: rivals feed the dragon, the challenger gets ready.
const FEED = { cost: 100, power: 4, hp: 15, max: 3 }; // max: portions per rival
const FINAL_GEAR = {
  phoenix: { art: 'util_phoenix_feather', name: 'Anka tüyü', cost: 200, short: 'Diriltir', desc: 'Düşersen bir kez %40 canla ayağa kalkarsın.' },
  blade: { art: 'eq_excalibur', name: 'Bileme', cost: 150, short: '+3 güç', desc: 'Bu savaşta +3 güç.' },
  guard: { art: 'sk_shield', name: 'Kalkan', cost: 100, short: '2 darbe', desc: 'İlk iki darbeyi durdurur.' }
};
const PHOENIX_HEALTH = 0.4, BLADE_POWER = 3, GUARD_CHARGES = 2;

// Doubles pay on the spot: this much gold per pip of one die (4-4 pays 80G).
const DOUBLES_GOLD = 20;

class GameEngine {
  constructor(roomId, options = {}) {
    this.roomId = roomId;
    this.status = 'lobby'; // 'lobby' | 'playing' | 'finished'
    this.winLevel = options.winLevel || 8;
    this.shuffleSeats = options.shuffleSeats !== false; // random turn order at startGame (tests may pass false)
    this.gritTurns = Number.isFinite(options.gritTurns) ? options.gritTurns : GRIT_TURNS;
    this.headStart = Number.isFinite(options.headStart) ? options.headStart : HEAD_START;
    this.seatGrit = Array.isArray(options.seatGrit) ? options.seatGrit : SEAT_GRIT;
    this.seatGoldStep = Number.isFinite(options.seatGoldStep) ? options.seatGoldStep : SEAT_GOLD_STEP;
    this.rng = typeof options.rng === 'function' ? options.rng : Math.random;
    this.settings = cleanSettings(options.settings);
    this.players = [];
    this.turnIndex = 0;
    this.round = 1;
    this.finalRound = null;
    this.conquest = null;
    this.combatSerial = 0;
    this.phase = 'PRE_ROLL'; // 'PRE_ROLL' | 'TILE_CHOICE' | 'COMBAT_NEGOTIATION' | 'COMBAT_ESCAPE' | 'POST_ACTION'
    this.boardState = {}; // index -> { ownerId, level (1..5) }
    this.lastDice = [1, 1]; // second die is 0 after a single-die roll
    this.omen = null; // world event of this round, see omens.js
    this.lastOmenId = null;
    this.activeCombat = null;
    this.pendingChoice = null;
    this.treasurePoolGold = 100; // Center board jackpot (collected from taxes/curses)
    this.worldLapCount = 0; // Increments every time ANY player passes Start
    this.monsterScaleBonus = 0; // Global monster power bonus (+1 per lap passed by any player)
    this.lastWorldScaleEvent = null;
    this.mysteryTiles = []; // Dynamic random tiles that currently host an Unknown Mystery Event (❓)
    this.lastMysteryEvent = null;
    this.logs = [];
    this.relicCues = [];
    this.winner = null;
    this.pendingTrade = null;
    this.auction = null;
    this.sharedScreen = false; // several players take turns on one device
    this.lastSet = null; // the latest completed colour set, for its scene
    this.lastCastle = null; // the latest castle, for the same reason
    this.awake = null; // somebody is one level short of the goal: the mountain erupts and the dragon takes off

    // Initialize board ownership state
    BOARD_TILES.forEach((tile) => {
      if (['dungeon', 'item', 'companion'].includes(tile.type)) {
        this.boardState[tile.index] = {
          ownerId: null,
          level: 1,
          invested: 0
        };
      }
    });

    this.spawnMysteryTiles();
  }

  ownsTileBySprite(playerId, sprite) {
    if (!playerId || !sprite) return false;
    const tile = BOARD_TILES.find((t) => t.sprite === sprite);
    if (!tile) return false;
    return this.boardState[tile.index]?.ownerId === playerId;
  }

  getOwnedTileLevelBySprite(playerId, sprite) {
    if (!playerId || !sprite) return 0;
    const tile = BOARD_TILES.find((t) => t.sprite === sprite);
    if (!tile || this.boardState[tile.index]?.ownerId !== playerId) return 0;
    return this.boardState[tile.index].level || 1;
  }

  spawnMysteryTiles(targetCount = MYSTERY_TILES) {
    const candidates = BOARD_TILES.filter(
      (t) => t.type !== 'corner' && t.subtype !== 'mystery' && !this.mysteryTiles.includes(t.index)
    ).map((t) => t.index);
    while (this.mysteryTiles.length < targetCount && candidates.length > 0) {
      const pickIdx = Math.floor(Math.random() * candidates.length);
      this.mysteryTiles.push(candidates.splice(pickIdx, 1)[0]);
    }
  }

  // Public casts only. Keep a short ordered tail so one broadcast can cover an entire
  // auto-equip batch without exposing any held cards, hand UIDs or private draw notes.
  cueRelic(player, id) {
    const seq = (this.relicCues.at(-1)?.seq || 0) + 1;
    this.relicCues.push({ seq, id, actor: player.id });
    if (this.relicCues.length > 24) this.relicCues.shift();
  }

  addLog(message, type = 'info') {
    const entry = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      message,
      type
    };
    this.logs.unshift(entry);
    if (this.logs.length > 60) {
      this.logs.length = 60;
    }
    return entry;
  }

  // Private per-player notice (never meant for other players; the network layer must strip it).
  notePrivateDraw(player, cards) {
    if (!player || !cards || cards.length === 0) return null;
    if (!Array.isArray(player.privateNotes)) player.privateNotes = [];
    const names = cards.map((c) => c.name).join(', ');
    const entry = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      message: cards.length === 1 ? `🃏 Çektiğin kart: ${names}` : `🃏 Çektiğin kartlar: ${names}`
    };
    player.privateNotes.push(entry);
    if (player.privateNotes.length > 10) player.privateNotes.splice(0, player.privateNotes.length - 10);
    return entry;
  }

  // Draws `count` cards into the player's hand and privately notes them. Returns the drawn cards.
  giveCards(player, count = 1) {
    const cards = [];
    for (let i = 0; i < count; i++) cards.push(drawRandomCard());
    player.hand.push(...cards);
    this.notePrivateDraw(player, cards);
    if (this.status === 'playing' && !this.activeCombat && player.id === this.getCurrentPlayer()?.id) this.equipPending(player);
    return cards;
  }

  // Two friends who both kept the suggested name still have to be told apart.
  freeName(name) {
    const taken = new Set(this.players.map((p) => p.name));
    let free = name;
    for (let i = 2; taken.has(free); i++) free = `${name} ${i}`;
    return free;
  }

  addPlayer({ id, name, heroClass = 'warrior', isBot = false, socketId = null, look = null }) {
    if (this.status !== 'lobby') return { error: 'Oyun zaten başladı.' };
    if (this.players.length >= 4) return { error: 'Oda dolu (Maksimum 4 oyuncu).' };

    // Pick unused class if already taken or default
    const usedClasses = this.players.map((p) => p.heroClass);
    let chosenClass = HERO_CLASSES[heroClass] ? heroClass : 'warrior';
    if (usedClasses.includes(chosenClass)) {
      const available = Object.keys(HERO_CLASSES).find((c) => !usedClasses.includes(c));
      if (available) chosenClass = available;
    }

    const cls = HERO_CLASSES[chosenClass];
    const hand = [drawRandomCard(), drawRandomCard(), drawRandomCard()];
    if (chosenClass === 'mage') {
      hand.push(drawRandomCard());
    }

    const worn = cleanLook(look);
    const player = {
      id,
      socketId,
      look: worn,
      name: this.freeName(name || cls.name),
      isBot,
      heroClass: chosenClass,
      className: cls.name,
      sprite: worn.hero === 'classic' ? cls.sprite : cls.sprite + '~' + worn.hero,
      color: cls.color,
      level: 1,
      gold: 500,
      hp: cls.maxHp,
      maxHp: cls.maxHp,
      position: 0,
      inJail: false,
      jailTurns: 0,
      basePower: cls.basePower,
      gearPowerBonus: 0,
      autoEquip: false,
      tempPowerDebuff: 0,
      shackled: false, // the next throw is a single die
      roundPowerBuff: 0,
      escapeBonus: cls.escapeBonus,
      hand,
      privateNotes: [],
      equippedGear: [],
      skills: SKILLS[CLASS_START_SKILL[chosenClass]] ? [{ ...SKILLS[CLASS_START_SKILL[chosenClass]] }] : [],
      skillUsedThisTurn: false,
      upgradedThisTurn: false,
      stats: {
        monstersSlain: 0,
        helpedCount: 0,
        sabotagedCount: 0,
        tollsCollected: 0
      }
    };

    player.skillSequence = this.defaultSkillSequence(player);
    this.players.push(player);
    this.notePrivateDraw(player, hand);
    this.addLog(`${player.name} (${cls.name}) maceraya katıldı!`, 'system');
    return { player };
  }

  removePlayer(playerId) {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const removed = this.players[idx];
    // Release properties
    Object.keys(this.boardState).forEach((tileIdx) => {
      if (this.boardState[tileIdx].ownerId === playerId) {
        this.boardState[tileIdx].ownerId = null;
        this.boardState[tileIdx].level = 1;
        this.boardState[tileIdx].invested = 0;
      }
    });
    this.players.splice(idx, 1);
    this.addLog(`${removed.name} oyundan ayrıldı.`, 'system');
    if (this.players.length === 0) return;
    if (this.turnIndex >= this.players.length) {
      this.turnIndex = 0;
    }
    if (this.finalRound?.triggeredById === playerId) {
      this.finalRound = this.activeCombat = this.pendingChoice = null;
      this.phase = 'PRE_ROLL';
    }
  }

  startGame() {
    if (this.players.length < 2) {
      return { error: 'Oyunu başlatmak için en az 2 oyuncu (veya Bot) gerekli!' };
    }
    this.status = 'playing';
    if (this.shuffleSeats) {
      for (let i = this.players.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.players[i], this.players[j]] = [this.players[j], this.players[i]];
      }
    }
    if (this.seatGoldStep > 0) {
      this.players.forEach((p, i) => {
        if (i === 0) return;
        this.adjustGold(p, i * this.seatGoldStep);
        this.addLog(`🎁 ${p.name} sıra avantajını dengelemek için +${i * this.seatGoldStep} başlangıç altını aldı.`, 'system');
      });
    }
    this.players.forEach((p, i) => { p.position = i * this.headStart; p.grit = this.gritTurns ? this.seatGrit[i] || 0 : 0; p.turnStartLevel = p.level; });
    this.turnIndex = 0;
    this.round = 1;
    this.phase = 'PRE_ROLL';
    this.equipPending(this.getCurrentPlayer());
    this.addLog(`⚔️ ZindanPoly Başladı! İlk tur: ${this.getCurrentPlayer().name}. Hedef: Seviye ${this.winLevel} ve Kadim Ejderha!`, 'highlight');
    return { ok: true };
  }

  getCurrentPlayer() {
    return this.players[this.turnIndex] || null;
  }

  getPlayerById(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  // Calculate all combat bonuses from owned Item Tiles, Companion Tiles, Class, Level, and Gear
  getPlayerCombatBreakdown(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player) return { total: 0 };

    let itemTilesBonus = 0;
    let companionTilesBonus = 0;
    let companionCount = 0;
    let itemCount = 0;

    Object.entries(this.boardState).forEach(([idxStr, state]) => {
      if (state.ownerId === playerId) {
        const tile = BOARD_TILES[Number(idxStr)];
        if (tile.type === 'item') {
          itemCount++;
          itemTilesBonus += tile.combatBonus + (state.level - 1) * (tile.upgradeCombatBonus || 2);
        } else if (tile.type === 'companion') {
          companionCount++;
          companionTilesBonus += tile.combatBonus + (state.level - 1) * (tile.upgradeCombatBonus || 2);
        }
      }
    });

    // Companion Guild Synergy Bonus (Lonca Sinerjisi)
    let synergyBonus = 0;
    if (companionCount === 2) synergyBonus = 2;
    else if (companionCount === 3) synergyBonus = 5;
    else if (companionCount >= 4) synergyBonus = 9;

    // Item Set Forge Synergy
    if (itemCount >= 2) {
      synergyBonus += (itemCount - 1) * 2;
    }

    if (player.heroClass === 'druid') companionTilesBonus += companionCount;
    const rogueGoldPower = player.heroClass === 'rogue'
      ? Math.min(ROGUE_GOLD_CAP, Math.floor(player.gold / ROGUE_GOLD_DIV)) : 0;
    const total = Math.max(
      1,
      rogueGoldPower +
        player.level +
        player.basePower +
        player.gearPowerBonus +
        itemTilesBonus +
        companionTilesBonus +
        synergyBonus +
        (player.tempPowerDebuff || 0) +
        (player.roundPowerBuff || 0)
    );

    return {
      level: player.level,
      basePower: player.basePower + rogueGoldPower, // shown as 'Sınıf' in the UI breakdown
      gearPowerBonus: player.gearPowerBonus,
      itemTilesBonus,
      companionTilesBonus,
      synergyBonus,
      tempPowerDebuff: player.tempPowerDebuff || 0,
      roundPowerBuff: player.roundPowerBuff || 0,
      total
    };
  }

  getPlayerEscapeBonus(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player) return 0;
    let bonus = player.escapeBonus || 0;
    // Check if player owns Elf Archer Camp (comp_elf)
    if (this.ownsTileBySprite(playerId, 'comp_elf')) {
      bonus += 1;
    }
    // Spirit Guide (comp_spirit) shows the way out
    if (this.ownsTileBySprite(playerId, 'comp_spirit')) {
      bonus += 1;
    }
    return bonus;
  }

  // Bard 'Şöhret': their properties collect 25% more rent
  _ownerTollMul(ownerId) {
    const owner = ownerId ? this.getPlayerById(ownerId) : null;
    return owner && owner.heroClass === 'bard' ? 1.25 : 1;
  }

  // Called after a deed changes hands: a completed colour set gets its own scene and a line in the log.
  _noteSet(tileIndex) {
    const tile = BOARD_TILES[tileIndex];
    const ownerId = this.boardState[tileIndex]?.ownerId;
    if (tile.type !== 'dungeon' || !this.hasFullColorGroup(ownerId, tile.group)) return;
    const owner = this.getPlayerById(ownerId);
    this.lastSet = { seq: (this.lastSet?.seq || 0) + 1, playerId: ownerId, group: tile.group, tileIndex, at: Date.now() };
    this.addLog(`👑 SET TAMAM! **${owner.name}** bu bölgenin bütün tapularını topladı: haraç %50 arttı, canavarlar +4 güç kazandı!`, 'highlight');
  }

  // Called after a deed gained a level: a new castle gets its scene too.
  _noteCastle(tileIndex) {
    const { ownerId, level } = this.boardState[tileIndex], tile = BOARD_TILES[tileIndex];
    if (!this.settings.castles || tile.type !== 'dungeon' || (level !== CASTLE_LEVEL && level !== GREAT_CASTLE_LEVEL)) return;
    const great = level === GREAT_CASTLE_LEVEL;
    this.lastCastle = { seq: (this.lastCastle?.seq || 0) + 1, playerId: ownerId, tileIndex, great, at: Date.now() };
    this.addLog(`🏰 ${great ? 'BÜYÜK KALE' : 'KALE'}! **${this.getPlayerById(ownerId).name}**, **${tile.name}** üzerinde ${great ? 'büyük bir kale' : 'bir kale'} yükseltti: haraç artık ${this.getTileMetrics(tileIndex).toll}G!`, 'highlight');
  }

  _castleToll(level) {
    if (!this.settings.castles || level < CASTLE_LEVEL) return 1;
    return level >= GREAT_CASTLE_LEVEL ? GREAT_CASTLE_TOLL : CASTLE_TOLL;
  }

  hasFullColorGroup(ownerId, group, acquiring = null) {
    if (!ownerId || !group) return false;
    const groupTiles = BOARD_TILES.filter((t) => t.type === 'dungeon' && t.group === group);
    if (groupTiles.length === 0) return false;
    return groupTiles.every(t => t.index === acquiring || this.boardState[t.index]?.ownerId === ownerId);
  }

  priceOf(tile) {
    return Math.round(tile.price * (this.omen?.id === 'market' ? 0.7 : 1));
  }
  upgradeCostOf(tile) {
    return Math.round(tile.upgradeCost * (this.omen?.id === 'market' ? 0.7 : 1));
  }
  _omenToll() {
    return this.omen?.id === 'fog' ? 0.5 : this.omen?.id === 'gold' ? 2 : 1;
  }

  // Calculate toll and monster power for any tile
  getTileMetrics(tileIndex, preview = {}) {
    const tile = BOARD_TILES[tileIndex];
    const state = this.boardState[tileIndex];
    if (!tile || !state) return null;

    const ownerId = preview.ownerId ?? state.ownerId;
    const level = preview.level ?? (state.level || 1);

    if (tile.type === 'dungeon') {
      const fullSet = this.hasFullColorGroup(ownerId, tile.group, tile.index);
      const setMultiplier = fullSet ? 1.5 : 1;
      const toll = Math.round(tile.baseToll * (1 + (level - 1) * 0.65) * this._castleToll(level) * setMultiplier * this._ownerTollMul(ownerId) * this._omenToll());
      const blood = this.omen?.id === 'blood';
      const scaleBonus = (this.monsterScaleBonus || 0) + (blood ? 3 : 0);
      const monsterPower = tile.monster.level + 2 + (level - 1) * 4 + (fullSet ? 4 : 0) + scaleBonus;
      const goldReward = (tile.monster.goldReward + (this.worldLapCount || 0) * 20) * (blood ? 2 : 1);
      return {
        ownerId,
        level,
        fullSet,
        toll,
        monsterPower,
        scaleBonus,
        goldReward,
        price: this.priceOf(tile),
        upgradeCost: this.upgradeCostOf(tile),
        sellValue: Math.round((state.invested || 0) * 0.75)
      };
    }

    if (tile.type === 'item' || tile.type === 'companion') {
      const ownedSameType = BOARD_TILES.filter(
        (t) => t.type === tile.type && ownerId && (t.index === tile.index || this.boardState[t.index]?.ownerId === ownerId)
      ).length;
      const countMultiplier = 1 + Math.max(0, ownedSameType - 1) * 0.35;
      const toll = Math.round(tile.baseToll * (1 + (level - 1) * 0.6) * countMultiplier * this._ownerTollMul(ownerId) * this._omenToll());
      const combatProvided = tile.combatBonus + (level - 1) * (tile.upgradeCombatBonus || 2);
      return {
        ownerId,
        level,
        toll,
        combatProvided,
        price: this.priceOf(tile),
        upgradeCost: this.upgradeCostOf(tile),
        sellValue: Math.round((state.invested || 0) * 0.75)
      };
    }

    return null;
  }

  // Landing rewards and choices resolve before the dragon appears at the end of this turn.
  checkVictory() {
    if (this.status !== 'playing') return false;
    const p = this.getCurrentPlayer();
    if (!p || p.level < this.winLevel) {
      this.finalRound = null;
      return false;
    }
    if (!this.finalRound) {
      this.finalRound = { triggeredById: p.id, triggeredByName: p.name, round: this.round };
      this.addLog(`🐉 **${p.name}** hedef seviyeye ulaştı. Sıranın sonunda Kadim Ejderha bekliyor!`, 'highlight');
    }
    return false;
  }

  startFinalBoss(fighter) {
    const lair = BOARD_TILES.find(t => t.sprite === 'monster_dragon');
    fighter.hp = fighter.maxHp;
    this.startCombat(fighter, {
      ...lair, name: 'Son Geçit', monster: { ...lair.monster, name: 'Kadim Ejderha', goldReward: 300 }
    }, 'final_boss');
    this.addLog('🔥 Kadim Ejderha uyandı! Onu deviren maçı kazanır. Yenilen, hedef seviyenin bir altına döner.', 'highlight');
    return { ok: true, finalBoss: true };
  }

  loseFinalBoss(c) {
    const p = this.getPlayerById(c.fighterId);
    p.tempPowerDebuff = 0;
    p.level = Math.max(1, this.winLevel - 1);
    this.awake ||= { playerId: p.id, at: Date.now() }; // still one level short: the island stays awake
    p.hp = Math.max(p.hp, Math.ceil(p.maxHp * .5));
    this.activeCombat = this.finalRound = null;
    this.phase = 'POST_ACTION';
    this.addLog(`🐉 **${p.name}** geri çekildi. Seviye ${p.level}. Yeniden güçlenip tekrar deneyebilirsin.` +
      this._rewardSaboteurs(c, 0), 'warning');
    return { outcome: 'repelled' };
  }

  claimConquest(playerId) {
    const offer = this.conquest;
    const p = this.getCurrentPlayer();
    if (this.status !== 'playing' || this.phase !== 'POST_ACTION' || !offer ||
        p?.id !== playerId || offer.fighterId !== playerId) return {error:'Fetih fırsatı sona erdi.'};
    const st = this.boardState[offer.tileIndex];
    const owner = this.getPlayerById(offer.ownerId);
    if (!owner || st.ownerId !== owner.id || p.gold < offer.cost) return {error:'Tapu değişti veya altın yetersiz.'};
    this.adjustGold(p, -offer.cost);
    this.adjustGold(owner, offer.cost);
    st.ownerId = p.id;
    st.invested = offer.cost;
    this._clearPropertyOffer(offer.tileIndex);
    this.conquest = null;
    this._noteSet(offer.tileIndex);
    this.addLog(`🏰 **${p.name}** ${BOARD_TILES[offer.tileIndex].name} tapusunu ${owner.name} adlı oyuncudan ${offer.cost}G karşılığında fethetti!`, 'highlight');
    return {ok:true};
  }

  /** Returns what the player could not pay even after selling deeds (0 if everything was covered). */
  adjustGold(player, delta) {
    let unpaid = 0;
    player.gold += delta;
    if (player.gold < 0) {
      // Auto-liquidate lowest property if in debt
      const ownedIndices = Object.keys(this.boardState)
        .map(Number)
        .filter((idx) => this.boardState[idx].ownerId === player.id)
        .sort((a, b) => BOARD_TILES[a].price - BOARD_TILES[b].price);

      while (player.gold < 0 && ownedIndices.length > 0) {
        const sellIdx = ownedIndices.shift();
        const tile = BOARD_TILES[sellIdx];
        const st = this.boardState[sellIdx];
        const refund = Math.round((st.invested || 0) * 0.7);
        st.ownerId = null;
        st.level = 1;
        st.invested = 0;
        this._clearPropertyOffer(sellIdx);
        this._finishPropertyChoice(sellIdx);
        player.gold += refund;
        this.addLog(`💸 ${player.name} borcunu ödemek için ${tile.name} tapusunu ${refund}G karşılığında Loncaya devretti!`, 'warning');
      }

      if (player.gold < 0) {
        unpaid = -player.gold;
        player.gold = 0;
      }
    }
    return unpaid;
  }

  // The receiver gets what was really paid, so a debt nobody can cover does not print gold. Returns that amount.
  _pay(from, to, amount) {
    const paid = amount - this.adjustGold(from, -amount);
    if (to) this.adjustGold(to, paid);
    return paid;
  }

  damagePlayer(player, hpLoss, reason = '') {
    // Check Mithril Armor (item_armor) damage reduction
    let actualLoss = hpLoss;
    if (this.ownsTileBySprite(player.id, 'item_armor')) {
      actualLoss = Math.max(5, Math.round(hpLoss * 0.75));
    }
    player.hp -= actualLoss;
    if (player.hp <= 0) {
      if (this.activeCombat?.mode === 'final_boss' && this.activeCombat.fighterId === player.id) {
        this.loseFinalBoss(this.activeCombat);
        return { fainted:true, actualLoss, combatEnded:true };
      }
      // Come round on the spot. Being sent back to Start used to erase the whole lap on top of the level.
      player.hp = Math.ceil(player.maxHp * 0.6);
      const reviveCost = Math.min(player.gold, 70);
      this.adjustGold(player, -reviveCost);
      const lostLevel = player.level > 1 ? 1 : 0;
      player.level -= lostLevel;
      this.addLog(`💀 ${player.name} bayıldı (${reason})! ${lostLevel ? '-1 Seviye, ' : ''}-${reviveCost}G ve %60 canla ayağa kalktı.`, 'danger');
      if (this.activeCombat && this.activeCombat.fighterId === player.id && this.phase === 'COMBAT_NEGOTIATION') {
        this.addLog(`⚔️ ${player.name} savaş esnasında bayıldı! Savaş yenilgiyle sona erdi.`, 'danger');
        this.activeCombat = null;
        this.phase = 'POST_ACTION';
        return { fainted: true, actualLoss, combatEnded: true };
      }
      return { fainted: true, actualLoss };
    }
    return { fainted: false, actualLoss };
  }

  payJailBail(playerId) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sıra sende değil.' };
    if (!player.inJail) return { error: 'Hapishanede değilsin.' };
    if (player.gold < 60) return { error: 'Kefalet için 60 Altın gerekli.' };

    this.adjustGold(player, -60);
    this.treasurePoolGold += 60;
    player.inJail = false;
    player.jailTurns = 0;
    this.addLog(`🔓 ${player.name} 60 Altın kefalet ödeyerek Zindan Kafesinden çıktı!`, 'info');
    return { ok: true };
  }

  // Always two dice. Only the shackle curse takes one away, for a single throw. In the cage both are thrown
  // (doubles free the hero) and the shackle waits for the first throw outside.
  rollDice(playerId) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sıra sende değil.' };
    if (this.phase !== 'PRE_ROLL') return { error: 'Şu anda zar atılamaz.' };

    const single = Boolean(player.shackled) && !player.inJail;
    if (single) player.shackled = false;
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = single ? 0 : Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2;
    const isDoubles = d1 === d2;
    this.lastDice = [d1, d2];

    // Handle Jail logic
    if (player.inJail) {
      if (isDoubles) {
        player.inJail = false;
        player.jailTurns = 0;
        this.addLog(`🎲 ${player.name} ÇİFT ZAR (${d1}-${d2}) atarak Zindan Kafesinden kurtuldu ve ${sum} kare ilerliyor!`, 'highlight');
      } else {
        player.jailTurns += 1;
        if (player.jailTurns >= 2) {
          const bail = Math.min(player.gold, 50);
          this.adjustGold(player, -bail);
          player.inJail = false;
          player.jailTurns = 0;
          this.addLog(`🎲 ${player.name} (${d1}-${d2}) attı, ${bail}G zorunlu kefalet ödeyip serbest kaldı ve ${sum} kare ilerliyor.`, 'info');
        } else {
          this.addLog(`🔒 ${player.name} (${d1}-${d2}) çift atamadı ve Zindan Kafesinde kaldı!`, 'warning');
          this.phase = 'POST_ACTION';
          return { d1, d2, sum, stayedInJail: true };
        }
      }
    } else if (isDoubles) {
      const bonus = d1 * DOUBLES_GOLD * (this.omen?.id === 'stars' ? 2 : 1);
      this.adjustGold(player, bonus);
      this.addLog(`🎲 **${player.name}** ÇİFT ${d1} attı: +${bonus}G, ${sum} kare ilerledi!`, 'highlight');
    } else {
      this.addLog(single ? `⛓️ ${player.name} pranga yüzünden tek zar attı: ${d1} kare ilerledi.` : `🎲 ${player.name} zar attı: ${d1} + ${d2} = ${sum} kare ilerledi.`, 'info');
    }

    const oldPos = player.position;
    const newPos = (oldPos + sum) % BOARD_TILES.length;
    const passedStart = oldPos + sum >= BOARD_TILES.length;
    player.position = newPos;

    const gotoJailIdx = BOARD_TILES.findIndex((t) => t.subtype === 'gotojail');
    if (passedStart && newPos !== gotoJailIdx) {
      let salary = 200;
      // Fire Fox Companion (comp_fox) bonus
      const foxLevel = this.getOwnedTileLevelBySprite(player.id, 'comp_fox');
      if (foxLevel > 0) {
        salary += 50 * foxLevel;
      }
      if (player.heroClass === 'bard') salary += 40; // Şöhret
      this.adjustGold(player, salary);
      player.hp = Math.min(player.maxHp, player.hp + 30);

      // Character Level Up on Passing Start: Each pass gives +1 Level!
      if (player.level < this.winLevel) {
        player.level += 1;
      }

      // Global Monster Power Scaling: Moderated to +1 per pass (instead of +3)
      this.worldLapCount = (this.worldLapCount || 0) + 1;
      this.monsterScaleBonus = (this.monsterScaleBonus || 0) + 1;
      this.lastWorldScaleEvent = {
        id: 'scale_' + Date.now(),
        playerName: player.name,
        lapCount: this.worldLapCount,
        monsterScaleBonus: this.monsterScaleBonus
      };

      this.addLog(
        `🌟 **${player.name}** Lonca Meydanından geçti! **+1 Seviye Atladı (Seviye ${player.level})**, +${salary} Altın maaş aldı ve +30 Can yeniledi!`,
        'success'
      );
      this.addLog(
        `🔥 KARANLIK UYANIŞ (Kademe ${this.worldLapCount}): **${player.name}** Başlangıç'tan geçtiği için diyardaki **TÜM ZİNDAN YARATIKLARI +1 GÜÇLENDİ** (Toplam Yaratık Güçlenmesi: **+${this.monsterScaleBonus}**)!`,
        'danger'
      );

      this.checkVictory(); // Resolve the landing before the final challenge.
    }

    this.resolveLanding(player, BOARD_TILES[newPos]);
    return { d1, d2, sum, newPos };
  }

  resolveLanding(player, tile) {
    this.pendingChoice = null;

    // Check if player landed on an Unknown Mystery Event spot (❓ subtype 'mystery' or a dynamic Mystery Portal)
    const isStaticMystery = tile.subtype === 'mystery';
    const isDynamicMystery = this.mysteryTiles.includes(tile.index);
    if (isStaticMystery || isDynamicMystery) {
      if (isDynamicMystery) {
        this.mysteryTiles = this.mysteryTiles.filter((idx) => idx !== tile.index);
        this.spawnMysteryTiles();
      }
      this.triggerMysteryEncounter(player, tile, isDynamicMystery && !isStaticMystery);
      return;
    }

    this.resolveTileCore(player, tile);
  }

  triggerMysteryEncounter(player, tile, chainTileAfter = false) {
    const enc = MYSTERY_ENCOUNTERS[Math.floor(Math.random() * MYSTERY_ENCOUNTERS.length)];
    this.phase = 'TILE_CHOICE';
    this.pendingChoice = {
      type: 'mystery_choice',
      tileIndex: tile.index,
      encounter: enc,
      chainTileAfter
    };
    this.lastMysteryEvent = {
      id: 'myst_' + Date.now(),
      tileIndex: tile.index,
      playerName: player.name,
      icon: enc.icon,
      title: enc.title,
      desc: enc.desc,
      color: enc.color,
      stage: 'appeared',
      outcomeText: null
    };
    this.addLog(
      `❓ BİLİNMEYEN OLAY! **${player.name}**, **${tile.name}** üzerinde **${enc.title}** ile karşılaştı!`,
      'highlight'
    );
  }

  resolveTileCore(player, tile) {
    this.pendingChoice = null;

    if (tile.type === 'corner') {
      if (tile.subtype === 'start') {
        this.giveCards(player, 1);
        this.addLog(`🎁 ${player.name} tam Lonca Meydanına indi! Ekstra 1 Hazine Kartı kazandı!`, 'success');
        this.phase = 'POST_ACTION';
      } else if (tile.subtype === 'jail') {
        this.addLog(`👀 ${player.name} Zindan Kafesini dışarıdan ziyaret ediyor.`, 'info');
        this.phase = 'POST_ACTION';
      } else if (tile.subtype === 'tavern') {
        player.hp = Math.min(player.maxHp, player.hp + 35);
        this.addLog(`🍺 ${player.name} Sarhoş Ejderha Hanında dinlendi (+35 Can). İsterse Han Kumarı oynayabilir!`, 'success');
        this.phase = 'TILE_CHOICE';
        this.pendingChoice = {
          type: 'tavern_gamble',
          tileIndex: tile.index,
          title: 'Sarhoş Ejderha Hanı',
          desc: '+35 Can yeniledin! 50 Altın ortaya koyup Han Zar Kumarı (Toplam 7+ gelirse 130 Altın kazanırsın) oynamak ister misin?'
        };
      } else if (tile.subtype === 'gotojail') {
        const jailIdx = BOARD_TILES.findIndex((t) => t.subtype === 'jail');
        player.position = jailIdx >= 0 ? jailIdx : 9;
        player.inJail = true;
        player.jailTurns = 0;
        this.addLog(`🚨 GARDİYAN PUSUSU! ${player.name} yakalandı ve doğrudan Zindan Kafesine atıldı!`, 'danger');
        this.phase = 'POST_ACTION';
      }
      return;
    }

    if (tile.type === 'chest') {
      const bonusGold = 50 + Math.floor(Math.random() * 50);
      this.giveCards(player, 2);
      this.adjustGold(player, bonusGold);
      this.addLog(`👑 ${player.name} Kadim Ganimet Sandığını açtı! +${bonusGold}G ve 2 Kart kazandı!`, 'success');
      this.phase = 'POST_ACTION';
      return;
    }

    if (tile.type === 'trap') {
      const roll = Math.floor(Math.random() * 6) + 1;
      const bonus = this.getPlayerEscapeBonus(player.id);
      const total = roll + bonus;
      if (total >= 4) {
        this.adjustGold(player, 60);
        this.addLog(`🤸 ${player.name} Bıçaklı Tuzaktan çeviklikle sıyrıldı (Zar: ${roll}+${bonus}) ve yerde 60 Altın buldu!`, 'success');
      } else {
        const rawDmg = player.heroClass === 'rogue' ? 15 : 30;
        const { actualLoss } = this.damagePlayer(player, rawDmg, 'Bıçaklı Tuzak');
        const lost = this._pay(player, null, 35);
        this.treasurePoolGold += lost;
        this.addLog(`🩸 ${player.name} Bıçaklı Tuzağa yakalandı (Zar: ${roll})! -${actualLoss} Can ve -${lost} Altın kaybetti.`, 'danger');
      }
      this.phase = 'POST_ACTION';
      return;
    }

    if (tile.type === 'curse') {
      const curse = CURSES_POOL[Math.floor(Math.random() * CURSES_POOL.length)];
      this.phase = 'TILE_CHOICE';
      this.pendingChoice = {
        type: 'curse_altar',
        tileIndex: tile.index,
        curse,
        redirectCost: 75,
        title: `Lanet Sunağı: ${curse.name}`,
        desc: curse.desc
      };
      this.addLog(`🔮 ${player.name} Karanlık Lanet Sunağına bastı: "${curse.name}"! Kendisi çekebilir veya 75G ödeyip bir rakibe yollayabilir!`, 'warning');
      return;
    }

    if (tile.type === 'event') {
      this.triggerRandomEvent(player);
      this.phase = 'POST_ACTION';
      return;
    }

    // Purchasable Tiles: Dungeon, Item, Companion
    const state = this.boardState[tile.index];
    const metrics = this.getTileMetrics(tile.index);

    if (!state.ownerId) {
      // Unowned
      this.phase = 'TILE_CHOICE';
      this.pendingChoice = {
        type: tile.type === 'dungeon' ? 'unowned_dungeon' : 'unowned_asset',
        tileIndex: tile.index,
        price: metrics.price,
        conquestDiscountPrice: Math.round(metrics.price * 0.5),
        reward: tile.type === 'dungeon' ? this.dungeonReward(player.id, tile, metrics) : null,
        hard: this._hardOffer(player.id, tile, metrics),
        metrics
      };
      return;
    }

    if (tile.type === 'dungeon' || state.ownerId === player.id) this._clearPropertyOffer(tile.index);
    if (state.ownerId === player.id) {
      // Landed on own property
      if (state.level < 5 && !player.upgradedThisTurn) {
        this.phase = 'TILE_CHOICE';
        this.pendingChoice = {
          type: 'own_property',
          tileIndex: tile.index,
          upgradeCost: metrics.upgradeCost,
          currentLevel: state.level
        };
      } else {
        if (state.level >= 5) {
          const heal = Math.min(15, player.maxHp - player.hp);
          player.hp += heal;
          this.addLog(`🏰 ${player.name}, ${tile.name} karesinde dinlendi (+${heal} Can).`, 'info');
        }
        this.phase = 'POST_ACTION';
      }
      return;
    }

    // Owned by a Rival!
    const owner = this.getPlayerById(state.ownerId);
    if (tile.type === 'dungeon') {
      // Player can EITHER pay the Safe Passage Toll OR challenge the owner's Dungeon Monster in combat!
      this.phase = 'TILE_CHOICE';
      this.pendingChoice = {
        type: 'rival_dungeon',
        tileIndex: tile.index,
        ownerId: owner.id,
        ownerName: owner.name,
        toll: metrics.toll,
        monsterPower: metrics.monsterPower,
        hard: this._hardOffer(player.id, tile, metrics)
      };
      this.addLog(`⚔️ ${player.name}, ${owner.name} adlı oyuncunun zindanı olan **${tile.name}** (Seviye ${state.level}) karesine geldi! Ya ${metrics.toll}G haraç ödeyecek ya da Canavarla savaşacak!`, 'warning');
    } else {
      // Rival's Item Forge or Companion Sanctuary
      const toll = this._pay(player, owner, metrics.toll);
      owner.stats.tollsCollected += toll;
      const label = tile.type === 'item' ? 'Atölye Kirası' : 'Yoldaş Muhafız Haracı';
      this.addLog(`💰 ${player.name}, ${owner.name} oyuncusunun **${tile.name}** (Sv.${state.level}) karesine geldi ve ${toll} Altın ${label} ödedi!`, 'warning');
      this.phase = 'POST_ACTION';
    }
  }

  triggerRandomEvent(player) {
    const ev = EVENTS_POOL[Math.floor(Math.random() * EVENTS_POOL.length)];
    this.cueRelic(player, ev.id);
    if (ev.type === 'free_upgrade') {
      const myProps = Object.keys(this.boardState)
        .map(Number)
        .filter((idx) => this.boardState[idx].ownerId === player.id && this.boardState[idx].level < 5);
      if (myProps.length > 0) {
        const pick = myProps[Math.floor(Math.random() * myProps.length)];
        this.boardState[pick].level += 1;
        this._clearPropertyOffer(pick);
        this._noteCastle(pick);
        this.addLog(`⚒️ KADER OLAYI (${ev.name}): ${player.name} oyuncusunun **${BOARD_TILES[pick].name}** karesi ÜCRETSİZ Seviye ${this.boardState[pick].level} oldu!`, 'highlight');
      } else {
        this.adjustGold(player, 120);
        this.addLog(`⚒️ KADER OLAYI (${ev.name}): ${player.name} +120 Altın ustalık ödülü kazandı!`, 'success');
      }
    } else if (ev.type === 'collect_from_all') {
      let total = 0;
      this.players.forEach((other) => {
        if (other.id !== player.id) {
          const amt = Math.min(other.gold, ev.amount);
          this.adjustGold(other, -amt);
          total += amt;
        }
      });
      this.adjustGold(player, total);
      player.hp = Math.min(player.maxHp, player.hp + 25);
      this.addLog(`👑 KADER OLAYI (${ev.name}): ${player.name} tüm rakiplerden toplam ${total} Altın topladı ve +25 Can yeniledi!`, 'highlight');
    } else if (ev.type === 'jackpot') {
      const poolBonus = Math.round(this.treasurePoolGold * 0.5);
      this.treasurePoolGold -= poolBonus;
      const gain = ev.gold + poolBonus;
      this.adjustGold(player, gain);
      this.giveCards(player, 1);
      this.addLog(`💎 KADER OLAYI (${ev.name}): ${player.name} +${gain} Altın ve 1 Hazine Kartı kazandı!`, 'highlight');
    } else if (ev.type === 'robinhood') {
      const richest = [...this.players].sort((a, b) => b.gold - a.gold)[0];
      if (richest && richest.id !== player.id && richest.gold >= 50) {
        const steal = Math.min(richest.gold, ev.amount);
        this.adjustGold(richest, -steal);
        this.adjustGold(player, steal);
        this.addLog(`🏹 KADER OLAYI (${ev.name}): En zengin oyuncu ${richest.name}'den ${steal} Altın alınıp ${player.name}'e verildi!`, 'highlight');
      } else {
        this.adjustGold(player, 80);
        this.giveCards(player, 1);
        this.addLog(`🏹 KADER OLAYI (${ev.name}): ${player.name} +80 Altın ve +1 Hazine Kartı kazandı!`, 'success');
      }
    } else if (ev.type === 'level_blessing') {
      this.adjustGold(player, ev.gold);
      if (player.level < this.winLevel - 1) {
        player.level += 1;
        this.addLog(`✨ KADER OLAYI (${ev.name}): ${player.name} +1 Seviye atladı (Seviye ${player.level}) ve +${ev.gold}G buldu!`, 'highlight');
      } else {
        this.adjustGold(player, 100);
        this.addLog(`✨ KADER OLAYI (${ev.name}): ${player.name} +${ev.gold + 100} Altın bilgelik hazinesi buldu!`, 'success');
      }
    }
  }

  curseCost(targetPlayer, curse) {
    const mult = targetPlayer.heroClass === 'paladin' ? 0.5 : 1;
    let gold = curse.goldLoss || 30;
    if (curse.perPropertyTax) {
      const count = Object.values(this.boardState).filter(s => s.ownerId === targetPlayer.id).length;
      gold = Math.max(curse.minGoldLoss, count * curse.perPropertyTax);
    } else if (curse.percentGoldLoss) {
      gold = Math.max(curse.minGoldLoss, targetPlayer.gold * curse.percentGoldLoss);
    }
    const hp = curse.hpLoss || (curse.percentGoldLoss ? 15 : 0);
    return { gold: Math.round(gold * mult), hp: Math.round(hp * mult), power: curse.tempPowerDebuff || 0, shackle: Boolean(curse.oneDie) };
  }

  _cursed(p) { return p.tempPowerDebuff < 0 || Boolean(p.shackled); }
  _liftCurses(p) {
    if (p.tempPowerDebuff < 0) p.tempPowerDebuff = 0;
    p.shackled = false;
  }

  applyCurseToPlayer(targetPlayer, curse) {
    this.cueRelic(targetPlayer, curse.id);
    if (targetPlayer.heroClass === 'paladin') {
      this.addLog(`🛡️ ${targetPlayer.name} (Paladin) Kutsal Kalkanı sayesinde "${curse.name}" lanetinin yarısını savuşturdu!`, 'info');
    }
    const {gold,hp,power,shackle} = this.curseCost(targetPlayer,curse);
    const paid = this._pay(targetPlayer,null,gold);
    this.treasurePoolGold += paid;
    if (hp) this.damagePlayer(targetPlayer,hp,curse.name);
    if (power) targetPlayer.tempPowerDebuff = Math.min(targetPlayer.tempPowerDebuff || 0, power); // never eases a worse one
    if (shackle) targetPlayer.shackled = true;
    const loss = [`-${paid}G`,hp && `-${hp} can`,power && `${power} güç`,shackle && 'sonraki atış tek zar'].filter(Boolean).join(' · ');
    this.addLog(`🔮 ${targetPlayer.name} · ${curse.name} · ${loss}`, 'danger');
  }

  handleTileChoice(playerId, action, payload = {}) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sıra sende değil.' };
    if (this.phase !== 'TILE_CHOICE' || !this.pendingChoice) return { error: 'Aktif bir seçim yok.' };

    const choice = this.pendingChoice;
    const tile = BOARD_TILES[choice.tileIndex];
    const state = this.boardState[choice.tileIndex];

    // 0. Unknown Mystery Encounter Choice (❓ Bilinmeyen Olay)
    if (choice.type === 'mystery_choice') {
      const enc = choice.encounter;
      // Time ran out, too little gold or not one of the options: the harmless way out of this very event.
      const offered = enc.options.some((o) => o.id === action) && (action !== 'buy_relic' || player.gold >= 60);
      if (!offered) action = enc.options.find((o) => o.style === 'success').id;
      let outcomeText = '';
      let teleported = false;

      if (action === 'wish_power') {
        player.gearPowerBonus += 2;
        this.giveCards(player, 1);
        this.damagePlayer(player, 15, 'Cin Bedeli');
        outcomeText = `${player.name} Mutlak Güç diledi! (+2 Kalıcı Savaş Gücü & 1 Kart, -15 Can)`;
      } else if (action === 'wish_wealth') {
        this.adjustGold(player, 150);
        player.hp = Math.min(player.maxHp, player.hp + 25);
        outcomeText = `${player.name} Hazine Yağmuru diledi! (+150 Altın & +25 Can)`;
      } else if (action === 'wish_chaos') {
        const rivals = this.players.filter((p) => p.id !== player.id).sort((a, b) => b.gold - a.gold);
        const victim = rivals[0];
        const stolen = victim ? Math.min(victim.gold, 75) : 50;
        if (victim) this.adjustGold(victim, -stolen);
        this.adjustGold(player, stolen);
        this.treasurePoolGold += 50;
        outcomeText = `${player.name} Kaos diledi! ${victim ? victim.name : 'Gölge'} kesesinden +${stolen}G aldı!`;
      } else if (action === 'jump_portal') {
        const unowned = Object.keys(this.boardState)
          .map(Number)
          .filter((idx) => !this.boardState[idx].ownerId);
        const dest = unowned.length > 0 ? unowned[Math.floor(Math.random() * unowned.length)] : 0;
        player.position = dest;
        this.adjustGold(player, 120);
        teleported = true;
        outcomeText = `${player.name} Portala atladı! **${BOARD_TILES[dest].name}** karesine ışınlandı ve +120 Altın buldu!`;
      } else if (action === 'absorb_portal') {
        this.giveCards(player, 1);
        player.hp = Math.min(player.maxHp, player.hp + 35);
        this.adjustGold(player, 65);
        outcomeText = `${player.name} Portal enerjisini emdi! (+1 Hazine Kartı, +35 Can & +65 Altın)`;
      } else if (action === 'force_open') {
        if (Math.random() < 0.65) {
          this.adjustGold(player, 210);
          this.giveCards(player, 2);
          outcomeText = `EFSANEVİ HAZİNE! ${player.name} Taklitçi Sandığı alt etti (+210 Altın & 2 Hazine Kartı)!`;
        } else {
          this.damagePlayer(player, 25, 'Taklitçi Sandık');
          this.adjustGold(player, 70);
          outcomeText = `TAKLİTÇİ ISIRDI! ${player.name} -25 Can kaybetti ama içinden +70 Altın kurtardı!`;
        }
      } else if (action === 'feed_mimic') {
        this.adjustGold(player, 85);
        this.giveCards(player, 1);
        outcomeText = `${player.name} Taklitçi Sandığı yemle kandırdı (+85 Altın & 1 Hazine Kartı)!`;
      } else if (action === 'card_sun') {
        this.adjustGold(player, 160);
        this._liftCurses(player);
        player.hp = Math.min(player.maxHp, player.hp + 20);
        outcomeText = `☀️ Güneş Kartı: ${player.name} +160 Altın kazandı ve tüm lanetlerden arındı!`;
      } else if (action === 'card_star') {
        this.giveCards(player, 2);
        player.hp = Math.min(player.maxHp, player.hp + 30);
        outcomeText = `⭐ Yıldız Kartı: ${player.name} 2 Hazine Kartı çekti ve +30 Can yeniledi!`;
      } else if (action === 'card_devil') {
        if (Math.random() < 0.6) {
          if (player.level < this.winLevel - 1) {
            player.level += 1;
            outcomeText = `😈 Şeytanın Lütfu! ${player.name} anında **Seviye ${player.level}** oldu!`;
          } else {
            this.adjustGold(player, 220);
            outcomeText = `😈 Şeytanın Serveti! ${player.name} +220 Altın kazandı!`;
          }
        } else {
          this.damagePlayer(player, 20, 'Şeytan Kartı');
          this.adjustGold(player, 60);
          outcomeText = `😈 Şeytanın Oyunu! ${player.name} -20 Can kaybetti ama +60 Altın aldı.`;
        }
      } else if (action === 'take_trial') {
        const roll = Math.floor(Math.random() * 6) + 1;
        if (roll >= 4) {
          player.gearPowerBonus += 2;
          this.adjustGold(player, 130);
          outcomeText = `⚡ Sınav Başarılı (Zar: ${roll})! ${player.name} +2 Kalıcı Savaş Gücü ve +130 Altın kazandı!`;
        } else {
          this.damagePlayer(player, 20, 'Kadim Sınav');
          this.adjustGold(player, 60);
          outcomeText = `⚡ Sınav Zorladı (Zar: ${roll})! ${player.name} -20 Can kaybetti ama +60 Altın teselli ödülü aldı.`;
        }
      } else if (action === 'pray_shrine') {
        player.hp = Math.min(player.maxHp, player.hp + 40);
        this.adjustGold(player, 75);
        outcomeText = `🙏 Kadim Ruhlar kutsadı: ${player.name} +40 Can ve +75 Altın kazandı!`;
      } else if (action === 'buy_relic') {
        this.adjustGold(player, -60);
        player.gearPowerBonus += 2;
        this.giveCards(player, 1);
        outcomeText = `💎 ${player.name} Kaos Tüccarından Kadim Tılsım aldı (+2 Kalıcı Güç & 1 Kart)!`;
      } else {
        this.adjustGold(player, 110);
        player.hp = Math.min(player.maxHp, player.hp + 35);
        outcomeText = `🧪 ${player.name} Gizemli İksiri içti (+110 Altın & +35 Can)!`;
      }

      this.lastMysteryEvent = {
        id: 'myst_res_' + Date.now(),
        tileIndex: tile.index,
        playerName: player.name,
        icon: enc.icon,
        title: enc.title,
        desc: outcomeText,
        color: enc.color,
        stage: 'resolved',
        outcomeText
      };
      this.addLog(`✨ GİZEM SONUCU (${enc.title}): ${outcomeText}`, 'success');
      this.pendingChoice = null;

      if (teleported) {
        this.resolveTileCore(player, BOARD_TILES[player.position]);
        return { ok: true };
      }
      if (choice.chainTileAfter) {
        this.resolveTileCore(player, tile);
        return { ok: true };
      }
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 1. Tavern Gamble
    if (choice.type === 'tavern_gamble') {
      if (action === 'gamble' && player.gold >= 50) {
        this.adjustGold(player, -50);
        const r1 = Math.floor(Math.random() * 6) + 1;
        const r2 = Math.floor(Math.random() * 6) + 1;
        if (r1 + r2 >= 7) {
          this.adjustGold(player, 130);
          this.addLog(`🎲 HAN KUMARI: ${player.name} (${r1}+${r2}=${r1 + r2}) attı ve 130 Altın kazandı! (Net +80G)`, 'success');
        } else {
          this.treasurePoolGold += 50;
          this.addLog(`🍺 HAN KUMARI: ${player.name} (${r1}+${r2}=${r1 + r2}) attı ve 50 Altın kaybetti!`, 'warning');
        }
      }
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 2. Curse Altar
    if (choice.type === 'curse_altar') {
      if (action === 'redirect' && payload.targetPlayerId && player.gold >= choice.redirectCost) {
        const target = this.getPlayerById(payload.targetPlayerId);
        if (target && target.id !== player.id) {
          this.adjustGold(player, -choice.redirectCost);
          this.treasurePoolGold += choice.redirectCost;
          this.addLog(`😈 ${player.name} 75 Altın ödeyerek "${choice.curse.name}" lanetini **${target.name}** üzerine musallat etti!`, 'highlight');
          this.applyCurseToPlayer(target, choice.curse);
          this.pendingChoice = null;
          this.phase = 'POST_ACTION';
          return { ok: true };
        }
      }
      this.applyCurseToPlayer(player, choice.curse);
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 3. Unowned Item or Companion
    if (choice.type === 'unowned_asset') {
      if (action === 'buy') {
        const price = this.priceOf(tile);
        if (player.gold < price) return { error: 'Yeterli altının yok!' };
        this.adjustGold(player, -price);
        state.ownerId = player.id;
        state.level = 1;
        state.invested = price;
        if (tile.type === 'item') this.cueRelic(player, tile.sprite);
        const tag = tile.type === 'item' ? '⚔️ EŞYA KUŞANILDI' : '🐾 YOLDAŞ KATILDI';
        this.addLog(`${tag}: ${player.name}, **${tile.name}** karesini ${price} Altına satın aldı! (+${tile.combatBonus} Savaş Gücü)`, 'success');
      } else {
        this.addLog(`${player.name}, ${tile.name} karesini satın almadan geçti.`, 'info');
      }
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 4. Unowned Dungeon: Buy directly, Fight Monster to Conquer, or Pass
    if (choice.type === 'unowned_dungeon') {
      if (action === 'buy') {
        const price = this.priceOf(tile);
        if (player.gold < price) return { error: 'Yeterli altının yok!' };
        this.adjustGold(player, -price);
        state.ownerId = player.id;
        state.level = 1;
        state.invested = price;
        this.addLog(`🏰 ZİNDAN TAPUSU: ${player.name}, **${tile.name}** zindanını ${price} Altına doğrudan satın aldı!`, 'success');
        this._noteSet(tile.index);
        this.pendingChoice = null;
        this.phase = 'POST_ACTION';
        return { ok: true };
      }
      if (action === 'fight' || (action === 'fight_hard' && choice.hard)) {
        this.pendingChoice = null;
        this.startCombat(player, tile, 'unowned_conquest', action === 'fight_hard');
        return { ok: true };
      }
      this.addLog(`${player.name}, ${tile.name} zindanına girmemeyi seçti.`, 'info');
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 5. Own Property Upgrade on Landing
    if (choice.type === 'own_property') {
      if (action === 'upgrade') {
        const res = this.upgradeProperty(player.id, tile.index);
        if (res.error) return res;
      }
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
      return { ok: true };
    }

    // 6. Rival Dungeon: Pay Toll or Fight Owner's Monster!
    if (choice.type === 'rival_dungeon') {
      const owner = this.getPlayerById(choice.ownerId);
      if (action === 'pay_toll') {
        const toll = this._pay(player, owner, choice.toll);
        if (owner) owner.stats.tollsCollected += toll;
        this.addLog(`💸 ${player.name}, ${owner ? owner.name : 'Zindan'} efendisine ${toll} Altın geçiş haracı ödedi.`, 'warning');
        this.pendingChoice = null;
        this.phase = 'POST_ACTION';
        return { ok: true };
      }
      if (action === 'fight' || (action === 'fight_hard' && choice.hard)) {
        this.pendingChoice = null;
        this.startCombat(player, tile, 'rival_challenge', action === 'fight_hard');
        return { ok: true };
      }
    }

    return { error: 'Geçersiz seçim.' };
  }

  // ==================== HERO ACTIVE CLASS SKILL ====================

  useClassSkill(playerId) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getPlayerById(playerId);
    if (!player) return { error: 'Oyuncu bulunamadı.' };
    if (player.skillUsedThisTurn) return { error: 'Sınıf yeteneğini bu turda zaten kullandın!' };

    const inCombat = this.phase === 'COMBAT_NEGOTIATION' && this.activeCombat;
    const isMyTurn = this.getCurrentPlayer()?.id === playerId;

    const isFighterOrHelper = inCombat && (
      this.activeCombat.fighterId === playerId ||
      (this.activeCombat.helpers || []).some((h) => h.helperId === playerId) ||
      this.activeCombat.helperId === playerId
    );

    if (!isMyTurn && !isFighterOrHelper) {
      return { error: 'Sınıf yeteneğini sadece kendi turunda veya aktif savaşçıyken kullanabilirsin!' };
    }

    if (player.heroClass === 'warrior') {
      if (player.hp <= 20) return { error: 'Savaş Narası için en az 21 Can gerekli!' };
      player.hp -= 15;
      player.skillUsedThisTurn = true;
      if (inCombat) {
        this.activeCombat.heroCardBuffs += 4;
        this.activeCombat.interventions.push({
          playerName: player.name,
          type: 'buff',
          text: `${player.name} Savaş Narası attı (-15 Can -> Bu Savaşta +4 Güç)!`
        });
        this.addLog(`🔥 SINIF YETENEĞİ (Savaş Narası): **${player.name}** öfkeyle kükredi! (-15 Can, Bu Savaşta +4 Güç!)`, 'highlight');
      } else {
        this.adjustGold(player, 45);
        player.roundPowerBuff = (player.roundPowerBuff || 0) + 3;
        this.addLog(`🔥 SINIF YETENEĞİ (Savaş Narası): **${player.name}** savaş narası attı! (-15 Can, +45G ve herkes turunu tamamlayana kadar geçerli +3 Savaş Gücü!)`, 'highlight');
      }
      return { ok: true };
    }

    if (player.heroClass === 'mage') {
      if (player.gold < 40) return { error: 'Arkana Kehaneti için 40 Altın gerekli!' };
      this.adjustGold(player, -40);
      player.skillUsedThisTurn = true;
      if (inCombat) {
        this.activeCombat.heroRoll = 6;
        this.activeCombat.heroCardBuffs += 2;
        this.activeCombat.interventions.push({
          playerName: player.name,
          type: 'buff',
          text: `${player.name} Arkana Kehaneti ile savaş zarını 6 yaptı ve +2 Güç ekledi!`
        });
        this.addLog(`🔮 SINIF YETENEĞİ (Arkana Kehaneti): **${player.name}** zamanı büktü! Savaş zarı **6** oldu ve +2 Güç kazandı!`, 'highlight');
      } else {
        this.giveCards(player, 1);
        this.addLog(`🔮 SINIF YETENEĞİ (Arkana Kehaneti): **${player.name}** 40G harcayarak hiçlikten 1 Kart çağırdı!`, 'highlight');
      }
      return { ok: true };
    }

    if (player.heroClass === 'rogue') {
      player.skillUsedThisTurn = true;
      const rivals = this.players.filter((p) => p.id !== player.id && p.gold > 0).sort((a, b) => b.gold - a.gold);
      let stolen = 0;
      let victimName = 'Lonca Kasası';
      if (rivals.length > 0) {
        const target = rivals[0];
        stolen = Math.min(target.gold, 45);
        this.adjustGold(target, -stolen);
        this.adjustGold(player, stolen);
        victimName = target.name;
      } else {
        stolen = 35;
        this.adjustGold(player, stolen);
      }
      if (inCombat) {
        this.activeCombat.heroCardBuffs += 2;
        this.activeCombat.interventions.push({
          playerName: player.name,
          type: 'buff',
          text: `${player.name} Gölge Hamlesi ile +2 Güç kazandı ve ${stolen}G çaldı!`
        });
      }
      this.addLog(`🗡️ SINIF YETENEĞİ (Yankesici Gölge): **${player.name}**, **${victimName}** kesesinden ${stolen} Altın sızdırdı${inCombat ? ' ve savaşta +2 Güç aldı' : ''}!`, 'highlight');
      return { ok: true };
    }

    if (player.heroClass === 'paladin') {
      if (player.gold < 30) return { error: 'Güneş Kutsaması için 30 Altın adak gerekli!' };
      this.adjustGold(player, -30);
      player.skillUsedThisTurn = true;
      player.hp = Math.min(player.maxHp, player.hp + 40);
      this._liftCurses(player);
      if (inCombat) {
        this.activeCombat.heroCardBuffs += 3;
        this.activeCombat.interventions.push({
          playerName: player.name,
          type: 'buff',
          text: `${player.name} Güneş Kutsaması ile +40 Can ve +3 Savaş Gücü kazandı!`
        });
      }
      this.addLog(`☀️ SINIF YETENEĞİ (Güneş Kutsaması): **${player.name}** +40 Can yeniledi, lanetleri sildi${inCombat ? ' ve savaşa +3 Kutsal Güç ekledi' : ''}!`, 'highlight');
      return { ok: true };
    }

    if (player.heroClass === 'necromancer') {
      if (player.hp <= 20) return { error: 'Ölüyü Kaldır için en az 21 Can gerekli!' };
      player.hp -= 15;
      player.skillUsedThisTurn = true;
      if (inCombat) {
        this._summonInto(this.activeCombat, player, 'monster_skeleton');
        this.activeCombat.interventions.push({ playerName: player.name, type: 'buff', text: `${player.name} bir iskelet asker kaldırdı!` });
        this.addLog(`💀 SINIF YETENEĞİ (Ölüyü Kaldır): **${player.name}** toprağın altından bir **İskelet Asker** kaldırdı, yanında savaşacak! (-15 Can)`, 'highlight');
      } else {
        this.giveCards(player, 1);
        this.addLog(`💀 SINIF YETENEĞİ (Mezar Soygunu): **${player.name}** eski bir mezardan 1 Hazine Kartı çıkardı! (-15 Can)`, 'highlight');
      }
      return { ok: true };
    }

    if (player.heroClass === 'ranger') {
      if (player.gold < 25) return { error: 'Tuzak Kur için 25 Altın gerekli!' };
      this.adjustGold(player, -25);
      player.skillUsedThisTurn = true;
      if (inCombat) {
        this.activeCombat.monsterCardBuffs -= 3;
        this.activeCombat.heroCardBuffs += 1;
        this.activeCombat.interventions.push({ playerName: player.name, type: 'buff', text: `${player.name} canavara tuzak kurdu (-3 Güç)!` });
        this.addLog(`🪤 SINIF YETENEĞİ (Tuzak Kur): **${player.name}** canavarın yoluna tuzak kurdu! Canavar -3 Güç, kahraman +1 Güç.`, 'highlight');
      } else {
        this.adjustGold(player, 85);
        player.hp = Math.min(player.maxHp, player.hp + 15);
        this.addLog(`🦌 SINIF YETENEĞİ (Av): **${player.name}** ormanda avlandı: +85 Altın, +15 Can! (25G tuzak masrafı)`, 'highlight');
      }
      return { ok: true };
    }

    if (player.heroClass === 'druid') {
      if (player.gold < 30) return { error: 'Yaban Çağrısı için 30 Altın gerekli!' };
      this.adjustGold(player, -30);
      player.skillUsedThisTurn = true;
      player.hp = Math.min(player.maxHp, player.hp + 20);
      if (inCombat) {
        this._summonInto(this.activeCombat, player, 'monster_wolf');
        this.activeCombat.interventions.push({ playerName: player.name, type: 'buff', text: `${player.name} bir yaban kurdu çağırdı!` });
        this.addLog(`🐺 SINIF YETENEĞİ (Yaban Çağrısı): **${player.name}** ormandan bir **Yaban Kurdu** çağırdı ve +20 Can yeniledi!`, 'highlight');
      } else {
        this._liftCurses(player);
        player.hp = Math.min(player.maxHp, player.hp + 20);
        this.addLog(`🌿 SINIF YETENEĞİ (Doğanın Şifası): **${player.name}** +40 Can yeniledi ve lanetlerden arındı!`, 'highlight');
      }
      return { ok: true };
    }

    if (player.heroClass === 'bard') {
      if (player.gold < 35) return { error: 'İlham Şarkısı için 35 Altın gerekli!' };
      this.adjustGold(player, -35);
      player.skillUsedThisTurn = true;
      if (inCombat) {
        const c = this.activeCombat;
        c.heroCardBuffs += 3;
        if (c.units) c.units.filter((u) => u.side === 'hero' && u.alive).forEach((u) => this._uHeal(c, u, 12));
        c.interventions.push({ playerName: player.name, type: 'buff', text: `${player.name} İlham Şarkısı söyledi (+3 Güç)!` });
        this.addLog(`🎵 SINIF YETENEĞİ (İlham Şarkısı): **${player.name}** savaş şarkısı söyledi! Kahraman tarafı +3 Güç${c.units ? ' ve +12 Can' : ''}!`, 'highlight');
      } else {
        let total = 0;
        this.players.filter((o) => o.id !== player.id).forEach((o) => {
          const amt = Math.min(o.gold, 25);
          this.adjustGold(o, -amt);
          total += amt;
        });
        this.adjustGold(player, total);
        this.addLog(`🎵 SINIF YETENEĞİ (Konser): **${player.name}** meydanda konser verdi, herkes bahşiş attı: +${total} Altın!`, 'highlight');
      }
      return { ok: true };
    }

    return { error: 'Bilinmeyen sınıf.' };
  }

  // ==================== PROPERTY SELL & PLAYER TRADING ====================

  _finishPropertyChoice(index) {
    if (this.pendingChoice?.type === 'own_property' && this.pendingChoice.tileIndex === index) {
      this.pendingChoice = null;
      this.phase = 'POST_ACTION';
    }
  }

  // A quote belongs to this level and owner. Never carry one through an upgrade or sale.
  _clearPropertyOffer(index) {
    const t = this.pendingTrade;
    if (t && (t.tileIndex === index || t.giveTileIndex === index)) this.pendingTrade = null;
  }

  sellProperty(playerId, tileIndex) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sadece kendi turunda satış yapabilirsin.' };
    if (!['PRE_ROLL', 'POST_ACTION', 'TILE_CHOICE'].includes(this.phase)) {
      return { error: 'Şu anda satış yapılamaz.' };
    }

    const tile = BOARD_TILES[tileIndex];
    const state = this.boardState[tileIndex];
    if (!tile || !state || state.ownerId !== playerId) {
      return { error: 'Bu arazi sana ait değil.' };
    }

    const sellValue = Math.round((state.invested || 0) * 0.75);

    state.ownerId = null;
    state.level = 1;
    state.invested = 0;
    this._finishPropertyChoice(tileIndex);
    this._clearPropertyOffer(tileIndex);
    this.adjustGold(player, sellValue);

    this.addLog(
      `💰 TAPU SATIŞI: **${player.name}**, **${tile.name}** tapusunu Loncaya **${sellValue} Altın** karşılığında sattı.`,
      'warning'
    );
    return { ok: true, sellValue };
  }

  tradePrice(tileIndex) {
    const tile = BOARD_TILES[tileIndex];
    const st = this.boardState[tileIndex];
    const full = tile.type === 'dungeon' && this.hasFullColorGroup(st.ownerId, tile.group);
    return Math.max(40, Math.round((tile.price + (st.level - 1) * tile.upgradeCost) * (full ? 1.55 : 1.25)));
  }

  _propertyInUse(index) {
    return this.activeCombat?.tileIndex === index || this.pendingChoice?.tileIndex === index || this.conquest?.tileIndex === index;
  }

  // What a deed is worth to whoever receives it: the last deed of a set is worth much more.
  deedValue(tileIndex, receiverId) {
    const tile = BOARD_TILES[tileIndex];
    const base = tile.price + (this.boardState[tileIndex].level - 1) * tile.upgradeCost;
    return Math.round(base * (this.completesSet(receiverId, tileIndex) ? 1.6 : 1));
  }

  completesSet(playerId, tileIndex) {
    const tile = BOARD_TILES[tileIndex];
    return tile.type === 'dungeon' && this.boardState[tileIndex].ownerId !== playerId && this.hasFullColorGroup(playerId, tile.group, tileIndex);
  }

  _settleTrade(buyer, seller, tileIndex, gold, giveTileIndex) {
    if (gold > 0) {
      this.adjustGold(buyer, -gold);
      this.adjustGold(seller, gold);
    }
    const st = this.boardState[tileIndex];
    st.ownerId = buyer.id;
    // In a swap each deed keeps the gold already put into it, so selling it later cannot print money.
    if (giveTileIndex === null) st.invested = gold;
    else this.boardState[giveTileIndex].ownerId = seller.id;
    for (const i of [tileIndex, giveTileIndex]) {
      if (i === null) continue;
      this._clearPropertyOffer(i);
      this._finishPropertyChoice(i);
      this._noteSet(i);
    }
  }

  // giveTileIndex: a deed of the buyer that changes hands along with the gold
  proposeTrade(buyerId, tileIndex, offerGold, giveTileIndex = null) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    if (this.pendingTrade) return { error: 'Bekleyen bir ticaret teklifi var.' };
    const buyer = this.getPlayerById(buyerId);
    if (!buyer) return { error: 'Oyuncu bulunamadı.' };
    if (!Number.isFinite(Number(tileIndex)) || !Number.isFinite(Number(offerGold))) {
      return { error: 'Geçersiz ticaret teklifi.' };
    }
    tileIndex = Number(tileIndex);
    if (this._propertyInUse(tileIndex)) {
      return { error: 'Bu karedeki işlem bitince teklif verebilirsin.' };
    }
    const tile = BOARD_TILES[tileIndex];
    const state = this.boardState[tileIndex];
    if (!tile || !state || !state.ownerId) return { error: 'Bu arazi sahipsiz.' };
    if (state.ownerId === buyerId) return { error: 'Bu arazi zaten senin!' };

    const swap = giveTileIndex !== null && giveTileIndex !== undefined;
    const give = swap ? Number(giveTileIndex) : null;
    if (swap && (this.boardState[give]?.ownerId !== buyerId || this._propertyInUse(give))) {
      return { error: 'Karşılığında vereceğin tapu şu anda takas edilemez.' };
    }
    const amount = Math.round(Number(offerGold) || 0);
    if (amount < 0 || (!swap && amount < 40)) return { error: 'En az 40 Altın teklif etmelisin.' };
    if (buyer.gold < amount) return { error: 'Teklif ettiğin kadar altının yok!' };

    const seller = this.getPlayerById(state.ownerId);
    if (!seller) return { error: 'Arazi sahibi bulunamadı.' };

    const minAcceptByBot = this.tradePrice(tileIndex);

    // If Seller is a Bot, evaluate immediately!
    if (seller.isBot) {
      if (amount + (swap ? this.deedValue(give, seller.id) : 0) >= minAcceptByBot) {
        this.addLog(
          swap ? `🤝 TAKAS! **${buyer.name}**, ${BOARD_TILES[give].name}${amount ? ` ve ${amount}G` : ''} vererek **${seller.name}** oyuncusundan **${tile.name}** tapusunu aldı!`
            : `🤝 TİCARET ANLAŞMASI! **${buyer.name}**, **${seller.name}** oyuncusundan **${tile.name}** (Sv.${state.level}) tapusunu **${amount} Altın** ödeyerek satın aldı!`,
          'highlight'
        );
        this._settleTrade(buyer, seller, tileIndex, amount, give);
        return { ok: true, accepted: true };
      } else {
        this.addLog(
          `❌ TİCARET REDDİ: **${seller.name}**, ${buyer.name}'in **${tile.name}** için yaptığı ${amount}G teklifi reddetti! (En az ~${minAcceptByBot}G istiyor)`,
          'warning'
        );
        return { ok: true, accepted: false, minWanted: minAcceptByBot };
      }
    }

    // Human seller -> store pendingTrade
    this.pendingTrade = {
      id: 'trade_' + Date.now(),
      buyerId: buyer.id,
      buyerName: buyer.name,
      sellerId: seller.id,
      sellerName: seller.name,
      tileIndex: tile.index,
      tileName: tile.name,
      tileLevel: state.level,
      offerGold: amount,
      round: this.round,
      giveTileIndex: give,
      giveTileLevel: swap ? this.boardState[give].level : null,
      // what the deal does to both colour sets, so the seller can judge it at a glance
      completesBuyerSet: this.completesSet(buyer.id, tileIndex),
      completesSellerSet: swap && this.completesSet(seller.id, give)
    };
    this.addLog(
      `📜 TİCARET TEKLİFİ: **${buyer.name}**, **${seller.name}** oyuncusunun **${tile.name}** tapusu için ${swap ? `**${BOARD_TILES[give].name}**${amount ? ` + **${amount} Altın**` : ''}` : `**${amount} Altın**`} teklif etti!`,
      'info'
    );
    return { ok: true, pending: true };
  }

  cancelTrade(buyerId, tradeId) {
    const trade = this.pendingTrade;
    if (!trade || trade.buyerId !== buyerId || tradeId !== trade.id) return {error:'Geçerli bir teklifin yok.'};
    this.pendingTrade = null;
    this.addLog(`**${trade.buyerName}**, ${trade.tileName} teklifini geri çekti.`, 'info');
    return {ok:true};
  }

  respondTrade(sellerId, accept, tradeId = this.pendingTrade?.id) {
    if (!this.pendingTrade) return { error: 'Aktif ticaret teklifi yok.' };
    const t = this.pendingTrade;
    if (t.id !== tradeId) return {error:'Teklif değişti.'};
    if (t.sellerId !== sellerId) return { error: 'Bu teklif sana yapılmadı.' };

    const buyer = this.getPlayerById(t.buyerId);
    const seller = this.getPlayerById(t.sellerId);
    const state = this.boardState[t.tileIndex];

    this.pendingTrade = null;

    if (!accept) {
      this.addLog(`❌ **${seller ? seller.name : 'Satıcı'}**, **${buyer ? buyer.name : 'Alıcı'}** oyuncusunun ${t.tileName} için yaptığı ${t.offerGold}G teklifi reddetti.`, 'warning');
      return { ok: true, accepted: false };
    }

    if (!buyer || !seller || buyer.gold < t.offerGold || state.ownerId !== seller.id || state.level !== t.tileLevel || this._propertyInUse(t.tileIndex) ||
        (t.giveTileIndex !== null && (this.boardState[t.giveTileIndex].ownerId !== buyer.id || this.boardState[t.giveTileIndex].level !== t.giveTileLevel || this._propertyInUse(t.giveTileIndex)))) {
      return { error: 'Ticaret koşulları artık geçerli değil.' };
    }

    this.addLog(
      t.giveTileIndex === null
        ? `🤝 TİCARET TAMAMLANDI! **${buyer.name}**, **${seller.name}** oyuncusundan **${t.tileName}** tapusunu **${t.offerGold} Altına** devraldı!`
        : `🤝 TAKAS TAMAMLANDI! **${buyer.name}** ile **${seller.name}**, **${t.tileName}** ve **${BOARD_TILES[t.giveTileIndex].name}** tapularını değişti!`,
      'highlight'
    );
    this._settleTrade(buyer, seller, t.tileIndex, t.offerGold, t.giveTileIndex);
    return { ok: true, accepted: true };
  }

  // ==================== COMBAT & NEGOTIATION ====================

  dungeonReward(fighterId, tile, metrics, elite = false) {
    const win = rulesFor(tile.sprite).win || {};
    const monster = {
      goldReward: Math.round(metrics.goldReward * (win.goldMul || 1) * (elite ? ELITE.gold : 1)),
      treasureDraws: tile.monster.treasureDraws + (elite ? ELITE.cards : 0)
    };
    const payout = this.calculateHelperPayouts({ fighterId, monster }, []);
    return { gold: payout.monsterGold, cards: payout.monsterCards + (win.cards || 0), levels: (win.levels || 1) + (elite ? ELITE.levels : 0) };
  }

  _hardOffer(fighterId, tile, metrics) {
    if (!this.settings.eliteFights || tile.type !== 'dungeon') return null;
    return { power: elitePower(metrics.monsterPower), reward: this.dungeonReward(fighterId, tile, metrics, true) };
  }

  startCombat(fighter, tile, mode = 'unowned_conquest', elite = false) {
    const final = mode === 'final_boss';
    const state = this.boardState[tile.index];
    const metrics = final ? { monsterPower: 12 + Math.ceil(this.winLevel * .8), goldReward: 300 } : this.getTileMetrics(tile.index);
    if (elite) Object.assign(metrics, { monsterPower: elitePower(metrics.monsterPower), goldReward: metrics.goldReward * ELITE.gold });
    const owner = !final && state.ownerId ? this.getPlayerById(state.ownerId) : null;
    const rules = final ? {attack:'boss', win:{text:'Şampiyonluk'}} : rulesFor(tile.sprite);
    const boss = rules.attack === 'boss';
    const hp = final ? 56 + 8 * this.winLevel : Math.round((MONSTER_HP_BASE + metrics.monsterPower * MONSTER_HP_PER_POWER) * (elite ? ELITE.hp : 1));

    // Fighter rolls a 1d6 Combat Spark roll (+1 if owning Shadow Dagger)
    const daggerBonus = this.ownsTileBySprite(fighter.id, 'item_dagger') ? 1 : 0;
    const heroRoll = Math.min(6, Math.floor(Math.random() * 6) + 1 + daggerBonus);
    // Check if Fighter owns Dwarf Berserker (comp_dwarf)
    const dwarfBonus = this.getOwnedTileLevelBySprite(fighter.id, 'comp_dwarf');

    const humanCount = this.players.filter((p) => !p.isBot).length;
    const negotiationDurationMs = councilDuration(humanCount, fighter.isBot, final);
    const startedAt = Date.now();
    this.activeCombat = {
      id: 'combat_' + Date.now() + '_' + (++this.combatSerial),
      mode, boss, elite, lateCards: [],
      feast: final && this.settings.dragonFeast ? { ...FEED, fed: {}, gear: FINAL_GEAR, bought: {} } : null, supportPercent: SUPPORT_PERCENT,
      againstLeader: final || this.players.every(p=>p===fighter || fighter.level>p.level),
      stage: 'OTHERS_INTERVENTION', // Other players directly propose support offers or sabotage!
      helpRequested: true,
      helpOffers: [], // [{ helperId, helperName, helperPower, goldPercent, cardCount, sprite, color }]
      tileIndex: tile.index,
      tileName: tile.name,
      ownerId: owner ? owner.id : null,
      ownerName: owner ? owner.name : null,
      fighterId: fighter.id,
      fighterName: fighter.name,
      helpers: [], // Multi-helper array: [{ helperId, helperName, helperPower, goldPercent, cardCount, sprite, color }]
      helperId: null, // backwards compatibility
      helperName: null,
      offer: {
        goldPercent: 50,
        cardCount: 1
      },
      heroRoll,
      dwarfBonus,
      // --- turn-based battle state ---
      round: 1,
      maxRounds: final && this.settings.dragonPhases ? FINAL_MAX_ROUNDS : COMBAT_MAX_ROUNDS,
      dragonPhase: final && this.settings.dragonPhases ? 1 : 0,
      monsterMaxHp: hp,
      monsterHp: hp,
      nextActionAt: startedAt + negotiationDurationMs,
      lastActionAt: Date.now(),
      skillCooldowns: {}, // playerId -> { skillId: first round it is usable again }
      helperActedRound: {}, // playerId -> round in which the helper last cast a skill
      poison: { dmg: 0, rounds: 0 },
      pendingShield: false,
      pendingStun: false,
      lastRound: null,
      roundLog: [],
      heroCardBuffs: 0,
      monsterBasePower: metrics.monsterPower,
      monsterCardBuffs: 0,
      bonusGoldFromCards: 0,
      extraCardsFromBuffs: 0,
      extraBadGoldFromSabotage: 0,
      monster: {
        ...tile.monster,
        ...(elite && { name: `Altın ${tile.monster.name}`, treasureDraws: tile.monster.treasureDraws + ELITE.cards }),
        goldReward: Math.round((metrics.goldReward || tile.monster.goldReward) * (rules.win?.goldMul || 1)),
        sprite: tile.sprite,
        rules
      },
      saboteurIds: [], // players fighting on the monster's side
      units: null, // built when the battle starts
      startedAt,
      negotiationDurationMs,
      passedPlayerIds: [],
      actedPlayerIds: [],
      bribedPlayerIds: [], // Extra 'Köstek Ol' gold button (1 use per player, separate from cards!)
      sabotagedPlayerIds: [], // Players who sabotaged via button or card
      playerSabotageTotals: {}, // playerId -> total monster power added
      playerDecisions: {},
      interventions: [] // log of cards/gold/offers played during combat
    };

    this.phase = 'COMBAT_NEGOTIATION';
    const totals = this.getCombatTotals();
    this.addLog(
      `⚔️ ${elite ? 'ZORLU SAVAŞ' : 'ZİNDAN SAVAŞI'}! **${fighter.name}** (Güç: ${totals.heroTotal}) vs **${this.activeCombat.monster.name}** (Güç: ${totals.monsterTotal})! Diğer oyuncular savaşçıya **Destek Teklifi** sunabilir veya **Köstek** olabilir; **${fighter.name}** istediği teklifi kabul edebilir!`,
      'combat'
    );
  }

  // ==================== THE LAST FIGHT: GOLD ON BOTH SIDES ====================

  _feastOpen() {
    const c = this.activeCombat;
    return this.phase === 'COMBAT_NEGOTIATION' && c?.feast && c.stage !== 'BATTLE' ? c : null;
  }

  /** A rival throws a portion of gold to the dragon. It grows for this fight only. */
  feedDragon(playerId) {
    const c = this._feastOpen(), p = this.getPlayerById(playerId);
    if (!c || !p) return { error: 'Ejderha şu anda beslenemez.' };
    if (playerId === c.fighterId || c.helpers.some((h) => h.helperId === playerId)) return { error: 'Kendi savaştığın ejderhayı besleyemezsin!' };
    if (c.helpOffers.some((o) => o.helperId === playerId)) return { error: 'Destek teklifin bekliyor.' };
    if (c.passedPlayerIds.includes(playerId) && !c.saboteurIds.includes(playerId)) return { error: 'Bu savaşta hamleni zaten tamamladın!' };
    const fed = c.feast.fed[playerId] || 0;
    if (fed >= c.feast.max) return { error: 'Ejderha senden bu kadar yer.' };
    if (p.gold < c.feast.cost) return { error: `Bir öğün ${c.feast.cost} Altın.` };
    this.adjustGold(p, -c.feast.cost);
    this.treasurePoolGold += c.feast.cost;
    c.feast.fed[playerId] = fed + 1;
    c.monsterCardBuffs += c.feast.power;
    c.monsterHp += c.feast.hp;
    c.monsterMaxHp += c.feast.hp;
    if (!fed) p.stats.sabotagedCount += 1;
    if (!c.sabotagedPlayerIds.includes(playerId)) c.sabotagedPlayerIds.push(playerId);
    if (!c.actedPlayerIds.includes(playerId)) c.actedPlayerIds.push(playerId);
    c.playerSabotageTotals[playerId] = (c.playerSabotageTotals[playerId] || 0) + c.feast.power;
    if (!c.saboteurIds.includes(playerId)) c.playerDecisions[playerId] = { type: 'sabotage', label: `🍖 Besledi (+${c.playerSabotageTotals[playerId]})` };
    c.interventions.push({ playerName: p.name, type: 'sabotage', feed: true, text: `${p.name} ejderhayı besledi (+${c.feast.power} güç)!` });
    this.addLog(`🍖 **${p.name}** ejderhaya ${c.feast.cost} Altın yedirdi: +${c.feast.power} güç!`, 'danger');
    return { ok: true, fed: fed + 1 };
  }

  /** The challenger spends gold on gear that lasts for this fight. */
  buyFinalGear(playerId, id) {
    const c = this._feastOpen(), p = this.getPlayerById(playerId);
    if (!c || !p || playerId !== c.fighterId) return { error: 'Şu anda hazırlık yapılamaz.' };
    const item = Object.hasOwn(FINAL_GEAR, id) ? FINAL_GEAR[id] : null;
    if (!item || c.feast.bought[id]) return { error: 'Bu hazırlığı zaten yaptın.' };
    if (p.gold < item.cost) return { error: `${item.name} ${item.cost} Altın.` };
    this.adjustGold(p, -item.cost);
    this.treasurePoolGold += item.cost;
    c.feast.bought[id] = true;
    if (id === 'blade') c.heroCardBuffs += BLADE_POWER;
    c.interventions.push({ playerName: p.name, type: 'buff', cardId: item.art, text: `${p.name} hazırlandı: ${item.name}!` });
    this.addLog(`🎒 **${p.name}** son savaş için hazırlandı: **${item.name}** (${item.short}).`, 'success');
    return { ok: true };
  }

  offerSupport(helperId) {
    return this.proposeHelpOffer(helperId, SUPPORT_PERCENT, 0);
  }

  proposeHelpOffer(helperId, goldPercent = SUPPORT_PERCENT, cardCount = 0) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.stage === 'BATTLE') return { error: 'Teklif süresi doldu.' };
    if (c.fighterId === helperId) return { error: 'Saldıran oyuncu kendine destek teklifi yapamaz.' };
    if ((c.passedPlayerIds || []).includes(helperId)) {
      return { error: 'Bu savaşta hamleni zaten tamamladın!' };
    }
    if ((c.helpers || []).some((h) => h.helperId === helperId)) {
      return { error: 'Zaten bu savaşta kabul edilmiş bir yardımcısın!' };
    }
    if ((c.sabotagedPlayerIds || []).includes(helperId)) {
      return { error: 'Bu savaşta zaten Köstek oldun, şimdi Destek teklif edemezsin!' };
    }

    const helper = this.getPlayerById(helperId);
    if (!helper) return { error: 'Oyuncu bulunamadı.' };

    const goldPct = Math.round(Math.max(0, Math.min(100, Number(goldPercent) || 0)));
    const cards = Math.floor(Math.max(0, Math.min(2, Number(cardCount) || 0)));
    const helperPower = this.getPlayerCombatBreakdown(helper.id).total;

    if (!c.helpOffers) c.helpOffers = [];
    const existingIdx = c.helpOffers.findIndex((o) => o.helperId === helper.id);
    // Anti-spam: the same offer cannot be re-sent, and terms can only be changed a couple of times per combat
    if (!c.offerChangeCounts) c.offerChangeCounts = {};
    if (existingIdx >= 0) {
      const cur = c.helpOffers[existingIdx];
      if (cur.goldPercent === goldPct && cur.cardCount === cards) {
        return { error: 'Bu teklif zaten masada! Değiştirmek için farklı bir pay seç.' };
      }
      if ((c.offerChangeCounts[helper.id] || 0) >= 2) {
        return { error: 'Bu savaşta teklifini en fazla 2 kez değiştirebilirsin.' };
      }
      c.offerChangeCounts[helper.id] = (c.offerChangeCounts[helper.id] || 0) + 1;
    }
    // Give a human fighter time to read incoming offers. Never reset a running clock.
    if (!this.getPlayerById(c.fighterId)?.isBot && c.negotiationDurationMs < SOLO_COUNCIL_MS) {
      c.negotiationDurationMs = SOLO_COUNCIL_MS;
      c.nextActionAt = c.startedAt + c.negotiationDurationMs;
    }
    const offerPayload = {
      helperId: helper.id,
      helperName: helper.name,
      helperPower,
      goldPercent: goldPct,
      cardCount: cards,
      sprite: helper.sprite,
      color: helper.color
    };

    if (existingIdx >= 0) {
      c.helpOffers[existingIdx] = offerPayload;
    } else {
      c.helpOffers.push(offerPayload);
    }

    if (!c.actedPlayerIds.includes(helper.id)) {
      c.actedPlayerIds.push(helper.id);
    }
    const terms = `%${goldPct} altın` + (cards ? ` + ${cards} kart` : '');
    c.playerDecisions[helper.id] = {
      type: 'offer',
      label: `🤝 Teklif (+${helperPower} Güç | ${terms})`
    };

    // One table entry per helper: a changed offer replaces the old line instead of stacking up
    const offerLine = {
      playerName: helper.name,
      type: 'help',
      offerOf: helper.id,
      text: `${helper.name} (+${helperPower} Güç) destek önerdi · ${terms}`
    };
    const oldLineIdx = c.interventions.findIndex((iv) => iv.offerOf === helper.id);
    if (oldLineIdx >= 0) c.interventions[oldLineIdx] = offerLine;
    else c.interventions.push(offerLine);

    this.addLog(
      `🤝 DESTEK TEKLİFİ! **${helper.name}** (+${helperPower} Güç), **${c.fighterName}**'e **${terms}** karşılığında yardıma gelmeyi teklif etti!`,
      'highlight'
    );
    return { ok: true, offer: offerPayload };
  }

  setCombatHelpRequest(playerId, requestHelp, goldPercent = 50, cardCount = 1) {
    // Legacy compatibility if called
    return { ok: true };
  }

  passCombatIntervention(playerId) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.stage !== 'OTHERS_INTERVENTION') {
      return { error: 'Önce savaşan oyuncunun destek isteyip istemeyeceğine karar vermesini bekle!' };
    }
    const player = this.getPlayerById(playerId);
    if (!player) return { error: 'Oyuncu bulunamadı.' };
    if (playerId === c.fighterId) return { error: 'Savaşan oyuncu pas geçemez.' };
    if (c.passedPlayerIds.includes(playerId)) {
      return { error: 'Bu savaşta hamleni zaten tamamladın!' };
    }

    if (!c.actedPlayerIds.includes(playerId)) {
      c.actedPlayerIds.push(playerId);
    }
    c.passedPlayerIds.push(playerId);
    if (!c.playerDecisions[playerId]) {
      c.playerDecisions[playerId] = { type: 'pass', label: '⏩ Pas Geçti' };
      this.addLog(`⏩ **${player.name}** savaşa müdahale etmemeyi seçti (Pas Geçti).`, 'info');
    } else {
      this.addLog(`✅ **${player.name}** savaş müdahalesini tamamladı.`, 'info');
    }

    const nonFighters = this.players.filter((p) => p.id !== c.fighterId);
    const allObserversActed = nonFighters.every((p) => c.passedPlayerIds.includes(p.id));
    return { ok: true, allObserversActed };
  }

  // Two living rivals fighting a leader form an alliance for this encounter only.
  coalition(c) {
    return c.againstLeader && c.saboteurIds.filter(id => !c.units || c.units.some(u=>u.uid===id && u.alive)).length >= 2 ? 2 : 0;
  }

  getCombatTotals() {
    if (!this.activeCombat) return { heroTotal: 0, monsterTotal: 0 };
    const c = this.activeCombat;
    const fighterBreakdown = this.getPlayerCombatBreakdown(c.fighterId);
    let totalHelperPower = 0;
    let paladinAllianceBonus = 0;

    const fighter = this.getPlayerById(c.fighterId);
    const helpers = c.helpers && c.helpers.length > 0
      ? c.helpers
      : (c.helperId ? [{ helperId: c.helperId }] : []);

    for (const h of helpers) {
      const helperObj = this.getPlayerById(h.helperId);
      if (helperObj) {
        const hb = this.getPlayerCombatBreakdown(h.helperId);
        totalHelperPower += hb.total;
        if (helperObj.heroClass === 'paladin') {
          paladinAllianceBonus = 3;
        }
      }
    }
    if (fighter?.heroClass === 'paladin' && helpers.length > 0) {
      paladinAllianceBonus = 3;
    }

    const heroTotal = Math.max(
      1,
      fighterBreakdown.total +
        c.heroRoll +
        c.dwarfBonus +
        c.heroCardBuffs +
        totalHelperPower +
        paladinAllianceBonus
    );

    let saboteurPower = 0;
    for (const sid of c.saboteurIds || []) {
      const u = (c.units || []).find((x) => x.playerId === sid);
      if (u && !u.alive) continue;
      if (this.getPlayerById(sid)) saboteurPower += this.getPlayerCombatBreakdown(sid).total;
    }
    const rage = (c.units || []).find((x) => x.kind === 'monster')?.powerBonus || 0;
    const monsterTotal = Math.max(1, c.monsterBasePower + c.monsterCardBuffs + rage + saboteurPower + this.coalition(c));

    return {
      heroTotal,
      monsterTotal,
      fighterPower: fighterBreakdown.total,
      helperPower: totalHelperPower,
      paladinAllianceBonus,
      heroRoll: c.heroRoll + c.dwarfBonus,
      heroCardBuffs: c.heroCardBuffs,
      monsterBasePower: c.monsterBasePower,
      monsterCardBuffs: c.monsterCardBuffs,
      saboteurPower, coalition: this.coalition(c),
      monsterHp: c.monsterHp,
      monsterMaxHp: c.monsterMaxHp,
      round: c.round,
      isWinning: heroTotal >= monsterTotal
    };
  }

  updateHelpOffer(playerId, goldPercent, cardCount) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.fighterId !== playerId) return { error: 'Sadece savaşan kahraman teklifi değiştirebilir.' };

    c.helpRequested = true;
    c.offer = {
      goldPercent: Math.max(0, Math.min(100, Number(goldPercent) || 0)),
      cardCount: Math.max(0, Math.min(2, Number(cardCount) || 0))
    };
    if (c.stage === 'FIGHTER_DECISION') {
      c.stage = 'OTHERS_INTERVENTION';
      c.startedAt = Date.now();
    }
    this.addLog(
      `🤝 **${c.fighterName}** Destek İsteğini güncelledi: Ganimet Altınının %${c.offer.goldPercent}'i + ${c.offer.cardCount} Hazine Kartı!`,
      'info'
    );
    return { ok: true };
  }

  calculateHelperPayouts(c, helpersList) {
    if (!c || !c.monster) {
      return {
        monsterGold: 0,
        monsterCards: 1,
        totalHelperGold: 0,
        totalHelperCards: 0,
        goldDeficit: 0,
        cardDeficit: 0,
        fighterGold: 0,
        fighterCards: 1
      };
    }

    let monsterGold = Math.max(25, (c.monster.goldReward || 0) + (c.bonusGoldFromCards || 0));
    const ringLevel = this.getOwnedTileLevelBySprite(c.fighterId, 'item_ring');
    if (ringLevel > 0) {
      monsterGold = Math.round(monsterGold * (1 + 0.25 * ringLevel));
    }
    const monsterCards = (c.monster.treasureDraws || 1) + (c.extraCardsFromBuffs || 0);

    let totalHelperGold = 0;
    let totalHelperCards = 0;
    const list = helpersList || [];

    for (const h of list) {
      const pct = Number(h.goldPercent) || 0;
      const hGold = Math.round((monsterGold * pct) / 100);
      const hCards = Math.max(0, Number(h.cardCount) || 0);
      totalHelperGold += hGold;
      totalHelperCards += hCards;
    }

    const goldDeficit = Math.max(0, totalHelperGold - monsterGold);
    const cardDeficit = Math.max(0, totalHelperCards - monsterCards);
    const fighterGold = Math.max(0, monsterGold - totalHelperGold);
    const fighterCards = Math.max(0, monsterCards - totalHelperCards);

    return {
      monsterGold,
      monsterCards,
      totalHelperGold,
      totalHelperCards,
      goldDeficit,
      cardDeficit,
      fighterGold,
      fighterCards
    };
  }

  acceptHelpOffer(fighterId, targetHelperId = null) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.stage === 'BATTLE') return { error: 'Teklif süresi doldu.' };
    if (c.fighterId !== fighterId) {
      return { error: 'Gelen destek tekliflerini sadece saldıran kahraman kabul edebilir!' };
    }
    if (!c.helpers) c.helpers = [];
    if (!c.helpOffers) c.helpOffers = [];

    const chosenOffer = targetHelperId
      ? c.helpOffers.find((o) => o.helperId === targetHelperId)
      : c.helpOffers.find((o) => !c.helpers.some((h) => h.helperId === o.helperId));

    if (!chosenOffer) {
      return { error: 'Kabul edilecek geçerli bir destek teklifi bulunamadı.' };
    }

    if (c.helpers.some((h) => h.helperId === chosenOffer.helperId)) {
      return { error: 'Bu oyuncunun teklifini zaten kabul ettin!' };
    }

    const helper = this.getPlayerById(chosenOffer.helperId);
    if (!helper) return { error: 'Teklif sahibi oyuncu bulunamadı.' };
    if ((c.sabotagedPlayerIds || []).includes(helper.id)) {
      return { error: 'Bu oyuncu savaşa Köstek olduğu için teklifi geçersiz oldu!' };
    }

    const fighter = this.getPlayerById(fighterId);
    if (!fighter) return { error: 'Savaşçı bulunamadı.' };

    // Validate if fighter can afford potential deficits (out of pocket)
    const potentialHelpers = [...c.helpers, chosenOffer];
    const payouts = this.calculateHelperPayouts(c, potentialHelpers);

    if (payouts.goldDeficit > 0 && fighter.gold < payouts.goldDeficit) {
      return {
        error: `Bu teklifi kabul edemezsin! Toplam istenen altın (${payouts.totalHelperGold}G) canavar ganimetini (${payouts.monsterGold}G) aşıyor. Cebinden ${payouts.goldDeficit} Altın ödemen gerekir ama sadece ${fighter.gold} Altının var!`
      };
    }

    if (payouts.cardDeficit > 0 && fighter.hand.length < payouts.cardDeficit) {
      return {
        error: `Bu teklifi kabul edemezsin! Toplam istenen kart (${payouts.totalHelperCards} Kart) canavar ganimetini (${payouts.monsterCards} Kart) aşıyor. Elinden ${payouts.cardDeficit} Kart vermen gerekir ama elinde sadece ${fighter.hand.length} Kart var!`
      };
    }

    const helperPower = this.getPlayerCombatBreakdown(helper.id).total;
    const acceptedHelperObj = {
      helperId: helper.id,
      helperName: helper.name,
      helperPower,
      goldPercent: chosenOffer.goldPercent,
      cardCount: chosenOffer.cardCount,
      sprite: helper.sprite,
      color: helper.color
    };
    c.helpers.push(acceptedHelperObj);

    // Remove from pending helpOffers
    c.helpOffers = c.helpOffers.filter((o) => o.helperId !== helper.id);

    // Keep helperId / helperName for backwards compatibility
    c.helperId = c.helpers[0].helperId;
    c.helperName = c.helpers.map((h) => h.helperName).join(', ');

    if (!c.actedPlayerIds.includes(helper.id)) {
      c.actedPlayerIds.push(helper.id);
    }
    if (!c.passedPlayerIds.includes(helper.id)) {
      c.passedPlayerIds.push(helper.id);
    }
    const terms = `%${chosenOffer.goldPercent} altın` + (chosenOffer.cardCount ? ` + ${chosenOffer.cardCount} kart` : '');
    c.playerDecisions[helper.id] = {
      type: 'help',
      label: `🛡️ Destek İttifakı (${terms})`
    };
    helper.stats.helpedCount += 1;

    const totals = this.getCombatTotals();
    const deficitNotes = [];
    if (payouts.goldDeficit > 0) deficitNotes.push(`Cepten -${payouts.goldDeficit}G`);
    if (payouts.cardDeficit > 0) deficitNotes.push(`Elinden -${payouts.cardDeficit} Kart`);
    const deficitMsg = deficitNotes.length > 0 ? ` (⚠️ ${deficitNotes.join(', ')})` : '';

    c.interventions.push({
      playerName: helper.name,
      type: 'help',
      text: `${c.fighterName}, ${helper.name}'in destek teklifini KABUL ETTİ! (+${helperPower} Güç | Pay: ${terms})${deficitMsg}`
    });

    this.addLog(
      `🛡️ İTTİFAK! **${c.fighterName}**, **${helper.name}** (+${helperPower} Güç) oyuncusunun **${terms}** teklifini kabul etti! (Toplam İttifak: ${c.helpers.length} Yardımcı | Yeni Kahraman Gücü: ${totals.heroTotal})${deficitMsg}`,
      deficitNotes.length > 0 ? 'warning' : 'success'
    );
    return { ok: true, helperId: helper.id, totalHelpers: c.helpers.length, payouts };
  }

  combatCardPower(actor, card) {
    const mage = actor.heroClass === 'mage' ? 2 : 0;
    if (card.category === 'combat_buff') return card.powerDelta + mage;
    const imp = this.ownsTileBySprite(actor.id, 'comp_imp') ? 2 : 0;
    const resist = this.ownsTileBySprite(this.activeCombat.fighterId, 'item_staff') ? 1 : 0;
    return Math.max(2, card.monsterDelta + mage + imp - resist);
  }

  playCombatIntervention(playerId, actionType, cardUid = null) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    const actor = this.getPlayerById(playerId);
    if (!actor) return { error: 'Oyuncu bulunamadı.' };

    const isFighterOrHelper =
      actor.id === c.fighterId ||
      (c.helpers || []).some((h) => h.helperId === actor.id) ||
      actor.id === c.helperId;

    const late = c.stage === 'BATTLE' && !isFighterOrHelper;
    if (c.stage === 'BATTLE' && c.units.some(u => u.uid === actor.id && !u.alive)) {
      return {error:'Bu savaşta düştün.'};
    }
    if (late && (actionType !== 'play_card' || c.lateCards.includes(actor.id))) {
      return {error:'Savaş sırasında dışarıdan yalnızca bir kart oynayabilirsin.'};
    }
    if (!late && !isFighterOrHelper && c.stage !== 'OTHERS_INTERVENTION') {
      return { error: 'Önce savaşan oyuncunun destek isteyip istemeyeceğine karar vermesini bekle!' };
    }

    // 1. 'Köstek Ol': join the monster's side and fight the heroes with your own skill sequence.
    //    No gold cost, but a saboteur who dies loses a level, gold and a card to the fighter.
    if (actionType === 'bribe_monster' || actionType === 'join_monster') {
      if (isFighterOrHelper) return { error: 'Kendi savaştığın canavarın tarafına geçemezsin!' };
      if (c.stage === 'BATTLE') return { error: 'Savaş başladı; artık tarafa katılamazsın.' };
      if ((c.passedPlayerIds || []).includes(actor.id)) return { error: 'Bu savaşta hamleni zaten tamamladın!' };
      if (!c.saboteurIds) c.saboteurIds = [];
      if (c.saboteurIds.includes(actor.id)) return { error: 'Zaten canavarın yanındasın!' };
      if (c.saboteurIds.length >= MAX_SABOTEURS) return { error: `Canavarın yanında en fazla ${MAX_SABOTEURS} köstekçi savaşabilir.` };
      if (actor.hp < actor.maxHp * 0.25) return { error: 'Köstek olmak için canın çok düşük!' };

      c.saboteurIds.push(actor.id);
      if (!c.bribedPlayerIds) c.bribedPlayerIds = [];
      c.bribedPlayerIds.push(actor.id);
      if (!c.sabotagedPlayerIds.includes(actor.id)) c.sabotagedPlayerIds.push(actor.id);
      if (!c.actedPlayerIds.includes(actor.id)) c.actedPlayerIds.push(actor.id);
      if (!c.passedPlayerIds.includes(actor.id)) c.passedPlayerIds.push(actor.id);
      if (c.helpOffers) c.helpOffers = c.helpOffers.filter((o) => o.helperId !== actor.id);
      actor.stats.sabotagedCount += 1;
      const actorPower = this.getPlayerCombatBreakdown(actor.id).total;
      c.playerSabotageTotals[actor.id] = (c.playerSabotageTotals[actor.id] || 0) + actorPower;
      c.playerDecisions[actor.id] = { type: 'sabotage', label: `👹 Canavarın yanında (Güç ${actorPower})` };

      // Rogue passive: lifts some gold from the fighter in the chaos
      if (actor.heroClass === 'rogue') {
        const fighter = this.getPlayerById(c.fighterId);
        const stolen = Math.min(fighter.gold, 30);
        if (stolen > 0) {
          this.adjustGold(fighter, -stolen);
          this.adjustGold(actor, stolen);
        }
      }
      c.interventions.push({ playerName: actor.name, type: 'sabotage', text: `${actor.name} canavarın yanına geçti (Güç ${actorPower})!` });
      this.addLog(`😈 KÖSTEK! **${actor.name}** canavarın yanına geçti ve kahramanlara karşı savaşacak (Güç ${actorPower})!`, 'danger');
      return { ok: true };
    }

    // 2. Play Card from Hand (Buff or Sabotage — MULTIPLE CARDS ALLOWED!)
    const cardIdx = actor.hand.findIndex((card) => card.uid === cardUid);
    if (cardIdx === -1) return { error: 'Kart elinde bulunamadı.' };
    const card = actor.hand[cardIdx];

    if (card.category === 'combat_buff') {
      if (c.saboteurIds.includes(actor.id)) return {error:'Canavarın tarafındasın.'};
      if (!isFighterOrHelper && !c.helpRequested) {
        return { error: 'Savaşan oyuncu destek istemediği için dışarıdan destek kartı oynayamazsın!' };
      }
      if (card.hpCost && actor.hp <= card.hpCost) {
        return { error: `Bu kartı oynamak için en az ${card.hpCost + 1} Can gerekli!` };
      }

      const boost = this.combatCardPower(actor,card);
      c.heroCardBuffs += boost;
      if (card.bonusGold) c.bonusGoldFromCards += card.bonusGold;
      if (card.extraCardsOnWin) c.extraCardsFromBuffs = (c.extraCardsFromBuffs || 0) + card.extraCardsOnWin;
      if (card.forceHeroRoll) c.heroRoll = card.forceHeroRoll;
      if (card.hpCost) actor.hp = Math.max(1, actor.hp - card.hpCost);
      if (card.healOnPlay) actor.hp = Math.min(actor.maxHp, actor.hp + card.healOnPlay);

      actor.hand.splice(cardIdx, 1);
      if (late) c.lateCards.push(actor.id);

      if (!isFighterOrHelper) {
        if (!c.actedPlayerIds.includes(actor.id)) c.actedPlayerIds.push(actor.id);
        c.playerDecisions[actor.id] = { type: 'buff', label: `🧪 Destek Kartı (+${boost})` };
      }

      const totals = this.getCombatTotals();
      const extraNotes = [];
      if (card.forceHeroRoll) extraNotes.push(`Zar=${card.forceHeroRoll}`);
      if (card.healOnPlay) extraNotes.push(`+${card.healOnPlay} Can`);
      if (card.hpCost) extraNotes.push(`-${card.hpCost} Can`);
      if (card.bonusGold) extraNotes.push(`+${card.bonusGold}G Ödül`);
      const extraStr = extraNotes.length > 0 ? ` (${extraNotes.join(', ')})` : '';

      c.interventions.push({
        playerName: actor.name,
        cardId: card.id,
        type: 'buff',
        text: `${actor.name} "${card.name}" kullandı (+${boost} Güç${extraStr})!`
      });
      this.addLog(
        `🧪 DESTEK KARTI! **${actor.name}** "${card.name}" oynadı! Kahraman Gücü +${boost} arttı${extraStr} (Toplam: ${totals.heroTotal})!`,
        'success'
      );
      return { ok: true };
    }

    if (card.category === 'combat_sabotage') {
      if (isFighterOrHelper) {
        return { error: 'Kendi tarafına Köstek kartı oynayamazsın!' };
      }
      const fighter = this.getPlayerById(c.fighterId);
      if (c.helpOffers.some(o=>o.helperId===actor.id)) return {error:'Destek teklifin bekliyor.'};
      const boost = this.combatCardPower(actor,card);
      c.monsterCardBuffs += boost;
      actor.stats.sabotagedCount += 1;
      actor.hand.splice(cardIdx, 1);
      if (late) c.lateCards.push(actor.id);

      // Special Sabotage Card Effects!
      const extraEffects = [];
      if (card.stealFromFighter && fighter) {
        const stolen = Math.min(fighter.gold, card.stealFromFighter);
        if (stolen > 0) {
          this.adjustGold(fighter, -stolen);
          this.adjustGold(actor, stolen);
          extraEffects.push(`${stolen}G Çaldı`);
        }
      }
      if (card.crushHeroRoll) {
        c.heroRoll = card.crushHeroRoll;
        extraEffects.push(`Savaş Zarı=1`);
      }
      if (card.reduceWinGold) {
        c.bonusGoldFromCards -= card.reduceWinGold;
        extraEffects.push(`-${card.reduceWinGold}G Ganimet`);
      }
      if (card.drainFighterHp && fighter) {
        const dmg = this.damagePlayer(fighter, card.drainFighterHp, card.name);
        extraEffects.push(`-${dmg.actualLoss} Can Hasarı`);
        if (!this.activeCombat) {
          // Savaşçı bayıldı: savaş sona erdi
          return { ok: true, combatEnded: true };
        }
      }
      if (card.extraBadGold) {
        c.extraBadGoldFromSabotage = (c.extraBadGoldFromSabotage || 0) + card.extraBadGold;
        extraEffects.push(`+${card.extraBadGold}G Yenilgi Cezası`);
      }

      if (!c.sabotagedPlayerIds.includes(actor.id)) c.sabotagedPlayerIds.push(actor.id);
      if (!c.actedPlayerIds.includes(actor.id)) c.actedPlayerIds.push(actor.id);
      if (c.helpOffers) {
        c.helpOffers = c.helpOffers.filter((o) => o.helperId !== actor.id);
      }
      c.playerSabotageTotals[actor.id] = (c.playerSabotageTotals[actor.id] || 0) + boost;
      c.playerDecisions[actor.id] = {
        type: 'sabotage',
        label: `👹 Köstek (+${c.playerSabotageTotals[actor.id]})`
      };

      if (actor.heroClass === 'rogue' && fighter) {
        const stolen = Math.min(fighter.gold, 35);
        if (stolen > 0) {
          this.adjustGold(fighter, -stolen);
          this.adjustGold(actor, stolen);
          this.addLog(`🗡️ Hırsız Pasifi: ${actor.name} kargaşada ${fighter.name}'in kesesinden ${stolen} Altın yürüttü!`, 'warning');
        }
      }

      const totals = this.getCombatTotals();
      const fxStr = extraEffects.length > 0 ? ` [${extraEffects.join(', ')}]` : '';
      c.interventions.push({
        playerName: actor.name,
        cardId: card.id,
        type: 'sabotage',
        text: `${actor.name} "${card.name}" ile KÖSTEK oldu (+${boost} Canavar Gücü${fxStr})!`
      });
      this.addLog(
        `👹 KÖSTEK KARTI! **${actor.name}** "${card.name}" oynadı! Canavar Gücü +${boost} arttı${fxStr} (Toplam: ${totals.monsterTotal})!`,
        'danger'
      );
      return { ok: true };
    }

    return { error: 'Bu kart savaş esnasında kullanılamaz.' };
  }

  // Applies the END of a combat: rewards on a win, or the switch to the escape roll on a loss.
  _finishCombat(playerId, won) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.fighterId !== playerId) return { error: 'Savaşı sadece aktif savaşçı çözümleyebilir.' };
    if (c.stage === 'FIGHTER_DECISION') {
      return { error: 'Önce destek isteyip istemediğini seçmelisin!' };
    }

    const fighter = this.getPlayerById(c.fighterId);
    const helper = c.helperId ? this.getPlayerById(c.helperId) : null;
    const tile = BOARD_TILES[c.tileIndex];
    const state = this.boardState[c.tileIndex];
    const totals = this.getCombatTotals();

    // Clear temporary curse debuff after fighting
    fighter.tempPowerDebuff = 0;

    if (won) {
      // HERO WINS!
      fighter.stats.monstersSlain += 1;
      if (c.mode !== 'final_boss') fighter.level += 1 + (c.elite ? ELITE.levels : 0);

      const helpers = c.helpers && c.helpers.length > 0
        ? c.helpers
        : (c.helperId ? [{ helperId: c.helperId, goldPercent: c.offer?.goldPercent || 50, cardCount: c.offer?.cardCount || 1 }] : []);

      const payouts = this.calculateHelperPayouts(c, helpers);

      // 1. Prepare Card Pool for Helpers:
      // Portion from monster drops (up to totalHelperCards)
      const freshMonsterCards = [];
      const monsterCardsToHelpers = Math.min(payouts.monsterCards, payouts.totalHelperCards);
      for (let i = 0; i < monsterCardsToHelpers; i++) {
        freshMonsterCards.push(drawRandomCard());
      }

      // If card deficit > 0, fighter MUST pay random cards from their own hand!
      const cardsPaidFromFighter = [];
      for (let d = 0; d < payouts.cardDeficit; d++) {
        if (fighter.hand.length > 0) {
          const randIdx = Math.floor(Math.random() * fighter.hand.length);
          const [lostCard] = fighter.hand.splice(randIdx, 1);
          cardsPaidFromFighter.push(lostCard);
        }
      }

      const helperCardsPool = [...freshMonsterCards, ...cardsPaidFromFighter];

      // 2. Distribute Gold and Cards to Helpers
      const helperLogs = [];
      for (const h of helpers) {
        const helperPlayer = this.getPlayerById(h.helperId);
        if (helperPlayer) {
          const goldPct = Number(h.goldPercent) || 0;
          let hGold = Math.round((payouts.monsterGold * goldPct) / 100);
          if (this.ownsTileBySprite(helperPlayer.id, 'comp_elf')) {
            hGold += 50;
          }
          this.adjustGold(helperPlayer, hGold);

          const hCards = Math.max(0, Number(h.cardCount) || 0);
          const cardsReceived = [];
          for (let k = 0; k < hCards; k++) {
            cardsReceived.push(helperCardsPool.shift() || drawRandomCard());
          }
          helperPlayer.hand.push(...cardsReceived);
          this.notePrivateDraw(helperPlayer, cardsReceived);
          helperLogs.push(`${helperPlayer.name} +${hGold}G` + (hCards ? `, +${hCards} kart` : ''));
        }
      }

      // 3. Settle Fighter's Gold:
      if (payouts.goldDeficit > 0) {
        this.adjustGold(fighter, -payouts.goldDeficit);
      } else {
        this.adjustGold(fighter, payouts.fighterGold);
      }

      // 4. Settle Fighter's Remaining Monster Cards:
      this.giveCards(fighter, payouts.fighterCards);

      // If unowned dungeon conquest, Fighter gets option or auto-conquers at 50% discount!
      let conqueredText = '';
      if (c.mode === 'unowned_conquest' && !state.ownerId) {
        const discountPrice = Math.round(this.priceOf(tile) * 0.5);
        if (fighter.gold >= discountPrice) {
          this.adjustGold(fighter, -discountPrice);
          state.ownerId = fighter.id;
          state.level = 1;
          state.invested = discountPrice;
          this._noteSet(tile.index);
          conqueredText = ` Ayrıca **${tile.name}** zindanını %50 Fetih İndirimiyle (${discountPrice}G) ele geçirdi!`;
        }
      } else if (c.mode === 'rival_challenge') {
        conqueredText = ' Haraç ödemekten kurtuldu!';
        if (state.ownerId && state.ownerId === c.ownerId && c.ownerId !== fighter.id) {
          const cost = Math.round(Math.max(tile.price,state.invested || 0)*.8);
          this.conquest = {fighterId: fighter.id, ownerId: c.ownerId, tileIndex: tile.index, cost};
          conqueredText += ` Sıra bitmeden ${cost}G ödeyerek tapuyu alabilir.`;
        }
      }

      // Monster-specific spoils on top of the shared loot
      const winRules = (c.monster.rules && c.monster.rules.win) || {};
      const spoils = [];
      if (winRules.levels && winRules.levels > 1) {
        fighter.level += winRules.levels - 1;
        spoils.push(`+${winRules.levels} Seviye`);
      }
      if (winRules.cards) {
        this.giveCards(fighter, winRules.cards);
        spoils.push(`+${winRules.cards} kart`);
      }
      if (winRules.special === 'skill_card' || winRules.special === 'gear_card') {
        const cat = winRules.special === 'skill_card' ? 'skill' : 'gear';
        const pool = CARDS_POOL.filter((cd) => cd.category === cat);
        const tpl = pool[Math.floor(Math.random() * pool.length)];
        if (tpl) {
          const card = { ...tpl, uid: 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) };
          fighter.hand.push(card);
          this.notePrivateDraw(fighter, [card]);
        }
      } else if (winRules.special === 'heal_full') {
        fighter.hp = fighter.maxHp;
      } else if (winRules.special === 'max_hp') {
        fighter.maxHp += 15;
        fighter.hp += 15;
      }
      if (fighter.heroClass === 'necromancer') {
        fighter.hp = Math.min(fighter.maxHp, fighter.hp + 15);
        spoils.push('💀 +15 Can');
      }
      // Wolf Pup (comp_wolfpup) sniffs out extra gold after every win
      const pupLevel = this.getOwnedTileLevelBySprite(fighter.id, 'comp_wolfpup');
      if (pupLevel > 0) {
        this.adjustGold(fighter, 20 * pupLevel);
        spoils.push(`🐺 +${20 * pupLevel}G`);
      }
      const survivors = (c.units || []).filter((u) => u.side === 'monster' && u.kind === 'player' && u.alive).map((u) => u.name);
      if (survivors.length) spoils.push(`köstekçiler (${survivors.join(', ')}) kaçtı`);
      const spoilsStr = winRules.text ? ` 🎁 ${winRules.text}!` : '';

      const helperMsgStr = helperLogs.length > 0 ? ` (Yardımcılar: ${helperLogs.join(' | ')})` : '';
      let deficitText = '';
      if (payouts.goldDeficit > 0 || payouts.cardDeficit > 0) {
        deficitText = ` ⚠️ **${fighter.name}** ganimeti aşan ittifak payı için cebinden **-${payouts.goldDeficit} Altın**${payouts.cardDeficit > 0 ? ` ve elinden **-${payouts.cardDeficit} Kart**` : ''} ödedi!`;
      }

      const rewardSummary = payouts.goldDeficit > 0
        ? `0G ganimet aldı${deficitText}`
        : `+${payouts.fighterGold}G ve +${payouts.fighterCards} Kart kazandı!`;

      this.addLog(
        `🏆 SAVAŞ KAZANILDI! **${fighter.name}**${helpers.length > 0 ? ` ve ${helpers.length} yardımcısı` : ''} (${totals.heroTotal} vs ${totals.monsterTotal}) **${c.monster.name}** canavarını devirdi! ${fighter.name} **Seviye ${fighter.level}** oldu, ${rewardSummary}${spoilsStr}${helperMsgStr}${conqueredText}`,
        'victory'
      );

      this.activeCombat = null;
      this.phase = 'POST_ACTION';
      this.equipPending(fighter);
      if (c.mode === 'final_boss') {
        this.winner = fighter;
        this.status = 'finished';
        this.finalRound = null;
        this.addLog(`🏆 **${fighter.name}** Kadim Ejderha’yı devirdi ve şampiyon oldu!`, 'victory');
      } else this.checkVictory();
      return { outcome: 'victory', totals };
    } else {
      if (c.mode === 'final_boss') return this.loseFinalBoss(c);
      // HERO TEAM LOSES -> escape roll!
      this.phase = 'COMBAT_ESCAPE';
      const helperCount = (c.helpers || []).length || (c.helperId ? 1 : 0);
      this.addLog(
        `⚠️ CANAVAR ÜSTÜN GELDİ (${totals.monsterTotal} vs ${totals.heroTotal})! **${fighter.name}**${helperCount > 0 ? ` ve ${helperCount} yardımcısı` : ''} yenildi! Şimdi hayatta kalmak için **Kaçış Zarı (1d6)** atılmalı (Tüm yardımcılar da yenilgi zararlarına maruz kalacak)!`,
        'warning'
      );
      return { outcome: 'need_escape', totals };
    }
  }

  // ==================== TEAM BATTLE ====================
  // A combat has two stages:
  //  COUNCIL (stage 'OTHERS_INTERVENTION'): observers offer support for a loot share, join the monster's side
  //    (Köstek) or pass; the fighter accepts or declines offers. Ends when everyone decided or the window closes.
  //  BATTLE (stage 'BATTLE'): a player may replace the next step of their 4-step skill sequence
  //    each round (looping). Heroes = fighter + accepted helpers; monster side = monster + saboteurs.
  //  The monster dying ends the fight (victory). The fighter going down, the round cap or fleeing = defeat,
  //  which leads to the escape roll. A saboteur who dies loses a level, gold and a card to the fighter.

  _stepDef(stepId) {
    return SKILLS[stepId] || BASIC_STEPS[stepId] || BASIC_STEPS.attack;
  }

  // Combo-friendly default: rage opens, shield before thunder, poison before fireball, support last.
  defaultSkillSequence(player) {
    const known = (player.skills || []).map((s) => s.id);
    const order = ['rage', 'shield', 'ice_lance', 'thunder', 'poison', 'fireball', 'drain', 'smite', 'meteor', 'heal', 'regrowth'];
    const seq = order.filter((id) => known.includes(id)).slice(0, SEQ_LEN);
    while (seq.length < SEQ_LEN) seq.push('attack');
    return seq;
  }

  autoSkillSequence(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player || this.activeCombat || this.status !== 'playing') return {error:'Savaş dışında düzenleyebilirsin.'};
    // Try at most 4! orders on demand. Preserve the class default to break ties.
    const moves = this.defaultSkillSequence(player);
    let best = moves, bestScore = -1;
    const arrange = (seq, rest, score) => {
      if (!rest.length && score > bestScore) {
        best = seq;
        bestScore = score;
      }
      for (const id of new Set(rest)) {
        const next = rest.slice();
        next.splice(next.indexOf(id), 1);
        const combo = findCombo(seq.at(-1), id, this._stepDef(id).kind);
        arrange([...seq,id], next, score + (combo ? 1 : 0));
      }
    };
    arrange([], moves, 0);
    return this.setSkillSequence(playerId, best);
  }

  _sanitizeSequence(player, seq) {
    const known = new Set((player.skills || []).map((s) => s.id));
    const out = (Array.isArray(seq) ? seq : [])
      .slice(0, SEQ_LEN)
      .map((id) => (id === 'attack' || id === 'defend' || known.has(id) ? id : 'attack'));
    while (out.length < SEQ_LEN) out.push('attack');
    return out;
  }

  setSkillSequence(playerId, seq) {
    const player = this.getPlayerById(playerId);
    if (!player) return { error: 'Oyuncu bulunamadı.' };
    const c = this.activeCombat;
    if (c && c.stage === 'BATTLE' && (c.units || []).some((u) => u.playerId === playerId && u.alive)) {
      return { error: 'Savaş sürerken beceri dizisi değiştirilemez.' };
    }
    player.skillSequence = this._sanitizeSequence(player, seq);
    return { ok: true, sequence: player.skillSequence };
  }

  // Keeps the sequence valid after learning/forgetting a skill: a new skill takes the step it was dropped on,
  // otherwise the first plain attack. A skill pushed off its step moves to a plain attack, so none gets lost.
  _refreshSequenceAfterLearning(player, learnedId, step = null) {
    const seq = this._sanitizeSequence(player, player.skillSequence || this.defaultSkillSequence(player));
    const settle = (id) => {
      const free = seq.indexOf('attack');
      if (id && !seq.includes(id) && free >= 0) seq[free] = id;
    };
    if (Number.isInteger(step) && step >= 0 && step < SEQ_LEN) {
      const [pushed] = seq.splice(step, 1, learnedId);
      settle(pushed);
    } else settle(learnedId);
    player.skillSequence = seq;
  }

  // The fighter's strongest owned companion fights beside them as its own unit (one pet per fight).
  // Its tile bonus moves from the fighter's power to the pet, so the companion is not counted twice.
  _makePet(owner) {
    let best = null;
    Object.entries(this.boardState).forEach(([idxStr, st]) => {
      if (!st || st.ownerId !== owner.id) return;
      const tile = BOARD_TILES[Number(idxStr)];
      if (!tile || tile.type !== 'companion' || !PET_MOVES[tile.sprite]) return;
      const bonus = tile.combatBonus + (st.level - 1) * (tile.upgradeCombatBonus || 2);
      if (!best || bonus > best.bonus) best = { tile, bonus, level: st.level };
    });
    if (!best) return null;
    const move = PET_MOVES[best.tile.sprite];
    const maxHp = Math.round((18 + 8 * best.level + 3 * best.bonus) * (owner.heroClass === 'druid' ? 1.5 : 1));
    return {
      uid: 'pet_' + owner.id, side: 'hero', kind: 'pet', ownerId: owner.id, name: move.petName, sprite: best.tile.sprite,
      color: best.tile.color, move: move.name, moveIcon: move.icon, tileBonus: best.bonus,
      power: 2 + best.bonus + Math.floor(owner.level / 2), hp: maxHp, maxHp,
      seq: [], seqIdx: 0, lastStep: null, cd: {}, shield: 0, stun: false, poison: null, powerBonus: 0,
      alive: true, defending: false, turn: 0
    };
  }

  // A creature called into the fight by a class power (necromancer skeleton, druid wolf). Fights like a pet.
  _makeSummon(owner, sprite, n) {
    const move = PET_MOVES[sprite];
    const maxHp = 24 + 4 * owner.level;
    return {
      uid: `pet_sum_${owner.id}_${n}`, side: 'hero', kind: 'pet', ownerId: owner.id, name: move.petName, sprite, summon: true,
      color: owner.color, move: move.name, moveIcon: move.icon, tileBonus: 0,
      power: 3 + Math.floor(owner.level / 2), hp: maxHp, maxHp,
      seq: [], seqIdx: 0, lastStep: null, cd: {}, shield: 0, stun: false, poison: null, powerBonus: 0,
      alive: true, defending: false, turn: 0
    };
  }

  _summonInto(c, owner, sprite) {
    c.summons = c.summons || [];
    c.summons.push({ ownerId: owner.id, sprite });
    if (c.stage === 'BATTLE' && c.units) c.units.push(this._makeSummon(owner, sprite, c.summons.length));
  }

  _petAct(c, u) {
    const move = PET_MOVES[u.sprite];
    u.turn += 1;
    const allies = c.units.filter((x) => x.alive && x.side === u.side);
    const enemies = c.units.filter((x) => x.alive && x.side !== u.side);
    const act = {
      actor: u.uid, actorName: u.name, side: u.side, step: 'pet_' + u.sprite, name: move.name, icon: move.icon, fx: move.fx,
      target: move.target || 'single', hits: [], combo: null, pet: true
    };
    if (move.healEvery && u.turn % move.healEvery === 0) {
      for (const a of allies) {
        const healed = this._uHeal(c, a, move.heal);
        act.hits.push({ uid: a.uid, name: a.name, heal: healed });
      }
      act.target = 'team';
      act.text = `${move.icon} ${u.name}: ${move.name}, takım +${move.heal} Can`;
      return act;
    }
    if (move.shieldEvery && u.turn % move.shieldEvery === 0) {
      const lead = allies.find((a) => a.playerId === c.fighterId) || allies[0];
      if (lead) {
        lead.shield = Math.max(lead.shield, 1);
        act.hits.push({ uid: lead.uid, name: lead.name, shield: 1 });
      }
      act.target = 'team';
      act.text = `${move.icon} ${u.name}: ${move.name}, ${lead ? lead.name : 'takım'} korunuyor`;
      return act;
    }
    if (enemies.length === 0) return act;
    const strikeMove = move.attackName ? { ...move, name: move.attackName } : move;
    act.name = strikeMove.name;
    let targets;
    if (move.target === 'all') targets = enemies;
    else if (move.target === 'double') targets = [0, 1].map(() => enemies[Math.floor(Math.random() * enemies.length)]);
    else targets = [this._pickTarget(c, u, enemies)];
    for (const t of targets) {
      if (!t.alive) continue;
      const roll = this._rollDamage(c, u, t, 0, move.mul || 1);
      const r = this._hit(c, t, roll.dmg);
      const hit = { uid: t.uid, name: t.name, dmg: r.dmg, crit: roll.crit, blocked: r.blocked, killed: r.killed };
      if (!r.blocked && t.alive && move.poison) {
        t.poison = { dmg: move.poison, rounds: 2 };
        hit.poisoned = true;
      }
      act.hits.push(hit);
    }
    const total = act.hits.reduce((sum, h) => sum + (h.dmg || 0), 0);
    act.text = `${strikeMove.icon} ${u.name}: ${strikeMove.name} ${total} hasar`;
    return act;
  }

  _makeUnit(side, player) {
    return {
      uid: player.id, side, kind: 'player', playerId: player.id, name: player.name, sprite: player.sprite, color: player.color,
      seq: this._sanitizeSequence(player, player.skillSequence || this.defaultSkillSequence(player)),
      seqIdx: 0, lastStep: null, cd: {}, shield: 0, stun: false, poison: null, powerBonus: 0, alive: true, defending: false
    };
  }

  _uHp(c, u) {
    if (u.kind === 'monster') return c.monsterHp;
    if (u.kind === 'pet') return u.hp;
    const p = this.getPlayerById(u.playerId);
    return p ? p.hp : 0;
  }

  _uMaxHp(c, u) {
    if (u.kind === 'monster') return c.monsterMaxHp;
    if (u.kind === 'pet') return u.maxHp;
    const p = this.getPlayerById(u.playerId);
    return p ? p.maxHp : 1;
  }

  _uHeal(c, u, amount) {
    if (!u.alive || amount <= 0) return 0;
    if (u.kind === 'monster') {
      const before = c.monsterHp;
      c.monsterHp = Math.min(c.monsterMaxHp, c.monsterHp + amount);
      return c.monsterHp - before;
    }
    if (u.kind === 'pet') {
      const before = u.hp;
      u.hp = Math.min(u.maxHp, u.hp + amount);
      return u.hp - before;
    }
    const p = this.getPlayerById(u.playerId);
    if (!p) return 0;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + amount);
    return p.hp - before;
  }

  _uPower(c, u) {
    if (u.kind === 'monster') return Math.max(1, c.monsterBasePower + c.monsterCardBuffs + this.coalition(c) + u.powerBonus);
    if (u.kind === 'pet') return Math.max(1, u.power + u.powerBonus);
    const p = this.getPlayerById(u.playerId);
    if (!p) return 1;
    let pow = this.getPlayerCombatBreakdown(p.id).total + u.powerBonus;
    if (u.side === 'hero') {
      if (p.id === c.fighterId) pow += c.heroRoll + c.dwarfBonus + c.heroCardBuffs;
      const heroes = (c.units || []).filter((x) => x.side === 'hero' && x.kind === 'player');
      if (heroes.length > 1 && heroes.some((x) => this.getPlayerById(x.playerId)?.heroClass === 'paladin')) pow += 1;
      if (heroes.some((x) => this.getPlayerById(x.playerId)?.heroClass === 'bard')) pow += 2; // Şöhret: the bard's tune lifts every hero
    } else {
      if (this.ownsTileBySprite(p.id, 'comp_imp')) pow += 2;
      if (c.ownerId === p.id) pow += 2;
    }
    return Math.max(1, pow);
  }

  _beginBattle(c) {
    if (c.stage === 'BATTLE') return;
    // Offers still on the table when the council closes are declined
    for (const o of c.helpOffers || []) {
      if (!c.passedPlayerIds.includes(o.helperId)) c.passedPlayerIds.push(o.helperId);
      c.playerDecisions[o.helperId] = { type: 'declined', label: '✕ Teklifi reddedildi' };
    }
    c.helpOffers = [];
    const fighter = this.getPlayerById(c.fighterId);
    const units = [this._makeUnit('hero', fighter)], gear = c.feast?.bought || {};
    if (gear.guard) units[0].shield = GUARD_CHARGES;
    if (gear.phoenix) units[0].phoenix = true;
    const pet = this._makePet(fighter);
    if (pet) {
      units[0].powerBonus -= pet.tileBonus;
      units.push(pet);
    }
    (c.summons || []).forEach((sm, i) => {
      const owner = this.getPlayerById(sm.ownerId);
      if (owner) units.push(this._makeSummon(owner, sm.sprite, i + 1));
    });
    for (const h of c.helpers || []) {
      const p = this.getPlayerById(h.helperId);
      if (p) units.push(this._makeUnit('hero', p));
    }
    units.push({
      uid: 'monster', side: 'monster', kind: 'monster', name: c.monster.name, sprite: c.monster.sprite,
      seq: ['attack'], seqIdx: 0, lastStep: null, cd: {}, shield: 0, stun: false, poison: null, powerBonus: 0,
      alive: true, defending: false, attackTurn: 0
    });
    for (const sid of c.saboteurIds || []) {
      const p = this.getPlayerById(sid);
      if (p) units.push(this._makeUnit('monster', p));
    }
    c.units = units;
    c.stage = 'BATTLE';
    c.round = 1;
    const participants = units.filter((u) => u.kind === 'player' && !this.getPlayerById(u.playerId).isBot);
    c.actionMs = participants.length ? ACTION_MS : BOT_ACTION_MS;
    // Shared screens need enough time to switch roles. Spectators never slow down bot-only rounds.
    c.inputMs = participants.length ? (c.boss ? 2500 : 2100) + (participants.length - 1) * 400 : 680;
    c.decideMs = participants.length ? (c.boss ? BOSS_DECIDE_MS : DECIDE_MS) + (participants.length - 1) * 400 : 0;
    c.lastCast = { hero: null, monster: null };
    this._planMonster(c);
    this._openInput(c, 0);
    const heroNames = units.filter((u) => u.side === 'hero').map((u) => u.name).join(', ');
    const monNames = units.filter((u) => u.side === 'monster').map((u) => u.name).join(', ');
    this.addLog(`⚔️ SAVAŞ BAŞLADI! 🛡️ ${heroNames}  VS  👹 ${monNames}`, 'combat');
  }

  // Opens the window for the next move. playMs: how long the blows just rolled take to be shown.
  _openInput(c, playMs) {
    c.lastActionAt = Date.now();
    c.playMs = playMs;
    const decide = playMs ? c.decideMs : c.inputMs;
    c.nextActionAt = c.lastActionAt + (c.decideMs ? playMs + decide : Math.max(c.inputMs, playMs));
    c.goldAt = null;
    if (!this.settings.timedStrike || !c.decideMs) return;
    // The zone moves from round to round, always after the last blow and never against the closing edge.
    const spare = Math.max(0, decide - 450 - GOLD_ZONE_MS - 250);
    const from = c.lastActionAt + playMs + 450 + Math.round(spare * (((c.round * 7 + this.combatSerial * 3) % 10) / 9));
    c.goldAt = { from, to: from + GOLD_ZONE_MS };
  }

  _monsterStyle(c, u) {
    const rules = c.monster.rules || {};
    if (rules.attack !== 'boss') return rules.attack || 'single';
    if (u.attackTurn % 2 === 0) return 'cleave';
    return rules.drainBoss ? 'drain' : 'heavy';
  }

  // Decides the monster's next move now, so the players can see it coming. Only a heavy blow fixes its target.
  _planMonster(c) {
    const u = (c.units || []).find((x) => x.kind === 'monster');
    if (!u || !u.alive) {
      c.intent = null;
      return;
    }
    const style = this._monsterStyle(c, u);
    const windup = this.settings.counter && c.monster.rules?.attack !== 'boss' && u.attackTurn % WINDUP_EVERY === 1;
    const heavy = windup || (c.monster.rules?.attack === 'boss' && style !== 'cleave');
    const target = heavy ? this._monsterTarget(c) : null;
    c.intent = { style, heavy, windup, targetUid: target ? target.uid : null, counter: Boolean(heavy && this.settings.counter && c.round >= (c.counterReady || 0)) };
  }

  _monsterTarget(c) {
    const heroes = c.units.filter((x) => x.alive && x.side === 'hero');
    const fighterU = heroes.find((h) => h.playerId === c.fighterId);
    const others = heroes.filter((h) => h !== fighterU);
    if (fighterU && (others.length === 0 || Math.random() < 0.6)) return fighterU;
    return others[Math.floor(Math.random() * others.length)] || fighterU || null;
  }

  _councilSettled(c) {
    if ((c.helpOffers || []).length > 0) return false;
    return this.players
      .filter((p) => p.id !== c.fighterId)
      .every(
        (p) =>
          (c.passedPlayerIds || []).includes(p.id) ||
          (c.helpers || []).some((h) => h.helperId === p.id) ||
          (c.saboteurIds || []).includes(p.id)
      );
  }

  /** Advances the combat by time: closes the council, then plays a round whenever it is due. */
  tickCombat(now = Date.now()) {
    const c = this.activeCombat;
    if (this.status !== 'playing' || this.phase !== 'COMBAT_NEGOTIATION' || !c) return { done: true, changed: false };
    if (c.stage !== 'BATTLE') {
      const end = (c.startedAt ?? now) + c.negotiationDurationMs;
      const min = c.mode === 'final_boss' && this.players.some(p=>!p.isBot) ? 3200 : COUNCIL_MIN_MS;
      const settled = this._councilSettled(c) && now >= (c.startedAt ?? now) + min;
      if (now >= end || settled) {
        this._beginBattle(c);
        return { changed: true, nextAt: c.nextActionAt };
      }
      return { changed: false, nextAt: Math.min(end, now + 400) };
    }
    if (now < (c.nextActionAt || 0)) return { changed: false, nextAt: c.nextActionAt };
    const res = this._runCombatRound(c);
    const still = this.activeCombat === c && this.phase === 'COMBAT_NEGOTIATION';
    return { changed: true, nextAt: still ? c.nextActionAt : null, done: !still, outcome: res.outcome };
  }

  /** The fighter skips the rest of the council (pending offers are declined). */
  startBattleNow(fighterId) {
    const c = this.activeCombat;
    if (this.phase !== 'COMBAT_NEGOTIATION' || !c) return { error: 'Aktif savaş yok.' };
    if (c.fighterId !== fighterId) return { error: 'Savaşı sadece savaşan kahraman başlatabilir.' };
    if (c.stage === 'BATTLE') return { ok: true };
    if (c.mode === 'final_boss' && this.players.some(p=>!p.isBot) && Date.now() < c.startedAt+3200) {
      return {error:'Ejderha uyanıyor. Rakiplerin hamleleri bekleniyor.'};
    }
    this._beginBattle(c);
    return { ok: true };
  }

  declineHelpOffer(fighterId, helperId) {
    const c = this.activeCombat;
    if (this.phase !== 'COMBAT_NEGOTIATION' || !c) return { error: 'Aktif savaş yok.' };
    if (c.fighterId !== fighterId) return { error: 'Teklifleri sadece savaşan kahraman reddedebilir.' };
    const offer = (c.helpOffers || []).find((o) => o.helperId === helperId);
    if (!offer) return { error: 'Böyle bir teklif yok.' };
    c.helpOffers = c.helpOffers.filter((o) => o.helperId !== helperId);
    if (!c.passedPlayerIds.includes(helperId)) c.passedPlayerIds.push(helperId);
    c.playerDecisions[helperId] = { type: 'declined', label: '✕ Teklifi reddedildi' };
    this.addLog(`✕ **${c.fighterName}**, **${offer.helperName}** oyuncusunun destek teklifini reddetti.`, 'info');
    return { ok: true };
  }

  // Replace just this beat of the sequence. Repeated inputs change the choice, never the clock.
  // tapAt: the server clock as the player's screen showed it. Judged once per round, on the first tap.
  queueBattleStep(playerId, combatId, round, step, tapAt = null) {
    const c = this.activeCombat;
    if (this.status !== 'playing' || this.phase !== 'COMBAT_NEGOTIATION' || c?.stage !== 'BATTLE' ||
        combatId !== c.id || round !== c.round || Date.now() >= c.nextActionAt) {
      return { error: 'Bu turun hamle süresi doldu.' };
    }
    const u = c.units.find((x) => x.kind === 'player' && x.playerId === playerId);
    if (!u?.alive || u.stun) return { error: 'Bu tur hamle yapamazsın.' };
    const p = this.getPlayerById(playerId);
    if (step !== 'attack' && step !== 'defend' && step !== 'auto') {
      const skill = p.skills.find((sk) => sk.id === step);
      if (!skill || !Object.hasOwn(SKILLS, step)) return { error: 'Bilinmeyen beceri.' };
      if (c.round < (u.cd[step] || 0)) return { error: 'Beceri henüz hazır değil.' };
      if (p.hp <= (SKILLS[step].hpCost || 0)) return { error: 'Yeterli can yok.' };
    }
    u.queuedStep = step === 'auto' ? null : step;
    if (c.goldAt && step !== 'auto' && u.timing?.round !== c.round) {
      const late = Date.now() - tapAt;
      const good = Number.isFinite(tapAt) && late >= -80 && late <= TAP_LAG_MS && tapAt >= c.goldAt.from && tapAt <= c.goldAt.to;
      u.timing = { round: c.round, good };
    }
    return { ok: true, perfect: Boolean(step !== 'auto' && u.timing?.round === c.round && u.timing.good) };
  }

  // Next step of the unit's sequence (advances the pointer). A skill on cooldown becomes a basic attack.
  _nextStep(c, u) {
    const n = Math.max(1, u.seq.length);
    for (let tries = 0; tries < n; tries++) {
      const id = u.seq[u.seqIdx % n];
      u.seqIdx = (u.seqIdx + 1) % n;
      if (id === 'attack' || id === 'defend') return id;
      const def = SKILLS[id];
      if (!def) continue;
      const p = this.getPlayerById(u.playerId);
      if (!p || !(p.skills || []).some((s) => s.id === id)) continue;
      if (def.hpCost && p.hp <= def.hpCost) return 'attack';
      if (c.round < (u.cd[id] || 0)) return 'attack';
      return id;
    }
    return 'attack';
  }

  _pickTarget(c, u, enemies) {
    if (u.side === 'hero') {
      const sabs = enemies.filter((e) => e.kind === 'player');
      // helpers hunt down saboteurs first; the fighter finishes off a saboteur who is nearly down
      const weakest = sabs.sort((a, b) => this._uHp(c, a) - this._uHp(c, b))[0];
      if (weakest && (u.playerId !== c.fighterId || this._uHp(c, weakest) <= this._uMaxHp(c, weakest) * 0.3)) return weakest;
      return enemies.find((e) => e.kind === 'monster') || enemies[0];
    }
    return enemies.find((e) => e.playerId === c.fighterId) || enemies[0];
  }

  _rollDamage(c, att, def, bonus, mul) {
    const die = d6();
    const P = this._uPower(c, att);
    const D = this._uPower(c, def);
    let dmg = Math.max(1, P - Math.floor(D / 2)) + die + (bonus || 0);
    // rogue 'shadow strike': crits on a 5 as well
    const rogue = att.kind === 'player' && this.getPlayerById(att.playerId)?.heroClass === 'rogue';
    const crit = die === 6 || (rogue && die === 5);
    if (crit) dmg = dmg * 1.5;
    return { dmg: Math.max(1, Math.round(dmg * (mul || 1))), crit };
  }

  // Applies a hit (shield, defend, armor, death). Returns { dmg, blocked, killed }.
  _hit(c, target, dmg) {
    if (!target.alive) return { dmg: 0, blocked: false, killed: false };
    if (target.shield > 0) {
      target.shield -= 1;
      return { dmg: 0, blocked: true, killed: false };
    }
    let d = dmg;
    if (target.kind === 'player' && target.side === 'monster') d = Math.round(d * SABOTEUR_DAMAGE_TAKEN);
    if (target.defending) d = Math.max(1, Math.round(d * 0.4));
    if (target.kind === 'player' && this.ownsTileBySprite(target.playerId, 'item_armor')) d = Math.max(3, Math.round(d * 0.75));
    if (target.kind === 'pet') {
      target.hp = Math.max(0, target.hp - d);
      if (target.hp <= 0) {
        this._unitDown(c, target);
        return { dmg: d, blocked: false, killed: true };
      }
      return { dmg: d, blocked: false, killed: false };
    }
    if (target.kind === 'monster') {
      c.monsterHp = Math.max(0, c.monsterHp - d);
      if (c.monsterHp <= 0) {
        this._unitDown(c, target);
        return { dmg: d, blocked: false, killed: true };
      }
      return { dmg: d, blocked: false, killed: false };
    }
    const p = this.getPlayerById(target.playerId);
    if (!p) return { dmg: 0, blocked: false, killed: false };
    p.hp -= d;
    if (p.hp <= 0 && target.phoenix) {
      target.phoenix = false;
      p.hp = Math.ceil(p.maxHp * PHOENIX_HEALTH);
      this.addLog(`🪶 Anka tüyü yandı: **${p.name}** küllerinden doğdu!`, 'highlight');
      return { dmg: d, blocked: false, killed: false, revived: p.hp };
    }
    if (p.hp <= 0) {
      this._unitDown(c, target);
      return { dmg: d, blocked: false, killed: true };
    }
    return { dmg: d, blocked: false, killed: false };
  }

  // A second entry behind the blow, so the screen shows the fall and the rise
  _rise(u, r) {
    return r.revived ? [{ uid: u.uid, name: u.name, heal: r.revived, revived: true }] : [];
  }

  _unitDown(c, u) {
    u.alive = false;
    u.poison = null;
    if (u.kind === 'monster') {
      c.monsterHp = 0;
      return;
    }
    if (u.kind === 'pet') {
      this.addLog(`🐾 Yoldaş **${u.name}** yaralandı ve geri çekildi.`, 'warning');
      return;
    }
    const p = this.getPlayerById(u.playerId);
    if (!p) return;
    if (u.side === 'hero') {
      if (p.id === c.fighterId) {
        p.hp = 1;
        c.fighterDown = true;
        this.addLog(`💥 **${p.name}** yere serildi!`, 'danger');
      } else {
        p.hp = Math.ceil(p.maxHp * 0.35);
        c.helpers = (c.helpers || []).filter((h) => h.helperId !== p.id);
        c.helperId = c.helpers[0] ? c.helpers[0].helperId : null;
        c.helperName = c.helpers.map((h) => h.helperName).join(', ') || null;
        this.addLog(`💥 Desteğe gelen **${p.name}** bayıldı ve ittifaktan (ve ganimet payından) düştü!`, 'danger');
      }
      return;
    }
    // A saboteur died: level, gold and a card go to the fighter as a bounty
    p.hp = Math.ceil(p.maxHp * 0.35);
    const fighter = this.getPlayerById(c.fighterId);
    const lostLevel = p.level > 1 ? 1 : 0;
    p.level -= lostLevel;
    const goldLost = bountyGold(p.gold);
    this.adjustGold(p, -goldLost);
    if (fighter) this.adjustGold(fighter, goldLost);
    let cardNote = '';
    if (p.hand.length > 0 && fighter) {
      const [card] = p.hand.splice(Math.floor(Math.random() * p.hand.length), 1);
      fighter.hand.push(card);
      this.notePrivateDraw(fighter, [card]);
      cardNote = ', 1 kart';
    }
    c.saboteurDeaths = (c.saboteurDeaths || []).concat(p.id);
    p.stats.sabotagedCount = p.stats.sabotagedCount || 0;
    this.addLog(
      `☠️ KÖSTEKÇİ DÜŞTÜ! **${p.name}** canavarın yanında savaşırken öldü: ${lostLevel ? '-1 Seviye, ' : ''}-${goldLost}G${cardNote} → ganimet **${fighter ? fighter.name : ''}**'e geçti!`,
      'highlight'
    );
  }

  _unitAct(c, u) {
    const automatic = this._nextStep(c, u);
    const chosen = u.queuedStep;
    u.queuedStep = null;
    const stepId = chosen && this._uHp(c, u) > (SKILLS[chosen]?.hpCost || 0) ? chosen : automatic;
    const step = this._stepDef(stepId);
    // A teammate's last cast can open the combo too. Guard-and-strike stays personal.
    const ally = c.lastCast?.[u.side];
    const own = findCombo(u.lastStep, stepId, step.kind);
    const team = !own && ally && ally.uid !== u.uid && ally.step !== 'defend' ? findCombo(ally.step, stepId, step.kind) : null;
    const combo = own || team;
    const perfect = Boolean(chosen && stepId === chosen && u.timing?.round === c.round && u.timing.good);
    const timed = perfect ? TIMED_MUL : 1;
    u.lastStep = stepId;
    if (c.lastCast) c.lastCast[u.side] = { uid: u.uid, step: stepId };
    if (SKILLS[stepId]) u.cd[stepId] = c.round + (step.cooldown || 0);
    const p = this.getPlayerById(u.playerId);
    const necroSpell = p && p.heroClass === 'necromancer' && (step.poison || step.selfHeal);
    const mage = p && (p.heroClass === 'mage' || necroSpell) ? 3 : 0;
    const firstShot = p && p.heroClass === 'ranger' && c.round === 1 && step.kind !== 'heal' && step.kind !== 'shield' && step.kind !== 'defend';
    const allies = c.units.filter((x) => x.alive && x.side === u.side);
    const enemies = c.units.filter((x) => x.alive && x.side !== u.side);
    const act = {
      actor: u.uid, actorName: u.name, side: u.side, step: stepId, name: step.name, icon: step.icon, fx: step.fx,
      target: step.target, hits: [], combo: combo ? { id: combo.id, name: combo.name, icon: combo.icon, team: Boolean(team) } : null
    };
    const parts = [];
    if (perfect) {
      act.perfect = true;
      parts.push('🎯 Tam isabet');
    }

    if (step.kind === 'defend') {
      u.defending = true;
      const healed = this._uHeal(c, u, 6);
      act.hits.push({ uid: u.uid, name: u.name, heal: healed });
      parts.push(`🛡️ savunmada (+${healed} Can)`);
    } else if (step.kind === 'heal') {
      const amount = Math.round(((step.heal || 0) + mage) * (combo && combo.healMul ? combo.healMul : 1) * timed);
      for (const a of allies) {
        const healed = this._uHeal(c, a, amount);
        act.hits.push({ uid: a.uid, name: a.name, heal: healed });
      }
      parts.push(`${step.icon} ${step.name}: takım +${amount} Can`);
    } else if (step.kind === 'shield') {
      const charges = combo && combo.shieldCharges ? combo.shieldCharges : 1;
      for (const a of allies) {
        a.shield = Math.max(a.shield, charges);
        act.hits.push({ uid: a.uid, name: a.name, shield: charges });
      }
      parts.push(`${step.icon} ${step.name}: takıma ${charges} darbelik kalkan`);
    } else {
      // damage (and rage, which buffs itself and then strikes)
      let bonus = (step.bonusDmg || 0) + (step.bonusDmg ? mage : 0);
      if (step.kind === 'rage' && p) {
        p.hp = Math.max(1, p.hp - (step.hpCost || 0));
        u.powerBonus += step.powerGain || 0;
        bonus = 0;
        parts.push(`${step.icon} ${step.name} (+${step.powerGain} Güç)`);
      }
      if (enemies.length > 0) {
        const targets = step.target === 'all' ? enemies : [this._pickTarget(c, u, enemies)];
        const mul = (step.target === 'all' ? 0.6 : 1) * (combo && combo.dmgMul ? combo.dmgMul : 1) * (firstShot ? 2 : 1) * timed;
        if (firstShot) parts.push('🏹 İlk Atış x2');
        for (const t of targets) {
          const roll = this._rollDamage(c, u, t, bonus, mul);
          let dmg = roll.dmg;
          if (combo && combo.detonatePoison && t.poison) {
            dmg += t.poison.dmg * t.poison.rounds;
            t.poison = null;
          }
          const r = this._hit(c, t, dmg);
          const hit = { uid: t.uid, name: t.name, dmg: r.dmg, crit: roll.crit, blocked: r.blocked, killed: r.killed };
          if (!r.blocked && t.alive) {
            if (step.poison) {
              t.poison = { dmg: step.poison + mage, rounds: step.poisonRounds || 3 };
              hit.poisoned = true;
            }
            if ((combo && combo.stunAll) || (step.stunChance && Math.random() < step.stunChance)) {
              t.stun = true;
              hit.stunned = true;
            }
          }
          act.hits.push(hit, ...this._rise(t, r));
        }
        const total = act.hits.reduce((s, h) => s + (h.dmg || 0), 0);
        parts.push(`${step.kind === 'rage' ? '⚔️ Saldırı' : `${step.icon} ${step.name}`}: ${total} hasar${act.hits.some((h) => h.crit) ? ' (KRİTİK!)' : ''}`);
      }
      if (step.selfHeal) {
        const healed = this._uHeal(c, u, step.selfHeal);
        act.selfHeal = healed;
      }
    }
    if (combo) parts.unshift(`🔗 ${team ? 'TAKIM KOMBOSU' : 'KOMBO'} ${combo.name}!`);
    act.text = `${u.name}: ${parts.join(', ')}`;
    return act;
  }

  _monsterAct(c, u) {
    const rules = c.monster.rules || {};
    const style = this._monsterStyle(c, u);
    const intent = c.intent || {};
    u.attackTurn += 1;
    const heroes = c.units.filter((x) => x.alive && x.side === 'hero');
    const act = {
      actor: u.uid, actorName: u.name, side: 'monster', step: `monster_${style}`, name: c.monster.name, icon: '👹', fx: style,
      target: style === 'cleave' ? 'all' : 'single', hits: [], combo: null
    };
    if (heroes.length === 0) return act;
    if (intent.heavy) act.heavy = true;
    const pickOne = () => heroes.find((h) => h.alive && h.uid === intent.targetUid) || this._monsterTarget(c);
    const strike = (t, mul) => {
      if (!t || !t.alive) return;
      // Counter: the announced target guards in time, takes nothing and throws the monster off balance.
      if (intent.counter && t.uid === intent.targetUid && t.defending && t.kind === 'player' &&
          (!this.settings.timedStrike || (t.timing?.round === c.round && t.timing.good))) {
        u.stun = true;
        c.counterReady = c.round + COUNTER_REST;
        act.countered = t.uid;
        act.hits.push({ uid: t.uid, name: t.name, dmg: 0, blocked: true, countered: true });
        return;
      }
      const die = d6();
      const D = this._uPower(c, t);
      const raw = (Math.max(2, this._uPower(c, u) - Math.floor(D / 2)) + die) * mul * (rules.heavy || 1);
      const r = this._hit(c, t, Math.max(1, Math.round(raw)));
      const hit = { uid: t.uid, name: t.name, dmg: r.dmg, blocked: r.blocked, killed: r.killed, crit: die === 6 };
      if (!r.blocked && style === 'drain') hit.drained = this._uHeal(c, u, Math.floor(r.dmg / 2));
      if (!r.blocked && (style === 'poison' || (c.dragonPhase === 2 && style === 'cleave')) && t.alive) {
        t.poison = { dmg: 4, rounds: 2 };
        hit.poisoned = true;
      }
      act.hits.push(hit, ...this._rise(t, r));
    };
    if (intent.windup) {
      Object.assign(act, { target: 'single', fx: 'heavy', step: 'monster_heavy' });
      strike(pickOne(), WINDUP_MUL);
    } else if (style === 'cleave') heroes.forEach((t) => strike(t, 0.6));
    else if (style === 'double') {
      strike(pickOne(), 0.7);
      strike(pickOne(), 0.7);
    } else if (style === 'heavy') strike(pickOne(), 1.3);
    else strike(pickOne(), 1);
    const total = act.hits.reduce((s, h) => s + (h.dmg || 0), 0);
    const styleName = { single: 'Saldırı', double: 'Çifte Darbe', cleave: 'Alan Saldırısı', drain: 'Can Emme', poison: 'Zehirli Isırık', heavy: 'Ağır Darbe' }[style] || 'Saldırı';
    act.styleName = intent.windup ? 'Ağır Darbe' : styleName;
    act.text = `👹 ${c.monster.name} ${act.styleName}: ${act.hits.map((h) => (h.countered ? `${h.name} KARŞILADI, canavar sersemledi` : h.blocked ? `${h.name} engelledi` : h.revived ? `${h.name} küllerinden doğdu` : `${h.name} -${h.dmg}`)).join(', ') || total}`;
    return act;
  }

  _stampRound(c, ev) {
    ev.at = Date.now();
    ev.combatId = c.id;
    ev.seq = this._combatSeq = (this._combatSeq || 0) + 1;
    ev.monsterHp = c.monsterHp;
    ev.monsterMaxHp = c.monsterMaxHp;
    this.lastCombatRound = ev;
    return ev;
  }

  _pushRound(c, ev, text) {
    this._stampRound(c, ev);
    ev.text = text;
    c.lastRound = ev;
    c.roundLog.unshift(text);
    if (c.roundLog.length > 6) c.roundLog.length = 6;
  }

  _battleOver(c) {
    if (c.monsterHp <= 0) return true;
    if (c.fighterDown) return true;
    return !c.units.some((x) => x.alive && x.side === 'hero');
  }

  _runCombatRound(c) {
    const actions = [];
    // Capture the actual health at impact, before death recovery, loot and level-up healing.
    const record = (action) => {
      action.monsterHp = c.monsterHp;
      action.heroHp = c.fighterDown ? 0 : this.getPlayerById(c.fighterId).hp;
      actions.push(action);
    };
    const order = [
      ...c.units.filter((u) => u.side === 'hero'),
      ...c.units.filter((u) => u.kind === 'monster'),
      ...c.units.filter((u) => u.side === 'monster' && u.kind === 'player')
    ];
    for (const u of order) {
      if (!u.alive || this._battleOver(c)) continue;
      u.defending = false; // a guard holds until its owner moves again, on either side
      if (u.stun) {
        u.stun = false;
        u.queuedStep = null;
        record({ actor: u.uid, actorName: u.name, side: u.side, step: 'stunned', icon: '💫', name: 'Sersem', hits: [], text: `💫 ${u.name} sersemledi, bu tur boş geçti` });
        continue;
      }
      record(u.kind === 'monster' ? this._monsterAct(c, u) : u.kind === 'pet' ? this._petAct(c, u) : this._unitAct(c, u));
    }
    // Poison ticks at the end of the round
    if (!this._battleOver(c)) {
      for (const u of c.units) {
        if (!u.alive || !u.poison || u.poison.rounds <= 0) continue;
        // Poison bypasses guard. Apply it to the actual unit so _unitDown clears status exactly once.
        const keep = [u.shield, u.defending];
        u.shield = 0;
        u.defending = false;
        const r = this._hit(c, u, u.poison.dmg);
        [u.shield, u.defending] = keep;
        if (u.poison) u.poison.rounds -= 1;
        record({ actor: u.uid, actorName: u.name, side: u.side, step: 'poison_tick', icon: '☠️', name: 'Zehir', hits: [{ uid: u.uid, name: u.name, dmg: r.dmg, killed: r.killed }, ...this._rise(u, r)], text: `☠️ ${u.name} zehirden -${r.dmg}` });
        if (u.poison && u.poison.rounds <= 0) u.poison = null;
        if (this._battleOver(c)) break;
      }
    }

    const ev = { n: c.round, kind: 'team', actionMs: c.actionMs, actions };
    const phase = this._dragonPhase(c);
    if (phase) ev.phase = phase;
    // legacy summary fields for older views
    ev.heroDmg = actions.filter((a) => a.side === 'hero').reduce((s, a) => s + a.hits.filter((h) => h.uid === 'monster').reduce((x, h) => x + (h.dmg || 0), 0), 0);
    const text = `Tur ${c.round} — ${actions.map((a) => a.text).filter(Boolean).join(' · ')}`;

    if (c.monsterHp <= 0) {
      this._pushRound(c, ev, `${text}. ${c.monster.name} yıkıldı!`);
      const res = this._finishCombat(c.fighterId, true);
      return { ...res, round: ev };
    }
    if (this._battleOver(c)) {
      this._pushRound(c, ev, `${text}. Kahramanlar düştü!`);
      const res = this._finishCombat(c.fighterId, false);
      return { ...res, round: ev };
    }
    this._pushRound(c, ev, text);
    c.round += 1;
    this._planMonster(c);
    this._openInput(c, this._playMs(c, actions.length) + (phase && c.decideMs ? PHASE_SCENE_MS : 0));
    ev.playMs = this._playMs(c, actions.length);
    if (c.round > c.maxRounds) {
      this.addLog(`⌛ ${c.maxRounds} turda **${c.monster.name}** devrilemedi; kahramanlar geri çekilmek zorunda!`, 'warning');
      const res = this._finishCombat(c.fighterId, false);
      return { ...res, round: ev };
    }
    return { ok: true, outcome: 'continue', round: ev };
  }

  // How long the blows of one round are on screen
  _playMs(c, count) {
    if (!c.decideMs) return count * c.actionMs + 80;
    return Math.min(count * SHOW_ACTION_MS, Math.max(c.inputMs, count * c.actionMs + 80));
  }

  // The last dragon changes its fight at two thirds and one third of its health, one phase at a time.
  _dragonPhase(c) {
    if (!c.dragonPhase || c.monsterHp <= 0 || c.fighterDown) return 0;
    const share = c.monsterHp / c.monsterMaxHp;
    if (!(c.dragonPhase === 1 && share <= 0.66) && !(c.dragonPhase === 2 && share <= 0.33)) return 0;
    const dragon = c.units.find((x) => x.kind === 'monster');
    c.dragonPhase += 1;
    dragon.attackTurn = 0;
    if (c.dragonPhase === 3) dragon.powerBonus += DRAGON_RAGE;
    this.addLog(c.dragonPhase === 2 ? '🐉 Kadim Ejderha havalandı! Taç Ateşi artık yakıyor.' : `🌋 Zemin çöktü! Kadim Ejderha öfkelendi: +${DRAGON_RAGE} güç.`, 'danger');
    return c.dragonPhase;
  }

  // Retreat is immediate and separate from queued actions.
  combatAction(playerId, action) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.fighterId !== playerId) return { error: 'Sadece ana savaşçı kaçabilir.' };
    if (action !== 'flee') return { error: 'Savaş beceri dizisiyle otomatik oynanıyor.' };
    const actor = this.getPlayerById(playerId);
    this._pushRound(c, { n: c.round, kind: 'team', actions: [{ actor: actor.id, actorName: actor.name, side: 'hero', step: 'flee', icon: '🏃', name: 'Kaç', hits: [], text: `🏃 ${actor.name} savaştan çekildi!` }] }, `🏃 ${actor.name} savaştan çekildi!`);
    const res = this._finishCombat(playerId, false);
    return { ...res, fled: true };
  }

  // Plays the whole combat out instantly (timeouts, recovery, tests).
  resolveCombat(playerId) {
    if (this.phase !== 'COMBAT_NEGOTIATION' || !this.activeCombat) return { error: 'Aktif savaş yok.' };
    const c = this.activeCombat;
    if (c.fighterId !== playerId) return { error: 'Savaşı sadece aktif savaşçı çözümleyebilir.' };
    if (c.stage !== 'BATTLE') this._beginBattle(c);
    let res = { error: 'Savaş çözümlenemedi.' };
    for (let i = 0; i < c.maxRounds + 2; i++) {
      res = this._runCombatRound(c);
      if (!res || res.outcome !== 'continue' || this.activeCombat !== c) break;
    }
    return res;
  }

  _applyBadStuff(victim, c, multiplier = 1) {
    const rules = c.monster.rules || {};
    const notes = [];
    let goldLost = 0;
    let levelLost = 0;
    let actualLoss = 0;
    let droppedCardName = null;
    let fainted = false;
    for (const entry of rules.lose || [{ hp: 25 }, { gold: 40 }]) {
      if (entry.gold) {
        goldLost += Math.round((entry.gold + (c.extraBadGoldFromSabotage || 0)) * multiplier);
      }
      if (entry.hp) {
        const r = this.damagePlayer(victim, Math.max(10, Math.round(entry.hp * multiplier)), c.monster.name);
        actualLoss += r.actualLoss;
        fainted ||= r.fainted;
      }
      if (multiplier < 1) continue; // a clean escape only costs HP and some gold
      if (entry.level && victim.level > 1 && !fainted) { // fainting already took a level
        const l = Math.min(entry.level, victim.level - 1);
        victim.level -= l;
        levelLost += l;
      }
      if (entry.dropCards) {
        for (let i = 0; i < entry.dropCards && victim.hand.length > 0; i++) {
          const dropped = victim.hand.splice(Math.floor(Math.random() * victim.hand.length), 1)[0];
          droppedCardName = dropped?.name || 'Kart';
        }
        notes.push(`-${entry.dropCards} kart`);
      }
      if (entry.discardHand && victim.hand.length > 0) {
        notes.push(`${victim.hand.length} kartın tamamı`);
        victim.hand = [];
      }
      if (entry.loseGear && victim.gearPowerBonus > 0) {
        const g = Math.min(entry.loseGear, victim.gearPowerBonus);
        victim.gearPowerBonus -= g;
        notes.push(`-${g} ekipman gücü`);
      }
      if (entry.curse) {
        victim.tempPowerDebuff = Math.min(victim.tempPowerDebuff || 0, -entry.curse);
        notes.push(`lanet -${entry.curse} Güç`);
      }
      if (entry.jail) {
        const jailIdx = BOARD_TILES.findIndex((t) => t.subtype === 'jail');
        victim.position = jailIdx >= 0 ? jailIdx : 9;
        victim.inJail = true;
        victim.jailTurns = 0;
        notes.push('Hapis');
      }
      if (entry.loseProperty) {
        const owned = Object.entries(this.boardState)
          .filter(([, st]) => st.ownerId === victim.id)
          .map(([idx]) => BOARD_TILES[Number(idx)])
          .filter(Boolean)
          .sort((a, b) => (a.price || 0) - (b.price || 0));
        if (owned[0]) {
          const st = this.boardState[owned[0].index];
          st.ownerId = null;
          st.level = 1;
          st.invested = 0;
          this._clearPropertyOffer(owned[0].index);
          notes.push(`${owned[0].name} kaybedildi`);
        }
      }
    }
    if (goldLost > 0) {
      if (c.mode === 'rival_challenge' && c.ownerId) {
        const owner = this.getPlayerById(c.ownerId);
        const metrics = this.getTileMetrics(c.tileIndex);
        const fine = Math.round((metrics.toll * 1.3 + (c.extraBadGoldFromSabotage || 0)) * multiplier);
        const receiver = owner && owner.id !== victim.id ? owner : null;
        goldLost = this._pay(victim, receiver, fine);
        if (receiver) receiver.stats.tollsCollected += goldLost;
      } else {
        goldLost = this._pay(victim, null, goldLost);
        this.treasurePoolGold += Math.round(goldLost / 2);
      }
    }
    return { actualLoss, goldLost, levelLost, droppedCardName, notes };
  }

  // kept for callers/tests that use the old name
  applyMonsterDefeatPenalties(victim, c, multiplier = 1) {
    return this._applyBadStuff(victim, c, multiplier);
  }

  // Saboteurs alive at the end of a lost fight share the spoils: a card each and half of the fighter's gold loss.
  _rewardSaboteurs(c, fighterGoldLost) {
    const alive = (c.units || []).filter((u) => u.side === 'monster' && u.kind === 'player' && u.alive);
    if (alive.length === 0) return '';
    const share = Math.floor((fighterGoldLost || 0) / 2 / alive.length);
    const names = [];
    for (const u of alive) {
      const p = this.getPlayerById(u.playerId);
      if (!p) continue;
      if (share > 0) this.adjustGold(p, share);
      this.giveCards(p, 1);
      names.push(p.name);
    }
    return ` 😈 Köstekçiler (${names.join(', ')}) ganimeti paylaştı: ${share > 0 ? `+${share}G ve ` : ''}+1 kart!`;
  }

  rollEscape(playerId) {
    if (this.phase !== 'COMBAT_ESCAPE' || !this.activeCombat) return { error: 'Kaçış evresinde değilsin.' };
    const c = this.activeCombat;
    if (c.fighterId !== playerId) return { error: 'Kaçış zarını sadece savaşan kahraman atabilir.' };

    const fighter = this.getPlayerById(c.fighterId);
    const helpers = c.helpers && c.helpers.length > 0 ? c.helpers : c.helperId ? [{ helperId: c.helperId }] : [];
    const rules = c.monster.rules || {};

    const roll = Math.floor(Math.random() * 6) + 1;
    const bonus = this.getPlayerEscapeBonus(fighter.id);
    const total = roll + bonus;

    if (total >= 5) {
      let escapeTollMsg = '';
      if (c.mode === 'rival_challenge' && c.ownerId) {
        const owner = this.getPlayerById(c.ownerId);
        const metrics = this.getTileMetrics(c.tileIndex);
        const halfToll = this._pay(fighter, owner, Math.round(metrics.toll * 0.5));
        escapeTollMsg = ` (Kaçarken zindan sahibine ${halfToll}G ödedi)`;
      }
      const helperMsgs = [];
      for (const h of helpers) {
        const helperPlayer = this.getPlayerById(h.helperId);
        if (!helperPlayer) continue;
        const hPen = this._applyBadStuff(helperPlayer, c, 0.5);
        helperMsgs.push(`${helperPlayer.name} geri çekilirken -${hPen.actualLoss} Can, -${hPen.goldLost}G`);
      }
      const sabMsg = this._rewardSaboteurs(c, 0);
      this.addLog(
        `🏃💨 KAÇIŞ ZARI! **${fighter.name}** ${roll}${bonus ? `+${bonus}` : ''} attı ve **${c.monster.name}** pençesinden kurtuldu!${escapeTollMsg}${helperMsgs.length ? ` (${helperMsgs.join(' | ')})` : ''}${sabMsg}`,
        helpers.length > 0 ? 'warning' : 'success'
      );
      this.activeCombat = null;
      this.phase = 'POST_ACTION';
      return { escaped: true, roll, bonus, total };
    }

    const fPen = this._applyBadStuff(fighter, c, 1);
    const helperMsgs = [];
    for (const h of helpers) {
      const helperPlayer = this.getPlayerById(h.helperId);
      if (!helperPlayer) continue;
      const hPen = this._applyBadStuff(helperPlayer, c, 0.6);
      helperMsgs.push(`${helperPlayer.name}: -${hPen.actualLoss} Can, -${hPen.goldLost}G`);
    }
    const sabMsg = this._rewardSaboteurs(c, fPen.goldLost);
    const extra = [`-${fPen.actualLoss} Can`];
    if (fPen.goldLost) extra.push(`-${fPen.goldLost} Altın`);
    if (fPen.levelLost) extra.push(`-${fPen.levelLost} Seviye`);
    extra.push(...fPen.notes);
    this.addLog(
      `💥 KAÇIŞ BAŞARISIZ (Zar: ${roll}${bonus ? `+${bonus}` : ''})! **${fighter.name}** yakalandı! ${rules.loseText || c.monster.badStuff || ''} (${extra.join(', ')})${helperMsgs.length ? ` Yardımcılar: ${helperMsgs.join(' | ')}.` : ''}${sabMsg}`,
      'danger'
    );
    this.activeCombat = null;
    this.phase = 'POST_ACTION';
    return { escaped: false, roll, bonus, total };
  }

  // ==================== PROPERTY UPGRADES & HAND CARDS ====================

  upgradeProperty(playerId, tileIndex) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sadece kendi turunda geliştirme yapabilirsin.' };
    if (this.activeCombat || !['PRE_ROLL','POST_ACTION','TILE_CHOICE'].includes(this.phase)) {
      return {error:'Savaş dışında kendi turunda geliştirebilirsin.'};
    }
    if (player.upgradedThisTurn) return {error:'Bu tur bir mülk geliştirdin.'};

    const tile = BOARD_TILES[tileIndex];
    const state = this.boardState[tileIndex];
    if (!tile || !state || state.ownerId !== playerId) {
      return { error: 'Bu arazi sana ait değil.' };
    }
    if (state.level >= 5) {
      return { error: 'Bu arazi zaten maksimum seviyede (Seviye 5)!' };
    }
    const cost = this.upgradeCostOf(tile);
    if (player.gold < cost) {
      return { error: `Geliştirme için ${cost} Altın gerekli!` };
    }

    this.adjustGold(player, -cost);
    state.level += 1;
    state.invested = (state.invested || 0) + cost;
    player.upgradedThisTurn = true;
    this._clearPropertyOffer(tileIndex);
    this._noteCastle(tileIndex);
    // An open landing shortcut is no longer actionable after using the turn's upgrade.
    if (this.pendingChoice?.type === 'own_property') this._finishPropertyChoice(this.pendingChoice.tileIndex);

    const typeLabel =
      tile.type === 'dungeon'
        ? `Canavar Gücü ve Haraç arttı`
        : `Kahraman Savaş Gücün ve Kira arttı`;
    this.addLog(
      `⬆️ GELİŞTİRME: **${player.name}**, **${tile.name}** için ${cost}G ödedi ve mülkü **Seviye ${state.level}** yaptı! (${typeLabel})`,
      'success'
    );
    return { ok: true, newLevel: state.level };
  }

  setAutoEquip(playerId, enabled) {
    const p = this.getPlayerById(playerId);
    if (!p || this.status !== 'playing' || this.activeCombat || typeof enabled !== 'boolean') return {error:'Şu anda değiştirilemez.'};
    p.autoEquip = enabled;
    if (this.getCurrentPlayer() === p) this.equipPending(p);
    return {ok:true};
  }

  equipPending(p) {
    if (p.autoEquip && !this.activeCombat) this.equipAll(p.id);
  }

  equipAll(playerId) {
    const p = this.getCurrentPlayer();
    if (this.status !== 'playing' || this.activeCombat || p?.id !== playerId) {
      return {error:'Ekipmanı savaş dışında kendi turunda kuşanabilirsin.'};
    }
    const gear = p.hand.filter(card => card.category === 'gear');
    for (const card of gear) this.useHandCard(p.id,card.uid);
    return {ok:true, count:gear.length};
  }

  // step: the place in the battle sequence a skill card was dropped on (0-3), if any
  useHandCard(playerId, cardUid, replaceSkillId = null, step = null) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getPlayerById(playerId);
    if (!player) return { error: 'Oyuncu bulunamadı.' };

    // If in combat negotiation, delegate to playCombatIntervention
    if (this.phase === 'COMBAT_NEGOTIATION') {
      return this.playCombatIntervention(playerId, 'play_card', cardUid);
    }

    if (this.activeCombat) return {error:'Savaş sürüyor.'};
    if (this.getCurrentPlayer()?.id !== playerId) {
      return { error: 'Bu kartı sadece kendi turunda kullanabilirsin.' };
    }

    const idx = player.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return { error: 'Kart bulunamadı.' };
    const card = player.hand[idx];

    if (replaceSkillId !== null && card.category !== 'skill') return {error:'Beceri kartı gerekli.'};
    if (card.category === 'skill') {
      const def = SKILLS[card.skillId];
      if (!def) return { error: 'Bilinmeyen beceri.' };
      if (!player.skills) player.skills = [];
      const known = player.skills.some(sk=>sk.id === def.id);
      const full = !known && player.skills.length >= MAX_SKILL_SLOTS;
      const slot = player.skills.findIndex(sk=>sk.id === replaceSkillId);
      if ((full && slot < 0) || (!full && replaceSkillId !== null)) {
        return {error:'Değiştireceğin beceriyi seç.'};
      }
      player.hand.splice(idx, 1);
      this.cueRelic(player, card.id);
      if (known) {
        player.gearPowerBonus += 1;
        if (step !== null) this._refreshSequenceAfterLearning(player, def.id, step);
        this.addLog(`📖 USTALIK: **${player.name}** zaten bildiği "${def.name}" becerisinde ustalaştı! (+1 Kalıcı Savaş Gücü)`, 'success');
        return { ok: true };
      }
      let replaced = '';
      if (full) {
        const [old] = player.skills.splice(slot, 1);
        replaced = ` ("${old.name}" yerine)`;
        // A replacement keeps the same position(s) in a custom rotation, unless it was dropped on a step.
        player.skillSequence = player.skillSequence?.map(id=>id === old.id ? (step === null ? def.id : 'attack') : id);
      }
      player.skills.push({ ...def });
      this._refreshSequenceAfterLearning(player, def.id, step);
      this.addLog(`📖 BECERİ ÖĞRENİLDİ: **${player.name}** ${def.icon} "${def.name}" becerisini öğrendi!${replaced}`, 'highlight');
      return { ok: true };
    }

    if (card.category === 'gear') {
      player.gearPowerBonus += card.permPower || 0;
      if (card.permEscape) player.escapeBonus += card.permEscape;
      if (card.instantGold) this.adjustGold(player, card.instantGold);
      if (card.maxHpBonus) player.maxHp += card.maxHpBonus;
      if (card.healHp) player.hp = Math.min(player.maxHp, player.hp + card.healHp);
      player.equippedGear.push(card.name);
      player.hand.splice(idx, 1);
      this.cueRelic(player, card.id);
      this.addLog(
        `🛡️ EKİPMAN: **${player.name}** "${card.name}" kuşandı! (+${card.permPower || 0} Kalıcı Savaş Gücü${card.maxHpBonus ? `, +${card.maxHpBonus} Maks Can` : ''}${card.instantGold ? `, +${card.instantGold}G` : ''})`,
        'success'
      );
      return { ok: true };
    }

    if (card.category === 'utility') {
      if (card.healHp && player.hp >= player.maxHp && !this._cursed(player)) {
        return {error:'Canın dolu ve üzerinde lanet yok.'};
      }
      if (card.stealGold && !card.healHp && !card.freeJail && !card.levelUp) {
        const hasVictim = this.players.some((p) => p.id !== player.id && p.gold > 0);
        if (!hasVictim) return { error: 'Çalınacak altını olan bir rakip yok!' };
      }
      if (card.curseRichestRival && !card.healHp && !card.freeJail && !card.levelUp && !card.stealGold &&
          !card.freeUpgradeOwned && !card.collectFromAll && !card.jackpotRaid) {
        if (!this.players.some((p) => p.id !== player.id)) return { error: 'Lanetlenecek bir rakip yok!' };
      }
      player.hand.splice(idx, 1);
      this.cueRelic(player, card.id);
      const hpBefore = player.hp;
      if (card.healHp) {
        player.hp = Math.min(player.maxHp, player.hp + card.healHp);
        this._liftCurses(player);
        this.addLog(`💖 **${player.name}** "${card.name}" içti! +${player.hp - hpBefore} Can yeniledi ve lanetlerden arındı.`, 'success');
      } else if (card.freeJail) {
        if (player.inJail) {
          player.inJail = false;
          player.jailTurns = 0;
          this.addLog(`🧥 **${player.name}** "${card.name}" kullanarak Zindan Kafesinden anında kaçtı!`, 'highlight');
        } else {
          player.hp = Math.min(player.maxHp, player.hp + 40);
          this.adjustGold(player, 80);
          this.addLog(`🧥 **${player.name}** "${card.name}" kullanarak +${player.hp - hpBefore} Can ve +80 Altın kazandı!`, 'success');
        }
      } else if (card.levelUp) {
        if (player.level < this.winLevel - 1) {
          player.level += 1;
          this.addLog(`⭐ SEVİYE KARTI! **${player.name}** "${card.name}" kullandı ve **Seviye ${player.level}** oldu!`, 'highlight');
        } else {
          this.adjustGold(player, 120);
          this.addLog(`⭐ **${player.name}** son seviyede olduğu için "${card.name}" kartını 120 Altına çevirdi!`, 'info');
        }
      } else if (card.stealGold) {
        const rivals = this.players.filter((p) => p.id !== player.id).sort((a, b) => b.gold - a.gold);
        if (rivals.length > 0 && rivals[0].gold > 0) {
          const target = rivals[0];
          const stolen = Math.min(target.gold, card.stealGold);
          this.adjustGold(target, -stolen);
          this.adjustGold(player, stolen);
          this.addLog(`🗡️ HIRSIZLIK! **${player.name}** "${card.name}" ile **${target.name}**'den ${stolen} Altın çaldı!`, 'highlight');
        }
      } else if (card.freeUpgradeOwned) {
        const myProps = Object.keys(this.boardState)
          .map(Number)
          .filter((tIdx) => this.boardState[tIdx].ownerId === player.id && this.boardState[tIdx].level < 5);
        if (myProps.length > 0) {
          const pick = myProps[Math.floor(Math.random() * myProps.length)];
          this.boardState[pick].level += 1;
          this._clearPropertyOffer(pick);
          this._noteCastle(pick);
          if (this.boardState[pick].level === 5) this._finishPropertyChoice(pick);
          this.addLog(
            `🔨 MİMAR ÇEKİCİ! **${player.name}** "${card.name}" ile **${BOARD_TILES[pick].name}** mülkünü ÜCRETSİZ **Seviye ${this.boardState[pick].level}** yaptı!`,
            'highlight'
          );
        } else {
          this.adjustGold(player, 130);
          this.addLog(`🔨 **${player.name}** "${card.name}" kartını kullanarak +130 Altın ustalık ödülü aldı!`, 'success');
        }
      } else if (card.collectFromAll) {
        let totalCollected = 0;
        this.players.forEach((other) => {
          if (other.id !== player.id && other.gold > 0) {
            const amt = Math.min(other.gold, card.collectFromAll);
            this.adjustGold(other, -amt);
            totalCollected += amt;
          }
        });
        this.adjustGold(player, totalCollected);
        player.hp = Math.min(player.maxHp, player.hp + 20);
        this.addLog(
          `📜 **${player.name}** "${card.name}" ile **${totalCollected} Altın** topladı ve +${player.hp - hpBefore} Can yeniledi!`,
          'highlight'
        );
      } else if (card.jackpotRaid) {
        const halfPool = Math.round(this.treasurePoolGold * 0.5);
        this.treasurePoolGold -= halfPool;
        const totalGain = halfPool + 75;
        this.adjustGold(player, totalGain);
        this.giveCards(player, 1);
        this.addLog(
          `🗝️ HAZİNE BASKINI! **${player.name}** "${card.name}" ile Hazine Havuzundan **+${totalGain} Altın** ve **1 Hazine Kartı** ele geçirdi!`,
          'highlight'
        );
      } else if (card.curseRichestRival) {
        const rivals = this.players
          .filter((p) => p.id !== player.id)
          .sort((a, b) => b.level * 200 + b.gold - (a.level * 200 + a.gold));
        if (rivals.length > 0) {
          const victim = rivals[0];
          const goldLost = Math.min(victim.gold, 60);
          this.adjustGold(victim, -goldLost);
          this.treasurePoolGold += goldLost;
          victim.tempPowerDebuff = (victim.tempPowerDebuff || 0) - 3;
          const { actualLoss } = this.damagePlayer(victim, 25, card.name);
          this.addLog(
            `🎎 KARA VEBA KUKLASI! **${player.name}** laneti **${victim.name}** üzerine saldı (-${actualLoss} Can, -${goldLost}G, sonraki savaşa -3 Güç)!`,
            'danger'
          );
        }
      }
      return { ok: true };
    }

    return { error: 'Bu kart sadece bir Zindan Savaşı esnasında kullanılabilir!' };
  }

  endTurn(playerId) {
    if (this.status !== 'playing') return { error: 'Oyun aktif değil.' };
    const player = this.getCurrentPlayer();
    if (!player || player.id !== playerId) return { error: 'Sıra sende değil.' };
    if (this.phase !== 'POST_ACTION') return { error: 'Önce mevcut aksiyonu tamamlamalısın.' };

    player.skillUsedThisTurn = false;
    // Ice Phoenix (comp_phoenix) passive heal at end of turn
    if (this.ownsTileBySprite(player.id, 'comp_phoenix') && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 15);
    }
    this.checkVictory();

    this.conquest = null;
    if (this.finalRound && player.level >= this.winLevel) return this.startFinalBoss(player);
    // An offer waits for one whole turn of its seller, then it is off the table: only one can be open at a time.
    const offer = this.pendingTrade;
    if (offer?.sellerId === player.id && offer.round < this.round) {
      this.pendingTrade = null;
      this.addLog(`📜 **${player.name}** yanıt vermedi, ${offer.tileName} teklifi masadan kalktı.`, 'info');
    }

    this._gainGrit(player);
    this._watchIsland();
    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    if (this.turnIndex === 0) {
      this.round += 1;
      this._turnOmen();
      // All players have completed their turn for this round!
      // Clear temporary round power buffs (Savaş Narası)
      for (const p of this.players) {
        if (p.tempPowerDebuff > 0) {
          p.tempPowerDebuff = 0; // Sanitize any legacy positive debuff
        }
        if (p.roundPowerBuff > 0) {
          this.addLog(`⌛ **${p.name}** oyuncusunun Savaş Narası (+${p.roundPowerBuff} Güç) etkisi tüm oyuncular turunu tamamladığı için sona erdi.`, 'info');
          p.roundPowerBuff = 0;
        }
      }
    }
    this.phase = 'PRE_ROLL';
    const nextPlayer = this.getCurrentPlayer();
    nextPlayer.skillUsedThisTurn = false;
    nextPlayer.upgradedThisTurn = false;
    nextPlayer.turnStartLevel = nextPlayer.level;
    this.equipPending(nextPlayer);
    this.addLog(`➡️ Sıra **${nextPlayer.name}** (${nextPlayer.className}) oyuncusuna geçti. (Tur ${this.round})`, 'system');
    if (this.turnIndex === 0 && this.settings.auctions && this.round % AUCTION_EVERY === 0) this.startAuction();
    return { ok: true, nextPlayerId: nextPlayer.id };
  }

  // ==================== AUCTION ====================
  // Between two rounds everyone bids once, in secret and at the same time, for a deed nobody owns yet.

  startAuction() {
    const free = BOARD_TILES.filter((t) => this.boardState[t.index] && !this.boardState[t.index].ownerId);
    if (!free.length || this.players.filter((p) => p.gold >= MIN_BID).length < 2) return false;
    // Deeds of a region somebody already holds land in make for a contest
    const wanted = free.filter((t) => t.type === 'dungeon' && BOARD_TILES.some((x) => x.type === 'dungeon' && x.group === t.group && this.boardState[x.index].ownerId));
    const pool = wanted.length ? wanted : free;
    const tile = pool[Math.floor(this.rng() * pool.length)];
    const price = this.priceOf(tile);
    const humans = this.players.filter((p) => !p.isBot).length;
    const now = Date.now();
    this.auction = {
      id: 'auction_' + this.round + '_' + tile.index,
      tileIndex: tile.index,
      price,
      stage: 'BID',
      startedAt: now,
      // one device is passed around: every further player at it needs time of their own
      endsAt: now + (humans ? AUCTION_MS + (this.sharedScreen ? (humans - 1) * 6000 : 0) : 700),
      choices: [...new Set([0.5, 0.8, 1.1, 1.5].map((k) => Math.max(MIN_BID, Math.round((price * k) / 5) * 5)))],
      bids: {},
      result: null
    };
    this.phase = 'AUCTION';
    this.addLog(`🔨 AÇIK ARTIRMA! **${tile.name}** için gizli teklifler alınıyor. En yüksek teklif tapuyu alır.`, 'highlight');
    return true;
  }

  // amount 0 = pass. An answer may be changed until the last player has given theirs.
  placeBid(playerId, amount) {
    const a = this.auction;
    if (this.status !== 'playing' || this.phase !== 'AUCTION' || a?.stage !== 'BID') return { error: 'Açık artırma sona erdi.' };
    const p = this.getPlayerById(playerId);
    if (!p) return { error: 'Oyuncu bulunamadı.' };
    const bid = Math.round(Number(amount));
    if (!Number.isFinite(bid) || bid < 0 || (bid > 0 && bid < MIN_BID)) return { error: `En az ${MIN_BID} Altın teklif edebilirsin.` };
    if (bid > p.gold) return { error: 'Teklif ettiğin kadar altının yok!' };
    a.bids[p.id] = bid;
    return { ok: true };
  }

  /** Moves the auction on by time: closes the bidding, then the reveal. */
  tickAuction(now = Date.now()) {
    const a = this.auction;
    if (this.status !== 'playing' || this.phase !== 'AUCTION' || !a) return { done: true, changed: false };
    if (a.stage === 'BID') {
      const all = this.players.every((p) => a.bids[p.id] !== undefined || p.gold < MIN_BID);
      if (now < a.endsAt && !all) return { changed: false, nextAt: Math.min(a.endsAt, now + 300) };
      this._revealAuction(now);
      return { changed: true, nextAt: a.endsAt };
    }
    if (now < a.endsAt) return { changed: false, nextAt: a.endsAt };
    this.closeAuction();
    return { done: true, changed: true };
  }

  _revealAuction(now) {
    const a = this.auction;
    const tile = BOARD_TILES[a.tileIndex];
    // Equal bids go to the lower level, then to the one with less gold
    const bids = this.players.map((p) => ({ id: p.id, amount: Math.min(a.bids[p.id] || 0, p.gold), p })).filter((b) => b.amount >= MIN_BID)
      .sort((x, y) => y.amount - x.amount || x.p.level - y.p.level || x.p.gold - y.p.gold);
    const best = bids[0];
    a.stage = 'REVEAL';
    a.endsAt = now + (this.players.some((p) => !p.isBot) ? AUCTION_REVEAL_MS : 100);
    a.result = { bids: bids.map(({ id, amount }) => ({ id, amount })), winnerId: best ? best.id : null, amount: best ? best.amount : 0 };
    if (!best) {
      this.addLog(`🔨 **${tile.name}** için teklif gelmedi, tapu loncada kaldı.`, 'info');
      return;
    }
    this.adjustGold(best.p, -best.amount);
    const st = this.boardState[tile.index];
    Object.assign(st, { ownerId: best.id, level: 1, invested: best.amount });
    this.addLog(`🔨 SATILDI! **${best.p.name}**, **${tile.name}** tapusunu **${best.amount} Altına** aldı!`, 'highlight');
    this._noteSet(tile.index);
  }

  closeAuction() {
    this.auction = null;
    if (this.phase === 'AUCTION') this.phase = 'PRE_ROLL';
  }

  // Bids stay secret until the reveal: only who has answered is public.
  _publicAuction() {
    const a = this.auction;
    if (!a) return null;
    const { bids, ...rest } = a;
    return { ...rest, answered: Object.keys(bids) };
  }

  // Looked at between two turns, so its scene never lands in the middle of a move.
  _watchIsland() {
    const lead = this.players.reduce((a, b) => (b.level > a.level ? b : a));
    if (lead.level < this.winLevel - 1) this.awake = null;
    else if (!this.awake) {
      this.awake = { playerId: lead.id, at: Date.now() };
      this.addLog(`🌋 Ada uyanıyor! **${lead.name}** hedefe bir seviye uzakta.`, 'danger');
    }
  }

  // Like cards and events, grit never gives the last level: that one is won in a fight or by passing Start.
  _gainGrit(p) {
    if (!this.gritTurns || p.level > (p.turnStartLevel ?? p.level) || p.level >= this.winLevel - 1) return;
    p.grit = (p.grit || 0) + 1;
    if (p.grit < this.gritTurns) return;
    p.grit = 0;
    p.level += 1;
    this.addLog(`💪 **${p.name}** yılmadı: Azim doldu, **Seviye ${p.level}** oldu!`, 'highlight');
  }

  // A new round: last round's world event ends, and every third round brings another.
  _turnOmen() {
    this.omen = this.settings.omens ? pickOmen(this.round, this.lastOmenId) : null;
    if (!this.omen) return;
    this.lastOmenId = this.omen.id;
    if (this.omen.id === 'stars') this.players.forEach((p) => this.giveCards(p, 1));
    this.addLog(`${this.omen.icon} **${this.omen.name}** · ${this.omen.desc}.`, 'highlight');
  }

  // ==================== SAVE AND RESTORE ====================
  // The host's browser keeps the match, so a reload must be able to pick it up again.

  snapshot() {
    const { rng, ...data } = this;
    return data;
  }

  static restore(data, skipMs = 0) {
    const e = new GameEngine(data.roomId, { winLevel: data.winLevel, settings: data.settings });
    Object.assign(e, data);
    if (e.winner) e.winner = e.getPlayerById(e.winner.id) || e.winner;
    // bots that had not answered yet are asked again
    if (e.activeCombat) e.activeCombat.botInterventionScheduledIds = [];
    e.shiftClocks(skipMs);
    return e;
  }

  // Time that passed while nobody could play (page asleep or reloading) must not run anyone's clock down.
  shiftClocks(ms) {
    if (!(ms > 0)) return;
    const move = (o, ...keys) => { if (o) for (const k of keys) if (Number.isFinite(o[k])) o[k] += ms; };
    move(this.activeCombat, 'startedAt', 'lastActionAt', 'nextActionAt');
    move(this.activeCombat?.goldAt, 'from', 'to');
    move(this.auction, 'startedAt', 'endsAt');
    move(this.lastSet, 'at');
    move(this.lastCastle, 'at');
    move(this.awake, 'at');
  }

  serialize() {
    const enrichedPlayers = this.players.map((p) => ({
      ...p,
      ...(this.activeCombat && {
        hand: p.hand.map(card => card.category?.startsWith('combat_')
          ? {...card, combatPower:this.combatCardPower(p,card)} : card),
        sabotageRisk: bountyGold(p.gold),
        supportBonus: this.ownsTileBySprite(p.id,'comp_elf') ? 50 : 0
      }),
      combatBreakdown: this.getPlayerCombatBreakdown(p.id),
      escapeBonusTotal: this.getPlayerEscapeBonus(p.id),
      ownedCount: Object.values(this.boardState).filter((s) => s.ownerId === p.id).length
    }));

    const enrichedBoard = {};
    const currentId = this.getCurrentPlayer()?.id;
    for (const [key, state] of Object.entries(this.boardState)) {
      const index = Number(key);
      const metrics = this.getTileMetrics(index);
      if (metrics && state.ownerId) {
        metrics.tradePrice = this.tradePrice(index);
        if (state.level < 5) {
          const {toll,monsterPower,combatProvided} = this.getTileMetrics(index, {level:state.level + 1});
          metrics.next = {toll,monsterPower,combatProvided};
        }
      }
      if (metrics && currentId && state.ownerId !== currentId && !this.activeCombat) {
        const {toll,fullSet,monsterPower} = this.getTileMetrics(index, {ownerId:currentId});
        metrics.afterPurchase = {toll,fullSet,monsterPower};
      }
      enrichedBoard[index] = {...state, metrics};
    }

    return {
      roomId: this.roomId,
      status: this.status,
      winLevel: this.winLevel,
      turnIndex: this.turnIndex,
      currentPlayerId: this.getCurrentPlayer()?.id || null,
      round: this.round,
      finalRound: this.finalRound || null,
      conquest: this.conquest,
      phase: this.phase,
      lastDice: this.lastDice,
      omen: this.omen,
      settings: this.settings,
      auction: this._publicAuction(),
      lastSet: this.lastSet,
      lastCastle: this.lastCastle,
      awake: this.awake,
      treasurePoolGold: this.treasurePoolGold,
      worldLapCount: this.worldLapCount || 0,
      monsterScaleBonus: this.monsterScaleBonus || 0,
      lastWorldScaleEvent: this.lastWorldScaleEvent || null,
      mysteryTiles: this.mysteryTiles,
      lastMysteryEvent: this.lastMysteryEvent,
      lastCombatRound: this.lastCombatRound || null,
      serverNow: Date.now(),
      players: enrichedPlayers,
      boardState: enrichedBoard,
      pendingChoice: this.pendingChoice?.type === 'curse_altar'
        ? { ...this.pendingChoice, cost: this.curseCost(this.getCurrentPlayer(), this.pendingChoice.curse) }
        : this.pendingChoice,
      pendingTrade: this.pendingTrade || null,
      activeCombat: this.activeCombat
        ? {
            ...this.activeCombat,
            totals: this.getCombatTotals(),
            payouts: this.calculateHelperPayouts(this.activeCombat, this.activeCombat.helpers)
          }
        : null,
      relicCues: this.relicCues.slice(),
      logs: this.logs.slice(0, 35),
      winner: this.winner
    };
  }
}

export { GameEngine };
