// World events. Every third round one of them changes the rules for that round only.
// Each has one effect that fits on a single line, so nobody has to stop and read.
const OMEN_EVERY = 3;

const OMENS = {
  blood: { id: 'blood', icon: '🌕', name: 'Kızıl Ay', desc: 'Canavarlar +3 güç, savaş altını 2 kat', color: '#ff5a4f' },
  market: { id: 'market', icon: '🐪', name: 'Kervan Günü', desc: 'Tapu ve geliştirme %30 ucuz', color: '#ffc46b' },
  fog: { id: 'fog', icon: '🌫️', name: 'Kaçak Sisi', desc: 'Bütün haraçlar yarı fiyat', color: '#b9cbe4' },
  gold: { id: 'gold', icon: '👑', name: 'Haraç Bayramı', desc: 'Bütün haraçlar 2 kat', color: '#ffd23d' },
  stars: { id: 'stars', icon: '☄️', name: 'Yıldız Yağmuru', desc: 'Herkes 1 kart çeker, çift zar 2 kat öder', color: '#8fb4ff' }
};

function pickOmen(round, previousId, random = Math.random) {
  if (round < OMEN_EVERY || round % OMEN_EVERY !== 0) return null;
  const pool = Object.values(OMENS).filter((o) => o.id !== previousId);
  return { ...pool[Math.floor(random() * pool.length)], round };
}

export { OMENS, OMEN_EVERY, pickOmen };
