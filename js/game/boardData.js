// 44-Tile Perimeter Board Data (12x12 Grid) for ZindanPoly

const HERO_CLASSES = {
  warrior: {
    id: 'warrior',
    name: 'Savaşçı',
    title: 'Kızıl Lejyon Şövalyesi',
    sprite: 'hero_warrior',
    color: '#e63741',
    basePower: 4,
    maxHp: 120,
    escapeBonus: 0,
    passiveName: 'Savaş Öfkesi',
    passiveDesc: 'Tüm zindan savaşlarında +4 taban Savaş Gücü ve +20 Maksimum Can.'
  },
  mage: {
    id: 'mage',
    name: 'Büyücü',
    title: 'Hiçlik Başbüyücüsü',
    sprite: 'hero_mage',
    color: '#419bff',
    basePower: 2,
    maxHp: 95,
    escapeBonus: 0,
    passiveName: 'Arkana Hakimiyeti',
    passiveDesc: 'Oyuna +2 fazladan Büyü/Köstek kartıyla başlar. Kullandığı iksir ve büyü kartları +2 ekstra etki verir.'
  },
  rogue: {
    id: 'rogue',
    name: 'Hırsız',
    title: 'Gölge Loncası Suikastçısı',
    sprite: 'hero_rogue',
    color: '#41d76e',
    basePower: 2,
    maxHp: 100,
    escapeBonus: 1,
    passiveName: 'Sinsi Kesiş & Çeviklik',
    passiveDesc: 'Kaçış zarlarına +1 bonus alır, tuzaklardan yarı hasar alır, rakiplere Köstek olduğunda altın çalar. Kara Para: kesesindeki her 300 altın savaşta +1 Güç verir (en fazla +3).'
  },
  paladin: {
    id: 'paladin',
    name: 'Paladin',
    title: 'Güneş Tapınağı Muhafızı',
    sprite: 'hero_paladin',
    color: '#ffd73c',
    basePower: 3,
    maxHp: 110,
    escapeBonus: 0,
    passiveName: 'Kutsal İttifak',
    passiveDesc: 'Bir savaşa Destek olduğunda veya destek aldığında takıma +3 Kutsal Güç ekler, lanetlerden korunur.'
  },
  necromancer: {
    id: 'necromancer',
    name: 'Nekromant',
    title: 'Kemik Fısıldayıcı',
    sprite: 'hero_necromancer',
    color: '#a855f7',
    basePower: 2,
    maxHp: 95,
    escapeBonus: 0,
    passiveName: 'Ruh Hasadı',
    passiveDesc: 'Zehir ve can emme becerileri +3 güçlüdür; kazandığı her savaştan sonra +15 Can emer. Yeteneğiyle savaşa iskelet asker çağırır.'
  },
  ranger: {
    id: 'ranger',
    name: 'Avcı',
    title: 'Kuzey Ormanı İzcisi',
    sprite: 'hero_ranger',
    color: '#84cc16',
    basePower: 2,
    maxHp: 100,
    escapeBonus: 1,
    passiveName: 'İlk Atış',
    passiveDesc: 'Her savaşın ilk turunda iki kat hasar verir ve kaçış zarına +1 alır. Yeteneğiyle canavara tuzak kurar.'
  },
  druid: {
    id: 'druid',
    name: 'Druid',
    title: 'Taş Çember Bilgesi',
    sprite: 'hero_druid',
    color: '#16a34a',
    basePower: 2,
    maxHp: 125,
    escapeBonus: 0,
    passiveName: 'Doğa Bağı',
    passiveDesc: 'Sahip olduğu her yoldaş +1 fazla Güç verir, savaşan yoldaşının canı %50 fazladır. Yeteneğiyle savaşa yaban kurdu çağırır.'
  },
  bard: {
    id: 'bard',
    name: 'Ozan',
    title: 'Gezgin Şan Ustası',
    sprite: 'hero_bard',
    color: '#f472b6',
    basePower: 4,
    maxHp: 105,
    escapeBonus: 0,
    passiveName: 'Şöhret',
    passiveDesc: 'Mülklerinden %25 fazla kira toplar, Başlangıçtan her geçişte +40 Altın kazanır ve yer aldığı her savaşta kahraman tarafına +2 Güç verir.'
  }
};

const BASE_TILES = [
  // ==================== CORNER 0: START ====================
  {
    index: 0,
    type: 'corner',
    subtype: 'start',
    name: 'Lonca Meydanı',
    shortName: 'BAŞLANGIÇ',
    sprite: 'tile_start',
    color: '#ffd73c',
    description: 'Buradan her geçtiğinde +1 Seviye atlarsın, 200 Altın maaş alır ve +30 Can yenilersin (tüm canavarlar da +1 güçlenir). Tam üstünde durursan ekstra +1 Hazine Kartı çekersin!'
  },
  // ==================== BOTTOM SIDE (1..8) ====================
  {
    index: 1,
    type: 'dungeon',
    group: 'brown',
    groupName: 'Lağım & Mahzen',
    color: '#8b5a2b',
    name: 'Küflü Mahzen',
    sprite: 'monster_rat',
    price: 90,
    upgradeCost: 60,
    baseToll: 35,
    monster: {
      name: 'Dev Sıçan Kralı',
      level: 4,
      treasureDraws: 1,
      goldReward: 65,
      badStuff: 'Kuduz ısırığı! 20 Can kaybedersin ve 35 Altın düşürürsün.',
      hpLoss: 20,
      goldLoss: 35
    },
    description: 'Zindan Arazisi: Sahipsizken canavarı yenip indirimli ele geçirebilir veya doğrudan tapusunu alabilirsin.'
  },
  {
    index: 2,
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#ff8c2d',
    name: 'Cüce Berserker',
    sprite: 'comp_dwarf',
    price: 140,
    upgradeCost: 90,
    baseToll: 40,
    combatBonus: 2,
    upgradeCombatBonus: 2,
    passiveDesc: 'Savaşlarda sana +2 Güç ve +1 Savaş Zarı bonusu verir. Rakipler bu kareye gelirse muhafız haracı öder.',
    description: 'Yoldaş Karesi: Satın aldığında Cüce Berserker orduna katılır ve tüm savaşlarda gücüne güç katar!'
  },
  {
    index: 3,
    type: 'dungeon',
    group: 'brown',
    groupName: 'Lağım & Mahzen',
    color: '#8b5a2b',
    name: 'Asitli Lağım',
    sprite: 'monster_slime',
    price: 105,
    upgradeCost: 65,
    baseToll: 42,
    monster: {
      name: 'Zümrüt Asit Balçığı',
      level: 5,
      treasureDraws: 1,
      goldReward: 75,
      badStuff: 'Zırhın eridi! 22 Can ve 40 Altın kaybedersin.',
      hpLoss: 22,
      goldLoss: 40
    },
    description: 'Zindan Arazisi: Her şeyi eriten dev jelatinimsi balçığın koruduğu dehliz.'
  },
  {
    index: 4,
    type: 'dungeon',
    group: 'brown',
    groupName: 'Lağım & Mahzen',
    color: '#8b5a2b',
    name: 'Mantar Mağarası',
    sprite: 'monster_mushroom',
    price: 120,
    upgradeCost: 70,
    baseToll: 48,
    monster: {
      name: 'Spor Lordu Myconid',
      level: 6,
      treasureDraws: 1,
      goldReward: 85,
      badStuff: 'Zehirli spor bulutu! 25 Can ve 45 Altın kaybedersin.',
      hpLoss: 25,
      goldLoss: 45
    },
    description: 'Zindan Arazisi: Parlayan dev mantarların ve zehirli spor yaratıklarının yeraltı koruluğu.'
  },
  {
    index: 5,
    type: 'item',
    group: 'item',
    groupName: 'Kadim Demirci',
    color: '#e63741',
    name: 'Ejderha Kılıcı Ocağı',
    sprite: 'item_sword',
    price: 150,
    upgradeCost: 100,
    baseToll: 45,
    combatBonus: 2,
    upgradeCombatBonus: 2,
    slot: 'Silah',
    passiveDesc: 'Kuşanıldığında +2 Savaş Gücü verir (Her upgrade ile +2 Güç artar). Rakipler ocağa kira öder.',
    description: 'Eşya Arazisi: Bu demirci ocağını satın alıp yükselterek efsanevi Ejderha Kılıcını kuşanırsın!'
  },
  {
    index: 6,
    type: 'dungeon',
    group: 'cyan',
    groupName: 'Goblin Vadisi',
    color: '#38bdf8',
    name: 'Goblin Kampı',
    sprite: 'monster_goblin',
    price: 135,
    upgradeCost: 80,
    baseToll: 55,
    monster: {
      name: 'Goblin Yağmacı Çetesi',
      level: 6,
      treasureDraws: 1,
      goldReward: 90,
      badStuff: 'Keseni çaldılar! 60 Altın ve 20 Can kaybedersin.',
      hpLoss: 20,
      goldLoss: 60
    },
    description: 'Zindan Arazisi: Sinsi goblinlerin kurduğu barikat. Ele geçirip kendi haracını kes!'
  },
  {
    index: 7,
    type: 'dungeon',
    group: 'cyan',
    groupName: 'Goblin Vadisi',
    color: '#38bdf8',
    name: 'Uluyan Kurt İni',
    sprite: 'monster_wolf',
    price: 150,
    upgradeCost: 85,
    baseToll: 62,
    monster: {
      name: 'Alfa Gölge Kurdu Fenrir',
      level: 7,
      treasureDraws: 1,
      goldReward: 100,
      badStuff: 'Keskin pençe darbesi! 26 Can ve 55 Altın kaybedersin.',
      hpLoss: 26,
      goldLoss: 55
    },
    description: 'Zindan Arazisi: Kızıl gözlü dev gölge kurtlarının avlandığı sarp vadi.'
  },
  {
    index: 8,
    type: 'dungeon',
    group: 'cyan',
    groupName: 'Goblin Vadisi',
    color: '#38bdf8',
    name: 'Ork Savaş Kalesi',
    sprite: 'monster_orc',
    price: 165,
    upgradeCost: 90,
    baseToll: 70,
    monster: {
      name: 'Demir Diş Ork Şefi',
      level: 8,
      treasureDraws: 1,
      goldReward: 110,
      badStuff: 'Savaş baltası darbesi! 28 Can kaybedersin ve elinden 1 kart düşer.',
      hpLoss: 28,
      goldLoss: 55,
      dropCard: true
    },
    description: 'Zindan Arazisi: Dev baltalı Ork Savaş Şefinin kemiklerle süslü kalesi.'
  },
  // ==================== CORNER 9: JAIL ====================
  {
    index: 9,
    type: 'corner',
    subtype: 'jail',
    name: 'Zindan Kafesi',
    shortName: 'HAPİSHANE',
    sprite: 'tile_jail',
    color: '#94a3b8',
    description: 'Normalde sadece ziyaretçisin. Ama buraya tutsak düştüysen çıkabilmek için Çift Zar atmalı veya 60 Altın kefalet ödemelisin!'
  },
  // ==================== LEFT SIDE (10..17) ====================
  {
    index: 10,
    type: 'dungeon',
    group: 'purple',
    groupName: 'Lanetli Mezarlık',
    color: '#a855f7',
    name: 'Kemiktarlası',
    sprite: 'monster_skeleton',
    price: 180,
    upgradeCost: 100,
    baseToll: 75,
    monster: {
      name: 'İskelet Lejyonerler',
      level: 8,
      treasureDraws: 1,
      goldReward: 115,
      badStuff: 'Kemik kırıcı darbe! 30 Can ve 65 Altın kaybedersin.',
      hpLoss: 30,
      goldLoss: 65
    },
    description: 'Zindan Arazisi: Ölümsüz savaşçıların kol gezdiği sisli mezarlık.'
  },
  {
    index: 11,
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#41d76e',
    name: 'Elf Nişancı Kampı',
    sprite: 'comp_elf',
    price: 155,
    upgradeCost: 95,
    baseToll: 45,
    combatBonus: 2,
    upgradeCombatBonus: 2,
    passiveDesc: 'Sana +2 Savaş Gücü ve +1 Kaçış Zarı bonusu sağlar. Upgrade edildikçe ok yağmuru güçlenir!',
    description: 'Yoldaş Karesi: Keskin gözlü Elf okçusunu takımına kat ve rakiplerden geçiş vergisi al.'
  },
  {
    index: 12,
    type: 'item',
    group: 'item',
    groupName: 'Kadim Demirci',
    color: '#60a5fa',
    name: 'Mithril Zırh Atölyesi',
    sprite: 'item_armor',
    price: 165,
    upgradeCost: 105,
    baseToll: 50,
    combatBonus: 2,
    upgradeCombatBonus: 2,
    slot: 'Zırh',
    passiveDesc: 'Kuşanıldığında +2 Savaş Gücü verir ve alınan Can hasarlarını %25 azaltır.',
    description: 'Eşya Arazisi: Parlak Mithril Zırhını kuşanarak hem savaşlarda güçlen hem de atölye kirası topla!'
  },
  {
    index: 13,
    type: 'dungeon',
    group: 'purple',
    groupName: 'Lanetli Mezarlık',
    color: '#a855f7',
    name: 'Karanlık Türbe',
    sprite: 'monster_wraith',
    price: 200,
    upgradeCost: 105,
    baseToll: 85,
    monster: {
      name: 'Lanetli Ölüm Şövalyesi',
      level: 10,
      treasureDraws: 2,
      goldReward: 130,
      badStuff: 'Ruh emici kılıç! 35 Can kaybedersin ve 80 Altın ödersin.',
      hpLoss: 35,
      goldLoss: 80
    },
    description: 'Zindan Arazisi: 2 Hazine kartı veren tehlikeli türbe. Sahiplenip kaleye dönüştür!'
  },
  {
    index: 14,
    type: 'chest',
    name: 'Kadim Ganimet Sandığı',
    sprite: 'tile_chest',
    color: '#fbbf24',
    description: 'Ganimet Karesi: Hazine destesini aç! 2 Hazine Kartı ve rastgele altın kesesi kazanırsın.'
  },
  {
    index: 15,
    type: 'dungeon',
    group: 'purple',
    groupName: 'Lanetli Mezarlık',
    color: '#a855f7',
    name: 'Firavun Piramidi',
    sprite: 'monster_mummy',
    price: 215,
    upgradeCost: 110,
    baseToll: 92,
    monster: {
      name: 'Lanetli Firavun Ramses',
      level: 11,
      treasureDraws: 2,
      goldReward: 145,
      badStuff: 'Çöl kumları laneti! 35 Can ve 85 Altın kaybedersin.',
      hpLoss: 35,
      goldLoss: 85
    },
    description: 'Zindan Arazisi: Altın lahitlerin arasında uyanan kadim Firavunun piramidi.'
  },
  {
    index: 16,
    type: 'dungeon',
    group: 'orange',
    groupName: 'Kadim Orman',
    color: '#f97316',
    name: 'Ağlı Koruluk',
    sprite: 'monster_spider',
    price: 230,
    upgradeCost: 120,
    baseToll: 100,
    monster: {
      name: 'Örümcek Kraliçesi Arachne',
      level: 12,
      treasureDraws: 2,
      goldReward: 155,
      badStuff: 'Zehirli ağlara dolandın! 38 Can ve 95 Altın kaybedersin.',
      hpLoss: 38,
      goldLoss: 95
    },
    description: 'Zindan Arazisi: Dev örümcek kraliçesinin pusuda beklediği karanlık orman.'
  },
  {
    index: 17,
    type: 'dungeon',
    group: 'orange',
    groupName: 'Kadim Orman',
    color: '#f97316',
    name: 'Lanetli Ağaçkökü',
    sprite: 'monster_treant',
    price: 250,
    upgradeCost: 125,
    baseToll: 110,
    monster: {
      name: 'Kadim Kök Muhafızı Ent',
      level: 13,
      treasureDraws: 2,
      goldReward: 165,
      badStuff: 'Dikenli kökler seni sardı! 40 Can kaybedersin ve 100 Altın düşürürsün.',
      hpLoss: 40,
      goldLoss: 100
    },
    description: 'Zindan Arazisi: Canlı dev ağaç muhafızının koruduğu büyülü koruluk!'
  },
  // ==================== CORNER 18: TAVERN ====================
  {
    index: 18,
    type: 'corner',
    subtype: 'tavern',
    name: 'Sarhoş Ejderha Hanı',
    shortName: 'HAN & KAMP',
    sprite: 'tile_tavern',
    color: '#f59e0b',
    description: 'Dinlenme Noktası: +35 Can yenilersin ve Han Kumarı oynayarak altın kazanma şansı yakalarsın!'
  },
  // ==================== TOP SIDE (19..26) ====================
  {
    index: 19,
    type: 'dungeon',
    group: 'ice',
    groupName: 'Buzul Zirvesi',
    color: '#38bdf8',
    name: 'Donmuş Mağara',
    sprite: 'monster_troll',
    price: 265,
    upgradeCost: 130,
    baseToll: 118,
    monster: {
      name: 'Buzul Dağ Trolü Ymir',
      level: 14,
      treasureDraws: 2,
      goldReward: 175,
      badStuff: 'Buz گرز darbesi! 42 Can ve 110 Altın kaybedersin.',
      hpLoss: 42,
      goldLoss: 110
    },
    description: 'Zindan Arazisi: Dondurucu fırtınaların içindeki devasa Buz Trolünün ini.'
  },
  {
    index: 20,
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#fb923c',
    name: 'Ateş Tilkisi Yuvası',
    sprite: 'comp_fox',
    price: 170,
    upgradeCost: 110,
    baseToll: 55,
    combatBonus: 3,
    upgradeCombatBonus: 2,
    passiveDesc: 'Sana +3 Savaş Gücü verir ve Başlangıç karesinden her geçişte +50 ekstra Altın kazandırır.',
    description: 'Yoldaş Karesi: Dokuz kuyruklu mistik Ateş Tilkisini yoldaş edin!'
  },
  {
    index: 21,
    type: 'item',
    group: 'item',
    groupName: 'Kadim Demirci',
    color: '#38bdf8',
    name: 'Kahin Asası Kulesi',
    sprite: 'item_staff',
    price: 180,
    upgradeCost: 115,
    baseToll: 55,
    combatBonus: 3,
    upgradeCombatBonus: 2,
    slot: 'Asa',
    passiveDesc: 'Kuşanıldığında +3 Savaş Gücü sağlar ve rakiplerin sana oynadığı Köstek etkilerini azaltır.',
    description: 'Eşya Arazisi: Kadim büyü asasının kulesini satın al ve yükselt!'
  },
  {
    index: 22,
    type: 'dungeon',
    group: 'ice',
    groupName: 'Buzul Zirvesi',
    color: '#38bdf8',
    name: 'Fırtına Girdabı',
    sprite: 'monster_hydra',
    price: 280,
    upgradeCost: 135,
    baseToll: 125,
    monster: {
      name: 'Üç Başlı Fırtına Hidrası',
      level: 15,
      treasureDraws: 2,
      goldReward: 185,
      badStuff: 'Üç başlı yıldırım nefesi! 44 Can ve 115 Altın kaybedersin.',
      hpLoss: 44,
      goldLoss: 115
    },
    description: 'Zindan Arazisi: Bir başı kesildiğinde iki başı çıkan efsanevi Fırtına Hidrası!'
  },
  {
    index: 23,
    type: 'curse',
    name: 'Karanlık Lanet Sunağı',
    sprite: 'tile_curse',
    color: '#c084fc',
    description: 'Lanet Karesi: Tuhaf bir lanete uğrarsın ya da 75 Altın ödeyip laneti istediğin bir rakibe musallat edersin!'
  },
  {
    index: 24,
    type: 'dungeon',
    group: 'red',
    groupName: 'Kanlı Kule',
    color: '#ef4444',
    name: 'Kızıl Şato',
    sprite: 'monster_vampire',
    price: 295,
    upgradeCost: 140,
    baseToll: 135,
    monster: {
      name: 'Kanlı Kont Drakul',
      level: 16,
      treasureDraws: 2,
      goldReward: 195,
      badStuff: 'Kanını emdi! 45 Can ve 1 Seviye (veya 120 Altın) kaybedersin!',
      hpLoss: 45,
      goldLoss: 120,
      levelLoss: 1
    },
    description: 'Zindan Arazisi: Vampir Lordunun şatosu. Yenmesi zor ama ganimeti ve haracı muazzamdır!'
  },
  {
    index: 25,
    type: 'item',
    group: 'item',
    groupName: 'Kadim Demirci',
    color: '#a855f7',
    name: 'Gölge Hançeri Mahzeni',
    sprite: 'item_dagger',
    price: 190,
    upgradeCost: 120,
    baseToll: 60,
    combatBonus: 3,
    upgradeCombatBonus: 2,
    slot: 'Hançer',
    passiveDesc: 'Kuşanıldığında +3 Savaş Gücü verir ve savaş başında attığın Savaş Zarına +1 ekler.',
    description: 'Eşya Arazisi: Suikastçıların efsanevi Gölge Hançerini döven gizli mahzen!'
  },
  {
    index: 26,
    type: 'dungeon',
    group: 'red',
    groupName: 'Kanlı Kule',
    color: '#ef4444',
    name: 'Magma Ocağı',
    sprite: 'monster_golem',
    price: 320,
    upgradeCost: 145,
    baseToll: 145,
    monster: {
      name: 'Magma Taş Golemi',
      level: 17,
      treasureDraws: 2,
      goldReward: 210,
      badStuff: 'Lav altında ezildin! 50 Can ve 135 Altın kaybedersin.',
      hpLoss: 50,
      goldLoss: 135
    },
    description: 'Zindan Arazisi: Erimiş kayalardan doğan devasa Magma Goleminin bölgesi.'
  },
  // ==================== CORNER 27: GO TO JAIL ====================
  {
    index: 27,
    type: 'corner',
    subtype: 'gotojail',
    name: 'Gardiyan Pususu',
    shortName: 'ZİNDANA GİT!',
    sprite: 'tile_gotojail',
    color: '#dc2626',
    description: 'Yakaladılar! Başlangıç maaşı alamadan doğrudan Zindan Kafesine (Hapishaneye) gönderilirsin!'
  },
  // ==================== RIGHT SIDE (28..35) ====================
  {
    index: 28,
    type: 'trap',
    name: 'Bıçaklı Tuzak Koridoru',
    sprite: 'tile_trap',
    color: '#94a3b8',
    description: 'Tuzak Karesi: Refleks Zarı (1d6) atılır! 4 ve üzeri atarsan sıyrılıp yerde 60G bulursun, düşük atarsan dikenlere saplanırsın!'
  },
  {
    index: 29,
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#c084fc',
    name: 'Gölge İblisi Çukuru',
    sprite: 'comp_imp',
    price: 190,
    upgradeCost: 120,
    baseToll: 65,
    combatBonus: 3,
    upgradeCombatBonus: 2,
    passiveDesc: 'Sana +3 Savaş Gücü verir ve rakiplere oynadığın Köstek aksiyonlarını +2 daha ölümcül yapar!',
    description: 'Yoldaş Karesi: Sinsi Gölge İblisini orduna bağla ve rakiplerin korkulu rüyası ol!'
  },
  {
    index: 30,
    type: 'dungeon',
    group: 'red',
    groupName: 'Kanlı Kule',
    color: '#ef4444',
    name: 'Cehennem Yarığı',
    sprite: 'monster_demon',
    price: 345,
    upgradeCost: 155,
    baseToll: 158,
    monster: {
      name: 'Cehennem İblis Lordu Varkaz',
      level: 18,
      treasureDraws: 3,
      goldReward: 230,
      badStuff: 'Ateş kırbacı! 50 Can, 140 Altın ve 1 Seviye kaybedersin!',
      hpLoss: 50,
      goldLoss: 140,
      levelLoss: 1
    },
    description: 'Zindan Arazisi: Kanatlı ateş iblisi Varkazun hüküm sürdüğü cehennem geçidi!'
  },
  {
    index: 31,
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#38bdf8',
    name: 'Buz Anka Yuvası',
    sprite: 'comp_phoenix',
    price: 205,
    upgradeCost: 125,
    baseToll: 70,
    combatBonus: 3,
    upgradeCombatBonus: 3,
    passiveDesc: 'Sana +3 Savaş Gücü verir ve her tur sonunda küllerinden doğan ışıkla +15 Can yeniler.',
    description: 'Yoldaş Karesi: Ölümsüz Buz Anka Kuşunu yoldaş olarak yanına al!'
  },
  {
    index: 32,
    type: 'dungeon',
    group: 'gold',
    groupName: 'Efsanevi Zirve',
    color: '#eab308',
    name: 'Hiçlik Tapınağı',
    sprite: 'monster_lich',
    price: 380,
    upgradeCost: 175,
    baseToll: 175,
    monster: {
      name: 'Hiçlik Nekromansırı Lich',
      level: 20,
      treasureDraws: 3,
      goldReward: 260,
      badStuff: 'Ruhun parçalandı! 1 Seviye, 52 Can ve 155 Altın kaybedersin!',
      hpLoss: 52,
      goldLoss: 155,
      levelLoss: 1
    },
    description: 'Zindan Arazisi: Ölüm büyücüsünün tapınağı. Kazanana 3 Hazine kartı birden verir!'
  },
  {
    index: 33,
    type: 'item',
    group: 'item',
    groupName: 'Kadim Demirci',
    color: '#facc15',
    name: 'Hüküm Yüzüğü Mahzeni',
    sprite: 'item_ring',
    price: 210,
    upgradeCost: 135,
    baseToll: 70,
    combatBonus: 3,
    upgradeCombatBonus: 3,
    slot: 'Tılsım',
    passiveDesc: 'Kuşanıldığında +3 Savaş Gücü verir (Her upgrade +3 Güç!) ve tüm savaş ganimeti altınlarını %25 artırır.',
    description: 'Eşya Arazisi: Tek Hüküm Yüzüğünü ele geçir, yükselt ve mutlak güce ulaş!'
  },
  {
    index: 34,
    type: 'event',
    subtype: 'mystery',
    name: '❓ Bilinmeyen Gizem Alanı',
    sprite: 'tile_event',
    color: '#ec4899',
    description: 'Bilinmeyen Olay Karesi: Buraya adım attığında sislerin arasından rastgele gizemli bir olay (Cin Lambası, Boyut Portalı, Taklitçi Sandık, Kadim Sınav veya Kaos Pazarı) belirir!'
  },
  {
    index: 35,
    type: 'dungeon',
    group: 'gold',
    groupName: 'Efsanevi Zirve',
    color: '#eab308',
    name: 'Ejderha Yuvası',
    sprite: 'monster_dragon',
    price: 450,
    upgradeCost: 200,
    baseToll: 215,
    monster: {
      name: 'Kadim Kızıl Ejderha Ignis',
      level: 22,
      treasureDraws: 3,
      goldReward: 330,
      badStuff: 'Ejderha nefesiyle kül oldun! 1 Seviye, 60 Can ve 180 Altın kaybedersin!',
      hpLoss: 60,
      goldLoss: 180,
      levelLoss: 1
    },
    description: 'Zindan Arazisi: Tahtadaki en güçlü Boss zindanı! Onu dize getiren veya satın alan zindanların kralı olur.'
  }
];

// ==================== EXPANSION TILES (44-tile board, 11 per side) ====================
const EXPANSION_TILES = [
  {
    type: 'dungeon',
    group: 'green',
    groupName: 'Zehirli Bataklık',
    color: '#4d7c0f',
    name: 'Kobold Tuzak İni',
    sprite: 'monster_kobold',
    price: 130,
    upgradeCost: 80,
    baseToll: 45,
    monster: {
      name: 'Kobold Tuzakçı Çetesi',
      level: 6,
      treasureDraws: 1,
      goldReward: 88,
      badStuff: 'Tuzağa bastın! -22 Can ve 45 Altın kaybedersin.',
      hpLoss: 22,
      goldLoss: 45
    },
    description: 'Zindan Arazisi: Kurnaz kobold tuzakçılarının dar tünelleri.'
  },
  {
    type: 'dungeon',
    group: 'green',
    groupName: 'Zehirli Bataklık',
    color: '#4d7c0f',
    name: 'Bataklık Cadısının Kulübesi',
    sprite: 'monster_witch',
    price: 190,
    upgradeCost: 120,
    baseToll: 60,
    monster: {
      name: 'Bataklık Cadısı Morgana',
      level: 9,
      treasureDraws: 1,
      goldReward: 125,
      badStuff: 'Kurbağaya döndün! -30 Can, sonraki savaşında -3 Güç.',
      hpLoss: 30,
      goldLoss: 50
    },
    description: 'Zindan Arazisi: Kazanında lanet kaynatan cadının sisli kulübesi.'
  },
  {
    type: 'dungeon',
    group: 'black',
    groupName: 'Kara Kale',
    color: '#334155',
    name: 'Taş Labirent',
    sprite: 'monster_minotaur',
    price: 300,
    upgradeCost: 190,
    baseToll: 100,
    monster: {
      name: 'Labirent Minotoru Asterion',
      level: 16,
      treasureDraws: 2,
      goldReward: 200,
      badStuff: 'Boynuzlara takıldın! -48 Can ve 120 Altın kaybedersin.',
      hpLoss: 48,
      goldLoss: 120
    },
    description: 'Zindan Arazisi: Çıkışı olmayan labirentin öfkeli bekçisi.'
  },
  {
    type: 'dungeon',
    group: 'black',
    groupName: 'Kara Kale',
    color: '#334155',
    name: 'Kara Kale Burcu',
    sprite: 'monster_dark_knight',
    price: 360,
    upgradeCost: 230,
    baseToll: 120,
    monster: {
      name: 'Kara Şövalye Mordred',
      level: 19,
      treasureDraws: 2,
      goldReward: 245,
      badStuff: 'Kara kılıç! -1 Seviye, -55 Can ve 150 Altın kaybedersin.',
      hpLoss: 55,
      goldLoss: 150,
      levelLoss: 1
    },
    description: 'Zindan Arazisi: Lanetli zırhıyla hiç yenilmemiş kara şövalyenin kalesi.'
  },
  {
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#94a3b8',
    name: 'Kurt Yavrusu Barınağı',
    sprite: 'comp_wolfpup',
    price: 125,
    upgradeCost: 80,
    baseToll: 35,
    combatBonus: 1,
    upgradeCombatBonus: 2,
    passiveDesc: 'Sana +1 Savaş Gücü verir ve kazandığın her savaştan seviyesi başına +20 Altın getirir.',
    description: 'Yoldaş Karesi: Sadık kurt yavrusu her zaferden sonra ganimet koklar.'
  },
  {
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#a5b4fc',
    name: 'Ruh Rehberi Mabedi',
    sprite: 'comp_spirit',
    price: 185,
    upgradeCost: 115,
    baseToll: 55,
    combatBonus: 2,
    upgradeCombatBonus: 2,
    passiveDesc: 'Sana +2 Savaş Gücü ve +1 Kaçış Zarı bonusu verir; kaçarken yolu gösterir.',
    description: 'Yoldaş Karesi: Kayıp ruhları yönlendiren rehber artık senin yanında.'
  },
  {
    type: 'companion',
    group: 'companion',
    groupName: 'Yoldaş Loncası',
    color: '#f59e0b',
    name: 'Paralı Asker Karargâhı',
    sprite: 'comp_merc',
    price: 230,
    upgradeCost: 140,
    baseToll: 75,
    combatBonus: 4,
    upgradeCombatBonus: 3,
    passiveDesc: 'Sana +4 Savaş Gücü verir; altın için savaşır, en güçlü yoldaştır ama pahalıdır.',
    description: 'Yoldaş Karesi: Kılıcını altına satan deneyimli paralı asker.'
  }
];

// Board order by sprite (corners at 0, 11, 22, 33). 'tile_event' appears twice: two mystery spots.
const BOARD_LAYOUT = [
  'tile_start',
  'monster_rat', 'comp_dwarf', 'monster_slime', 'monster_mushroom', 'item_sword', 'monster_kobold', 'monster_goblin', 'comp_wolfpup', 'monster_wolf', 'monster_orc',
  'tile_jail',
  'monster_skeleton', 'comp_elf', 'item_armor', 'monster_witch', 'monster_wraith', 'tile_chest', 'monster_mummy', 'monster_spider', 'tile_event', 'monster_treant',
  'tile_tavern',
  'monster_troll', 'comp_fox', 'item_staff', 'monster_hydra', 'monster_minotaur', 'tile_curse', 'monster_vampire', 'item_dagger', 'monster_golem', 'comp_spirit',
  'tile_gotojail',
  'tile_trap', 'comp_imp', 'monster_demon', 'monster_dark_knight', 'comp_phoenix', 'monster_lich', 'comp_merc', 'item_ring', 'tile_event', 'monster_dragon'
];
const TILE_BY_SPRITE = {};
for (const t of [...BASE_TILES, ...EXPANSION_TILES]) TILE_BY_SPRITE[t.sprite] = t;
const BOARD_TILES = BOARD_LAYOUT.map((sprite, index) => {
  const tpl = TILE_BY_SPRITE[sprite];
  if (!tpl) throw new Error('Unknown board tile ' + sprite);
  return { ...tpl, monster: tpl.monster ? { ...tpl.monster } : undefined, index };
});
if (BOARD_TILES.length % 4 !== 0) throw new Error('Board must have 4 equal sides');

const MYSTERY_ENCOUNTERS = [
  {
    id: 'genie_lamp',
    title: '🧞‍♂️ Gizemli Cin Lambası',
    icon: '🧞‍♂️',
    color: '#a855f7',
    desc: 'Yerdeki tozlu lambadan mor dumanlar yükseldi! Kadim Zindan Cini sana 3 dilek hakkından birini sunuyor:',
    options: [
      { id: 'wish_power', label: 'Güç dile', effect: '+2 kalıcı güç, +1 kart, −15 can', style: 'danger' },
      { id: 'wish_wealth', label: 'Servet dile', effect: '+150G, +25 can', style: 'success' },
      { id: 'wish_chaos', label: 'Kaos dile', effect: 'En zenginden en fazla 75G al, havuza 50G ekle', style: 'gold' }
    ]
  },
  {
    id: 'dimensional_portal',
    title: '🌀 Boyutlararası Gizemli Portal',
    icon: '🌀',
    color: '#38bdf8',
    desc: 'Önünde uzay-zamanı büken mavi bir geçit açıldı! İçinden altın parıltıları ve bilinmeyen diyarların rüzgarı geliyor.',
    options: [
      { id: 'jump_portal', label: 'Portala atla', effect: 'Rastgele boş kareye git, +120G', style: 'gold' },
      { id: 'absorb_portal', label: 'Enerjiyi em', effect: '+1 kart, +35 can, +65G', style: 'success' }
    ]
  },
  {
    id: 'mimic_ambush',
    title: '📦 Canlı Taklitçi Sandık (Mimic)',
    icon: '📦',
    color: '#f59e0b',
    desc: 'Köşede altın işlemeli dev bir sandık duruyor... Ama kapağının altından sivri dişler ve hırıltılar geliyor!',
    options: [
      { id: 'force_open', label: 'Zorla aç', effect: '%65 → 210G ve 2 kart · %35 → 70G ve −25 can', style: 'danger' },
      { id: 'feed_mimic', label: 'Yem ver', effect: '+85G, +1 kart', style: 'success' }
    ]
  },
  {
    id: 'shadow_tarot',
    title: '🃏 Karanlık Falcının Tarot Masası',
    icon: '🃏',
    color: '#ec4899',
    desc: 'Kukuletalı gizemli bir falcı önüne 3 parlak kader kartı serdi. Hangisini çevireceksin?',
    options: [
      { id: 'card_sun', label: 'Güneş', effect: '+160G, +20 can, güç cezasını kaldır', style: 'gold' },
      { id: 'card_star', label: 'Yıldız', effect: '+2 kart, +30 can', style: 'success' },
      { id: 'card_devil', label: 'Şeytan', effect: '%60 → +1 seviye veya 220G · %40 → 60G ve −20 can', style: 'danger' }
    ]
  },
  {
    id: 'ancient_trial',
    title: '⚡ Kadim Ruhların Sınavı',
    icon: '⚡',
    color: '#eab308',
    desc: 'Antik bir dikilitaş aniden parladı! Kadim savaşçıların ruhları cesaretini sınamak istiyor.',
    options: [
      { id: 'take_trial', label: 'Zar at', effect: '4–6 → +2 güç ve 130G · 1–3 → 60G ve −20 can', style: 'gold' },
      { id: 'pray_shrine', label: 'Dua et', effect: '+40 can, +75G', style: 'success' }
    ]
  },
  {
    id: 'chaos_peddler',
    title: '🎭 Gezgin Kaos Tüccarı',
    icon: '🎭',
    color: '#41d76e',
    desc: 'Sırtında devasa çantasıyla gizemli bir tüccar sislerin içinden çıktı: "Sana özel yasaklı mallarım var maceracı!"',
    options: [
      { id: 'buy_relic', label: 'Tılsım al · 60G', effect: '+2 kalıcı güç, +1 kart', style: 'gold' },
      { id: 'mystery_elixir', label: 'İksiri iç', effect: '+110G, +35 can', style: 'success' }
    ]
  }
];

export {
  HERO_CLASSES,
  BOARD_TILES,
  MYSTERY_ENCOUNTERS
};
