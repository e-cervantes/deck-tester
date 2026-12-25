import type { Activated, CardDef, CardFilter, Color, Cost, Effect, ManaSource, TargetSpec, Trigger } from '../engine';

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
const cost = (generic: number, colors: Partial<Record<Color, number>> = {}): Cost => ({ generic, ...colors });

/** Effect texts of the same decks that are used inside modes and triggers. */
export function strixhavenEffect(text: string): { target?: TargetSpec; targetFilter?: CardFilter; effects: Effect[] } | null {
  const t = text.trim().replace(/\.$/, '');
  if (/^Permanents you control gain indestructible until end of turn$/i.test(t)) return { effects: [{ k: 'indestructibleAll' }] };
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
  else return false;
  return true;
}
