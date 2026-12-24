import { BOARD_TILES } from './boardData.js';
import { findCombo } from './cardsData.js';

// ==================== BOT SCHEDULING / CANCELLATION ====================
//
// Every BotAI timer goes through schedule(). Per engine we keep a small control record (WeakMap, so it is never
// serialized and dies with the engine):
//   chainGen   - generation of the single live "bot turn chain" (stepBotTurn -> waitAndResolve -> stepBotTurn ...).
//                Starting a chain bumps it, so any older chain's pending callbacks see a mismatch and drop.
//   playerGen  - per-player generation, bumped by invalidatePlayer() (e.g. an autopilot player rejoined), so
//                callbacks scheduled on behalf of that player (chain steps, observer interventions) drop.
//   stopped    - set by stopAll() when the room is deleted.
// At fire time each callback also re-checks that its player is still bot-controlled (isBot) and that the game is
// still 'playing'. Errors inside callbacks are caught, logged with the room id, and recovered from (never rethrown).

const RECOVERY_DELAY_MS = 1500;
const SET_SCENE_MS = 2600; // a completed colour set is celebrated before the next bot moves
const SOFT_RECOVERY_ATTEMPTS = 2; // after this many errors in the same turn/phase, force the turn forward

const controls = new WeakMap();

function ctl(engine) {
  let c = controls.get(engine);
  if (!c) {
    c = {
      chainGen: 0,
      playerGen: new Map(),
      stopped: false,
      errorStreak: 0,
      lastErrorSig: null,
      stats: { stepsRun: 0, staleDropped: 0, errors: 0, recoveries: 0 }
    };
    controls.set(engine, c);
  }
  return c;
}

const playerGenOf = (c, playerId) => c.playerGen.get(playerId) || 0;

function isBotPlayer(engine, playerId) {
  const p = engine.getPlayerById(playerId);
  return Boolean(p && p.isBot);
}

function safeBroadcast(engine, broadcast) {
  try {
    broadcast();
  } catch (err) {
    console.error(`[botAI broadcast ${engine.roomId}]`, err);
  }
}

/** Is a callback scheduled with `meta` (captured playerGen `pg`) still allowed to run? */
function isCurrent(engine, c, meta, pg) {
  if (c.stopped || engine.status !== 'playing') return false;
  if (meta.chainGen !== undefined && meta.chainGen !== c.chainGen) return false;
  if (meta.playerId) {
    if (playerGenOf(c, meta.playerId) !== pg) return false;
    if (!isBotPlayer(engine, meta.playerId)) return false;
  }
  return true;
}

/** Run fn now with error recovery (used for direct public calls and by every timer). */
function runGuarded(engine, broadcast, meta, fn) {
  try {
    fn();
  } catch (err) {
    recover(engine, broadcast, meta, err);
  }
}

/**
 * The single scheduling helper.
 * meta: { label, kind: 'chain' | 'observer', playerId, chainGen? }
 */
function schedule(engine, broadcast, meta, delayMs, fn) {
  const c = ctl(engine);
  const pg = meta.playerId ? playerGenOf(c, meta.playerId) : 0;
  setTimeout(() => {
    try {
      if (!isCurrent(engine, c, meta, pg)) {
        c.stats.staleDropped++;
        return;
      }
    } catch (err) {
      console.error(`[botAI guard ${meta.label} ${engine.roomId}]`, err);
      return;
    }
    if (meta.kind === 'chain') c.stats.stepsRun++;
    runGuarded(engine, broadcast, meta, fn);
  }, delayMs);
}

/** Schedule the next stepBotTurn of chain `gen` for whoever is current now (only if that is a bot). */
function scheduleStep(engine, broadcast, gen, delayMs) {
  const cur = engine.getCurrentPlayer();
  if (!cur || !cur.isBot) return false;
  if (engine.lastSet && engine.players.some((p) => !p.isBot)) delayMs = Math.max(delayMs, engine.lastSet.at + SET_SCENE_MS - Date.now());
  schedule(engine, broadcast, { label: 'stepBotTurn', kind: 'chain', playerId: cur.id, chainGen: gen }, delayMs, () =>
    BotAI._step(engine, broadcast, gen)
  );
  return true;
}

function tileChoiceFallback(type) {
  return type === 'rival_dungeon' ? 'pay_toll' : type === 'curse_altar' ? 'accept' : 'pass';
}

/** Last resort: drop whatever the current player was doing and move the turn on. */
function forceTurnForward(engine, cur) {
  engine.pendingChoice = null;
  engine.activeCombat = null;
  engine.auction = null;
  engine.phase = 'POST_ACTION';
  let res = null;
  try {
    res = engine.endTurn(cur.id);
  } catch (err) {
    console.error(`[botAI force endTurn ${engine.roomId}]`, err);
  }
  if (!res || res.error) {
    // endTurn itself is broken/refused: advance the turn pointer by hand.
    if (engine.status !== 'playing') return;
    engine.turnIndex = (engine.turnIndex + 1) % Math.max(1, engine.players.length);
    if (engine.turnIndex === 0) engine.round += 1;
    engine.phase = 'PRE_ROLL';
    const next = engine.getCurrentPlayer();
    if (next) {
      next.skillUsedThisTurn = false;
      next.upgradedThisTurn = false;
    }
  }
}

/** Phase-appropriate legal move for the current bot. Returns nothing; may throw. */
function softContinue(engine, cur, attempt) {
  switch (engine.phase) {
    case 'PRE_ROLL':
      engine.rollDice(cur.id);
      break;
    case 'TILE_CHOICE': {
      const ch = engine.pendingChoice;
      if (!ch) {
        engine.phase = 'POST_ACTION';
        break;
      }
      const r = engine.handleTileChoice(cur.id, tileChoiceFallback(ch.type));
      if (r && r.error && engine.phase === 'TILE_CHOICE' && engine.pendingChoice) engine.handleTileChoice(cur.id, 'pass');
      break;
    }
    case 'COMBAT_NEGOTIATION':
      // First error: just restart the loop (waitAndResolve re-checks the window). Second: resolve now.
      if (attempt >= 2 && engine.activeCombat && engine.activeCombat.fighterId === cur.id) engine.resolveCombat(cur.id);
      break;
    case 'COMBAT_ESCAPE':
      if (engine.activeCombat && engine.activeCombat.fighterId === cur.id) engine.rollEscape(cur.id);
      break;
    case 'POST_ACTION':
      engine.endTurn(cur.id);
      break;
    default:
      break;
  }
}

function recover(engine, broadcast, meta, err) {
  const c = ctl(engine);
  c.stats.errors++;
  console.error(`[botAI ${meta.label} ${engine.roomId}] hata, oyun kurtarılıyor:`, err);
  try {
    if (c.stopped || engine.status !== 'playing') return;
    c.stats.recoveries++;

    if (meta.kind === 'combat') c.combatDriverFor = null;

    if (engine.phase === 'AUCTION') {
      // Whatever broke, the match goes on without this auction.
      c.auctionFor = null;
      engine.closeAuction();
      safeBroadcast(engine, broadcast);
      BotAI.startBotLoop(engine, broadcast, RECOVERY_DELAY_MS);
      return;
    }

    if (meta.kind === 'observer') {
      // An observer bot failed mid-intervention: make it pass so the combat window can still close.
      try {
        if (engine.phase === 'COMBAT_NEGOTIATION' && engine.activeCombat && meta.playerId) {
          engine.passCombatIntervention(meta.playerId);
        }
      } catch (err2) {
        console.error(`[botAI observer recover ${engine.roomId}]`, err2);
      }
      safeBroadcast(engine, broadcast);
      return;
    }

    const cur = engine.getCurrentPlayer();
    if (!cur || !cur.isBot) {
      // A human holds the turn now; the socket layer (deadlines) owns it.
      safeBroadcast(engine, broadcast);
      return;
    }

    const sig = `${engine.round}:${engine.turnIndex}:${engine.phase}`;
    c.errorStreak = sig === c.lastErrorSig ? c.errorStreak + 1 : 1;
    c.lastErrorSig = sig;

    let forced = c.errorStreak > SOFT_RECOVERY_ATTEMPTS;
    if (!forced) {
      try {
        softContinue(engine, cur, c.errorStreak);
      } catch (err2) {
        console.error(`[botAI soft recover ${engine.roomId}]`, err2);
        forced = true;
      }
    }
    if (forced && engine.status === 'playing') {
      console.error(`[botAI ${engine.roomId}] ${cur.name} için tur zorla ilerletiliyor (faz ${engine.phase}).`);
      forceTurnForward(engine, cur);
      c.errorStreak = 0;
      c.lastErrorSig = null;
    }
    safeBroadcast(engine, broadcast);
    // Restart exactly one chain for whoever is current now.
    BotAI.startBotLoop(engine, broadcast, RECOVERY_DELAY_MS);
  } catch (err3) {
    console.error(`[botAI recover ${engine.roomId}]`, err3);
  }
}

class BotAI {
  // ---------- chain control (used by the socket layer) ----------

  /**
   * Start (or restart) the single bot chain for this engine: supersedes any older chain and schedules one step
   * for the current player if it is bot-controlled. Returns true if a step was scheduled.
   */
  static startBotLoop(engine, broadcastCallback, delayMs = 480) {
    const c = ctl(engine);
    if (c.stopped || engine.status !== 'playing') return false;
    const cur = engine.getCurrentPlayer();
    if (!cur || !cur.isBot) return false;
    const gen = ++c.chainGen;
    return scheduleStep(engine, broadcastCallback, gen, delayMs);
  }

  /** The player is no longer bot-controlled (e.g. rejoined): drop every pending callback made on their behalf. */
  static invalidatePlayer(engine, playerId) {
    const c = ctl(engine);
    c.playerGen.set(playerId, playerGenOf(c, playerId) + 1);
    const cur = engine.getCurrentPlayer();
    if (cur && cur.id === playerId) c.chainGen++;
    const ids = engine.activeCombat && engine.activeCombat.botInterventionScheduledIds;
    if (Array.isArray(ids)) {
      // Allow re-scheduling an intervention if they go autopilot again within the same combat.
      engine.activeCombat.botInterventionScheduledIds = ids.filter((id) => id !== playerId);
    }
  }

  /** Room deleted: kill every chain and callback for this engine for good. */
  static stopAll(engine) {
    const c = ctl(engine);
    c.stopped = true;
    c.chainGen++;
  }

  /** Diagnostics (tests). */
  static botStats(engine) {
    const c = ctl(engine);
    return { chainGen: c.chainGen, stopped: c.stopped, ...c.stats };
  }

  // ---------- decision logic ----------

  // Called during COMBAT_NEGOTIATION when a human or bot is fighting
  static evaluateCombatInterventions(engine, broadcastCallback) {
    if (engine.status !== 'playing' || engine.phase !== 'COMBAT_NEGOTIATION' || !engine.activeCombat) {
      return;
    }

    const combat = engine.activeCombat;
    const fighter = engine.getPlayerById(combat.fighterId);
    if (!fighter) return;

    // Observer bots decide whether to Sabotage (Köstek), Propose a Support Offer (Destek Teklifi), or Pass!
    // Idempotent: the socket layer calls this after every human action; schedule each bot only once per combat.
    if (!combat.botInterventionScheduledIds) combat.botInterventionScheduledIds = [];
    const observerBots = engine.players.filter(
      (p) => p.isBot && p.id !== combat.fighterId && !combat.botInterventionScheduledIds.includes(p.id)
    );

    observerBots.forEach((bot, idx) => {
      combat.botInterventionScheduledIds.push(bot.id);
      schedule(engine, broadcastCallback, { label: 'intervention', kind: 'observer', playerId: bot.id }, 260 + idx * 220, () => {
        if (engine.status !== 'playing' || engine.phase !== 'COMBAT_NEGOTIATION' || !engine.activeCombat) return;
        const c = engine.activeCombat;
        if (c.id !== combat.id || c.stage === 'BATTLE') return;
        if ((c.passedPlayerIds || []).includes(bot.id)) return;

        let totals = engine.getCombatTotals();
        const isOwnerOfDungeon = c.ownerId === bot.id;
        const fighterIsLeader = fighter.level >= 5 || fighter.level >= bot.level + 2;

        // 1. Köstek: play sabotage cards and/or join the monster's side when it is worth the risk of dying there
        if (totals.isWinning && (isOwnerOfDungeon || fighterIsLeader || Math.random() < 0.36)) {
          const sabCard = bot.hand.find((card) => card.category === 'combat_sabotage');
          if (sabCard && totals.heroTotal - totals.monsterTotal <= 9) {
            engine.playCombatIntervention(bot.id, 'play_card', sabCard.uid);
            totals = engine.getCombatTotals();
            broadcastCallback();
          }
          const botPower = engine.getPlayerCombatBreakdown(bot.id).total;
          const fighterPower = engine.getPlayerCombatBreakdown(fighter.id).total;
          const healthy = bot.hp >= bot.maxHp * 0.6;
          const roomLeft = (c.saboteurIds || []).length < 2;
          const strongEnough = botPower >= fighterPower * 0.6;
          if (totals.isWinning && healthy && roomLeft && strongEnough && (isOwnerOfDungeon || fighterIsLeader || Math.random() < 0.45)) {
            engine.playCombatIntervention(bot.id, 'join_monster');
            broadcastCallback();
          }
          if ((c.sabotagedPlayerIds || []).includes(bot.id)) {
            engine.passCombatIntervention(bot.id);
            broadcastCallback();
            return;
          }
        }

        // 2. Check if Bot wants to PROPOSE A SUPPORT OFFER (Destek Teklif Et) to the Attacker!
        const alreadyHelping = (c.helpers || []).some((h) => h.helperId === bot.id);
        if (!isOwnerOfDungeon && fighter.level < engine.winLevel - 1 && !alreadyHelping) {
          const fighterNeedsHelp = !totals.isWinning || totals.heroTotal - totals.monsterTotal <= 2;
          if (fighterNeedsHelp || Math.random() < 0.65) {
            engine.offerSupport(bot.id);
            engine.passCombatIntervention(bot.id);
            broadcastCallback();
            return;
          }
        }

        // 3. Otherwise, Bot passes its intervention
        engine.passCombatIntervention(bot.id);
        broadcastCallback();
      });
    });
  }

  // ---------- combat driver ----------
  // One driver per combat moves it forward by time (council -> automatic rounds -> end) for bot AND human
  // fighters; a bot fighter also answers support offers during the council here.
  static driveCombat(engine, broadcastCallback) {
    const k = ctl(engine);
    const c = engine.activeCombat;
    if (k.stopped || engine.status !== 'playing' || engine.phase !== 'COMBAT_NEGOTIATION' || !c) return false;
    if (k.combatDriverFor === c.id) return false;
    k.combatDriverFor = c.id;
    const cid = c.id;
    const meta = { label: 'combatDriver', kind: 'combat' };
    const finish = () => {
      if (k.combatDriverFor === cid) k.combatDriverFor = null;
      BotAI._afterCombat(engine, broadcastCallback);
    };
    const loop = () => {
      const live = engine.activeCombat;
      if (!live || live.id !== cid || engine.phase !== 'COMBAT_NEGOTIATION') {
        finish();
        return;
      }
      const fighter = engine.getPlayerById(live.fighterId);
      if (fighter && fighter.isBot && live.stage !== 'BATTLE') BotAI._botFighterCouncil(engine, broadcastCallback);
      if (live.stage === 'BATTLE' && Date.now() >= live.nextActionAt) BotAI._teamUp(engine);
      const r = engine.tickCombat(Date.now());
      if (r.changed) BotAI._guardHeavyBlow(engine);
      if (r.changed) safeBroadcast(engine, broadcastCallback);
      if (engine.activeCombat === live && engine.phase === 'COMBAT_NEGOTIATION') {
        schedule(engine, broadcastCallback, meta, Math.max(60, (r.nextAt || Date.now() + 400) - Date.now()), loop);
      } else {
        finish();
      }
    };
    schedule(engine, broadcastCallback, meta, 250, loop);
    return true;
  }

  // Just before the round plays: a bot whose teammate opens a combo it can finish usually does so.
  static _teamUp(engine) {
    const c = engine.activeCombat;
    for (const side of ['hero', 'monster']) {
      let opener = c.lastCast?.[side];
      for (const u of c.units.filter((x) => x.side === side && x.kind === 'player' && x.alive && !x.stun)) {
        const p = engine.getPlayerById(u.playerId);
        if (p.isBot && !u.queuedStep && opener && opener.uid !== u.uid && opener.step !== 'defend' && Math.random() < 0.7) {
          const move = p.skills.find((sk) => c.round >= (u.cd[sk.id] || 0) && p.hp > (sk.hpCost || 0) + 10 && findCombo(opener.step, sk.id, sk.kind));
          if (move) u.queuedStep = move.id;
        }
        opener = { uid: u.uid, step: u.queuedStep || u.seq[u.seqIdx % u.seq.length] };
      }
    }
  }

  // A bot that sees a heavy blow coming at it sometimes raises its guard, and sometimes in time.
  static _guardHeavyBlow(engine) {
    const c = engine.activeCombat;
    if (!c || c.stage !== 'BATTLE' || !c.intent?.counter) return;
    const u = c.units.find((x) => x.uid === c.intent.targetUid && x.alive && x.kind === 'player' && !x.stun);
    if (!u || !engine.getPlayerById(u.playerId)?.isBot || Math.random() > 0.35) return;
    u.queuedStep = 'defend';
    u.timing = { round: c.round, good: Math.random() < 0.5 };
  }

  // ---------- auctions ----------

  /** What a deed at auction is worth to this bot. Close to its price, more for the last deed of a set, its own or a rival's. */
  static bidFor(engine, bot) {
    const tile = BOARD_TILES[engine.auction.tileIndex];
    const blocks = engine.players.some((p) => p.id !== bot.id && engine.completesSet(p.id, tile.index));
    const worth = engine.completesSet(bot.id, tile.index) ? 1.6 : blocks ? 1.15 : 0.65 + Math.random() * 0.5;
    const bid = Math.min(Math.round((engine.auction.price * worth) / 5) * 5, bot.gold - 60);
    return bid >= 40 ? bid : 0;
  }

  /** One driver per auction: bots answer one after another, the clock closes the bidding and the reveal. */
  static driveAuction(engine, broadcastCallback) {
    const k = ctl(engine);
    const a = engine.auction;
    if (k.stopped || engine.status !== 'playing' || engine.phase !== 'AUCTION' || !a || k.auctionFor === a.id) return false;
    k.auctionFor = a.id;
    const audience = engine.players.some((p) => !p.isBot);
    engine.players.filter((p) => p.isBot).forEach((bot, i) => {
      schedule(engine, broadcastCallback, { label: 'bid', kind: 'bid', playerId: bot.id }, audience ? 1300 + i * 700 : 20 + i * 10, () => {
        if (engine.auction !== a || a.stage !== 'BID') return;
        engine.placeBid(bot.id, BotAI.bidFor(engine, bot));
        broadcastCallback();
      });
    });
    const meta = { label: 'auction', kind: 'auction' };
    const loop = () => {
      if (engine.auction !== a) return;
      const r = engine.tickAuction(Date.now());
      if (r.changed) safeBroadcast(engine, broadcastCallback);
      if (engine.auction === a) schedule(engine, broadcastCallback, meta, Math.max(40, (r.nextAt || Date.now() + 300) - Date.now()), loop);
      else BotAI.startBotLoop(engine, broadcastCallback, audience ? 480 : 100);
    };
    schedule(engine, broadcastCallback, meta, 60, loop);
    return true;
  }

  // ---------- trades ----------

  /** Before ending its turn a bot looks for the one deed missing from a set and tries to buy it or swap for it. */
  static tryTrade(engine, bot) {
    if (!engine.settings.botTrades || engine.pendingTrade || engine.finalRound || engine.conquest) return false;
    bot.askedDeeds = bot.askedDeeds || {};
    for (const tile of BOARD_TILES) {
      const st = engine.boardState[tile.index];
      if (!st?.ownerId || st.ownerId === bot.id || !engine.completesSet(bot.id, tile.index)) continue;
      const seller = engine.getPlayerById(st.ownerId);
      if (!seller || engine.round - (bot.askedDeeds[tile.index] ?? -9) < 3) continue;
      const price = engine.tradePrice(tile.index);
      // A deed the bot can spare: outside its own started regions, best if it completes the seller's set
      const spare = BOARD_TILES.filter((t) => {
        if (t.type !== 'dungeon' || engine.boardState[t.index]?.ownerId !== bot.id || t.group === tile.group) return false;
        return !BOARD_TILES.some((x) => x.type === 'dungeon' && x.group === t.group && x.index !== t.index && engine.boardState[x.index].ownerId === bot.id);
      }).sort((x, y) => engine.deedValue(y.index, seller.id) - engine.deedValue(x.index, seller.id))[0];
      const topUp = spare ? Math.max(0, price - engine.deedValue(spare.index, seller.id)) : Infinity;
      const swap = spare && bot.gold - topUp >= 60 && (bot.gold < price + 60 || engine.completesSet(seller.id, spare.index));
      if (!swap && bot.gold < price + 60) continue;
      bot.askedDeeds[tile.index] = engine.round;
      const res = engine.proposeTrade(bot.id, tile.index, swap ? topUp : price, swap ? spare.index : null);
      return !res.error;
    }
    return false;
  }

  // kept for older callers
  static waitAndResolveBotCombat(engine, fighterId, broadcastCallback) {
    BotAI.driveCombat(engine, broadcastCallback);
  }

  static _afterCombat(engine, broadcastCallback) {
    const cur = engine.getCurrentPlayer();
    if (cur && cur.isBot && engine.status === 'playing') BotAI.startBotLoop(engine, broadcastCallback, Math.max(800, (engine.lastCombatRound?.actions?.length || 0) * (engine.lastCombatRound?.actionMs || 430) + 250));
  }

  // Bot fighter in the council: power up once if losing, take the cheapest offers that make the fight
  // winnable, and turn the rest down so the battle can start.
  static _botFighterCouncil(engine, broadcastCallback) {
    const combat = engine.activeCombat;
    if (!combat) return;
    const fighter = engine.getPlayerById(combat.fighterId);
    if (!fighter || !fighter.isBot) return;
    let totals = engine.getCombatTotals();
    if (!combat.botFighterPrepped) {
      combat.botFighterPrepped = true;
      if ((!totals.isWinning || combat.boss) && !fighter.skillUsedThisTurn) {
        engine.useClassSkill(fighter.id);
        totals = engine.getCombatTotals();
      }
      if (!totals.isWinning || combat.boss) {
        const buffCard = fighter.hand.find((cd) => cd.category === 'combat_buff');
        if (buffCard) {
          engine.playCombatIntervention(fighter.id, 'play_card', buffCard.uid);
          totals = engine.getCombatTotals();
        }
      }
      safeBroadcast(engine, broadcastCallback);
    }
    const offers = (combat.helpOffers || []).filter((o) => !(combat.helpers || []).some((h) => h.helperId === o.helperId));
    if (offers.length === 0) return;
    const comfortable = totals.heroTotal - totals.monsterTotal >= 3;
    for (const o of offers) {
      totals = engine.getCombatTotals();
      const payouts = engine.calculateHelperPayouts(combat, [...(combat.helpers || []), o]);
      const affordable = fighter.gold >= payouts.goldDeficit && fighter.hand.length >= payouts.cardDeficit;
      const needed = !(totals.heroTotal - totals.monsterTotal >= 3) && !comfortable;
      // the level is the real prize, so a losing fighter will give away the whole purse (100% + a card at most)
      const losing = totals.heroTotal < totals.monsterTotal;
      const maxCost = losing ? 130 : 105;
      if (affordable && needed && o.goldPercent + o.cardCount * 30 <= maxCost) engine.acceptHelpOffer(fighter.id, o.helperId);
      else engine.declineHelpOffer(fighter.id, o.helperId);
    }
    safeBroadcast(engine, broadcastCallback);
  }

  // Execute active Bot's turn step-by-step.
  // Public entry point: claims the bot chain (supersedes any older one) and runs one step now, guarded.
  static stepBotTurn(engine, broadcastCallback) {
    const c = ctl(engine);
    if (c.stopped) return;
    const gen = ++c.chainGen;
    const cur = engine.getCurrentPlayer();
    runGuarded(engine, broadcastCallback, { label: 'stepBotTurn', kind: 'chain', playerId: cur && cur.id, chainGen: gen }, () =>
      BotAI._step(engine, broadcastCallback, gen)
    );
  }

  static _step(engine, broadcastCallback, gen) {
    if (engine.status !== 'playing') return;
    const current = engine.getCurrentPlayer();
    if (!current || !current.isBot) return;
    const next = (delayMs) => scheduleStep(engine, broadcastCallback, gen, delayMs);
    const hasAudience = engine.players.some(p => !p.isBot);

    if (engine.phase === 'AUCTION') {
      BotAI.driveAuction(engine, broadcastCallback);
      return;
    }

    if (engine.phase === 'PRE_ROLL') {
      // First use any gear or utility cards in hand
      // (loop: cap 6 plays; a refused card is skipped so the cards behind it are still tried)
      const tried = new Set();
      for (let used = 0; used < 6; used++) {
        const gearOrUtil = current.hand.find(
          (c) => (c.category === 'gear' || c.category === 'utility' || c.category === 'skill') && !tried.has(c.uid)
        );
        if (!gearOrUtil) break;
        tried.add(gearOrUtil.uid);
        const replace = gearOrUtil.category === 'skill' && current.skills.length >= 3 &&
          !current.skills.some(sk=>sk.id === gearOrUtil.skillId);
        engine.useHandCard(current.id, gearOrUtil.uid, replace ? current.skills[0].id : null);
        broadcastCallback();
        if (engine.status !== 'playing') return;
      }
      // Pay jail bail if rich
      if (current.inJail && current.gold >= 180) {
        engine.payJailBail(current.id);
        broadcastCallback();
      }
      // Use hero class skill if beneficial (rogue deliberately absent: it keeps Yankesici Gölge for the fight, where it also adds +2 Güç)
      if (!current.skillUsedThisTurn) {
        if (current.heroClass === 'warrior' && current.hp >= current.maxHp * 0.8) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'mage' && current.gold >= 100 && current.hand.length <= 2) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'paladin' && current.gold >= 60 && current.hp <= 65) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'necromancer' && current.hp >= current.maxHp * 0.75 && current.hand.length <= 2) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'ranger' && current.gold >= 60) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'druid' && current.gold >= 60 && current.hp <= current.maxHp * 0.6) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        } else if (current.heroClass === 'bard' && current.gold >= 400) {
          engine.useClassSkill(current.id);
          broadcastCallback();
        }
      }

      // Roll dice
      const rollRes = engine.rollDice(current.id, pickDice(engine, current));
      broadcastCallback();

      const stepsCount = rollRes?.sum || 4;
      // The tumbling dice and their brief result hold take about 950 ms before the first stride.
      const walkWaitMs = current.inJail ? 1180 : 960 + stepsCount * 118;

      // If entered combat immediately, let negotiation run
      if (engine.phase === 'COMBAT_NEGOTIATION') {
        BotAI.evaluateCombatInterventions(engine, broadcastCallback);
        BotAI.driveCombat(engine, broadcastCallback);
      } else {
        next(walkWaitMs + (hasAudience ? 420 : 0));
      }
      return;
    }

    if (engine.phase === 'TILE_CHOICE' && !engine.pendingChoice) {
      // Inconsistent state (no choice to make): recover instead of stalling.
      console.error(`[botAI ${engine.roomId}] TILE_CHOICE fazında pendingChoice yok (${current.name}); POST_ACTION'a geçiliyor.`);
      engine.phase = 'POST_ACTION';
      broadcastCallback();
      next(290);
      return;
    }

    if (engine.phase === 'TILE_CHOICE' && engine.pendingChoice) {
      const ch = engine.pendingChoice;
      const tile = BOARD_TILES[ch.tileIndex];
      let choiceRes = null;
      const choose = (action, payload) => {
        choiceRes = engine.handleTileChoice(current.id, action, payload);
        return choiceRes;
      };

      if (ch.type === 'mystery_choice') {
        const opts = ch.encounter?.options || [];
        let chosen = opts[0]?.id || 'mystery_elixir';
        if (chosen === 'buy_relic' && current.gold < 60 && opts[1]) {
          chosen = opts[1].id;
        } else if (opts.length > 1) {
          chosen = opts[Math.floor(Math.random() * opts.length)].id;
        }
        const mRes = engine.handleTileChoice(current.id, chosen);
        if (mRes && mRes.error && engine.pendingChoice) {
          // Safe fallback so a refused option can never stall the bot
          engine.handleTileChoice(current.id, 'pass');
        }
        broadcastCallback();
        next(hasAudience ? 680 : 280);
        return;
      }

      if (ch.type === 'tavern_gamble') {
        const act = current.gold >= 150 ? 'gamble' : 'pass';
        choose(act);
      } else if (ch.type === 'curse_altar') {
        if (current.gold >= 120) {
          const rivals = engine.players.filter((p) => p.id !== current.id).sort((a, b) => b.level - a.level);
          choose('redirect', { targetPlayerId: rivals[0]?.id });
        } else {
          choose('accept');
        }
      } else if (ch.type === 'unowned_asset') {
        const act = current.gold >= ch.price + 40 ? 'buy' : 'pass';
        choose(act);
      } else if (ch.type === 'unowned_dungeon') {
        const myPower = engine.getPlayerCombatBreakdown(current.id).total + 3.5;
        const monsterPower = ch.metrics.monsterPower;
        if (myPower >= monsterPower) {
          choose('fight');
        } else if (current.gold >= ch.price + 50) {
          choose('buy');
        } else {
          choose('fight');
        }
      } else if (ch.type === 'own_property') {
        const act = current.gold >= ch.upgradeCost + 60 ? 'upgrade' : 'pass';
        choose(act);
      } else if (ch.type === 'rival_dungeon') {
        const myPower = engine.getPlayerCombatBreakdown(current.id).total + 3.5;
        if (myPower >= ch.monsterPower || current.gold < ch.toll) {
          choose('fight');
        } else {
          choose('pay_toll');
        }
      }

      if (choiceRes && choiceRes.error && engine.phase === 'TILE_CHOICE' && engine.pendingChoice) {
        // Safe fallback: never let a refused choice stall the bot
        const fbRes = engine.handleTileChoice(current.id, tileChoiceFallback(ch.type));
        if (fbRes && fbRes.error && engine.pendingChoice) {
          engine.handleTileChoice(current.id, 'pass');
        }
      }

      broadcastCallback();

      if (engine.phase === 'COMBAT_NEGOTIATION') {
        BotAI.evaluateCombatInterventions(engine, broadcastCallback);
        BotAI.driveCombat(engine, broadcastCallback);
      } else {
        next(hasAudience ? 680 : 290);
      }
      return;
    }

    if (engine.phase === 'COMBAT_NEGOTIATION') {
      BotAI.evaluateCombatInterventions(engine, broadcastCallback);
      BotAI.driveCombat(engine, broadcastCallback);
      return;
    }

    if (engine.phase === 'COMBAT_ESCAPE') {
      engine.rollEscape(current.id);
      broadcastCallback();
      next(440);
      return;
    }

    if (engine.phase === 'POST_ACTION') {
      if (engine.conquest && current.gold >= engine.conquest.cost + 40) engine.claimConquest(current.id);
      // Keep a reserve for tolls and purchases. Prefer low-level holdings.
      if (!current.upgradedThisTurn && !engine.finalRound) {
        const candidate = BOARD_TILES.filter(t=>{
          const st = engine.boardState[t.index];
          return st?.ownerId === current.id && st.level < 5 && current.gold >= engine.upgradeCostOf(t) + 220;
        }).sort((a,b)=>engine.boardState[a.index].level - engine.boardState[b.index].level || a.upgradeCost - b.upgradeCost)[0];
        if (candidate) engine.upgradeProperty(current.id,candidate.index);
      }
      BotAI.tryTrade(engine, current);
      engine.endTurn(current.id);
      broadcastCallback();
      if (engine.activeCombat) {
        BotAI.evaluateCombatInterventions(engine,broadcastCallback);
        BotAI.driveCombat(engine,broadcastCallback);
        return;
      }
      if (engine.phase === 'AUCTION') {
        BotAI.driveAuction(engine, broadcastCallback);
        return;
      }

      const nextPlayer = engine.getCurrentPlayer();
      if (nextPlayer && nextPlayer.isBot && engine.status === 'playing') {
        next(hasAudience ? 600 : 320);
      }
    }
  }
}

// One die or two? Compare what the reachable tiles are worth to this hero, in gold.
function tileWorth(engine, p, index) {
  const tile = BOARD_TILES[index], st = engine.boardState[index];
  if (tile.type === 'chest') return 170;
  if (tile.type === 'curse') return -60;
  if (tile.type === 'trap') return -20;
  if (tile.subtype === 'gotojail') return -140;
  if (tile.subtype === 'tavern') return 30 + Math.min(35, p.maxHp - p.hp);
  if (tile.subtype === 'start') return 60;
  if (tile.subtype === 'mystery' || engine.mysteryTiles.includes(index)) return 110;
  if (!st) return 0;
  const m = engine.getTileMetrics(index);
  const odds = tile.type === 'dungeon' ? Math.max(0, Math.min(1, 0.5 + (engine.getPlayerCombatBreakdown(p.id).total + 3.5 - m.monsterPower) / 14)) : 0;
  const win = odds * 260 - (1 - odds) * 110;
  if (st.ownerId === p.id) return st.level < 5 && p.gold > m.upgradeCost + 60 ? 60 : 10;
  if (st.ownerId) return tile.type === 'dungeon' ? Math.max(win, -m.toll) : -m.toll;
  if (tile.type === 'dungeon') return Math.max(win, p.gold > m.price + 50 ? 70 : 0);
  return p.gold > m.price + 40 ? 120 : 0;
}
function pickDice(engine, p) {
  if (p.inJail) return 2;
  const n = BOARD_TILES.length;
  const worth = Array.from({ length: 13 }, (_, d) => tileWorth(engine, p, (p.position + d) % n) + (p.position + d >= n ? 320 : 0));
  let one = 0, two = 0;
  for (let a = 1; a <= 6; a++) {
    one += worth[a] / 6;
    for (let b = 1; b <= 6; b++) two += worth[a + b] / 36;
  }
  // moving on is worth something by itself: every lap brings a level and wages
  return one > two + 45 ? 1 : 2;
}

export { BotAI, tileChoiceFallback, pickDice };
