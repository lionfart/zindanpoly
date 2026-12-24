// ============================================================================
// Monster rules: how each dungeon monster fights, what it pays out and what it takes.
// Keyed by the dungeon tile's sprite. Every monster is different, in the spirit of
// "kill it for treasure / lose and suffer its own Bad Stuff".
//
// attack: 'single'  one hero per turn (fighter 60%, else a helper)
//         'double'  two quick hits on random heroes at 70%
//         'cleave'  hits every hero at 60%
//         'drain'   single hit, heals the monster for half the damage
//         'poison'  single hit that also poisons the target
//         'boss'    alternates cleave and a heavy single hit (x1.3)
// win:    levels (default 1), cards (extra treasure cards on top of treasureDraws), goldMul,
//         special: 'skill_card' | 'gear_card' | 'heal_full' | 'max_hp'
// lose:   list of Bad Stuff entries applied on a failed escape:
//         { hp } { gold } { level } { dropCards } { discardHand } { loseGear } { curse } { jail } { loseProperty }
// ============================================================================

const MONSTER_RULES = {
  monster_rat: {
    attack: 'double',
    win: { cards: 0, text: 'Sıçan hazinesi' },
    lose: [{ hp: 20 }, { gold: 35 }, { dropCards: 1 }],
    loseText: 'Sıçanlar kesene ve eline daldı: -20 Can, -35 Altın, 1 kart kemirildi.'
  },
  monster_slime: {
    attack: 'poison',
    win: { special: 'heal_full', text: 'Asit iksiri: Canın tamamen doldu' },
    lose: [{ hp: 22 }, { loseGear: 1 }],
    loseText: 'Asit zırhını eritti: -22 Can, -1 kalıcı ekipman gücü.'
  },
  monster_mushroom: {
    attack: 'cleave',
    win: { special: 'skill_card', text: '+1 Beceri Kartı' },
    lose: [{ hp: 25 }, { curse: 3 }],
    loseText: 'Spor sersemliği: -25 Can ve sonraki savaşında -3 Güç.'
  },
  monster_goblin: {
    attack: 'double',
    win: { goldMul: 1.5, text: 'Yağma: altın ödülü x1.5' },
    lose: [{ hp: 20 }, { gold: 60 }],
    loseText: 'Goblinler keseni soydu: -60 Altın, -20 Can.'
  },
  monster_wolf: {
    attack: 'double',
    win: { cards: 1, text: '+1 ekstra kart' },
    lose: [{ hp: 26 }, { gold: 55 }, { dropCards: 1 }],
    loseText: 'Kurt sürüsü seni dağıttı: -26 Can, -55 Altın, 1 kart düştü.'
  },
  monster_orc: {
    attack: 'cleave',
    win: { special: 'gear_card', text: '+1 Ekipman Kartı' },
    lose: [{ hp: 28 }, { gold: 55 }, { dropCards: 1 }],
    loseText: 'Savaş baltası: -28 Can, -55 Altın, elinden 1 kart düştü.'
  },
  monster_skeleton: {
    attack: 'single',
    win: { cards: 1, text: '+1 ekstra kart' },
    lose: [{ hp: 30 }, { level: 1 }],
    loseText: 'Lejyon ruhunu çekti: -1 Seviye, -30 Can.'
  },
  monster_wraith: {
    attack: 'drain',
    win: { cards: 1, text: '+1 ekstra kart' },
    lose: [{ hp: 35 }, { gold: 80 }, { level: 1 }],
    loseText: 'Ölüm şövalyesi canını emdi: -1 Seviye, -80 Altın, -35 Can.'
  },
  monster_mummy: {
    attack: 'poison',
    win: { goldMul: 1.3, cards: 1, text: 'Firavun hazinesi: altın x1.3, +1 kart' },
    lose: [{ hp: 35 }, { curse: 3 }, { dropCards: 2 }],
    loseText: 'Firavunun laneti: -35 Can, 2 kart toza döndü, sonraki savaşta -3 Güç.'
  },
  monster_spider: {
    attack: 'poison',
    win: { cards: 1, text: '+1 ekstra kart' },
    lose: [{ hp: 38 }, { jail: true }],
    loseText: 'Ağa sarıldın ve zindan kafesine sürüklendin: -38 Can, Hapis!'
  },
  monster_treant: {
    attack: 'cleave',
    win: { special: 'heal_full', cards: 1, text: 'Hayat özü: Can doldu, +1 kart' },
    lose: [{ hp: 40 }, { loseGear: 2 }],
    loseText: 'Kökler ekipmanını parçaladı: -2 kalıcı ekipman gücü, -40 Can.'
  },
  monster_troll: {
    attack: 'single',
    heavy: 1.2,
    win: { special: 'max_hp', text: 'Trol kanı: +15 Maks Can' },
    lose: [{ hp: 42 }, { gold: 110 }],
    loseText: 'Trolün sopası: -42 Can, -110 Altın.'
  },
  monster_hydra: {
    attack: 'cleave',
    win: { cards: 1, special: 'skill_card', text: '+1 kart, +1 Beceri Kartı' },
    lose: [{ hp: 44 }, { discardHand: true }],
    loseText: 'Fırtına elindeki her şeyi savurdu: tüm kartların gitti, -44 Can.'
  },
  monster_vampire: {
    attack: 'drain',
    win: { special: 'max_hp', cards: 1, text: 'Kan gücü: +15 Maks Can, +1 kart' },
    lose: [{ hp: 45 }, { gold: 120 }, { level: 1 }],
    loseText: 'Kont kanını içti: -1 Seviye, -120 Altın, -45 Can.'
  },
  monster_golem: {
    attack: 'cleave',
    win: { special: 'gear_card', cards: 1, text: '+1 Ekipman Kartı, +1 kart' },
    lose: [{ hp: 50 }, { gold: 135 }, { loseGear: 2 }],
    loseText: 'Magma ekipmanını eritti: -2 kalıcı ekipman gücü, -135 Altın, -50 Can.'
  },
  monster_demon: {
    attack: 'boss',
    win: { levels: 2, cards: 1, text: 'İblis tacı: +2 Seviye, +1 kart' },
    lose: [{ hp: 50 }, { gold: 140 }, { level: 1 }, { discardHand: true }],
    loseText: 'Cehennem ateşi: -1 Seviye, tüm kartlar yandı, -140 Altın, -50 Can.'
  },
  monster_lich: {
    attack: 'boss',
    drainBoss: true,
    win: { levels: 2, special: 'skill_card', text: 'Ölümsüz bilgi: +2 Seviye, +1 Beceri Kartı' },
    lose: [{ hp: 52 }, { gold: 155 }, { level: 2 }, { curse: 3 }],
    loseText: 'Lich ruhunu kopardı: -2 Seviye, -155 Altın, -52 Can, sonraki savaşta -3 Güç.'
  },
  monster_dragon: {
    attack: 'boss',
    win: { levels: 2, cards: 1, goldMul: 1.2, text: 'Ejderha hazinesi: +2 Seviye, +1 kart, altın x1.2' },
    lose: [{ hp: 60 }, { gold: 180 }, { level: 1 }, { loseProperty: true }],
    loseText: 'Ejderha ateşi: -1 Seviye, -180 Altın, -60 Can ve en ucuz mülkün kül oldu!'
  },
  monster_kobold: {
    attack: 'double',
    win: { special: 'gear_card', text: 'Tuzak takımı: +1 Ekipman Kartı' },
    lose: [{ hp: 22 }, { gold: 45 }, { jail: true }],
    loseText: 'Kobold ağı seni zindan kafesine sürükledi: -22 Can, -45 Altın, Hapis!'
  },
  monster_witch: {
    attack: 'poison',
    win: { special: 'skill_card', cards: 1, text: 'Cadı kitabı: +1 Beceri Kartı, +1 kart' },
    lose: [{ hp: 30 }, { curse: 3 }, { discardHand: true }],
    loseText: 'Kurbağaya döndün: tüm kartların kazana gitti, -30 Can, sonraki savaşta -3 Güç.'
  },
  monster_minotaur: {
    attack: 'single',
    heavy: 1.35,
    win: { special: 'max_hp', cards: 1, text: 'Boğa yüreği: +15 Maks Can, +1 kart' },
    lose: [{ hp: 48 }, { gold: 120 }, { loseGear: 1 }],
    loseText: 'Boynuz darbesi zırhını deldi: -48 Can, -120 Altın, -1 kalıcı ekipman gücü.'
  },
  monster_dark_knight: {
    attack: 'boss',
    win: { levels: 2, special: 'gear_card', text: 'Kara zırh: +2 Seviye, +1 Ekipman Kartı' },
    lose: [{ hp: 55 }, { gold: 150 }, { level: 1 }, { loseGear: 2 }],
    loseText: 'Kara kılıç: -1 Seviye, -150 Altın, -55 Can, -2 kalıcı ekipman gücü.'
  }
};

const DEFAULT_RULES = {
  attack: 'single',
  win: { text: 'Hazine' },
  lose: [{ hp: 25 }, { gold: 40 }],
  loseText: 'Canavar seni hırpaladı: -25 Can, -40 Altın.'
};

function rulesFor(sprite) {
  return MONSTER_RULES[sprite] || DEFAULT_RULES;
}

export { MONSTER_RULES, rulesFor };
