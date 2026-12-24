// Cards, Curses, and Fate Events for ZindanPoly

const SKILL_ICONS = { fireball: '🔥', thunder: '⚡', poison: '🗡️', shield: '🧊', heal: '✨', rage: '🩸', meteor: '☄️', smite: '🌟', ice_lance: '❄️', drain: '🦇', regrowth: '🍀' };

const CARDS_POOL = [
  // ==================== 1. COMBAT BUFFS (Destek / Kahraman Güçlendirici) ====================
  {
    id: 'pot_rage',
    name: 'Kutsal El Bombası',
    category: 'combat_buff',
    powerDelta: 5,
    rarity: 'rare',
    icon: '💣',
    desc: 'Savaşta kahraman tarafına +5 Savaş Gücü ekler (Kendi savaşında veya Destek verirken kullanılabilir).'
  },
  {
    id: 'pot_fire',
    name: 'Ejderha Acı Sosu',
    category: 'combat_buff',
    powerDelta: 4,
    rarity: 'common',
    icon: '🧪',
    desc: 'Savaşta kahraman tarafına +4 Savaş Gücü ekler.'
  },
  {
    id: 'pot_giant',
    name: 'Devlik İksiri',
    category: 'combat_buff',
    powerDelta: 6,
    rarity: 'epic',
    icon: '⚡',
    desc: 'Savaşta kahraman tarafına +6 devasa Savaş Gücü ekler!'
  },
  {
    id: 'pot_polymorph',
    name: 'Kurbağaya Çevirme İksiri',
    category: 'combat_buff',
    powerDelta: 7,
    rarity: 'epic',
    icon: '🐸',
    desc: 'Canavarı sersemletir, kahraman tarafına +7 Savaş Gücü kazandırır!'
  },
  {
    id: 'pot_luck',
    name: 'Hileli Zar Tılsımı (Dolu Zar)',
    category: 'combat_buff',
    powerDelta: 4,
    bonusGold: 85,
    rarity: 'rare',
    icon: '🎲',
    desc: 'Kahraman tarafına +4 Savaş Gücü verir ve savaş kazanılırsa +85 ekstra Altın sağlar.'
  },
  {
    id: 'pot_berserk',
    name: 'Kanlı Vahşet İksiri',
    category: 'combat_buff',
    powerDelta: 8,
    hpCost: 15,
    rarity: 'epic',
    icon: '🩸',
    desc: 'KAN FEDASI: Kullanan kahramandan -15 Can alır ama savaşa devasa +8 Savaş Gücü ekler!'
  },
  {
    id: 'pot_midas',
    name: 'Midas\'ın Altın Tozu',
    category: 'combat_buff',
    powerDelta: 4,
    bonusGold: 140,
    rarity: 'rare',
    icon: '✨',
    desc: 'Kahraman tarafına +4 Savaş Gücü ekler ve canavar yenilirse +140 ekstra Altın ganimet düşürür!'
  },
  {
    id: 'pot_dice_max',
    name: 'Kader Tanrısının Zarı',
    category: 'combat_buff',
    powerDelta: 3,
    forceHeroRoll: 6,
    rarity: 'rare',
    icon: '🎯',
    desc: 'Savaşçının 1d6 savaş zarını anında 6\'ya ler ve üstüne +3 Savaş Gücü ekler!'
  },
  {
    id: 'pot_vampire',
    name: 'Vampir Özü İksiri',
    category: 'combat_buff',
    powerDelta: 5,
    healOnPlay: 30,
    rarity: 'rare',
    icon: '🦇',
    desc: 'Savaşa +5 Kahraman Gücü ekler ve kartı oynayan oyuncuya anında +30 Can yeniler!'
  },
  {
    id: 'pot_treasure_magnet',
    name: 'Büyülü Ganimet Mıknatısı',
    category: 'combat_buff',
    powerDelta: 4,
    extraCardsOnWin: 1,
    bonusGold: 60,
    rarity: 'epic',
    icon: '🧲',
    desc: 'Savaşa +4 Güç verir; savaş kazanılırsa +1 ekstra Hazine Kartı ve +60 Altın kazandırır!'
  },
  {
    id: 'pot_thunder',
    name: 'Yıldırım Tanrısının Mızrağı',
    category: 'combat_buff',
    powerDelta: 9,
    rarity: 'legendary',
    icon: '🌩️',
    desc: 'EFSANEVİ DESTEK: Gökyüzünden yıldırım indirerek kahraman tarafına +9 Savaş Gücü ekler!'
  },

  // ==================== 2. COMBAT SABOTAGE / BACKSTAB (Köstek Kartları — Savaşta Birden Fazla Kullanılabilir!) ====================
  {
    id: 'sab_enrage',
    name: 'Kuduz & Öfkeli Canavar',
    category: 'combat_sabotage',
    monsterDelta: 5,
    rarity: 'common',
    icon: '👹',
    desc: 'KÖSTEK: Savaşta canavarın gücünü +5 artırır! Rakibin kaybetmesini sağla!'
  },
  {
    id: 'sab_clone',
    name: 'Canavarın Kayıp İkizi',
    category: 'combat_sabotage',
    monsterDelta: 7,
    rarity: 'epic',
    icon: '👥',
    desc: 'KÖSTEK: Canavarın yanına ikizi gelir! Canavar gücüne +7 ekler!'
  },
  {
    id: 'sab_wandering',
    name: 'Gezgin Canavar Pususu!',
    category: 'combat_sabotage',
    monsterDelta: 8,
    rarity: 'epic',
    icon: '🐉',
    desc: 'KÖSTEK: Savaşın ortasına başıboş bir canavar daha fırlatır! Canavar gücüne +8 ekler!'
  },
  {
    id: 'sab_armor',
    name: 'Dikenli Zırhlı Canavar',
    category: 'combat_sabotage',
    monsterDelta: 4,
    rarity: 'common',
    icon: '🛡️',
    desc: 'KÖSTEK: Canavara zırh giydirir, canavar gücünü +4 artırır.'
  },
  {
    id: 'sab_fog',
    name: 'Zehirli Karanlık Sis',
    category: 'combat_sabotage',
    monsterDelta: 4,
    rarity: 'common',
    icon: '🌫️',
    desc: 'KÖSTEK: Savaş alanını sise boğar, canavar tarafına +4 üstünlük verir.'
  },
  {
    id: 'sab_curse_blade',
    name: 'Kırık Kılıç Büyüsü',
    category: 'combat_sabotage',
    monsterDelta: 6,
    rarity: 'rare',
    icon: '💔',
    desc: 'KÖSTEK: Savaşan kahramanın silahını köreltir, canavar tarafına +6 avantaj sağlar!'
  },
  {
    id: 'sab_thief_imp',
    name: 'Yankesici Gölge Cinleri',
    category: 'combat_sabotage',
    monsterDelta: 4,
    stealFromFighter: 55,
    rarity: 'rare',
    icon: '👺',
    desc: 'KÖSTEK & SOYGUN: Canavara +4 Güç verir VE savaşan kahramanın kesesinden anında 55 Altın çalıp sana verir!'
  },
  {
    id: 'sab_curse_dice',
    name: 'Uğursuz Kırık Zar',
    category: 'combat_sabotage',
    monsterDelta: 4,
    crushHeroRoll: 1,
    rarity: 'epic',
    icon: '💀',
    desc: 'KÖSTEK: Savaşan kahramanın savaş zarını 1\'e düşürür ve canavar gücüne +4 ekler!'
  },
  {
    id: 'sab_loot_burn',
    name: 'Sahte Hazine Sandığı',
    category: 'combat_sabotage',
    monsterDelta: 5,
    reduceWinGold: 85,
    rarity: 'rare',
    icon: '🔥',
    desc: 'KÖSTEK: Canavara +5 Güç ekler; ayrıca savaşçı kazansa bile alacağı ganimet altınını 85G azaltır!'
  },
  {
    id: 'sab_trap_net',
    name: 'Dikenli Ağ Tuzağı',
    category: 'combat_sabotage',
    monsterDelta: 5,
    drainFighterHp: 18,
    rarity: 'common',
    icon: '🕸️',
    desc: 'KÖSTEK: Canavara +5 Güç ekler ve savaşan kahramana anında -18 Can diken hasarı verir!'
  },
  {
    id: 'sab_double_trouble',
    name: 'Cehennem Mutasyonu',
    category: 'combat_sabotage',
    monsterDelta: 6,
    extraBadGold: 70,
    rarity: 'rare',
    icon: '🌋',
    desc: 'KÖSTEK: Canavara +6 Güç ekler ve savaşçı kaçamazsa kaybedeceği cezayı +70 Altın artırır!'
  },
  {
    id: 'sab_ancient_titan',
    name: 'Kadim Titan Kanı',
    category: 'combat_sabotage',
    monsterDelta: 10,
    rarity: 'legendary',
    icon: '👁️',
    desc: 'EFSANEVİ KÖSTEK: Canavarı devasa bir Titana dönüştürerek gücüne +10 ekler!'
  },

  // ==================== 3. PERMANENT GEAR CARDS (Kalıcı Ekipman Kartları) ====================
  {
    id: 'eq_boots',
    name: 'Cüce Roket Çizmeleri',
    category: 'gear',
    permPower: 2,
    permEscape: 1,
    rarity: 'rare',
    icon: '👢',
    desc: 'KUŞAN: Kalıcı olarak +2 Savaş Gücü ve +1 Kaçış Zarı bonusu verir.'
  },
  {
    id: 'eq_helm',
    name: 'Boynuzlu Viking Miğferi',
    category: 'gear',
    permPower: 3,
    rarity: 'rare',
    icon: '🪖',
    desc: 'KUŞAN: Kalıcı olarak +3 Savaş Gücü kazandırır.'
  },
  {
    id: 'eq_gauntlet',
    name: 'Dev Gücü Eldivenleri',
    category: 'gear',
    permPower: 3,
    rarity: 'epic',
    icon: '🥊',
    desc: 'KUŞAN: Kalıcı olarak +3 Savaş Gücü kazandırır.'
  },
  {
    id: 'eq_amulet',
    name: 'Altın Ejder Madalyonu',
    category: 'gear',
    permPower: 2,
    instantGold: 80,
    rarity: 'epic',
    icon: '📿',
    desc: 'KUŞAN: Kalıcı +2 Savaş Gücü ve anında +80 Altın verir.'
  },
  {
    id: 'eq_vamp_cloak',
    name: 'Kan Kontu Pelerini',
    category: 'gear',
    permPower: 2,
    maxHpBonus: 25,
    healHp: 25,
    rarity: 'epic',
    icon: '🧛',
    desc: 'KUŞAN: Kalıcı +2 Savaş Gücü, +25 Maksimum Can kapasitesi ve anında +25 Can yenileme sağlar!'
  },
  {
    id: 'eq_crown',
    name: 'Tüccar Kralın Tacı',
    category: 'gear',
    permPower: 2,
    instantGold: 130,
    rarity: 'epic',
    icon: '👑',
    desc: 'KUŞAN: Kalıcı +2 Savaş Gücü ve kraliyet hazinesinden anında +130 Altın kazandırır!'
  },
  {
    id: 'eq_excalibur',
    name: 'Güneş Kılıcı Excalibur',
    category: 'gear',
    permPower: 4,
    rarity: 'legendary',
    icon: '🗡️',
    desc: 'EFSANEVİ EKİPMAN: Kuşanıldığında kalıcı olarak +4 Savaş Gücü kazandırır!'
  },
  {
    id: 'eq_winged_ring',
    name: 'Hermes\'in Kanatlı Yüzüğü',
    category: 'gear',
    permPower: 1,
    permEscape: 2,
    instantGold: 50,
    rarity: 'rare',
    icon: '💍',
    desc: 'KUŞAN: Kalıcı +1 Savaş Gücü, +2 Kaçış Zarı bonusu ve +50 Altın kazandırır!'
  },

  // ==================== 4. INSTANT UTILITY & BOARD TACTICS CARDS (Büyü & Strateji Kartları) ====================
  {
    id: 'util_heal',
    name: 'Peri Çeşmesi İksiri',
    category: 'utility',
    healHp: 60,
    cureCurse: true,
    rarity: 'common',
    icon: '💖',
    desc: 'KULLAN: Anında +60 Can yeniler ve üzerindeki aktif laneti temizler.'
  },
  {
    id: 'util_escape',
    name: 'Görünmezlik Pelerini',
    category: 'utility',
    freeJail: true,
    combatBuff: 4,
    rarity: 'rare',
    icon: '🧥',
    desc: 'KULLAN: Hapishanedeysen anında ücretsiz çıkarır, değilsen +40 Can ve +80 Altın kazandırır.'
  },
  {
    id: 'util_level',
    name: 'Rüşvetle Seviye Atla!',
    category: 'utility',
    levelUp: 1,
    rarity: 'epic',
    icon: '⭐',
    desc: 'Anında +1 Seviye atlatır! (Seviye 9\'dan 10\'a geçmek için kullanılamaz, 120G verir).'
  },
  {
    id: 'util_steal',
    name: 'Gece Hırsızı Parşömeni',
    category: 'utility',
    stealGold: 90,
    rarity: 'rare',
    icon: '🗡️',
    desc: 'KULLAN: En zengin rakipten anında 90 Altın çalar!'
  },
  {
    id: 'util_free_upgrade',
    name: 'Cüce Mimarın Çekici',
    category: 'utility',
    freeUpgradeOwned: true,
    rarity: 'epic',
    icon: '🔨',
    desc: 'KULLAN: Sahip olduğun rastgele bir Zindan, Eşya veya Yoldaş karesini ÜCRETSİZ +1 Seviye geliştirir (Mülkün yoksa +130G verir)!'
  },
  {
    id: 'util_tax_all',
    name: 'Kraliyet Haraç Fermanı',
    category: 'utility',
    collectFromAll: 45,
    rarity: 'rare',
    icon: '📜',
    desc: 'KULLAN: Tüm rakiplerden anında 45\'er Altın saltanat vergisi toplar ve +20 Can yeniler!'
  },
  {
    id: 'util_jackpot_raid',
    name: 'Hazine Odası Anahtarı',
    category: 'utility',
    jackpotRaid: true,
    rarity: 'epic',
    icon: '🗝️',
    desc: 'KULLAN: Ortadaki Hazine Havuzunun yarısını (+75 taban Altın) cebe indirir ve +1 yeni Hazine Kartı çeker!'
  },
  {
    id: 'util_curse_rival',
    name: 'Kara Veba Kuklası',
    category: 'utility',
    curseRichestRival: true,
    rarity: 'epic',
    icon: '🎎',
    desc: 'KULLAN: En güçlü/zengin rakibe anında -25 Can hasarı verir, 60G düşürtür ve sonraki savaşına -3 Güç laneti bırakır!'
  },

  // ==================== 6. EXPANSION: more buffs, sabotage, gear and utility ====================
  { id: 'pot_holy_water', name: 'Kutsal Su Şişesi', category: 'combat_buff', powerDelta: 3, healOnPlay: 20, rarity: 'common', icon: '💧',
    desc: 'Kahraman tarafına +3 Savaş Gücü ekler ve kartı oynayana +20 Can yeniler.' },
  { id: 'pot_war_horn', name: 'Savaş Borusu', category: 'combat_buff', powerDelta: 6, rarity: 'rare', icon: '📯',
    desc: 'Borunun sesi kahramanları coşturur: kahraman tarafına +6 Savaş Gücü.' },
  { id: 'pot_smoke', name: 'Ninja Duman Bombası', category: 'combat_buff', powerDelta: 3, extraCardsOnWin: 1, rarity: 'rare', icon: '💨',
    desc: 'Kahraman tarafına +3 Savaş Gücü; savaş kazanılırsa +1 ekstra Hazine Kartı.' },
  { id: 'pot_dragon_egg', name: 'Ejder Yumurtası', category: 'combat_buff', powerDelta: 5, bonusGold: 100, extraCardsOnWin: 1, rarity: 'epic', icon: '🥚',
    desc: 'Yumurtadan çıkan yavru ejder savaşa katılır: +5 Güç; zaferde +100 Altın ve +1 Hazine Kartı.' },
  { id: 'sab_banana', name: 'Muz Kabuğu', category: 'combat_sabotage', monsterDelta: 3, crushHeroRoll: 1, rarity: 'common', icon: '🍌',
    desc: 'KÖSTEK: Savaşçı kayar! Savaş zarı 1 olur ve canavar +3 Güç kazanır.' },
  { id: 'sab_mimic', name: 'Mimik Sandık', category: 'combat_sabotage', monsterDelta: 5, stealFromFighter: 30, reduceWinGold: 50, rarity: 'rare', icon: '📦',
    desc: 'KÖSTEK: Ganimet sandığı canlanır! Canavara +5 Güç, savaşçıdan 30 Altın çalarsın ve kazansa bile ganimeti 50G azalır.' },
  { id: 'sab_bees', name: 'Kızgın Arı Kovanı', category: 'combat_sabotage', monsterDelta: 4, drainFighterHp: 12, rarity: 'common', icon: '🐝',
    desc: 'KÖSTEK: Arılar savaşçıya saldırır: savaşçıya -12 Can ve canavara +4 Güç.' },
  { id: 'sab_dark_ritual', name: 'Kara Ayin', category: 'combat_sabotage', monsterDelta: 8, extraBadGold: 50, rarity: 'epic', icon: '🕯️',
    desc: 'KÖSTEK: Karanlık ayin canavarı güçlendirir: +8 Güç ve savaşçı kaybederse cezası +50 Altın artar.' },
  { id: 'eq_dragon_shield', name: 'Ejder Pulu Kalkanı', category: 'gear', permPower: 2, maxHpBonus: 20, healHp: 20, rarity: 'rare', icon: '🛡️',
    desc: 'KUŞAN: Kalıcı +2 Savaş Gücü, +20 Maksimum Can ve anında +20 Can.' },
  { id: 'eq_rabbit_foot', name: 'Tavşan Ayağı Tılsımı', category: 'gear', permEscape: 2, instantGold: 40, rarity: 'common', icon: '🐇',
    desc: 'KUŞAN: Kalıcı +2 Kaçış Zarı bonusu ve anında +40 Altın.' },
  { id: 'eq_elf_bow', name: 'Elf Uzun Yayı', category: 'gear', permPower: 3, permEscape: 1, rarity: 'epic', icon: '🏹',
    desc: 'KUŞAN: Kalıcı +3 Savaş Gücü ve +1 Kaçış Zarı bonusu.' },
  { id: 'eq_storm_hammer', name: 'Fırtına Çekici', category: 'gear', permPower: 4, maxHpBonus: 15, healHp: 15, rarity: 'legendary', icon: '⚒️',
    desc: 'EFSANEVİ EKİPMAN: Kalıcı +4 Savaş Gücü, +15 Maksimum Can ve anında +15 Can.' },
  { id: 'util_phoenix_feather', name: 'Anka Tüyü', category: 'utility', healHp: 100, rarity: 'rare', icon: '🪶',
    desc: 'KULLAN: Anında +100 Can yeniler ve laneti temizler.' },
  { id: 'util_gold_rain', name: 'Altın Yağmuru Parşömeni', category: 'utility', collectFromAll: 30, rarity: 'common', icon: '🌧️',
    desc: 'KULLAN: Tüm rakiplerden 30\'ar Altın toplar ve +20 Can yeniler.' },
  { id: 'util_pickpocket', name: 'Yankesici Eldiveni', category: 'utility', stealGold: 60, rarity: 'common', icon: '🧤',
    desc: 'KULLAN: En zengin rakipten anında 60 Altın çalar.' },

  // ==================== 5. SKILL CARDS (Beceri Kartları — kalıcı öğrenilir, savaşta tur aksiyonu olarak atılır) ====================
  {
    id: 'sk_fireball',
    name: 'Alev Topu Parşömeni',
    category: 'skill',
    skillId: 'fireball',
    rarity: 'rare',
    icon: SKILL_ICONS.fireball,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_thunder',
    name: 'Yıldırım Zinciri Parşömeni',
    category: 'skill',
    skillId: 'thunder',
    rarity: 'epic',
    icon: SKILL_ICONS.thunder,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_poison',
    name: 'Zehirli Hançer Eğitimi',
    category: 'skill',
    skillId: 'poison',
    rarity: 'rare',
    icon: SKILL_ICONS.poison,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_shield',
    name: 'Buz Kalkanı Rünü',
    category: 'skill',
    skillId: 'shield',
    rarity: 'rare',
    icon: SKILL_ICONS.shield,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_heal',
    name: 'Şifa Işığı Duası',
    category: 'skill',
    skillId: 'heal',
    rarity: 'rare',
    icon: SKILL_ICONS.heal,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_rage',
    name: 'Kan Öfkesi Yemini',
    category: 'skill',
    skillId: 'rage',
    rarity: 'common',
    icon: SKILL_ICONS.rage,
    desc: 'ÖĞREN: Kalıcı savaş becerisi kazandırır (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_meteor',
    name: 'Meteor Yağmuru Kitabı',
    category: 'skill',
    skillId: 'meteor',
    rarity: 'epic',
    icon: SKILL_ICONS.meteor,
    desc: 'ÖĞREN: Tüm düşmanlara vuran güçlü bir alan becerisi (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_smite',
    name: 'Kutsal Darbe Mührü',
    category: 'skill',
    skillId: 'smite',
    rarity: 'rare',
    icon: SKILL_ICONS.smite,
    desc: 'ÖĞREN: Tek hedefe vurur ve kullananı iyileştirir (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_ice_lance',
    name: 'Buz Mızrağı Rünü',
    category: 'skill',
    skillId: 'ice_lance',
    rarity: 'rare',
    icon: SKILL_ICONS.ice_lance,
    desc: 'ÖĞREN: Tek hedefi delip yarı yarıya sersemleten buz mızrağı (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_drain',
    name: 'Ruh Emme Büyüsü',
    category: 'skill',
    skillId: 'drain',
    rarity: 'rare',
    icon: SKILL_ICONS.drain,
    desc: 'ÖĞREN: Düşmanın canını emip kendini iyileştiren karanlık büyü (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  },
  {
    id: 'sk_regrowth',
    name: 'Yenilenme Tohumu',
    category: 'skill',
    skillId: 'regrowth',
    rarity: 'common',
    icon: SKILL_ICONS.regrowth,
    desc: 'ÖĞREN: Sık atılabilen küçük takım iyileştirmesi (en fazla 3 beceri; doluysa hangisinin yerini alacağını seçersin).'
  }
];
// ==================== BATTLE SKILLS (Savaş Becerileri) ====================
// Learned permanently from 'skill' cards (max 3 known) and placed into a 4-step skill sequence that every
// combatant casts automatically, one step per round, looping. target: 'single' | 'all' | 'team' | 'self'.
// 'all' hits every enemy for 60% of the damage.
const SKILLS = {
  fireball: { id: 'fireball', name: 'Alev Topu', icon: '🔥', kind: 'damage', target: 'single', bonusDmg: 8, cooldown: 2, fx: 'fire',
    desc: 'Tek hedef: saldırı hasarına +8 ekler. (2 tur bekleme)' },
  thunder: { id: 'thunder', name: 'Yıldırım Zinciri', icon: '⚡', kind: 'damage', target: 'all', bonusDmg: 4, stunChance: 0.35, cooldown: 3, fx: 'lightning',
    desc: 'Tüm düşmanlar: +4 hasar (%60), her hedefi %35 ihtimalle sersemletir. (3 tur bekleme)' },
  poison: { id: 'poison', name: 'Zehirli Hançer', icon: '🗡️', kind: 'damage', target: 'single', bonusDmg: 2, poison: 6, poisonRounds: 3, cooldown: 3, fx: 'poison',
    desc: 'Tek hedef: +2 hasar ve 3 tur boyunca tur başına 6 zehir. (3 tur bekleme)' },
  shield: { id: 'shield', name: 'Buz Kalkanı', icon: '🧊', kind: 'shield', target: 'team', cooldown: 3, fx: 'ice',
    desc: 'Tüm takım: her müttefikin bir sonraki aldığı darbeyi engeller. (3 tur bekleme)' },
  heal: { id: 'heal', name: 'Şifa Işığı', icon: '✨', kind: 'heal', target: 'team', heal: 22, cooldown: 3, fx: 'holy',
    desc: 'Tüm takım: +22 Can. (3 tur bekleme)' },
  rage: { id: 'rage', name: 'Kan Öfkesi', icon: '🩸', kind: 'rage', target: 'self', hpCost: 12, powerGain: 5, cooldown: 99, fx: 'rage',
    desc: 'Kendine: -12 Can karşılığında savaş boyunca +5 Güç ve aynı tur saldırır. (Savaş başına 1 kez)' },
  meteor: { id: 'meteor', name: 'Meteor Yağmuru', icon: '☄️', kind: 'damage', target: 'all', bonusDmg: 10, cooldown: 4, fx: 'fire',
    desc: 'Tüm düşmanlar: +10 hasar (%60). (4 tur bekleme)' },
  smite: { id: 'smite', name: 'Kutsal Darbe', icon: '🌟', kind: 'damage', target: 'single', bonusDmg: 6, selfHeal: 10, cooldown: 2, fx: 'holy',
    desc: 'Tek hedef: +6 hasar ve kullanana +10 Can. (2 tur bekleme)' },
  ice_lance: { id: 'ice_lance', name: 'Buz Mızrağı', icon: '❄️', kind: 'damage', target: 'single', bonusDmg: 5, stunChance: 0.5, cooldown: 3, fx: 'ice',
    desc: 'Tek hedef: +5 hasar, %50 ihtimalle sersemletir. (3 tur bekleme)' },
  drain: { id: 'drain', name: 'Ruh Emme', icon: '🦇', kind: 'damage', target: 'single', bonusDmg: 4, selfHeal: 14, cooldown: 2, fx: 'poison',
    desc: 'Tek hedef: +4 hasar ve kullanana +14 Can. (2 tur bekleme)' },
  regrowth: { id: 'regrowth', name: 'Yenilenme', icon: '🍀', kind: 'heal', target: 'team', heal: 12, cooldown: 2, fx: 'holy',
    desc: 'Tüm takım: +12 Can. (2 tur bekleme)' }
};

// Basic sequence steps every combatant knows
const BASIC_STEPS = {
  attack: { id: 'attack', name: 'Saldırı', icon: '⚔️', kind: 'damage', target: 'single', bonusDmg: 0, cooldown: 0, fx: 'slash',
    desc: 'Tek hedefe temel saldırı.' },
  defend: { id: 'defend', name: 'Savun', icon: '🛡️', kind: 'defend', target: 'self', cooldown: 0, fx: 'ice',
    desc: 'Bu tur gelen hasar %60 azalır ve +6 Can.' }
};

// Combos: casting `second` right after `first` (in the same combatant's sequence) adds a bonus.
const COMBOS = [
  { first: 'defend', second: 'attack', id: 'riposte', name: 'Karşı Vuruş', icon: '🛡️⚔️', dmgMul: 1.5,
    desc: 'Savunmanın ardından temel saldırı %50 fazla hasar verir.' },
  { first: 'shield', second: 'thunder', id: 'frozen_shock', name: 'Donmuş Şok', icon: '❄️⚡', dmgMul: 1.5, stunAll: true,
    desc: 'Buz Kalkanı ardından Yıldırım: %50 fazla hasar ve tüm hedefler sersemler.' },
  { first: 'poison', second: 'fireball', id: 'toxic_burst', name: 'Patlayan Zehir', icon: '☠️🔥', detonatePoison: true,
    desc: 'Zehir ardından Alev Topu: hedefteki kalan zehrin tamamı tek seferde patlar.' },
  { first: 'rage', second: '*damage', id: 'blood_frenzy', name: 'Kan Çılgınlığı', icon: '🩸⚔️', dmgMul: 1.25,
    desc: 'Kan Öfkesi ardından herhangi bir hasar: hasar ×1.25.' },
  { first: 'heal', second: 'shield', id: 'holy_wall', name: 'Kutsal Duvar', icon: '✨🧊', shieldCharges: 2,
    desc: 'Şifa ardından Buz Kalkanı: kalkan her müttefikte 2 darbe engeller.' },
  { first: 'smite', second: 'meteor', id: 'starfall', name: 'Yıldız Yağmuru', icon: '🌟☄️', dmgMul: 1.4,
    desc: 'Kutsal Darbe ardından Meteor: alan hasarı ×1.4.' },
  { first: 'ice_lance', second: 'fireball', id: 'steam_blast', name: 'Buhar Patlaması', icon: '❄️🔥', dmgMul: 1.5,
    desc: 'Buz Mızrağı ardından Alev Topu: hasar ×1.5.' },
  { first: 'drain', second: 'regrowth', id: 'life_link', name: 'Can Bağı', icon: '🦇🍀', shieldCharges: 0,
    desc: 'Ruh Emme ardından Yenilenme: takım iyileşmesi ikiye katlanır.', healMul: 2 }
];


// One-line effect printed on the card face (the long `desc` stays for the inspect view)
const CARD_SHORT = {
  pot_rage: '+5 ⚔️ Güç', pot_fire: '+4 ⚔️ Güç', pot_giant: '+6 ⚔️ Güç', pot_polymorph: '+7 ⚔️ Güç',
  pot_luck: '+4 ⚔️ · Zaferde +85💰', pot_berserk: '+8 ⚔️ · Sana -15❤️', pot_midas: '+4 ⚔️ · Zaferde +140💰',
  pot_dice_max: 'Savaş zarın 6 · +3 ⚔️', pot_vampire: '+5 ⚔️ · Sana +30❤️', pot_treasure_magnet: '+4 ⚔️ · Zaferde +1🃏 +60💰',
  pot_thunder: '+9 ⚔️ Güç', pot_holy_water: '+3 ⚔️ · Sana +20❤️', pot_war_horn: '+6 ⚔️ Güç',
  pot_smoke: '+3 ⚔️ · Zaferde +1🃏', pot_dragon_egg: '+5 ⚔️ · Zaferde +100💰 +1🃏',
  sab_enrage: 'Canavara +5 Güç', sab_clone: 'Canavara +7 Güç', sab_wandering: 'Canavara +8 Güç', sab_armor: 'Canavara +4 Güç',
  sab_fog: 'Canavara +4 Güç', sab_curse_blade: 'Canavara +6 Güç', sab_thief_imp: 'Canavara +4 · Savaşçıdan 55💰 çal',
  sab_curse_dice: 'Savaşçının zarı 1 · Canavara +4', sab_loot_burn: 'Canavara +5 · Ganimet -85💰',
  sab_trap_net: 'Canavara +5 · Savaşçıya -18❤️', sab_double_trouble: 'Canavara +6 · Yenilgi cezası +70💰',
  sab_ancient_titan: 'Canavara +10 Güç', sab_banana: 'Savaşçının zarı 1 · Canavara +3',
  sab_mimic: 'Canavara +5 · 30💰 çal · Ganimet -50💰', sab_bees: 'Canavara +4 · Savaşçıya -12❤️',
  sab_dark_ritual: 'Canavara +8 · Yenilgi cezası +50💰',
  eq_boots: 'Kalıcı +2 ⚔️ · +1 Kaçış', eq_helm: 'Kalıcı +3 ⚔️', eq_gauntlet: 'Kalıcı +3 ⚔️', eq_amulet: 'Kalıcı +2 ⚔️ · +80💰',
  eq_vamp_cloak: 'Kalıcı +2 ⚔️ · +25 Maks❤️', eq_crown: 'Kalıcı +2 ⚔️ · +130💰', eq_excalibur: 'Kalıcı +4 ⚔️',
  eq_winged_ring: 'Kalıcı +1 ⚔️ · +2 Kaçış · +50💰', eq_dragon_shield: 'Kalıcı +2 ⚔️ · +20 Maks❤️',
  eq_rabbit_foot: 'Kalıcı +2 Kaçış · +40💰', eq_elf_bow: 'Kalıcı +3 ⚔️ · +1 Kaçış', eq_storm_hammer: 'Kalıcı +4 ⚔️ · +15 Maks❤️',
  util_heal: '+60❤️ · Laneti siler', util_escape: 'Hapisten çık (yoksa +40❤️ +80💰)', util_level: '+1 Seviye ⭐',
  util_steal: 'En zenginden 90💰 çal', util_free_upgrade: 'Bir mülkün bedava +1 Sv', util_tax_all: 'Herkesten 45💰 · +20❤️',
  util_jackpot_raid: 'Hazine havuzunun yarısı · +1🃏', util_curse_rival: 'Lidere -25❤️ -60💰 · -3 ⚔️ lanet',
  util_phoenix_feather: '+100❤️ · Laneti siler', util_gold_rain: 'Herkesten 30💰 · +20❤️', util_pickpocket: 'En zenginden 60💰 çal'
};
const SKILL_SHORT = {
  fireball: 'Tek hedef +8 hasar', thunder: 'Tüm düşmanlar +4 · %35 sersemlet', poison: 'Tek hedef +2 · 3 tur zehir',
  shield: 'Takıma 1 darbelik kalkan', heal: 'Takıma +22❤️', rage: '-12❤️ ile savaş boyu +5 Güç',
  meteor: 'Tüm düşmanlar +10 hasar', smite: 'Tek hedef +6 · sana +10❤️', ice_lance: 'Tek hedef +5 · %50 sersemlet',
  drain: 'Tek hedef +4 · sana +14❤️', regrowth: 'Takıma +12❤️'
};
for (const card of CARDS_POOL) {
  if (card.category === 'skill' && SKILL_SHORT[card.skillId]) card.short = SKILL_SHORT[card.skillId];
  else if (CARD_SHORT[card.id]) card.short = CARD_SHORT[card.id];
}

function findCombo(prevStepId, stepId, stepKind) {
  if (!prevStepId) return null;
  return COMBOS.find((c) => c.first === prevStepId && (c.second === stepId || (c.second === '*damage' && stepKind === 'damage' && stepId !== prevStepId))) || null;
}

const CLASS_START_SKILL = { warrior: 'rage', mage: 'fireball', rogue: 'poison', paladin: 'heal', necromancer: 'drain', ranger: 'ice_lance', druid: 'regrowth', bard: 'shield' };


const CURSES_POOL = [
  {
    id: 'curse_chicken',
    name: 'Başında Tavuk Laneti!',
    desc: 'Kafana büyülü bir tavuk tünedi! Bir sonraki savaşına kadar Savaş Gücün -3 düşer ve 30 Altın kaybedersin.',
    goldLoss: 30,
    hpLoss: 15,
    tempPowerDebuff: -3
  },
  {
    id: 'curse_tax',
    name: 'Zindan Vergi Müfettişi!',
    desc: 'Krallık müfettişleri baskın yaptı! Sahip olduğun her arazi için 35 Altın (en az 50G) vergi ödersin.',
    perPropertyTax: 35,
    minGoldLoss: 50
  },
  {
    id: 'curse_hole',
    name: 'Delik Altın Kesesi!',
    desc: 'Kesende büyüyle delik açıldı! Altınlarının %25\'i (en az 45G) yere döküldü ve 20 Can kaybettin.',
    percentGoldLoss: 0.25,
    minGoldLoss: 45,
    hpLoss: 20
  },
  {
    id: 'curse_weakness',
    name: 'Paslı Zırh & Yorgunluk Laneti!',
    desc: 'Zırhın paslandı! 30 Can kaybedersin ve bir sonraki savaşında -2 Güç cezası alırsın.',
    hpLoss: 30,
    goldLoss: 40,
    tempPowerDebuff: -2
  },
  {
    id: 'curse_shackle',
    name: 'Pranga Laneti!',
    desc: 'Ayağına büyülü bir pranga kenetlendi! 30 Altın kaybedersin ve bir sonraki zarını tek zarla atarsın.',
    goldLoss: 30,
    oneDie: true
  }
];

const EVENTS_POOL = [
  {
    id: 'ev_smith',
    name: 'Gezgin Cüce Usta!',
    desc: 'Usta demirci seninle karşılaştı! Sahip olduğun rastgele bir Zindan, Eşya veya Yoldaş karesini ÜCRETSİZ 1 seviye yükseltti (Arazin yoksa +120 Altın verdi)!',
    type: 'free_upgrade'
  },
  {
    id: 'ev_guild_dividend',
    name: 'Lonca Kahramanlık Aidatı!',
    desc: 'Ünün tüm diyara yayıldı! Diğer tüm oyuncular sana 45 Altın öder ve +25 Can yenilersin.',
    type: 'collect_from_all',
    amount: 45
  },
  {
    id: 'ev_jackpot',
    name: 'Ejderha Hazinesi Bulundu!',
    desc: 'Gizli bir geçit keşfettin! +130 Altın ve +1 Hazine Kartı kazandın!',
    type: 'jackpot',
    gold: 130,
    cards: 1
  },
  {
    id: 'ev_robinhood',
    name: 'Zindan Adaleti!',
    desc: 'Kaos tanrıları güldü! En yüksek altını olan oyuncudan 90 Altın alınıp sana devredildi (En zengin sensen +1 Hazine Kartı ve +60G aldın)!',
    type: 'robinhood',
    amount: 90
  },
  {
    id: 'ev_level_blessing',
    name: 'Kadim Bilgelik Parşömeni!',
    desc: 'Eski bir büyü kitabını çözdün! Seviye 9 altındaysan +1 Seviye atladın ve +60 Altın buldun!',
    type: 'level_blessing',
    gold: 60
  }
];

function drawRandomCard() {
  const template = CARDS_POOL[Math.floor(Math.random() * CARDS_POOL.length)];
  return {
    ...template,
    uid: 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)
  };
}

export {
  CARDS_POOL,
  SKILLS,
  BASIC_STEPS,
  COMBOS,
  findCombo,
  CLASS_START_SKILL,
  CURSES_POOL,
  EVENTS_POOL,
  drawRandomCard
};
