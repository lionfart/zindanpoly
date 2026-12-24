// Cosmetic choices. They change colours only, never a rule, so the server just checks that the id exists.
const HERO_LOOKS = ['classic', 'night', 'frost', 'ember', 'emerald', 'shadow', 'gold'];
const DICE_LOOKS = ['ivory', 'ember', 'frost', 'jade', 'bone', 'void', 'royal'];

function cleanLook(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  return {
    hero: HERO_LOOKS.includes(v.hero) ? v.hero : 'classic',
    dice: DICE_LOOKS.includes(v.dice) ? v.dice : 'ivory'
  };
}
const pick = (list, random) => list[Math.floor(random() * list.length)];
// bots dress up now and then, so a table looks different every match
function botLook(random = Math.random) {
  return { hero: random() < 0.55 ? 'classic' : pick(HERO_LOOKS, random), dice: random() < 0.5 ? 'ivory' : pick(DICE_LOOKS, random) };
}
export { HERO_LOOKS, DICE_LOOKS, cleanLook, botLook };
