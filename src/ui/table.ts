import { creatureStats, isCreature, namedCounters, type CardDef, type Effect, type FreeCast, type GameObject, type GameState, type PendingUpTo, type UpToGoal } from '../engine';
import { abilityText, costText } from './describe';

export type Stack = { o: GameObject; n: number; ids: number[] };

/** Only interchangeable basic lands share a tile. Preserve battlefield order and every target id. */
export function landStacks(lands: GameObject[], separate: (id: number) => boolean): Stack[] {
  const result: Stack[] = [];
  const groups = new Map<string, Stack>();
  for (const o of lands) {
    const group = o.def.basic && !o.counters && !o.minus && !o.shield && !separate(o.id);
    const key = o.def.name + (o.tapped ? ':tapped' : ':ready');
    const existing = group && groups.get(key);
    if (existing) {
      existing.ids.push(o.id);
      existing.n++;
    } else {
      const stack = { o, n: 1, ids: [o.id] };
      result.push(stack);
      if (group) groups.set(key, stack);
    }
  }
  return result;
}

/** Limit the arc even when a draw spell gives the player a very large hand. */
export function handOffset(index: number, count: number) {
  const half = (count - 1) / 2;
  const t = (index - half) / Math.max(3, half);
  return { angle: t * 9, drop: t * t * 10 };
}

/** Hidden exile cards must not leak names through preview, keyboard focus or image requests. */
export function visibleExile(o: GameObject, viewer: number, stashController?: number) {
  if (o.faceDown !== undefined) return o.faceDown === viewer;
  if (o.foretold !== undefined) return o.owner === viewer;
  if (stashController !== undefined) return stashController === viewer || o.impulse?.by === viewer;
  return o.impulse?.by === undefined || o.owner === viewer || o.impulse.by === viewer;
}

/** Keep copies together in first-seen order, without merging their actions or target IDs. */
export function groupCopies(stacks: Stack[]): Stack[] {
  const groups = new Map<string, Stack[]>();
  for (const stack of stacks) {
    const name = stack.o.def.name;
    const copies = groups.get(name);
    if (copies) copies.push(stack);
    else groups.set(name, [stack]);
  }
  return [...groups.values()].flat();
}

/** What a generic 'cards' ask is for, by its goal. */
const CARDS_PROMPTS: Partial<Record<UpToGoal, string>> = {
  celes: 'Discard the cards you choose from your hand, then draw that many.',
  throw: 'You may sacrifice another nonland permanent. If you do, draw two cards and each opponent loses life equal to its mana value.',
  rejoin: 'Choose a creature card in their graveyard that no one has chosen yet. Each chosen card returns to the battlefield.',
  tragic: 'Choose the permanent of this kind this player keeps. Every other nonland permanent is sacrificed.',
  espers: 'You may choose a creature card exiled this way. You create a token copy of it that is an artifact, not a creature.',
  coinExile: 'Exile two creature cards from your graveyard. An opponent chooses one to put on the bottom of your library; the other returns tapped.',
  coinPick: 'Choose the card that goes to the bottom of its owner\'s library. The other returns to the battlefield tapped.',
  blueMage: 'You may exile an instant or sorcery card from the defending player\'s graveyard and pay {3} to cast a copy of it.',
  dig: 'Choose the cards to put into your hand. The rest go to the bottom of your library.',
  herb: 'You may sacrifice a creature. It returns to the battlefield with three +1/+1 counters.',
  wakandaField: 'Choose a permanent card to put onto the battlefield with an indestructible counter.',
  wakandaHand: 'Choose a permanent card to put into your hand. The rest go to your graveyard.',
  tchaka: 'You may put an artifact or land card milled this way into your hand.',
  communion: 'Choose another permanent card from your graveyard to return to your hand.',
  heroToField: 'You may put the card you choose from your hand onto the battlefield.',
  witch: 'You may cast the card you choose without paying its mana cost.',
  westCoast: 'You may cast the Hero you choose without paying its mana cost.',
  indestructible: 'The permanents you choose gain indestructible until end of turn.',
  uhura: 'You may cast an instant or sorcery card exiled this way without paying its mana cost. The rest go to the bottom of that library.',
  ponderOrder: 'Put the cards back in the order you choose. The first card you choose ends on top.',
  satyr: 'You may put a land card into your hand. The rest go to your graveyard.',
  botany: 'Exile a card from your graveyard.',
  botanyOwn: 'You may exile a card from your graveyard. It can be cast while it stays exiled.',
  gift: 'Choose the creature card to assimilate. The others go to the bottom of their libraries.',
  sevenCharge: 'You may put two charge counters on the artifact you choose.',
  hideaway: 'Choose the card to exile face down. The rest go to the bottom of your library.',
  regrow: 'Choose the card to return from your graveyard to your hand.',
  myr: 'Tap the untapped Myr you choose. This creature gets +X/+0 and deals X damage to what it attacks, where X is the number of Myr tapped.',
  phaseOut: 'Any number of the nonland permanents you control phase out until your next turn.',
  flicker: 'Choose the second target. It is exiled and returns at the next end step.',
  untapLands: 'Untap the lands you choose.',
  expressiveHand: 'Choose the card to put into your hand. Next you choose the one to exile; the last goes to the bottom.',
  expressiveExile: 'Choose the card to exile. You may play it this turn. The other goes to the bottom of your library.',
  genesis: 'Put any number of these permanent cards onto the battlefield. The rest go to your hand.',
  freePick: 'You may cast the spell you choose from your hand without paying its mana cost.',
  meteor: 'Choose the artifact or land to destroy.',
  reattach: 'Choose the Aura and Equipment cards to return attached to that creature.',
  take: 'You may put the card you choose into your hand. The rest go to the bottom of your library in a random order.',
  takeField: 'You may put the creature card you choose onto the battlefield. The rest go to the bottom of your library in a random order.',
  grab: 'Attach the Equipment you choose to this creature.',
  attachTo: 'You may attach the Equipment you choose.',
  shuriken: 'Choose the creature to tap. The equipped creature gets a +1/+1 counter for each point of power it is behind.',
  unstash: 'Put an exiled card into its owner\'s graveyard. A land makes a Treasure; another card makes a 2/2 Rogue.',
  gyExile: 'Exile the graveyards of the players you choose.',
  pumpPick: 'Choose the creatures that get the bonus until end of turn.',
  returnOwn: 'Choose the land you control to return to its owner\'s hand.',
  bontu: 'Sacrifice any number of other permanents. You draw that many cards.',
  dragonAttack: 'You may put the Dragon you choose onto the battlefield tapped and attacking.',
  destroyOne: 'Choose the artifact to destroy.',
  valigarmanda: 'Exile an instant or sorcery card from this graveyard.',
  tokenCopy: 'Choose the token to copy.',
  bounceOwn: 'Your creatures tied for the greatest mana value: choose the one to return to its owner\'s hand.',
  sacOne: 'Choose the artifact you sacrifice.',
  krile: 'You may return the creature card you choose to your hand (once each turn).',
  chargeShip: 'Put the charge counters on up to one Spacecraft.',
  spacecraft: 'Put up to one Spacecraft card from your hand or graveyard onto the battlefield.',
  commander: 'Choose the commander to put into your hand.',
  delve: 'Delve: choose the cards to exile from your graveyard. Each pays for {1}, and your lands and other mana pay for the rest.',
  convoke: 'Convoke: choose the creatures to tap for this spell.',
  improvise: 'Improvise: choose the artifacts to tap for this spell.',
  bottomOrder: 'These cards go to the bottom of your library. Choose them in the order you want: the first one ends lowest. Choose none to leave them as they are.',
  plusCost: 'Cost: choose the creature to remove a +1/+1 counter from.',
  proliferate: 'Proliferate: each permanent or player you choose gets another counter of each kind already there.',
  double: 'Double the number of each kind of counter on the permanents you choose.',
  costSac: 'Choose what to sacrifice.',
  gyEach: 'Exile a card from your graveyard.',
  becomeLeft: 'This creature may become a copy of the card you choose until end of turn.',
  aoField: 'Put any number of these cards onto the battlefield, up to total mana value 4. The rest go to the bottom of your library in a random order.',
  exilePlay: 'You may exile one of the discarded cards. You may cast it this turn.',
  costReturn: "Cost: choose the artifact to return to its owner's hand.",
  costTap: 'Cost: choose what to tap.',
  costUntap: 'Cost: choose the tapped creatures to untap.',
  costDiscard: 'Retrace: choose the land card to discard.',
  populate: 'Populate: choose the creature token to copy.',
  tokenModel: 'You may choose a token you control. Each other token you control becomes a copy of it.',
  castAmong: 'You may cast a spell from among these exiled cards without paying its mana cost.',
  plarggPick: "Choose the nonland card its caster can't cast. They may cast up to two of the others for free.",
  auraHost: 'This Aura enters the battlefield without being cast: choose what it enchants.',
  annihilate: 'Annihilator: choose the permanents you sacrifice.',
  benthic: 'Choose a creature of this player. You will create a copy of one of the chosen creatures, as big as all of them together.',
  benthicModel: 'Choose the creature to copy. The token is a colorless Eldrazi with the total power and toughness of the chosen creatures.',
  aberration: 'Sacrifice any number of these creatures (base power or toughness 1 or less). You create a 4/4 flying, vigilant Eldrazi Angel for each.',
  switchPT: 'Switch the power and toughness of the creatures you choose until end of turn.',
  monument: 'Choose the creature you sacrifice.',
  sower: 'Put any number of these exiled land cards onto the battlefield under your control.',
  process: "Choose two exiled cards to put into their owners' graveyards. Then the target spell is countered.",
  handBottom: 'Choose a card from your hand to put on the bottom of your library.',
  urPick: 'You may cast one of the cards this player milled without paying its mana cost.',
  fofSplit: 'Choose the cards of the first pile. The others are the second pile. The caster puts one pile into their hand and the other into their graveyard.',
  blight: 'Blight: choose the creature of yours that gets the -1/-1 counters.',
  minusUpTo: 'Choose the creatures that get a -1/-1 counter, or none.',
  tillLand: 'You may put a land card from your hand or graveyard onto the battlefield tapped.',
  stripAny: 'Choose the permanents to remove counters from. You draw a card and lose 1 life for each counter removed.',
  amassPick: 'Amass: choose the Army that gets the +1/+1 counters.',
  empowerPick: 'Empower: choose the Jace token that gets the loyalty counters.',
  epiphany: 'Choose the cards to discard. You create a 1/1 flying Spirit for each card type among them.',
  spoutsTop: 'Choose the attacking creatures you put on top of your library, in order: the first ends on top. The others go to the bottom.',
  invocation: 'You may cast one of these revealed cards without paying its mana cost. The rest go to the bottom of your library in a random order.',
  esix: 'You may choose a creature. The tokens you are creating are copies of it instead. Choose none to create them as they are.',
  empathy: 'Choose the creature that gets the +1/+1 counter.',
  loreExile: 'Choose the instant or sorcery card to exile from your graveyard. Its mana value is this creature\'s power and toughness.',
  devilsPick: 'Choose an instant or sorcery card from your graveyard to exile. The player who controls the ability may cast a copy of it.',
  radiantOrder: 'A copy is made for each of these. The copies resolve in the order you choose; the ones you leave out come after.',
  pileCast: 'You may cast a spell from this pile without paying its mana cost. The rest go to your hand.',
};

/** "You may" effects whose own words need more than the ability text. */
const MAY_DO: Partial<Record<Effect['k'], [text: string, yes: string]>> = {
  claimDead: ['Put the creature that died onto the battlefield under your control?', 'Take it'],
  regrow: ['Return the target card from your graveyard to your hand? You may do this once each turn.', 'Return it'],
  returnBlast: ['Exile this card from your graveyard? If you do, it deals 5 damage to each creature.', 'Exile it'],
  process: ["Put two exiled cards your opponents own into their owners' graveyards? If you do, the target spell is countered.", 'Counter the spell'],
  counterForCard: ['Remove a +1/+1 counter from this to draw a card?', 'Remove it and draw'],
  graft: ['Move a +1/+1 counter from this onto the creature that entered?', 'Move the counter'],
  terastodon: ['Destroy the permanents you chose? The controller of each one creates a 3/3 Elephant for it.', 'Destroy them'],
  witsDraw: ['Draw cards equal to its power? If you do, you discard two cards.', 'Draw, then discard'],
  tanazir: ["Until end of turn, your other creatures' base power and toughness become equal to this creature's power and toughness?", 'Change them'],
  titanDraw: ['Draw a card for each creature you control that shares a creature type with this one? If you do, you discard a card.', 'Draw'],
  exileDiscarded: ['Exile the card you discarded with this permanent?', 'Exile it'],
  redrawHand: ['Put your hand on the bottom of your library, then draw as many cards?', 'Replace my hand'],
  animateSelf: ['Make this an artifact creature until end of turn?', 'Animate it'],
  fantasticar: ['Sacrifice this to create four 4/4 Constructs with flying and haste?', 'Sacrifice it'],
  attachToSubject: ['Attach this to the legendary creature that entered?', 'Attach it'],
  returnAttacking: ['Return this card from your graveyard to the battlefield tapped and attacking?', 'Return it'],
  furiousRise: ['Exile the top card of your library? You may play it until you exile another card with this.', 'Exile it'],
  beholdTreasure: ['Behold a Dragon (one you control or in your hand) to create a Treasure?', 'Behold'],
  libraryThird: ["Put this into its owner's library third from the top?", 'Put it there'],
  topLandIn: ['The top card of your library is a land. Put it onto the battlefield tapped?', 'Put it there'],
  topToHand: ['The top card of your library is of the chosen type. Reveal it and put it into your hand?', 'Take it'],
  enchantPlayer: ['Attach this to the player who attacks you?', 'Attach it'],
  countersAllX: ['Put that many +1/+1 counters on each creature you control? You may do this once each turn.', 'Put counters'],
  gainColors: ["Gain 1 life for each of the spell's colours? You may do this once each turn.", 'Gain life'],
  demonstrate: ['Demonstrate: copy this spell? If you do, an opponent you choose copies it too.', 'Copy it'],
  copySpell: ['Copy the spell? You may choose new targets for the copy.', 'Copy it'],
  loreCast: ['Sacrifice this? If you do, you may cast the card exiled with it without paying its mana cost.', 'Sacrifice it'],
  uriangerLook: ['Exile the top card of your library with this?', 'Exile it'],
  catchUpPlains: ['An opponent controls more lands than you. Search your library for a Plains and put it onto the battlefield tapped?', 'Search'],
  copyIfGy: ['Copy this spell? The copy may have a new target.', 'Copy it'],
  toHandSelf: ['Return this card from your graveyard to your hand?', 'Return it'],
  belanna: ['Reveal the top card of your library? If it is an artifact, you draw a card. Otherwise she gets two +1/+1 counters.', 'Reveal it'],
};

function mayDoPrompt(ask: Partial<Pick<PendingUpTo, 'resume' | 'skipAll'>>, names: readonly string[] = []): { text: string; yes: string; no: string } {
  const effects = ask.resume?.item.ability.effects ?? [];
  const e = effects[ask.resume?.next ?? 0];
  if (!e) return { text: 'Do it?', yes: 'Yes', no: 'No' };
  const own = MAY_DO[e.k];
  if (e.k === 'payLifeDraw') {
    const x = ask.resume?.item.x ?? 0;
    return { text: `Pay ${x} life to draw ${x} card${x === 1 ? '' : 's'}?`, yes: `Pay ${x} life`, no: "Don't pay" };
  }
  if (own) return { text: `${own[0]}${e.k === 'copySpell' && e.once ? ' You may do this once each turn.' : ''}`, yes: own[1], no: "Don't" };
  // "You may have that player lose 1 life" (Suture Priest): say which player.
  const target = ask.resume?.item.target;
  if (e.k === 'lose' && e.who === 'target' && target?.t === 'player') {
    const who = names[target.id] ?? 'that player';
    return { text: `Make ${who} lose ${e.n} life?`, yes: `${who} loses ${e.n} life`, no: "Don't" };
  }
  // The rest of the ability depends on it ("if you do"): say all of it.
  const said = abilityText({ effects: (ask.skipAll ? effects.slice(ask.resume?.next ?? 0) : [e]).map((x) => ({ ...x, may: undefined })) as Effect[] });
  return { text: `${said.charAt(0).toUpperCase()}${said.slice(1).replace(/\.$/, '')}?`, yes: 'Yes', no: "Don't" };
}

/** What a 'play' ask with a free cast says: where the card goes when it isn't cast. */
export function freeCastPrompt(free: FreeCast, name: string): { text: string; no: string } {
  const else_ = { exile: 'it stays in exile', hand: free.from === 'hand' ? 'it stays in your hand' : 'it goes to your hand', draw: 'you draw it', bottom: 'it goes to the bottom of the library', graveyard: 'it stays in the graveyard' }[free.no];
  const no = { exile: "Don't cast it", hand: free.from === 'hand' ? "Don't cast it" : 'Put it into my hand', draw: 'Draw it', bottom: 'Put it on the bottom', graveyard: "Don't cast it" }[free.no];
  const what = free.life ? `You may cast ${name} by paying ${free.life} life instead of its mana cost` : free.copy ? (free.pay ? `You may pay {${costText(free.pay).split(' ').join('}{')}} to cast a copy of ${name}` : `You may cast a copy of ${name} without paying its mana cost`) : `You may cast ${name} without paying its mana cost`;
  return { text: `${what}. If you don't, ${else_}.${free.copier !== undefined ? ' If you do, an opponent copies it; if you don\'t, they draw a card.' : ''}${free.loseMv ? ' Its owner loses life equal to its mana value.' : ''}`, no };
}

/** The question a yes/no ('may') ask puts, by its goal. */
export function mayPrompt(ask: Pick<PendingUpTo, 'goal' | 'n' | 'damage'> & Partial<Pick<PendingUpTo, 'resume' | 'zone' | 'skipAll'>>, names?: readonly string[]): { text: string; yes: string; no: string } {
  switch (ask.goal) {
    case 'mayDo': return mayDoPrompt(ask, names);
    case 'toField': return { text: `Put the card onto the battlefield? Otherwise it goes to your hand.`, yes: 'Onto the battlefield', no: 'Into my hand' };
    case 'scholar': return { text: 'An opponent controls more lands than you. Put the Plains onto the battlefield tapped? Otherwise it goes to your hand.', yes: 'Onto the battlefield', no: 'Into my hand' };
    case 'wheel': return { text: `Discard your hand and draw ${ask.n} cards?${ask.damage ? ` If you do, you take ${ask.damage} damage (unless you cast it).` : ''}`, yes: 'Discard and draw', no: 'Keep my hand' };
    case 'lumpkin': return { text: "Draw a card? If you do, you can't attack this player during your next turn.", yes: 'Draw', no: "Don't draw" };
    case 'spockLand': return { text: 'Put the revealed land onto the battlefield tapped? Otherwise you draw it.', yes: 'Put it onto the battlefield', no: 'Draw it' };
    case 'ponderShuffle': return { text: 'Shuffle your library? Otherwise you put the three cards back in any order.', yes: 'Shuffle', no: 'Put them back' };
    case 'replicate': return { text: 'Pay replicate {2}{U} to copy the spell?', yes: 'Pay and copy', no: "Don't pay" };
    case 'gearhulk': return { text: 'Let the caster draw three cards? If not, they mill three cards and you take damage equal to the total mana value of those cards.', yes: 'Let them draw', no: 'Take the damage' };
    case 'graha': return { text: `Pay ${ask.n} life to create a 1/1 Hero token with ${ask.n} +1/+1 counters?`, yes: `Pay ${ask.n} life`, no: "Don't pay" };
    case 'revealLand': return { text: 'Reveal a card from your hand so this land enters untapped?', yes: 'Reveal', no: 'Enter tapped' };
    case 'throughDamage': return { text: "This creature is blocked. Assign its combat damage as though it weren't blocked? Otherwise it deals its damage to its blockers.", yes: 'Hit what it attacks', no: 'Hit the blockers' };
    case 'echo': return { text: 'Pay the echo cost? If you don\'t, you sacrifice it.', yes: 'Pay echo', no: 'Sacrifice it' };
    case 'newTargets': return { text: 'Choose new targets for the copy? Otherwise it keeps the same ones.', yes: 'New targets', no: 'Keep the targets' };
    case 'calamity': return { text: `Exile the top card of your library? The exiled cards have a total mana value of ${ask.n}. At 13 or less you may cast any of them for free; above 13, none.`, yes: 'Exile another', no: ask.n > 13 || !ask.n ? 'Stop' : 'Stop and cast' };
    case 'jacePay': return { text: "Pay {2}? If you don't, your creatures can't attack that player's Jaces this turn.", yes: 'Pay {2}', no: "Don't pay" };
    case 'clashBottom': return { text: 'Clash: put the card you revealed on the bottom of your library? Otherwise it stays on top.', yes: 'Bottom', no: 'Keep it on top' };
    case 'commandZone': return { text: `Put your commander into the command zone? Otherwise it stays in ${ask.zone === 'exile' ? 'exile' : `your ${ask.zone ?? 'graveyard'}`}.`, yes: 'Command zone', no: 'Leave it there' };
    case 'payTrigger': return { text: `Pay ${ask.resume?.item.ability.pay ? `{${costText(ask.resume.item.ability.pay).split(' ').join('}{')}}` : 'the cost of this ability'}? It does nothing if you don't.`, yes: 'Pay', no: "Don't pay" };
    default: return { text: 'Do it?', yes: 'Yes', no: 'No' };
  }
}

/** A seat's commanders: two for a deck with partners. */
export function commandersOf(commanders: (CardDef | CardDef[] | undefined)[] | undefined, seat: number): CardDef[] {
  const c = commanders?.[seat];
  return c ? (Array.isArray(c) ? c : [c]) : [];
}

/** The question a 'name' ask puts, by its goal. */
export function namePrompt(goal: UpToGoal | undefined, subject?: string): string {
  switch (goal) {
    case 'voteTime': return 'For each past vote the caster mills a card, and each of their opponents takes damage equal to its mana value. For each present vote the caster exiles their top card and may play it.';
    case 'poolColor': return 'Choose the colour of the mana.';
    case 'poolMix': return 'Choose the colours of the mana.';
    case 'riot': return 'It enters with your choice of a +1/+1 counter or haste.';
    case 'chosen': return subject ? `Choose as ${subject} resolves.` : 'Choose for this permanent as it enters.';
    case 'readAhead': return "Read ahead: choose the chapter this Saga starts on. Skipped chapters don't trigger.";
    case 'counterAbility': return 'Choose the ability to counter.';
    case 'hypothesis': return 'You may put a +1/+1 counter on a creature. After that you choose odd or even, and each creature with such power returns to its owner\'s hand.';
    case 'discord': return 'Choose odd or even. Creatures with a mana value of that kind can\'t block this turn (0 is even).';
    case 'obliterate': return 'Choose a color. Each of your permanents is exiled unless it is colorless or only the color you choose.';
    case 'parity': return 'Choose odd or even. Each creature with power of that kind returns to its owner\'s hand (0 is even).';
    case 'doublePlus': return 'Double the number of +1/+1 counters on any number of these creatures.';
    case 'redirect': return `Choose what ${subject ?? 'the creature'} attacks.`;
    case 'demonstrateTo': return 'Demonstrate: choose the opponent who also copies the spell.';
    case 'giftTo': return 'Gift: choose the opponent who draws a card.';
    case 'drawUpTo': return 'You may draw up to two cards.';
    case 'myriad': return 'Myriad: choose what the token copy attacks, or make no token.';
    case 'whichOpp': return 'Choose the opponent who makes the choice.';
    case 'dackTo': return `Choose the opponent who gains control of ${subject ?? 'this creature'}. Each creature goes to a different one.`;
    case 'fofPick': return 'Choose the pile that goes to your hand. The other goes to your graveyard.';
    case 'pilePick': return 'Choose the pile that goes to its owner\'s graveyard. They may cast a spell from the other pile for free, and the rest go to their hand.';
    case 'dinoAttack': return 'Choose what the Dinosaur attacks.';
    case 'stormsinger': return 'Choose what the copy of this token attacks.';
    case 'copyTrigger': return 'Choose the triggered ability to copy.';
    case 'counterKind': return 'Choose the kind of counter to remove.';
    case 'stripKind': return `Choose how many counters to remove from ${subject ?? 'this permanent'}.`;
    case 'clashWith': return 'Clash: choose the opponent who reveals a card with you. The higher mana value wins.';
    case 'moveKind': return 'Choose the kind of counter to move.';
    case 'moveCount': return 'Choose how many counters to move.';
    case 'triadColor': return 'You add one mana. Choose its colour.';
    case 'triggerOrder': return 'These abilities of yours triggered at the same time. Choose the order in which they resolve.';
    case 'finaleZone': return 'Your library is shuffled only if you search it.';
    case 'chekov': return 'Until your next upkeep, when you would draw a card:';
    default: return 'Choose one.';
  }
}

/** What a copy choice does, with the card's own exceptions: everything else is copied, the name and "legendary" too. */
export function copyPrompt(ask: Pick<PendingUpTo, 'sourceName' | 'copyMods' | 'keepName' | 'copyTemp'>): string {
  const m = ask.copyMods;
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const but = [
    (m?.name || ask.keepName) && 'it keeps its own name',
    m?.legendary && 'it is legendary',
    m?.nonLegendary && "it isn't legendary",
    m?.addTypes?.length && `it is also a ${m.addTypes.join(' ')}`,
    (m?.addKeywords?.length || ask.keepName) && `it has ${list(ask.keepName ? ['vigilance', 'this ability'] : m!.addKeywords!)}`,
    m?.plusCounter && 'it gets an extra +1/+1 or loyalty counter',
    m?.dynamicPT?.of === 'namedLands' && 'its power and toughness are the number of differently named lands you control',
  ].filter((x): x is string => !!x);
  return `${ask.sourceName} can become a copy of the one you choose${ask.copyTemp ? ' until end of turn' : ''}.${m?.name || ask.keepName ? '' : ' It copies the name too.'}${but.length ? ` But ${list(but)}.` : ''}`;
}

/** What tells two permanents with one name apart: the card, a token, or something that became a copy. */
export function origin(c: GameObject): string {
  const theirs = c.realOwner !== undefined && c.realOwner !== c.owner;
  if (c.isCommander) return theirs ? "another player's commander" : 'your commander';
  if (c.baseDef && c.def.id !== 'manifest' && !c.mutated && c.baseDef.id !== c.def.id) return `${c.baseDef.name} as a copy${c.mirror ? ' until end of turn' : ''}`;
  return c.isToken ? 'token' : theirs ? "another player's card" : 'the card';
}

export function mobilePrompt(ask: Pick<PendingUpTo, 'what' | 'zone' | 'tapped' | 'bonus' | 'farragut'> & { goal?: UpToGoal; n?: number }): string {
  switch (ask.what) {
    case 'cards': return ask.goal === 'populate' && ask.n ? 'Populate: choose the creature token to copy. The new token has haste, and you sacrifice it at the next end step.' : ask.goal === 'spread' ? `${ask.n ?? 0} damage to each target you choose.` : (ask.goal && CARDS_PROMPTS[ask.goal]) ?? 'Choose the cards.';
    case 'goad': return 'Goad the creatures you choose.';
    case 'exile': return 'Exile the cards you choose.';
    case 'tap': return 'Tap the permanents you choose.';
    case 'untap': return 'Untap the permanents you choose.';
    case 'assimilate': return 'Assimilate the card you choose from a graveyard or exile.';
    case 'endCombat': return 'End the combat phase? Attackers and blockers leave combat, and every spell and ability on the stack is exiled.';
    case 'reselect': return 'Choose up to two attacking creatures. Then choose what each one attacks instead.';
    case 'putBack': return 'Brainstorm: choose two cards from your hand to put back on top of your library. The second one you choose ends on top.';
    case 'search': return ask.goal === 'finale' ? 'Choose a creature card to put onto the battlefield.' : 'Choose a basic land card or Starship Enterprise from your library or graveyard to put into your hand.';
    case 'legend': return 'Legend rule: you control two or more legendary permanents with the same name. Choose the one to keep; the others go to the graveyard.';
    case 'sacThen': return 'You may sacrifice a creature to continue this effect. Choose none to skip it.';
    case 'toBattlefield': return [
      `Put the chosen cards from your ${ask.zone ?? 'hand'} onto the battlefield${ask.tapped ? ' tapped' : ''}.`,
      ask.bonus && `Each gets ${ask.bonus} extra counter${ask.bonus === 1 ? '' : 's'} (+1/+1 for creatures, charge for noncreature Spacecraft).`,
      ask.farragut && 'They gain haste. At the next end step, put them on the bottom of the library and draw a card for each returned this way.',
    ].filter(Boolean).join(' ');
    default: return '';
  }
}

/** The printed line of a Saga's chapter (from 0), without its number; '' when the card's text has none. */
export function chapterText(text: string | undefined, k: number): string {
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  for (const line of (text ?? '').split('\n')) {
    const m = /^([IV]+(?:, [IV]+)*) — (.*)$/.exec(line);
    if (m && m[1]!.split(', ').includes(numerals[k] ?? '')) return m[2]!;
  }
  return '';
}

/** Redact first so neither search matches nor thumbnails reveal a hidden identity. */
export function zoneResults(cards: GameObject[], visible: (card: GameObject) => boolean, query: string) {
  const term = query.trim().toLowerCase();
  return cards.map(card => visible(card) ? card : null).reverse().filter(card =>
    !term || (card && [card.def.name, card.def.typeLine ?? card.def.type].some(s => s.toLowerCase().includes(term))));
}

/** Asks whose order matters: the sheet numbers the cards in the order they are ticked. */
export function ordered(ask: Pick<PendingUpTo, 'what' | 'goal'>): boolean {
  return ask.goal === 'bottomOrder' || ask.goal === 'ponderOrder' || ask.goal === 'spoutsTop' || ask.goal === 'radiantOrder' || ask.what === 'putBack';
}

const COLOR_LETTERS: Record<string, string> = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

/** The mana letter an option of a 'name' ask stands for ("blue", "all blue"), to draw it in its colour. */
export function optionColor(label: string): string | undefined {
  return COLOR_LETTERS[label.toLowerCase().replace(/^all /, '')];
}

/** What tells a card on a choice sheet apart from the next one: size or type, zone, owner, counters, attachments, tapped. */
export function choiceDetails(gs: GameState, c: GameObject, viewer: number, names: string[]): string {
  const onField = gs.players.some((p) => p.battlefield.includes(c.id));
  const out: string[] = [];
  if (isCreature(c)) out.push(creatureStats(gs, c).join('/'));
  else out.push(onField && c.def.type === 'planeswalker' ? `planeswalker · loyalty ${c.loyalty}` : c.def.type);
  const whose = c.owner === viewer ? '' : names[c.owner] ?? '';
  if (!onField) {
    const holder = gs.players.find((p) => p.graveyard.includes(c.id) || p.hand.includes(c.id) || p.command.includes(c.id));
    if (holder) out.push(holder.graveyard.includes(c.id) ? 'graveyard' : holder.hand.includes(c.id) ? 'hand' : 'command zone');
    else if (gs.players.some((p) => p.exile.includes(c.id))) out.push('exile');
  }
  if (whose) out.push(whose);
  if (onField) {
    if (c.counters) out.push(`${c.counters} ${c.def.saga && !isCreature(c) ? 'lore' : '+1/+1'} counter${c.counters === 1 ? '' : 's'}`);
    const named = namedCounters(c);
    if (named) out.push(`${named.count} ${named.kind} counter${named.count === 1 ? '' : 's'}`);
    const worn = Object.values(gs.objects).filter((o) => o.attachedTo === c.id).map((o) => o.def.name);
    if (worn.length) out.push(`with ${worn.join(', ')}`);
    if (c.tapped) out.push('tapped');
  }
  return out.join(' · ');
}

/**
 * Proliferate may choose any permanent or player with a counter, opponents' too (701.34a). When it does, each
 * owner's cards get a heading; this is the one above the row at `at`, if a new group starts there.
 */
export function groupHeading(gs: GameState, ask: { goal?: UpToGoal; left: number[] }, at: number, viewer: number, names: string[]): string | undefined {
  if (ask.goal !== 'proliferate') return undefined;
  const group = (id: number) => (id < 0 ? 'players' : gs.objects[id]!.owner);
  if (ask.left.every((id) => group(id) === viewer)) return undefined;
  const here = group(ask.left[at]!);
  if (at > 0 && group(ask.left[at - 1]!) === here) return undefined;
  if (here === 'players') return 'Players';
  return here === viewer ? 'Your cards' : `${names[here]}'s cards – tick only to give them more counters`;
}

/** A line of the game log for a player: "T32 P3: ..." with the seats' names. */
export function logLine(line: string, names: readonly string[]): { turn?: string; player?: string; text: string } {
  const m = /^T(\d+) P(\d+): (.*)$/s.exec(line);
  const named = (x: string) => x.replace(/\bP(\d+)\b/g, (label, id) => names[Number(id)] ?? label);
  if (!m) return { text: named(line) };
  const player = names[Number(m[2])];
  return { turn: m[1]!, ...(player !== undefined ? { player } : {}), text: named(m[3]!) };
}
