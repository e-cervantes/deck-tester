import type { Ability, Activated, CardDef, CardFilter, Color, Cost, Effect, ManaSource, TargetSpec, Trigger } from '../engine';

/** What a line adds to: the card being compiled, its triggers and activated abilities, and its mana ability. */
export interface LineOut {
  def: CardDef;
  triggers: Trigger[];
  activated: Activated[];
  setMana: (m: ManaSource) => void;
  /** Earlier mana ability of the card, if any ("{T}: Add {C}." before a second one). */
  mana: ManaSource | undefined;
}

const ARTIFACT = { artifact: true } as const;
const golem = (keyword: 'flying' | 'vigilance' | 'trample'): Effect => ({ k: 'token', n: 1, power: 3, toughness: 3, name: 'Golem', artifact: true, colors: [], keywords: [keyword] });
const SPIRIT32: Effect = { k: 'token', n: 1, power: 3, toughness: 2, name: 'Spirit', colors: ['R', 'W'] };
/** A permanent card (lands too) with mana value `maxMv` or less; an Aura would have nothing to enchant. */
const permanentCard = (maxMv: number): CardFilter => ({ maxMv, typeAny: ['land', 'creature', 'artifact', 'enchantment', 'planeswalker'] });
/** Guardian Scalelord's attack trigger, which backup also gives to another creature. */
const SCALELORD: Trigger = { on: 'attacks', mvUpToPower: true, target: 'graveyardPermanent', effects: [{ k: 'reanimate' }] };
const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });

const INSTANTS: CardFilter = { typeAny: ['instant', 'sorcery'] };
/** Blue and red Elemental creature tokens. */
const elemental = (n: number, size: number, more: Partial<Extract<Effect, { k: 'token' }>> = {}): Effect => ({ k: 'token', n, power: size, toughness: size, name: 'Elemental', colors: ['U', 'R'], ...more });
type ExtraTarget = NonNullable<Ability['extraTargets']>[number];
/** `n` more different targets of the same kind, chosen after casting. */
const more = (n: number, t: Omit<ExtraTarget, 'distinct'>): ExtraTarget[] => Array.from({ length: n }, () => ({ ...t, distinct: true }));
/** The same effect on the first target and on each of `n` more (`first: false`: there is no first one). */
const onEach = (n: number, e: Effect, first = true): Effect[] => [...(first ? [-1] : []), ...Array.from({ length: n }, (_, k) => k)].flatMap((pick) => [{ k: 'modeTarget' as const, pick, n: 1 }, e]);

/** Effect texts of the same decks that are used inside modes and triggers. */
export function strixhavenEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; extraTargets?: Ability['extraTargets']; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (/^Permanents you control gain indestructible until end of turn$/i.test(t)) return { effects: [{ k: 'indestructibleAll' }] };
  if (/^Each opponent sacrifices a nontoken artifact of their choice$/i.test(t)) return { effects: [{ k: 'oppsSacrifice', filter: { artifact: true, nontoken: true } }] };
  if (/^Return target artifact or creature card with mana value 2 or less from your graveyard to the battlefield$/i.test(t)) return { target: 'ownGraveyardCard', targetFilter: { maxMv: 2, or: [ARTIFACT, { type: 'creature' }] }, effects: [{ k: 'reanimate' }] };
  if (/^Creatures you control get \+1\/\+1 and gain trample until end of turn$/i.test(t)) return { effects: [{ k: 'pumpAll', power: 1, toughness: 1, keywords: ['trample'] }] };
  if (/^Each player discards their hand, then draws seven cards$/i.test(t)) return { effects: [{ k: 'wheel' }] };
  if (/^Target player draws two cards, then discards two cards$/i.test(t)) return { target: 'player', effects: [{ k: 'draw', n: 2, who: 'target' }, { k: 'discard', n: 2, who: 'target' }] };
  if (/^Target player creates a Treasure token$/i.test(t)) return { target: 'player', effects: [{ k: 'treasure', n: 1, who: 'targetOwner' }] };
  if (/^~ deals 1 damage to each of one or two targets$/i.test(t)) return { target: 'any', extraTargets: more(1, { target: 'any', kind: 'target creature, player or planeswalker', friendly: false, upTo: true }), effects: onEach(1, { k: 'damage', n: 1 }) };
  if (/^Create a token that's a copy of target creature you control\. That token gains haste until end of turn$/i.test(t)) return { target: 'ownCreature', effects: [{ k: 'copyToken', mods: {}, haste: true }] };
  return null;
}

/** Lines printed on the Strixhaven Commander decks (2021 and 2026). True when the line is understood. */
export function strixhavenLine(line: string, out: LineOut): boolean {
  const { def, triggers, activated } = out;
  const isLand = def.type === 'land';
  const isSpell = def.type === 'instant' || def.type === 'sorcery';
  const l = line.replace(/\.$/, '');
  let m: RegExpExecArray | null;
  const spell = (effects: Effect[], target?: NonNullable<CardDef['spell']>['target'], targetFilter?: NonNullable<CardDef['spell']>['targetFilter']) => {
    const prev = def.spell;
    def.spell = { ...prev, ...(target ? { target } : {}), ...(targetFilter ? { targetFilter } : {}), effects: [...(prev?.effects ?? []), ...effects] };
  };

  // Lands
  if (isLand && (m = /^\{T\}: Add \{([WUBRG])\}\{([WUBRG])\}$/.exec(l)) && m[1] !== m[2]) out.setMana({ colors: [m[1] as Color, m[2] as Color], amount: 2, pair: true });
  else if (isLand && /^When ~ enters, return a land you control to its owner's hand$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'returnOwn', filter: { type: 'land' } }] });
  else if (isLand && /^\{1\}, \{T\}: Add one mana of any color\. When you spend this mana to cast your commander, scry X, where X is the number of times it's been cast from the command zone this game$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, filter: 'prism', commanderCast: 'scry' });
  else if (isLand && /^\{1\}, \{T\}: Add one mana of any color in your commander's color identity\. If you spend this mana to cast your commander, it enters with a number of additional \+1\/\+1 counters on it equal to the number of times it's been cast from the command zone this game$/.test(l)) out.setMana({ colors: [], any: true, amount: 1, filter: 'prism', commanderCast: 'counters' });

  // Demonstrate
  else if (isSpell && /^Demonstrate$/.test(l)) triggers.push({ on: 'cast', castSelf: true, effects: [{ k: 'demonstrate', may: true }] });
  else if (isSpell && /^Destroy target nonland permanent\. Its controller creates two Treasure tokens$/.test(l)) spell([{ k: 'treasure', n: 2, who: 'targetOwner' }, { k: 'destroy' }], 'permanent', { notType: 'land' });

  // Lorehold Legacies
  else if (/^\{1\}, Sacrifice an artifact: Target creature you control gets \+2\/\+0 until end of turn$/.test(l)) activated.push({ tap: false, mana: cost(1), sacCreature: { filter: ARTIFACT, other: false, permanent: true }, target: 'ownCreature', effects: [{ k: 'pump', power: 2, toughness: 0 }] });
  else if (/^\{X\}, \{T\}, Exile an artifact card with mana value X from your graveyard: Create two tokens that are copies of the exiled card\. Activate only as a sorcery$/.test(l)) activated.push({ tap: true, xCost: true, exileGyX: ARTIFACT, sorcery: true, effects: [{ k: 'tokensOfSubject', n: 2 }] });
  else if (/^\[\+2\]: Discard up to two cards, then draw that many cards$/.test(l)) activated.push({ tap: false, loyalty: 2, effects: [{ k: 'rummageAny', max: 2 }] });
  else if (/^\[-2\]: Sacrifice an artifact\. If you do, return target artifact card from your graveyard to the battlefield$/.test(l)) activated.push({ tap: false, loyalty: -2, target: 'graveyardArtifact', effects: [{ k: 'sacOneThen', filter: ARTIFACT }, { k: 'reanimate' }] });
  else if (/^\[-10\]: You get an emblem with "Whenever an artifact is put into your graveyard from the battlefield, return that card to the battlefield at the beginning of the next end step\."$/.test(l)) activated.push({ tap: false, loyalty: -10, effects: [{ k: 'emblem', name: 'daretti' }] });
  else if (/^Whenever one or more artifact creatures you control attack, ~ deals X damage to any target and you scry X, where X is the number of tapped artifacts you control$/.test(l)) {
    const x = { of: 'permanents' as const, filter: { artifact: true, tapped: true } };
    triggers.push({ on: 'youAttack', cond: { attackerMatch: { artifact: true, type: 'creature' } }, target: 'any', effects: [{ k: 'damage', n: 0, xFrom: x }, { k: 'scry', n: 0, xFrom: x }] });
  } else if (/^Whenever you cast an artifact spell, you may pay \{2\}\. If you do, create a 0\/0 colorless Construct artifact creature token with "This token gets \+1\/\+1 for each artifact you control\."$/.test(l)) triggers.push({ on: 'cast', filter: ARTIFACT, pay: cost(2), effects: [{ k: 'token', n: 1, power: 0, toughness: 0, name: 'Construct', artifact: true, colors: [], dynamicPT: { of: 'permanents', filter: ARTIFACT } }] });
  else if (/^Prevent all combat damage that would be dealt to attacking artifact creatures you control$/.test(l)) def.shieldsArtifactAttackers = true;
  else if (/^Whenever one or more artifact creatures you control enter, draw a card\. This ability triggers only once each turn$/.test(l)) triggers.push({ on: 'creatureEtb', filter: ARTIFACT, includeSelf: true, oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] });
  else if (/^\{T\}, Sacrifice an artifact: Reveal cards from the top of your library until you reveal an artifact card\. Put that card onto the battlefield and the rest on the bottom of your library in a random order\. ~ deals damage to you equal to the number of cards revealed this way$/.test(l)) activated.push({ tap: true, sacCreature: { filter: ARTIFACT, other: false, permanent: true }, effects: [{ k: 'revealUntil', filter: ARTIFACT, hurt: true }] });
  else if (/^Whenever ~ attacks, exile the top card of your library\. You may play that card this turn$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'impulse', n: 1, until: 'turn' }] });
  else if (/^Whenever one or more cards are put into exile from your library and\/or your graveyard, put a \+1\/\+1 counter on ~$/.test(l)) triggers.push({ on: 'youExiled', effects: [{ k: 'countersSelf', n: 1 }] });
  else if (/^When ~ dies, create a 3\/3 colorless Golem artifact creature token with flying, a 3\/3 colorless Golem artifact creature token with vigilance, and a 3\/3 colorless Golem artifact creature token with trample$/.test(l)) triggers.push({ on: 'dies', effects: [golem('flying'), golem('vigilance'), golem('trample')] });
  else if (/^\{2\}\{R\}, \{T\}: Create a token that's a copy of target creature card in your graveyard, except it's an artifact in addition to its other types\. It gains haste\. Sacrifice it at the beginning of the next end step$/.test(l)) activated.push({ tap: true, mana: cost(2, { R: 1 }), target: 'graveyardCreature', effects: [{ k: 'copyCard', mods: { artifact: true, addKeywords: ['haste'], sacEnd: true } }] });
  else if (/^\{1\}\{R\}: ~ gets \+X\/\+0 until end of turn, where X is the number of artifacts you control$/.test(l)) activated.push({ tap: false, mana: cost(1, { R: 1 }), effects: [{ k: 'pump', power: 0, toughness: 0, powerOnly: true, xFrom: { of: 'permanents', filter: ARTIFACT } }] });
  else if (/^\{1\}\{R\}: Target artifact creature gets \+1\/\+0 until end of turn$/.test(l)) activated.push({ tap: false, mana: cost(1, { R: 1 }), target: 'creature', targetFilter: ARTIFACT, effects: [{ k: 'pump', power: 1, toughness: 0 }] });
  else if (/^\{1\}, Sacrifice an artifact: Target creature can't block this turn$/.test(l)) activated.push({ tap: false, mana: cost(1), sacCreature: { filter: ARTIFACT, other: false, permanent: true }, target: 'creature', effects: [{ k: 'cantBlockTarget' }] });
  else if (/^Creatures you control get \+3\/\+0 as long as you control three or more artifacts$/.test(l)) (def.anthems ??= []).push({ power: 3, toughness: 0, cond: { artifacts: 3 } });
  else if (/^\{3\}\{R\}, Sacrifice an artifact: ~ deals damage equal to the sacrificed artifact's mana value to any target$/.test(l)) activated.push({ tap: false, mana: cost(3, { R: 1 }), sacCreature: { filter: ARTIFACT, other: false, permanent: true, mv: true }, target: 'any', effects: [{ k: 'damage', n: 0, byX: 1 }] });
  else if (/^Whenever ~ dies or another artifact you control is put into a graveyard from the battlefield, return to your hand target artifact card in your graveyard with lesser mana value$/.test(l)) triggers.push({ on: 'artifactDies', target: 'graveyardArtifact', mvBelowSubject: true, effects: [{ k: 'regrow' }] });
  else if (/^When ~ enters, you may return target artifact card from your graveyard to your hand$/.test(l)) triggers.push({ on: 'etb', target: 'graveyardArtifact', mayTarget: true, effects: [{ k: 'regrow' }] });
  else if (/^Whenever an artifact you control enters, you may discard a card\. If you do, draw a card$/.test(l)) triggers.push({ on: 'permanentEtb', filter: ARTIFACT, includeSelf: true, effects: [{ k: 'rummage', n: 1 }] });
  else if (isSpell && /^Return all artifact cards from your graveyard to the battlefield\. They gain haste until end of turn$/.test(l)) spell([{ k: 'returnAll', filter: ARTIFACT, haste: true }]);
  else if (isSpell && /^You may cast ~ as though it had flash if you pay \{2\} more to cast it$/.test(l)) def.flashExtra = cost(2);
  else if (isSpell && /^Return up to one target artifact card, up to one target enchantment card, up to one target instant card, up to one target sorcery card, and up to one target planeswalker card from your graveyard to your hand$/.test(l)) spell([{ k: 'regrowUpTo', filter: ARTIFACT }, ...(['enchantment', 'instant', 'sorcery', 'planeswalker'] as const).map((type): Effect => ({ k: 'regrowUpTo', filter: { type } }))]);
  else if (isSpell && /^Exile ~$/.test(l)) def.resolveTo = 'exile';
  else if (/^Whenever an ability of equipped creature is activated, if it isn't a mana ability, you may pay \{1\}\. If you do, copy that ability\. You may choose new targets for the copy$/.test(l)) triggers.push({ on: 'equippedActivates', pay: cost(1), effects: [{ k: 'copyAbility' }] });
  else if (/^You may have ~ enter as a copy of any artifact on the battlefield$/.test(l)) {
    def.enterAsCopy = true;
    def.copyOf = { artifact: true };
  } else if (/^You may activate abilities of creatures you control as though those creatures had haste$/.test(l)) def.abilityHaste = true;
  else if (/^\{1\}, \{T\}: Untap target creature$/.test(l)) activated.push({ tap: true, mana: cost(1), target: 'creature', effects: [{ k: 'untapTarget' }] });
  else if (/^Enchanted creature is an Insect artifact creature with base power and toughness 0\/1 and has indestructible, and it loses all other abilities, card types, and creature types$/.test(l)) def.grants = { mutate: [0, 1], keywords: ['indestructible'] };

  // Lorehold Spirit
  else if (/^Whenever one or more cards leave your graveyard, create a 3\/2 red and white Spirit creature token$/.test(l)) triggers.push({ on: 'gyLeave', effects: [SPIRIT32] });
  else if (/^\[\+1\]: You may discard a card\. If you do, draw two cards, then mill a card$/.test(l)) activated.push({ tap: false, loyalty: 1, effects: [{ k: 'rummage', n: 2, mill: 1 }] });
  else if (/^\[-4\]: Spirits you control gain double strike and vigilance until end of turn$/.test(l)) activated.push({ tap: false, loyalty: -4, effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['doubleStrike', 'vigilance'], filter: { subtype: 'Spirit' } }] });
  else if (/^Whenever ~ attacks, return up to one target artifact, creature, or non-Aura enchantment card with mana value 3 or less from your graveyard to the battlefield with a finality counter on it\. It's a 1\/1 Spirit creature with flying in addition to its other types$/.test(l)) triggers.push({ on: 'attacks', target: 'ownGraveyardCard', mayTarget: true, targetFilter: { maxMv: 3, or: [ARTIFACT, { type: 'creature' }, { type: 'enchantment', notSubtype: 'Aura' }] }, effects: [{ k: 'raiseSpirit' }] });
  else if (/^At the beginning of your upkeep, if there are three or more artifact and\/or creature cards in your graveyard, ~ becomes prepared$/.test(l)) triggers.push({ on: 'upkeep', cond: { gyArtCreatures: 3 }, effects: [{ k: 'prepare' }] });
  else if (/^At the beginning of your upkeep, if a player has one or fewer cards in hand, ~ becomes prepared$/.test(l)) triggers.push({ on: 'upkeep', cond: { anyHandAtMost: 1 }, effects: [{ k: 'prepare' }] });
  else if (/^Whenever one or more cards leave your graveyard, ~ becomes prepared$/.test(l)) triggers.push({ on: 'gyLeave', effects: [{ k: 'prepare' }] });
  else if (isSpell && /^Exile target artifact or creature card from your graveyard\. Create a token that's a copy of it$/.test(l)) spell([{ k: 'relic' }], 'ownGraveyardCard', { or: [ARTIFACT, { type: 'creature' }] });
  else if (isSpell && /^Mill a card\. Put two \+1\/\+1 counters on target creature\. It gains trample until end of turn$/.test(l)) spell([{ k: 'mill', n: 1 }, { k: 'counters', n: 2 }, { k: 'pump', power: 0, toughness: 0, keywords: ['trample'] }], 'creature');
  else if (/^Whenever ~ attacks, each player exiles a card from their graveyard\. When one or more nonland cards are exiled this way, put that many \+1\/\+1 counters on target attacking creature$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'eachExileGy' }] });
  else if (isSpell && /^Destroy all creatures\. Then create a 3\/2 red and white Spirit creature token for each nontoken creature you controlled that was destroyed this way$/.test(l)) spell([{ k: 'conflict' }]);
  else if (/^Spirits you control get \+1\/\+1 for each time you've cast your commander from the command zone this game$/.test(l)) (def.anthems ??= []).push({ power: 1, toughness: 1, filter: { subtype: 'Spirit' }, perCommanderCast: true });
  else if (/^Whenever a Spirit you control enters, you may pay \{2\}\{W\}\. If you do, return ~ from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'creatureEtb', fromGraveyard: true, filter: { subtype: 'Spirit' }, pay: cost(2, { W: 1 }), effects: [{ k: 'returnSelf', counters: 0 }] });
  else if (/^At the beginning of your first main phase, mill a card, then exile a card from your graveyard at random\. You may play the exiled card this turn$/.test(l)) triggers.push({ on: 'firstMain', effects: [{ k: 'millExileRandom' }] });
  else if ((m = /^\{1\}\{R\}: Level ([23])$/.exec(l))) activated.push({ tap: false, sorcery: true, mana: cost(1, { R: 1 }), levelTo: Number(m[1]), effects: [{ k: 'level', n: Number(m[1]) }] });
  else if (/^Whenever one or more cards leave your graveyard, this Class deals 2 damage to each opponent$/.test(l)) triggers.push({ on: 'gyLeave', cond: { level: 2 }, effects: [{ k: 'burnOthers', n: 2 }] });
  else if (/^Spells you cast from anywhere other than your hand cost \{2\} less to cast$/.test(l)) def.notHandReduce = { n: 2, level: 3 };
  else if (isSpell && /^Starting with you, each player votes for past or present\. You mill a card for each past vote, then ~ deals damage to each opponent equal to the total mana value of cards milled this way\. Exile the top card of your library for each present vote\. Until the end of your next turn, you may play the exiled cards$/.test(l)) spell([{ k: 'tempest' }]);
  else if (/^At the beginning of each end step, if a card left your graveyard this turn, create a Treasure token$/.test(l)) triggers.push({ on: 'endStep', who: 'any', cond: { gyLeft: true }, effects: [{ k: 'treasure', n: 1 }] });
  else if (/^Whenever one or more cards leave your graveyard, put a \+1\/\+1 counter on ~, then you may have ~ become a copy of an artifact or creature card from among those cards until end of turn$/.test(l)) triggers.push({ on: 'gyLeave', effects: [{ k: 'countersSelf', n: 1 }, { k: 'becomeLeft' }] });
  else if (/^When ~ enters, creatures you control gain flying and get \+X\/\+X until end of turn, where X is the number of creatures you control$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'pumpAll', power: 0, toughness: 0, keywords: ['flying'], xFrom: { of: 'permanents', filter: { type: 'creature' } } }] });
  else if (/^Whenever you create one or more creature tokens, put a story counter on ~$/.test(l)) triggers.push({ on: 'youCreateToken', batch: true, effects: [{ k: 'charge', n: 1, self: true }] });
  else if (/^\{W\}, \{T\}, Remove a story counter from ~: Draw a card$/.test(l)) activated.push({ tap: true, mana: cost(0, { W: 1 }), removeCharge: 1, effects: [{ k: 'draw', n: 1 }] });
  else if (isSpell && /^Each creature deals damage to itself equal to its power$/.test(l)) spell([{ k: 'reckoning' }]);
  else if (/^When ~ enters, return target permanent card with mana value 4 or less from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'etb', target: 'ownGraveyardCard', targetFilter: permanentCard(4), effects: [{ k: 'reanimate' }] });
  else if (/^Encore \{6\}\{W\}\{W\}$/.test(l)) activated.push({ tap: false, sorcery: true, fromGraveyard: true, exileSelf: true, mana: cost(6, { W: 2 }), effects: [{ k: 'encore' }] });
  else if (/^When ~ enters, if an opponent controls more lands than you, you may search your library for a Plains card and put it onto the battlefield tapped\. Then if an opponent controls more lands than you, repeat this process once\. If you search your library this way, shuffle$/.test(l)) triggers.push({ on: 'etb', cond: { oppMoreLands: true }, effects: [{ k: 'catchUpPlains', may: true }, { k: 'catchUpPlains', may: true }] });
  else if (/^Untap all creatures you control during each other player's untap step$/.test(l)) def.untapsOwnCreatures = true;
  else if (/^When ~ enters, any number of other target creatures you control phase out$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'phaseOutAll', creatures: true }] });
  else if (/^Backup 1$/.test(l)) triggers.push({ on: 'etb', target: 'creature', effects: [{ k: 'backup', n: 1, keywords: ['flying'], triggers: [SCALELORD] }] });
  else if (/^Whenever ~ attacks, return target nonland permanent card with mana value X or less from your graveyard to the battlefield, where X is ~'s power$/.test(l)) triggers.push(SCALELORD);
  else if (/^Echo \{3\}\{W\}\{W\}$/.test(l)) def.echo = cost(3, { W: 2 });
  else if (/^Once during each of your turns, you may play a land from your graveyard or cast a permanent spell with mana value 3 or less from your graveyard\. If you do, it gains "When ~ is put into a graveyard from the battlefield, exile it and you gain 2 life\."$/.test(l)) def.pray = { filter: permanentCard(3), lands: true, paragon: true };
  else if (isSpell && /^Return target permanent card with mana value 3 or less from your graveyard to the battlefield\. If ~ was cast from a graveyard, you may copy ~ and may choose a new target for the copy$/.test(l)) spell([{ k: 'reanimate' }, { k: 'copyIfGy', may: true }], 'ownGraveyardCard', permanentCard(3));
  else if (/^When ~ enters, exile up to one target nonland, nontoken permanent you don't control with mana value 4 or less$/.test(l)) triggers.push({ on: 'etb', target: 'permanent', mayTarget: true, targetFilter: { notType: 'land', nontoken: true, notYours: true, maxMv: 4 }, effects: [{ k: 'exileLinked' }] });
  else if (/^When ~ leaves the battlefield, the exiled card's owner creates an X\/X blue Illusion creature token, where X is the mana value of the exiled card$/.test(l)) triggers.push({ on: 'leaves', effects: [{ k: 'illusionsForExiled' }] });
  else if (/^Whenever one or more creatures you control with mana value 3 or less enter, draw a card\. This ability triggers only once each turn$/.test(l)) triggers.push({ on: 'creatureEtb', filter: { maxMv: 3 }, oncePerTurn: true, effects: [{ k: 'draw', n: 1 }] });
  else if (/^When ~ enters, destroy up to one target nonbasic land\. Its controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle$/.test(l)) triggers.push({ on: 'etb', target: 'permanent', mayTarget: true, targetFilter: { nonbasic: true }, effects: [{ k: 'destroy' }, { k: 'ramp', n: 1, tapped: true, forTarget: true }] });
  else if (/^Whenever ~ attacks, you may pay \{1\} and discard a card\. If you do, draw a card$/.test(l)) triggers.push({ on: 'attacks', pay: cost(1), effects: [{ k: 'rummage', n: 1, must: true }] });
  else if (/^Whenever you discard one or more nonland cards, you may exile one of them from your graveyard\. If you do, you may cast it this turn$/.test(l)) triggers.push({ on: 'youDiscard', filter: { notType: 'land' }, effects: [{ k: 'exileOneDiscarded' }] });
  else if (/^Whenever you cast a red spell, ~ deals 3 damage to target player or planeswalker$/.test(l)) triggers.push({ on: 'cast', filter: { color: 'R' }, target: 'playerOrWalker', effects: [{ k: 'damage', n: 3 }] });
  else if (/^Whenever you cast a white spell, you gain 3 life$/.test(l)) triggers.push({ on: 'cast', filter: { color: 'W' }, effects: [{ k: 'gain', n: 3 }] });
  else if (/^Whenever another nontoken creature you control dies, exile it\. If you do, create a token that's a copy of that creature, except it's a Spirit in addition to its other types and it has "When (?:~|this token) leaves the battlefield, return the exiled card to its owner's graveyard\."$/.test(l)) triggers.push({ on: 'anyDies', yours: true, notSelf: true, filter: { type: 'creature', nontoken: true }, effects: [{ k: 'ghostforge' }] });
  else if (/^At the beginning of your end step, exile target noncreature, nonland card from your graveyard\. Create a 3\/2 red and white Spirit creature token$/.test(l)) triggers.push({ on: 'endStep', target: 'ownGraveyardCard', targetFilter: { typeAny: ['artifact', 'enchantment', 'instant', 'sorcery', 'planeswalker'] }, effects: [{ k: 'exileLinked' }, SPIRIT32] });
  else if (/^\{1\}\{R\}\{W\}, \{T\}, Sacrifice a Spirit: Choose target card exiled with ~\. You may cast that card this turn without paying its mana cost\. If that spell would be put into a graveyard, put it on the bottom of its owner's library instead$/.test(l)) activated.push({ tap: true, mana: cost(1, { R: 1, W: 1 }), sacCreature: { filter: { subtype: 'Spirit' }, other: false, permanent: true }, target: 'linkedCard', effects: [{ k: 'playLinkedFree' }] });
  else if (/^Whenever ~ deals combat damage to a player, you may return target creature card with mana value X or less from your graveyard to the battlefield, where X is the amount of damage ~ dealt to that player$/.test(l)) triggers.push({ on: 'combatDamage', self: true, mvUpToDamage: true, mayTarget: true, target: 'graveyardCreature', effects: [{ k: 'reanimate' }] });
  else if (/^At the beginning of your upkeep, if you control seven or more Plains, you may return target creature card from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'upkeep', cond: { plains: 7 }, target: 'graveyardCreature', mayTarget: true, effects: [{ k: 'reanimate' }] });
  else if (isLand && /^When ~ enters, sacrifice two lands$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'sacOwn', n: 2, filter: { type: 'land' } }] });
  else if (/^When ~ enters, return target nonland permanent card with mana value 3 or less from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'etb', target: 'graveyardPermanent', targetFilter: { maxMv: 3 }, effects: [{ k: 'reanimate' }] });
  else if (/^At the beginning of your end step, if a card left your graveyard this turn, draw a card$/.test(l)) triggers.push({ on: 'endStep', cond: { gyLeft: true }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^Whenever you cast a historic spell, return target creature card with mana value 3 or less from your graveyard to the battlefield$/.test(l)) triggers.push({ on: 'cast', filter: { historic: true }, target: 'graveyardCreature', targetFilter: { maxMv: 3 }, effects: [{ k: 'reanimate' }] });
  else if (/^At the beginning of your upkeep, you may return ~ from your graveyard to your hand$/.test(l)) triggers.push({ on: 'upkeep', fromGraveyard: true, effects: [{ k: 'toHandSelf', may: true }] });
  else if (/^\{2\}, Exile ~: Shuffle any number of target cards from your graveyard into your library$/.test(l)) activated.push({ tap: false, mana: cost(2), exileSelf: true, effects: [{ k: 'loamSelf' }] });
  else if (isLand && /^\{W\}, \{T\}: Put target card from your graveyard on the bottom of your library\. Activate only if you control two or more white permanents$/.test(l)) activated.push({ tap: true, mana: cost(0, { W: 1 }), cond: { whitePermanents: 2 }, target: 'ownGraveyardCard', effects: [{ k: 'bottomCard' }] });

  // Prismari Artistry
  else if (/^At the beginning of combat on your turn, if you've cast an instant or sorcery spell this turn, create an X\/X blue and red Elemental creature token with flying and haste, where X is the greatest mana value among instant and sorcery spells you've cast this turn$/.test(l)) triggers.push({ on: 'combatStart', cond: { instantCast: true }, effects: [elemental(1, 0, { ptFrom: { of: 'greatestInstantMv' }, keywords: ['flying', 'haste'] })] });
  else if (/^Whenever you cast an instant or sorcery spell, ~ becomes a copy of up to one target nonlegendary creature you control until end of turn, except it has myriad$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, target: 'otherOwnCreature', targetFilter: { nonlegendary: true }, mayTarget: true, effects: [{ k: 'mirrorMyriad' }] });
  else if (/^When ~ enters and whenever one or more creature tokens you control deal combat damage to a player, ~ becomes prepared$/.test(l)) triggers.push({ on: 'etb', effects: [{ k: 'prepare' }] }, { on: 'combatDamage', filter: { token: true }, once: true, effects: [{ k: 'prepare' }] });
  else if (isSpell && /^Create a token that's a copy of target creature you control\. That token gains haste until end of turn$/.test(l)) spell([{ k: 'copyToken', mods: {}, haste: true }], 'ownCreature');
  else if (isSpell && /^Exile the top four cards of your library in a face-down pile, then exile the top four cards of your library in a face-up pile\. An opponent chooses one of those piles\. Put that pile into your graveyard\. Look at the cards in the other pile\. You may cast a spell from among them without paying its mana cost\. Put the rest into your hand$/.test(l)) spell([{ k: 'piles' }, { k: 'pilePick' }]);
  else if (/^Whenever you cast an instant or sorcery spell with mana value 5 or greater from your hand, ~ becomes prepared$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, minSpellMv: 5, castFromHand: true, effects: [{ k: 'prepare' }] });
  else if (/^Whenever you cast an instant or sorcery spell with mana value 5 or greater, create a token that's a copy of ~$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, minSpellMv: 5, effects: [{ k: 'copySelf' }] });
  else if (/^\{2\}\{U\}: Creatures named ~ can't be blocked this turn$/.test(l)) activated.push({ tap: false, mana: cost(2, { U: 1 }), effects: [{ k: 'unblockNamed', name: def.name }] });
  else if (/^~ costs \{1\} less to cast for each instant and sorcery card in your graveyard$/.test(l)) def.selfReduce = { count: { of: 'graveyard', filter: INSTANTS }, per: 1 };
  else if (isSpell && /^For each opponent, create two 3\/3 blue and red Elemental creature tokens with flying that attack that opponent this turn if able\. They gain haste until end of turn$/.test(l)) spell([{ k: 'flocking' }]);
  else if (/^Whenever you cast an instant or sorcery spell, create a 1\/1 blue and red Elemental creature token\. If that spell's mana value is 5 or greater, create three of those tokens instead$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, xSpell: 'mv', effects: [{ k: 'ifX', min: 5, then: [elemental(3, 1)], otherwise: [elemental(1, 1)] }] });
  else if (/^Whenever you cast an instant or sorcery spell, ~ gets \+X\/\+0 until end of turn, where X is that spell's mana value$/.test(l)) triggers.push({ on: 'cast', filter: INSTANTS, xSpell: 'mv', effects: [{ k: 'pump', power: 0, toughness: 0, powerOnly: true, byX: 1 }] });
  else if (/^Whenever ~ attacks, exile up to one target instant or sorcery card from your graveyard and copy it\. You may cast the copy without paying its mana cost$/.test(l)) triggers.push({ on: 'attacks', target: 'ownGraveyardCard', targetFilter: INSTANTS, mayTarget: true, effects: [{ k: 'exileCopyCast' }] });
  else if (/^Whenever an opponent draws their second card each turn, you draw a card$/.test(l)) triggers.push({ on: 'oppDraw', cond: { theirSecondDraw: true }, effects: [{ k: 'draw', n: 1 }] });
  else if (/^At the beginning of combat on your turn, populate\. The token created this way gains haste\. Sacrifice it at the beginning of the next end step$/.test(l)) triggers.push({ on: 'combatStart', effects: [{ k: 'populate', temp: true }] });
  else if (/^If a triggered ability of a Shaman or another Wizard you control triggers, that ability triggers an additional time$/.test(l)) def.prodigyDouble = true;
  else if (/^If you casting or copying an instant or sorcery spell causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time$/.test(l)) def.veyranDouble = true;
  else if (/^Whenever a creature token you control deals combat damage to a player, draw a card$/.test(l)) triggers.push({ on: 'combatDamage', filter: { token: true }, effects: [{ k: 'draw', n: 1 }] });
  else if (isSpell && /^Create a token that's a copy of target permanent you control$/.test(l)) spell([{ k: 'copyToken', mods: {} }], 'ownPermanent');
  else if (/^\{2\}\{U\}, Sacrifice ~: When you next cast an instant or sorcery spell this turn, copy it for each time you've cast your commander from the command zone this game\. You may choose new targets for the copies$/.test(l)) activated.push({ tap: false, sacrifice: true, mana: cost(2, { U: 1 }), effects: [{ k: 'copyNextSpell' }] });
  else if (isSpell && /^Shuffle your library, then reveal cards from the top of it until you reveal a nonland card\. Exile that card and put the rest on the bottom of your library in a random order\. You may cast the exiled card without paying its mana cost$/.test(l)) spell([{ k: 'creativeTechnique' }]);
  else if (isSpell && /^Shuffle your library\. As many times as you choose, you may exile the top card of your library\. If the total mana value of the cards exiled this way is 13 or less, you may cast any number of spells from among those cards without paying their mana costs$/.test(l)) spell([{ k: 'calamity' }]);
  else if (/^Whenever ~ attacks or becomes the target of a spell, create a Treasure token$/.test(l)) for (const on of ['attacks', 'spellTargeted'] as const) triggers.push({ on, effects: [{ k: 'treasure', n: 1 }] });
  else if (/^Treasures you control have "\{T\}, Sacrifice (?:~|this token|this artifact): Add two mana of any one color\."$/.test(l)) def.richTreasures = true;
  else if (/^Whenever you cast a noncreature spell, create an X\/X red Dragon Illusion creature token with flying and haste, where X is the amount of mana spent to cast that spell\. Exile that token at the beginning of the next end step$/.test(l)) triggers.push({ on: 'cast', filter: { notType: 'creature' }, xSpell: 'spent', effects: [{ k: 'token', n: 1, power: 0, toughness: 0, ptX: true, name: 'Dragon Illusion', subtypes: ['Dragon', 'Illusion'], colors: ['R'], keywords: ['flying', 'haste'], exileStep: true }] });
  else if (/^Whenever a player casts an instant or sorcery spell that targets only ~, that player copies that spell for each other creature they control that the spell could target\. Each copy targets a different one of those creatures$/.test(l)) triggers.push({ on: 'onlyTargeted', effects: [{ k: 'mirrorwing' }] });
  else if (/^At the beginning of your upkeep, each player exiles cards from the top of their library until they exile a nonland card\. An opponent chooses a nonland card exiled this way\. You may cast up to two spells from among the other cards exiled this way without paying their mana costs$/.test(l)) triggers.push({ on: 'upkeep', effects: [{ k: 'plarggExile' }, { k: 'plarggPick' }] });
  else if (/^Whenever ~ attacks, for each creature token you control that entered this turn, create a tapped and attacking token that's a copy of that token\. At the beginning of the next end step, sacrifice those tokens$/.test(l)) triggers.push({ on: 'attacks', effects: [{ k: 'stormsinger' }] });
  else if (/^At the beginning of combat on your turn, create X tokens that are copies of another target creature you control, where X is one plus the number of instant and sorcery spells you've cast this turn\. They gain haste\. Exile them at the beginning of the next end step$/.test(l)) triggers.push({ on: 'combatStart', target: 'otherOwnCreature', effects: [{ k: 'copyToken', mods: { exileEnd: true }, haste: true, onePlus: { of: 'instantsCast' } }] });
  else if (isSpell && /^Add \{R\} for each card in target opponent's hand\. Until end of turn, you don't lose this mana as steps and phases end\. Exile ~ with three time counters on it$/.test(l)) {
    spell([{ k: 'refrain' }, { k: 'resuspend', time: 3 }], 'opponent');
    def.resolveTo = 'exile';
  } else if (isSpell && /^Exile target instant or sorcery card from your graveyard\. Creatures you control get \+X\/\+0 until end of turn, where X is that card's mana value\. Whenever a creature you control deals combat damage to a player this turn, copy the exiled card\. You may cast the copy without paying its mana cost$/.test(l)) spell([{ k: 'surge' }], 'ownGraveyardCard', INSTANTS);
  else if (isSpell && /^(?:Strive — )?~ costs \{2\}\{R\} more to cast for each target beyond the first$/.test(l)) def.strive = cost(2, { R: 1 });
  else if (isSpell && /^Choose any number of target creatures you control\. For each of them, create a token that's a copy of that creature, except it has haste\. Exile those tokens at the beginning of the next end step$/.test(l)) spell([{ k: 'twinflame' }], 'ownCreature');
  else if (isSpell && /^~ deals 6 damage to each of up to two target creatures and\/or planeswalkers$/.test(l)) def.spell = { effects: onEach(2, { k: 'damage', n: 6 }, false), extraTargets: more(2, { target: 'creatureOrWalker', kind: 'target creature or planeswalker', friendly: false, upTo: true }) };
  else if (/^Creature tokens you control have haste$/.test(l)) (def.anthems ??= []).push({ power: 0, toughness: 0, filter: { token: true }, keywords: ['haste'] });
  else if (/^At the beginning of combat on your turn, create a 2\/1 blue Phyrexian Myr artifact creature token\. Then you may choose a token you control\. If you do, each other token you control becomes a copy of that token$/.test(l)) triggers.push({ on: 'combatStart', effects: [{ k: 'token', n: 1, power: 2, toughness: 1, name: 'Phyrexian Myr', subtypes: ['Phyrexian', 'Myr'], artifact: true, colors: ['U'] }, { k: 'brudiclad' }] });
  else if (/^Artifacts you control have "\{T\}: Add one mana of any color\. Spend this mana only to cast an instant or sorcery spell\."$/.test(l)) def.artifactSpellMana = true;
  else if (isSpell && /^~ deals 4 damage divided as you choose among any number of targets\. Tap two target permanents\. Create a 4\/4 blue and red Elemental creature token\. Draw two cards$/.test(l)) def.spell = { effects: [{ k: 'divide', n: 4, max: 4, any: true, walkers: true, players: true }, ...onEach(2, { k: 'tapTarget' }, false), elemental(1, 4), { k: 'draw', n: 2 }], extraTargets: more(2, { target: 'permanent', kind: 'target permanent to tap', friendly: false }) };
  else if (isSpell && /^\{U\/R\}\{U\/R\}, Discard ~: Create a Treasure token$/.test(l)) activated.push({ tap: false, fromHand: true, mana: { generic: 0, hybrid: [['U', 'R'], ['U', 'R']] }, effects: [{ k: 'treasure', n: 1 }] });
  else if (isLand && /^\{T\}: Put a \+1\/\+1 counter on target creature\. Activate only as a sorcery and only if you've cast an instant or sorcery spell this turn$/.test(l)) activated.push({ tap: true, sorcery: true, cond: { instantCast: true }, target: 'creature', effects: [{ k: 'counters', n: 1 }] });
  else if (isLand && /^\{U\}\{R\}: Until end of turn, ~ becomes a 2\/1 blue and red Elemental creature with "During your turn, (?:~|this creature) has first strike\." It's still a land$/.test(l)) activated.push({ tap: false, mana: cost(0, { U: 1, R: 1 }), effects: [{ k: 'animate', power: 2, toughness: 1, types: ['Elemental'], colors: ['U', 'R'], keywords: [], yourTurnKeywords: ['firstStrike'] }] });
  else if (isSpell && /^Return six target nonland permanents to their owners' hands$/.test(l)) def.spell = { target: 'permanent', targetFilter: { notType: 'land' }, effects: onEach(5, { k: 'bounce' }), extraTargets: more(5, { target: 'permanent', targetFilter: { notType: 'land' }, kind: 'target nonland permanent', friendly: false }) };
  else if (isSpell && /^Exile target artifact or creature\. Its controller creates a 4\/4 blue and red Elemental creature token$/.test(l)) spell([{ k: 'tokenForTarget', name: 'Elemental', power: 4, toughness: 4, colors: ['U', 'R'] }, { k: 'exile' }], 'permanent', { or: [ARTIFACT, { type: 'creature' }] });
  else if (/^~ gets \+1\/\+0 for each artifact you control$/.test(l)) (def.anthems ??= []).push({ power: 1, toughness: 0, self: true, perCount: { of: 'permanents', filter: ARTIFACT } });
  else if (isSpell && /^Retrace$/.test(l)) def.retrace = true;
  else if (isSpell && /^~ deals X damage to each creature and planeswalker your opponents control, where X is the number of spells you've cast this turn$/.test(l)) spell([{ k: 'torrent' }]);
  else if (/^\{2\}, Return ~ to its owner's hand: Copy target instant or sorcery spell you control\. You may choose new targets for the copy$/.test(l)) activated.push({ tap: false, returnSelf: true, mana: cost(2), target: 'ownInstantSpell', effects: [{ k: 'copyTargetSpell' }] });
  else if (isLand && /^~ enters tapped unless you control three or more other Islands$/.test(l)) def.entersTappedUnless = { otherSubtype: { name: 'Island', n: 3 } };
  else if (isLand && /^When ~ enters untapped, you may put target instant or sorcery card from your graveyard on top of your library$/.test(l)) triggers.push({ on: 'etb', cond: { untapped: true }, target: 'ownGraveyardCard', targetFilter: INSTANTS, mayTarget: true, effects: [{ k: 'topFromGy' }] });
  else return false;
  return true;
}
