// Keep the target and any personal cost visible before a single-tap play.
export function combatCardFacts(card, player) {
  const buff = card.category === 'combat_buff';
  const power = card.combatPower ?? (buff ? card.powerDelta : card.monsterDelta);
  const details = [];
  if (card.hpCost) details.push(`Senden −${card.hpCost} can`);
  if (card.healOnPlay) {
    const heal = Math.min(player.maxHp - player.hp, card.healOnPlay);
    details.push(heal ? `Sana +${heal} can` : 'Canın dolu');
  }
  if (card.forceHeroRoll || card.crushHeroRoll) details.push(`Savaşçı zarı ${card.forceHeroRoll || card.crushHeroRoll}`);
  if (card.bonusGold) details.push(`+${card.bonusGold}G ödül`);
  if (card.extraCardsOnWin) details.push(`+${card.extraCardsOnWin} kart`);
  if (card.stealFromFighter) details.push(`${card.stealFromFighter}G çal`);
  if (card.reduceWinGold) details.push(`−${card.reduceWinGold}G ödül`);
  if (card.extraBadGold) details.push(`Ceza +${card.extraBadGold}G`);
  if (card.drainFighterHp) details.push(`Savaşçı −${card.drainFighterHp} can`);
  return {
    target: `${buff ? 'Kahraman' : 'Canavar'} +${power} güç`,
    detail: details.join(' · ') || card.name
  };
}

const cursed = (p) => p.tempPowerDebuff < 0 || Boolean(p.shackled);

// The server still decides the outcome. Display current costs and limits before a tap.
export function cardLock(card, player, state) {
  const c = state.activeCombat;
  const id = player.id;
  if (card.category.startsWith('combat_')) {
    if (!c || state.phase !== 'COMBAT_NEGOTIATION') return 'Yalnız savaşta oynanır';
    if (c.units?.some(u => u.uid === id && !u.alive)) return 'Bu savaşta düştün';
    const fighting = id === c.fighterId || id === c.helperId || c.helpers?.some(h => h.helperId === id);
    if (!fighting && c.stage !== 'OTHERS_INTERVENTION' && !(c.stage === 'BATTLE' && !c.lateCards?.includes(id))) {
      return 'Müdahale hakkın yok';
    }
    if (card.category === 'combat_sabotage' && c.helpOffers?.some(o=>o.helperId===id)) return 'Destek teklifin bekliyor';
    if (card.category === 'combat_sabotage') return fighting ? 'Kendi tarafına köstek olamazsın' : '';
    if (c.saboteurIds?.includes(id)) return 'Canavarın tarafındasın';
    if (!fighting && !c.helpRequested) return 'Savaşçı destek istemedi';
    if (card.hpCost && player.hp <= card.hpCost) return `En az ${card.hpCost + 1} can gerekli`;
    return '';
  }
  if (c) return 'Savaş sürerken kullanılamaz';
  if (state.currentPlayerId !== id) return 'Sıranı bekle';
  if (card.category === 'utility' && card.healHp && player.hp >= player.maxHp && !cursed(player)) return 'Canın dolu';
  if (card.stealGold && !state.players.some(p => p.id !== id && p.gold > 0)) return 'Rakiplerde altın yok';
  return '';
}

export function needsSkillSwap(card, player) {
  return card.category === 'skill' && player.skills?.length >= 3 && !player.skills.some(sk=>sk.id === card.skillId);
}

export function cardFacts(card, player, state) {
  const { hp, maxHp, skills = [] } = player;
  if (card.category === 'skill') {
    const known = skills.some(s => s.id === card.skillId);
    if (known) return { short: 'Ustalık · +1 kalıcı güç', desc: 'Bu beceriyi biliyorsun. Ustalık kazanırsın ve beceri dizin korunur.', act: 'Ustalaş' };
    if (needsSkillSwap(card,player)) return {act:'Değiştir', desc:'Üç becerin var. Yeni becerinin hangisinin yerini alacağını seç.'};
    const auto = player.skillSequence?.includes('attack');
    return {act:'Öğren',desc:auto ? 'Öğrenince otomatik savaş sırasına eklenir.' : 'Öğrenince savaşta seçebilirsin.'};
  }
  if (card.category === 'gear') {
    const delta = [];
    if (card.permPower) delta.push('+' + card.permPower + ' güç');
    if (card.permEscape) delta.push('+' + card.permEscape + ' kaçış');
    if (card.maxHpBonus) delta.push('+' + card.maxHpBonus + ' maks. can');
    if (card.healHp) delta.push('+' + Math.min(card.healHp,maxHp + (card.maxHpBonus||0) - hp) + ' can');
    if (card.instantGold) delta.push('+' + card.instantGold + ' altın');
    return { short: delta.join(' · '), act: 'Kuşan' };
  }
  if (card.category !== 'utility') return {};
  const rivals = state.players.filter(p => p.id !== player.id);
  const healing = amount => Math.max(0, Math.min(amount, maxHp - hp));
  const goldAndHeal = (gold,amount) => {
    const gain = healing(amount);
    return {short: '+' + gold + ' altın' + (gain ? ' · +' + gain + ' can' : '')};
  };
  if (card.levelUp) {
    return player.level >= state.winLevel - 1
      ? { short: '+120 altın', desc: 'Son seviyeye kartla çıkamazsın. Bunun yerine 120 altın kazanırsın.' }
      : { short: `Seviye ${player.level} → ${player.level + 1}`, desc: 'Hemen bir seviye yükselirsin.' };
  }
  if (card.healHp) {
    const gain = healing(card.healHp);
    return { short: [gain && '+' + gain + ' can', cursed(player) && 'Laneti siler'].filter(Boolean).join(' · ') || 'Can yeniler',
      desc: gain || cursed(player)
        ? `En fazla ${card.healHp} can yeniler ve üzerindeki lanetleri siler.`
        : 'Yaralandığında veya lanetlendiğinde kullanabilirsin.' };
  }
  if (card.freeJail) return player.inJail ? {short:'Hapisten çık'} : goldAndHeal(80,40);
  if (card.jackpotRaid) return { short: `+${75 + Math.round(state.treasurePoolGold / 2)} altın · +1 kart` };
  if (card.collectFromAll) {
    const gold = rivals.reduce((sum, p) => sum + Math.min(p.gold, card.collectFromAll), 0);
    return goldAndHeal(gold,20);
  }
  if (card.stealGold) {
    const target = rivals.sort((a,b) => b.gold-a.gold)[0];
    if (target?.gold) return { short: `${Math.min(target.gold, card.stealGold)} altın çal`, desc: `Hedefin en zengin rakip olan ${target.name}.` };
  }
  if (card.curseRichestRival) {
    const target = rivals.sort((a,b)=>b.level * 200 + b.gold - a.level * 200 - a.gold)[0];
    if (target) return {short:`−25 can · −${Math.min(target.gold,60)} altın · −3 güç`,desc:`Hedefin ${target.name}. Güç laneti bir sonraki savaşta geçerli.`};
  }
  if (card.freeUpgradeOwned && !Object.values(state.boardState).some(tile => tile.ownerId === player.id && tile.level < 5)) {
    return { short: '+130 altın', desc: 'Yükseltilebilecek mülkün olmadığı için 130 altın kazanırsın.' };
  }
  if (card.freeUpgradeOwned) return {short:'Rastgele bir mülküne +1 seviye'};
  return {};
}

// Auto-equipped drops leave the hand before the victory snapshot reaches the client.
export function gainedLoot(before, after, pool) {
  const old = new Set(before.hand.map(c => c.uid));
  const cards = after.hand.filter(c => !old.has(c.uid));
  const worn = (after.equippedGear || []).slice(before.equippedGear?.length || 0);
  for (const name of worn) {
    const gear = pool.find(c => c.category === 'gear' && c.name === name);
    if (gear) cards.push({ ...gear, worn: true });
  }
  return cards;
}

export function turnSkillFacts(player, players) {
  const rivals = players.filter(p=>p.id!==player.id);
  const heal = amount => Math.max(0,Math.min(amount,player.maxHp-player.hp));
  const paid = (gold,effect) => ({cost:`−${gold}G`,effect,lock:player.gold<gold ? 'Altın yetersiz' : ''});
  const blood = effect => ({cost:'−15 can',effect,lock:player.hp<=20 ? 'En az 21 can gerekli' : ''});
  switch (player.heroClass) {
    case 'warrior': return blood('+45G · Bu tur +3 güç');
    case 'necromancer': return blood('+1 kart');
    case 'mage': return paid(40,'+1 kart');
    case 'rogue': return {effect:`+${Math.min(45,Math.max(0,...rivals.map(p=>p.gold))) || 35}G`};
    case 'ranger': return paid(25,'+85G' + (heal(15) ? ` · +${heal(15)} can` : ''));
    case 'paladin':
    case 'druid': {
      const gains = [heal(40) && `+${heal(40)} can`,cursed(player) && 'Laneti sil'].filter(Boolean);
      return gains.length ? paid(30,gains.join(' · ')) : {effect:'',lock:'Canın dolu'};
    }
    case 'bard': {
      const gain = rivals.reduce((n,p)=>n + Math.min(p.gold,25),0);
      return paid(35,`+${gain}G bahşiş`);
    }
  }
}

