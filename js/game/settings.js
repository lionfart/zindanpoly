// Table rules the host can switch on or off before the match. Everything is on unless the host says otherwise.
// Only on/off switches live here, so the waiting room can draw them without knowing what they do.
const ROOM_SETTINGS = {
  timedStrike: { icon: '🎯', name: 'Zamanlamalı vuruş', desc: 'İbre altın bölgedeyken seçilen hamle %25 daha güçlü olur.' },
  counter: { icon: '🛡️', name: 'Karşı hamle', desc: 'Canavarlar ağır darbeye hazırlanır. Hedef doğru anda savunursa canavar sersemler.' },
  dragonPhases: { icon: '🐉', name: 'Evreli ejderha', desc: 'Final üç evrede oynanır ve 10 tur sürer.' },
  eliteFights: { icon: '💀', name: 'Zorlu savaş', desc: 'Zindanda isteyen güçlenmiş altın canavarla savaşır, kazanırsa fazladan seviye ve iki kat altın alır.' },
  dragonFeast: { icon: '🍖', name: 'Ejderhayı besle', desc: 'Finalde rakipler altınla ejderhayı güçlendirir, savaşçı altınla hazırlanır.' },
  auctions: { icon: '🔨', name: 'Açık artırma', desc: 'İki turda bir sahipsiz bir tapu için herkes gizli teklif verir.' },
  botTrades: { icon: '🤝', name: 'Bot takası', desc: 'Botlar setlerini tamamlamak için tapu alır ve takas önerir.' },
  castles: { icon: '🏰', name: 'Kaleler', desc: 'Zindanın 3. seviyede kaleye, 5. seviyede büyük kaleye dönüşür. Haraç 2 ve 2,5 katına çıkar.' },
  omens: { icon: '🌕', name: 'Dünya olayları', desc: 'Üç turda bir, bir tur süren özel bir olay başlar.' }
};

function cleanSettings(raw, base = {}) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const id of Object.keys(ROOM_SETTINGS)) {
    out[id] = typeof v[id] === 'boolean' ? v[id] : typeof base[id] === 'boolean' ? base[id] : true;
  }
  return out;
}

export { ROOM_SETTINGS, cleanSettings };
