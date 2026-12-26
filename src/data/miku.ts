import type { Ability, CardFilter, Color, Cost, Effect, Keyword, TargetSpec } from '../engine';
import type { LineOut } from './strixhaven';

const cost = (generic: number, colors: Partial<Record<Color, number>> = {}, hybrid?: Color[][]): Cost => ({ generic, ...colors, ...(hybrid ? { hybrid: hybrid as Cost['hybrid'] } : {}) });
const GW: Color[] = ['G', 'W'];
const CREATURE: CardFilter = { type: 'creature' };
const POPULATE: Effect = { k: 'populate' };
const token = (n: number, power: number, toughness: number, name: string, colors: Color[], more: Partial<Extract<Effect, { k: 'token' }>> = {}): Effect => ({ k: 'token', n, power, toughness, name, colors, ...more });
/** Voice of Resurgence's token: as big as the number of creatures its controller has. */
const RESURGENCE: Effect = token(1, 0, 0, 'Elemental', GW, { dynamicPT: { of: 'permanents', filter: CREATURE } });

/** Effect texts of Hatsune Miku that are used inside spells and triggers. */
export function mikuEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; extraTargets?: Ability['extraTargets']; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (/^populate$/i.test(t)) return { effects: [POPULATE] };
  if (/^Populate\. Creatures you control gain indestructible until end of turn$/i.test(t)) return { effects: [POPULATE, { k: 'pumpAll', power: 0, toughness: 0, keywords: ['indestructible'] }] };
  if (/^Destroy target artifact or enchantment, then populate$/i.test(t)) return { target: 'artifactOrEnchantment', effects: [{ k: 'destroy' }, POPULATE] };
  if (/^Destroy target artifact or enchantment\. Create a Junk token$/i.test(t)) return { target: 'artifactOrEnchantment', effects: [{ k: 'destroy' }, { k: 'junk' }] };
  if (/^You gain X life and draw X cards, where X is the number of creatures you control\. Creatures you control get \+1\/\+1 until end of turn$/i.test(t)) {
    const x = { of: 'permanents' as const, filter: CREATURE };
    return { effects: [{ k: 'gain', n: 0, xFrom: x }, { k: 'draw', n: 0, xFrom: x }, { k: 'pumpAll', power: 1, toughness: 1 }] };
  }
  if (/^Target player gains 2 life for each creature on the battlefield$/i.test(t)) return { target: 'player', effects: [{ k: 'gain', n: 0, byX: 2, xFrom: { of: 'permanents', filter: CREATURE, scope: 'all' }, who: 'target' }] };
  if (/^Count the number of cards in your library\. Your life total becomes that number$/i.test(t)) return { effects: [{ k: 'lifeFromLibrary' }] };
  if (/^Create X 1\/1 white Pegasus creature tokens with flying, where X is your life total$/i.test(t)) return { effects: [token(0, 1, 1, 'Pegasus', ['W'], { keywords: ['flying'], xFrom: { of: 'life' } })] };
  if (/^Search your library and\/or graveyard for a creature card with mana value X or less and put it onto the battlefield\. If you search your library this way, shuffle\. If X is 10 or more, creatures you control get \+X\/\+X and gain haste until end of turn$/i.test(t)) return { effects: [{ k: 'finale' }, { k: 'finalePump', min: 10 }] };
  return null;
}

/** Lines printed on Hatsune Miku (Secret Lair, 2026). True when the line is understood. */
export function mikuLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated } = out;
  const isLand = def.type === 'land';
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  const self = (min: number, keywords: Keyword[]) => (def.anthems ??= []).push({ power: 0, toughness: 0, self: true, cond: { plusCounters: min }, keywords });

  // Spells
  if (isSpell && mikuEffect(l)) def.spell = { ...def.spell, ...mikuEffect(l) } as Ability;
  else if (isSpell && /^Return target card from your graveyard to your hand\. You gain life equal to that card's mana value\. Exile ~$/.test(l)) {
    def.spell = { target: 'ownGraveyardCard', effects: [{ k: 'regrow' }, { k: 'gainStat', of: 'mv' }] };
    def.resolveTo = 'exile';
  } else if (isSpell && /^Destroy up to X target artifacts and\/or enchantments\. Create twice X 1\/1 black and green Pest creature tokens with "When this token dies, you gain 1 life\."$/.test(l)) {
    def.spell = { effects: [token(0, 1, 1, 'Pest', ['B', 'G'], { byX: 2, triggers: [{ on: 'dies', effects: [{ k: 'gain', n: 1 }] }] })] };
    def.xTargets = { target: 'artifactOrEnchantment', kind: 'target artifact or enchantment', effect: { k: 'destroy' } };
  }

  // Life
  else if (/^Whenever you cast a spell, you gain 1 life for each spell you've cast this turn$/.test(l)) triggers.push({ on: 'cast', effects: [{ k: 'gain', n: 0, xFrom: { of: 'spellsCast' } }] });
  else if (/^Pay 50 life: ~ deals 50 damage to any target$/.test(l)) activated.push({ tap: false, life: 50, target: 'any', effects: [{ k: 'damage', n: 50 }] });
  else if (/^Whenever you cast a spell that's one or more colors, you may gain 1 life for each of that spell's colors\. Do this only once each turn$/.test(l)) triggers.push({ on: 'cast', filter: { colored: true }, effects: [{ k: 'gainColors', may: true, once: true }] });
  else if (/^Whenever a creature you control enters, you gain life equal to its toughness$/.test(l)) triggers.push({ on: 'creatureEtb', includeSelf: true, effects: [{ k: 'gainToughness' }] });
  else if (/^Whenever another creature enters, you gain 1 life$/.test(l)) triggers.push({ on: 'anyEtb', effects: [{ k: 'gain', n: 1 }] });
  else if (/^Whenever another creature you control enters, you may gain 1 life$/.test(l)) triggers.push({ on: 'creatureEtb', effects: [{ k: 'gain', n: 1, may: true }] });
  else if (/^Whenever a creature an opponent controls enters, you may have that player lose 1 life$/.test(l)) triggers.push({ on: 'anyEtb', filter: { notYours: true }, subjectPlayer: true, effects: [{ k: 'lose', n: 1, who: 'target', may: true }] });
  else if (/^Whenever ~ attacks, you gain 2 life\. Then creatures you control gain trample and get \+X\/\+X until end of turn, where X is the amount of life you gained this turn$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'gain', n: 2 }, { k: 'pumpAll', power: 0, toughness: 0, keywords: ['trample'], xFrom: { of: 'lifeGained' } }] });
  else if (def.name === 'Cleric Class' && /^Whenever you gain life, put a \+1\/\+1 counter on target creature you control$/.test(l)) triggers.push({ on: 'youGainLife', cond: { level: 2 }, target: 'ownCreature', effects: [{ k: 'counters', n: 1 }] });
  else if (/^\{3\}\{W\}: Level 2$/.test(l)) activated.push({ tap: false, sorcery: true, mana: cost(3, { W: 1 }), levelTo: 2, effects: [{ k: 'level', n: 2 }] });
  else if (/^\{4\}\{W\}: Level 3$/.test(l)) activated.push({ tap: false, sorcery: true, mana: cost(4, { W: 1 }), levelTo: 3, effects: [{ k: 'level', n: 3 }] });
  else if (/^When this Class becomes level 3, return target creature card from your graveyard to the battlefield\. You gain life equal to that creature's toughness$/.test(l)) triggers.push({ on: 'levelUp', cond: { level: 3 }, target: 'graveyardCreature', effects: [{ k: 'reanimate' }, { k: 'gainStat', of: 'toughness' }] });
  else if (/^Whenever you gain life, you may put that many \+1\/\+1 counters on each creature you control\. Do this only once each turn$/.test(l)) triggers.push({ on: 'youGainLife', xGained: true, effects: [{ k: 'countersAllX', may: true, once: true }] });
  else if (/^At the beginning of each end step, if you gained life this turn, create a 5\/5 white Horse creature token$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gainedLife: true }, effects: [token(1, 5, 5, 'Horse', ['W'])] });
  else if (/^At the beginning of each end step, if you gained 5 or more life this turn, create a 4\/4 white Angel creature token with flying and vigilance$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gainedAtLeast: 5 }, effects: [token(1, 4, 4, 'Angel', ['W'], { keywords: ['flying', 'vigilance'] })] });
  else if (/^At the beginning of each end step, if you gained life this turn, distribute up to that many \+1\/\+1 counters among any number of other target creatures$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gainedLife: true }, xLifeGained: true, effects: [{ k: 'distribute' }] });
  else if (/^\{3\}\{W\}\{W\}\{W\}: Until end of turn, ~ gets \+2\/\+2 and gains lifelink$/.test(l)) activated.push({ tap: false, mana: cost(3, { W: 3 }), effects: [{ k: 'pump', power: 2, toughness: 2, keywords: ['lifelink'] }] });
  else if (/^As long as ~ has four or more \+1\/\+1 counters on it, it has flying and vigilance$/.test(l)) self(4, ['flying', 'vigilance']);
  else if (/^As long as ~ has ten or more \+1\/\+1 counters on it, it has indestructible$/.test(l)) self(10, ['indestructible']);
  else if (/^~'s power and toughness are each equal to your life total$/.test(l)) def.dynamicPT = { of: 'life' };
  else if (/^Encore \{7\}\{W\}\{W\}$/.test(l)) activated.push({ tap: false, sorcery: true, fromGraveyard: true, exileSelf: true, mana: cost(7, { W: 2 }), effects: [{ k: 'encore' }] });

  // Tokens and copies
  else if (/^At the beginning of your upkeep, populate$/.test(l)) triggers.push({ on: 'upkeep', effects: [POPULATE] });
  else if (/^Whenever you cast a spell, populate$/.test(l)) triggers.push({ on: 'cast', effects: [POPULATE] });
  else if (/^\{1\}\{G\}\{W\}, \{T\}: Populate$/.test(l)) activated.push({ tap: true, mana: cost(1, { G: 1, W: 1 }), effects: [POPULATE] });
  else if (/^Whenever another nontoken creature enters, you may pay \{1\}\{G\}\. If you do, that creature's controller creates a token that's a copy of that creature$/.test(l)) triggers.push({ on: 'anyEtb', filter: { nontoken: true }, pay: cost(1, { G: 1 }), effects: [{ k: 'copySubject' }] });
  else if (/^Whenever ~ deals combat damage to a player, create a token that's a copy of ~$/.test(l)) triggers.push({ on: 'combatDamage', self: true, effects: [{ k: 'copySelfToken' }] });
  else if (/^When ~ dies, create X 1\/1 white Vampire creature tokens with lifelink, where X is its power$/.test(l)) triggers.push({ on: 'dies', lastKnown: 'power', effects: [token(0, 1, 1, 'Vampire', ['W'], { nX: true, keywords: ['lifelink'] })] });
  else if (/^When ~ enters, if it isn't a token, create two tokens that are copies of it$/.test(l)) triggers.push({ on: 'etb', cond: { notToken: true }, effects: [{ k: 'copySelfToken', n: 2 }] });
  else if (/^When ~ dies, put a number of \+1\/\+1 counters equal to its power on each creature you control named ~$/.test(l)) triggers.push({ on: 'dies', lastKnown: 'power', effects: [{ k: 'countersAllX', named: def.name }] });
  else if (/^Whenever an opponent casts a spell during your turn and when ~ dies, create a green and white Elemental creature token with "This token's power and toughness are each equal to the number of creatures you control\."$/.test(l)) triggers.push({ on: 'cast', who: 'opp', cond: { yourTurn: true }, effects: [RESURGENCE] }, { on: 'dies', effects: [RESURGENCE] });
  else if (/^\{4\}\{G\/W\}\{G\/W\}, \{T\}: For each creature token you control, create a token that's a copy of that creature$/.test(l)) activated.push({ tap: true, mana: cost(4, {}, [GW, GW]), effects: [{ k: 'copyEachToken' }] });
  else if (/^\{T\}: Draw a card\. Activate only if you created a token this turn$/.test(l)) activated.push({ tap: true, cond: { madeToken: true }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^As ~ enters, pay any amount of life$/.test(l)) def.entersPayLife = true;
  else if (/^\{4\}, \{T\}: Create an X\/X black Phyrexian Minion creature token, where X is the life paid as ~ entered$/.test(l)) activated.push({ tap: true, mana: cost(4), xPaid: true, effects: [token(1, 0, 0, 'Phyrexian Minion', ['B'], { ptX: true })] });
  else if (/^Eternalize \{2\}\{G\}\{G\}$/.test(l)) activated.push({ tap: false, sorcery: true, fromGraveyard: true, exileSelf: true, mana: cost(2, { G: 2 }), effects: [{ k: 'zombieCopy', of: 'self' }] });
  else if (/^Creature spells you cast have demonstrate$/.test(l)) triggers.push({ on: 'cast', filter: CREATURE, effects: [{ k: 'demonstrate', may: true }] });
  else if (/^• Create a tapped and attacking X\/X green Dinosaur creature token with trample, where X is the greatest power among other attacking creatures$/.test(l)) triggers.push({ on: 'youAttack', effects: [{ k: 'pickOne', options: [[{ k: 'ghalta', mode: 0 }]] }] });
  else if (/^• Create X 1\/1 white Vampire creature tokens with lifelink, where X is the number of other attacking creatures$/.test(l)) {
    const pick = triggers.at(-1)?.effects[0];
    if (pick?.k !== 'pickOne') return false;
    pick.options.push([{ k: 'ghalta', mode: 1 }]);
  } else if (def.name === 'Ghalta and Mavren' && /^Whenever you attack, choose one —$/.test(l)) return true;

  // Costs, statics and mana
  else if (/^\{W\}, \{T\}, Untap a tapped creature you control: Create a 1\/1 green and white Citizen creature token$/.test(l)) activated.push({ tap: true, mana: cost(0, { W: 1 }), untapCreatures: 1, effects: [token(1, 1, 1, 'Citizen', GW)] });
  else if (/^\{W\}\{W\}, \{T\}, Untap two tapped creatures you control: Draw a card$/.test(l)) activated.push({ tap: true, mana: cost(0, { W: 2 }), untapCreatures: 2, effects: [{ k: 'draw', n: 1 }] });
  else if (/^\{W\}\{W\}\{W\}\{W\}\{W\}, \{T\}, Untap fifteen tapped creatures you control: You win the game$/.test(l)) activated.push({ tap: true, mana: cost(0, { W: 5 }), untapCreatures: 15, effects: [{ k: 'winGame' }] });
  else if (/^Creature spells you cast have convoke$/.test(l)) def.creaturesConvoke = true;
  else if (/^Untap each creature you control during each other player's untap step$/.test(l)) def.untapsOwnCreatures = true;
  else if (/^You, planeswalkers you control, and other creatures you control have hexproof$/.test(l)) {
    def.playerHexproof = true;
    def.walkersHexproof = true;
    (def.anthems ??= []).push({ power: 0, toughness: 0, other: true, keywords: ['hexproof'] });
  } else if (/^Whenever you tap a land for mana, add one mana of any type that land produced$/.test(l)) def.landManaBonus = 1;
  else if (/^Whenever an opponent taps a land for mana, that land doesn't untap during its controller's next untap step$/.test(l)) def.landLock = true;
  else if (/^(?:Ferocious — )?\{T\}: Add (?:\{G\}){2,4}\. Activate only if you control a creature with power 4 or greater$/.test(l)) out.setMana({ colors: ['G'], amount: 1, bonusIf: { power: 4, amount: l.split('{G}').length - 1 } });
  else if (/^\{T\}, Tap an untapped creature you control: Add one mana of any color$/.test(l)) activated.push({ tap: true, tapFilter: { n: 1, filter: CREATURE }, effects: [{ k: 'poolAny', n: 1 }] });
  else if (/^I, II — Until your next turn, creatures you control gain "\{T\}: Add one mana of any color\."$/.test(l)) {
    const ch: Ability = { effects: [{ k: 'lendMana' }] };
    (def.saga ??= []).push(ch, ch);
  } else if (def.saga && /^(?:III — )?Put a \+1\/\+1 counter on each creature you control\. Those creatures gain vigilance, trample, and indestructible until end of turn$/.test(l)) def.saga.push({ effects: [{ k: 'countersAll', filter: CREATURE }, { k: 'pumpAll', power: 0, toughness: 0, keywords: ['vigilance', 'trample', 'indestructible'] }] });

  // Lands
  else if (isLand && /^When ~ enters, sacrifice it\. When you do, search your library for a basic Forest, Plains, or Island card, put it onto the battlefield tapped, then shuffle and you gain 1 life$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'hideout', types: ['Forest', 'Plains', 'Island'] }] });
  else if (isLand && /^\{2\}, \{T\}, Sacrifice ~: Search your library for a Forest card and a Plains card, put them onto the battlefield tapped, then shuffle$/.test(l)) activated.push({ tap: true, sacrifice: true, mana: cost(2), effects: [{ k: 'ramp', n: 2, tapped: true, types: ['Forest', 'Plains'], each: true }] });
  else if (isLand && /^\{3\}\{G\}\{W\}, \{T\}, Tap two untapped creatures you control, Sacrifice ~: Create an 8\/8 green and white Elemental creature token with vigilance$/.test(l)) activated.push({ tap: true, sacrifice: true, mana: cost(3, { G: 1, W: 1 }), tapFilter: { n: 2, filter: CREATURE }, effects: [token(1, 8, 8, 'Elemental', GW, { keywords: ['vigilance'] })] });
  else if (isLand && /^\{T\}, Sacrifice a creature: Add one mana of any color$/.test(l)) activated.push({ tap: true, sacCreature: { other: false }, effects: [{ k: 'poolAny', n: 1 }] });
  else if (isLand && /^\{X\}\{2\}, \{T\}, Sacrifice a Desert: Exile target creature card with mana value X from your graveyard\. Create a token that's a copy of it, except it's a 4\/4 black Zombie\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, sorcery: true, xCost: true, xTargetMv: true, mana: cost(2), sacPermanent: { subtype: 'Desert' }, target: 'graveyardCreature', effects: [{ k: 'zombieCopy', of: 'target' }] });
  else if (isLand && /^\{2\}\{G\}\{W\}: ~ becomes a 3\/3 green and white Llama creature until end of turn\. It's still a land$/.test(l)) activated.push({ tap: false, mana: cost(2, { G: 1, W: 1 }), effects: [{ k: 'animate', power: 3, toughness: 3, types: ['Llama'], colors: ['G', 'W'], keywords: [] }] });
  else if (isLand && /^Whenever ~ attacks, other creatures you control get \+1\/\+1 until end of turn$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'pumpAll', power: 1, toughness: 1, others: true }] });
  else if (isLand && /^\{G\}, \{T\}: You gain 1 life\. Activate only if you control two or more green permanents$/.test(l)) activated.push({ tap: true, mana: cost(0, { G: 1 }), cond: { greenPermanents: 2 }, effects: [{ k: 'gain', n: 1 }] });
  else return false;
  return true;
}
