import type { Ability, CardDef, Cost, Effect, GameObject, GameState, Target } from '../engine';

export const COLOR_NAME = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' } as const;

/** "{2}{W}{U}" style text from a cost. */
export function costText(c: Cost): string {
  const parts: string[] = [];
  if (c.generic) parts.push(`${c.generic}`);
  for (const k of ['W', 'U', 'B', 'R', 'G'] as const) for (let i = 0; i < (c[k] ?? 0); i++) parts.push(k);
  return parts.join(' ') || '0';
}

const EFFECT_TEXT = (e: Effect): string => {
  switch (e.k) {
    case 'damage': return `deal ${e.n} damage`;
    case 'lose': return e.who === 'eachOpp' ? `each opponent loses ${e.n}` : e.who === 'you' ? `lose ${e.n} life` : `target loses ${e.n}`;
    case 'gain': return `gain ${e.n} life`;
    case 'drain': return `drain ${e.n}`;
    case 'draw': return `draw ${e.n}`;
    case 'destroy': return 'destroy';
    case 'exile': return 'exile';
    case 'wrath': return 'destroy all creatures';
    case 'ramp': return e.forTarget ? 'its controller may fetch a basic land' : `fetch ${e.n + (e.toHand ?? 0)} land${e.n + (e.toHand ?? 0) > 1 ? 's' : ''}`;
    case 'treasure': return `make ${e.n} Treasure${e.ifSourcePower ? ` if its power is ${e.ifSourcePower} or more` : ''}`;
    case 'regrow': return 'return creature to hand';
    case 'scry': return `scry ${e.n}`;
    case 'token': return `make ${e.n} ${e.power}/${e.toughness} ${e.name}`;
    case 'pump': {
      const stats = e.power || e.toughness ? `${e.power >= 0 ? '+' : ''}${e.power}/${e.toughness >= 0 ? '+' : ''}${e.toughness}` : '';
      const kws = (e.keywords ?? []).join(', ');
      if (!stats && kws) return `gains ${kws} until end of turn`;
      return `${stats || '+0/+0'}${kws ? ` and ${kws}` : ''} until end of turn`;
    }
    case 'counters': return `+${e.n} counter`;
    case 'counter': return 'counter spell';
    case 'attach': return 'attach to target creature';
    case 'bounce': return 'return to hand';
    case 'reanimate': return 'reanimate';
    case 'sweep': return `${e.n} damage to each creature`;
    case 'destroyAll': {
      const f = e.filter;
      const bits = [f.minMv !== undefined ? `mana value ${f.minMv} or greater` : '', f.maxMv !== undefined ? `mana value ${f.maxMv} or less` : '', f.tapped ? 'tapped' : '', f.counters === 'none' ? 'no counters' : ''].filter(Boolean);
      return f.tapped && bits.length === 1 ? 'destroy all tapped creatures' : bits.length ? `destroy all creatures with ${bits.join(', ')}` : 'destroy all matching creatures';
    }
    case 'sacrifice': return e.who === 'each' ? 'each player sacrifices a creature' : 'each opponent sacrifices a creature';
    case 'monarch': return 'become the monarch';
    case 'investigate': return `investigate ${e.n}`;
    case 'discard': return `discard ${e.n}`;
    case 'oppDraw': return `each opponent draws ${e.n}`;
    case 'mill': return `mill ${e.n}`;
    case 'exileGraveyard': return "exile target player's graveyard";
    case 'pumpAll': {
      const who = `${e.all ? 'all' : 'your'} ${e.filter?.subtype ? `${e.filter.subtype}s` : 'creatures'}`;
      const parts: string[] = [];
      if (e.power || e.toughness) parts.push(`get ${e.power >= 0 ? '+' : ''}${e.power}/${e.toughness >= 0 ? '+' : ''}${e.toughness}`);
      if (e.keywords?.length) parts.push(`gain ${e.keywords.join(', ')}`);
      return `${who} ${parts.join(' and ') || 'get a boost'} until end of turn`;
    }
    case 'bite': return 'your strongest creature deals damage to target';
    case 'livingWeapon': return 'make a Germ and attach';
    case 'crew': return 'becomes a creature until end of turn';
    case 'sacColored': return 'each player sacrifices all coloured permanents';
    case 'bounceAttackers': return 'return all attacking creatures to hand';
    case 'exileAllTypes': return `exile all ${e.types.map((t) => `${t}s`).join(', ')}`;
    case 'destroyAllTypes': return `destroy all ${e.types.map((t) => `${t}s`).join(', ')}${e.selfCounters ? ', then a +1/+1 counter here for each one' : ''}`;
    case 'exileCard': return 'exile target card from a graveyard';
    case 'exileOppGraveyards': return "exile each opponent's graveyard";
    case 'thirst': return 'draw three, then discard two unless you discard an artifact';
    case 'countersAll': return '+1/+1 counter on each matching creature';
    case 'putArtifact': return 'put an artifact from hand onto the battlefield';
    case 'digArtifact': return `look at the top ${e.n}, take an artifact`;
    case 'tapMyr': return 'tap Myr for +X/+0 and X damage';
    case 'destroyMvDamaged': return 'destroy permanents with mana value X';
    case 'duplicate': return 'exile target creature and copy its stats';
    case 'redirect': return 'change who the attacker attacks';
    case 'tapAttached': return 'tap enchanted creature';
    case 'exileSelfFromGy': return 'exile this card from your graveyard';
    case 'allowCast': return 'you may cast the target card this turn';
    case 'topdeck': return 'put the target card on top of your library';
    case 'libraryThird': return 'put this third from the top of your library';
    case 'impulse': return `exile the top ${e.n || 'X'} card${e.n === 1 ? '' : 's'}; you may play them ${e.until === 'next' ? 'until the end of your next turn' : 'this turn'}`;
    case 'discover': return `discover ${e.castMv}`;
    case 'ignite': return 'the creature deals damage equal to its power to each other creature and each opponent';
    case 'chaosWarp': return 'shuffle it into its owner\'s library, then reveal the top card: a permanent enters';
    case 'spread': return `${e.n} damage to each of up to ${e.count} other opponents`;
    case 'selfDragon': return `becomes a Dragon${e.power !== undefined ? ` ${e.power}/${e.toughness ?? e.power}` : ''} with flying until end of turn`;
    case 'untapAttackers': return 'untap all attacking creatures';
    case 'extraCombat': return 'an additional combat phase follows';
    case 'putDragonAttacking': return 'put a Dragon from your hand onto the battlefield tapped and attacking';
    case 'myriad': return 'token copies attack each other opponent';
    case 'destroyOppArtifact': return 'destroy an artifact that opponent controls';
    case 'burnOthers': return `${e.n} damage to each other opponent`;
    case 'dieBurn': return 'pay any amount of {R}: that much damage';
    case 'lookTake': return `look at the top ${e.n}; take a ${e.subtype}`;
    case 'topToHand': return 'if the top card matches, put it into your hand';
    case 'mirror': return 'becomes a copy of a creature until end of turn, with haste';
    case 'ritual': return 'add mana';
    case 'toHandSelf': return 'return this card to your hand';
    case 'bounceSelf': return 'return this to its owner\'s hand';
    case 'beholdTreasure': return 'behold a Dragon: create a Treasure';
    case 'rummageAny': return 'discard spare lands, then draw that many cards';
    case 'rummage': return `${e.must ? 'discard a card' : 'you may discard a card'}; if you do, draw ${e.n}`;
    case 'eachLoot': return 'each player draws a card, then discards a card';
    case 'returnSelf': return 'return this to the battlefield';
    case 'regrowBest': return 'if the gift was promised, return a creature card to hand';
    case 'bontu': return 'sacrifice spare lands and draw that many cards';
    case 'exileExtra': return `also exile up to ${e.n} more artifacts or enchantments`;
    case 'holdExile': return 'exile a permanent from each opponent until this leaves';
    case 'exileHeld': return 'exile it until this leaves the battlefield';
    case 'stunTarget': return 'put a stun counter on it';
    case 'shelinda': return 'a +1/+1 counter on that creature if its power is less than this one\'s, else on this';
    case 'countersOthers': return 'a +1/+1 counter on each other creature you control';
    case 'countersByPower': return '+1/+1 counters equal to this creature\'s power on it';
    case 'monstrosityCounters': return 'monstrosity X (X = counters among your creatures)';
    case 'proliferateEntered': return 'proliferate once for each nontoken creature of yours that entered this turn';
    case 'explore': return 'it explores';
    case 'moveCountersOut': return 'move +1/+1 counters from this onto other creatures';
    case 'adapt': return `adapt ${e.n}`;
    case 'commanderCounter': return 'a +1/+1 (or loyalty) counter on that commander';
    case 'addMovedCounter': return 'move a counter onto it';
    case 'unblockableSubject': return 'that creature can\'t be blocked this turn';
    case 'markReturn': return 'if it dies this turn, return it to its owner\'s hand';
    case 'broodmoth': return 'return it to the battlefield with a flying counter';
    case 'damageToCounters': return 'damage to it this turn becomes +1/+1 counters instead';
    case 'destroyUpToArtifact': return 'destroy up to one artifact that player controls';
    case 'exileHeldWeaker': return 'exile it until this leaves the battlefield, if its power is less than this one\'s';
    case 'sending': return 'exile it and create a 1/1 white Spirit with flying (with a +1/+1 counter if its mana value is 4 or more)';
    case 'goForGoal': return 'it can\'t be blocked this turn and draws a card per kind of counter on it when it deals combat damage to a player';
    case 'yojimboTax': return 'until your next turn, creatures can\'t attack you unless their controller pays {2} each';
    case 'yojimboTreasure': return 'a Treasure for each opponent who controls a creature with power 4 or greater';
    case 'bounceGreatestMv': return 'each opponent returns a creature with the greatest mana value among theirs to its owner\'s hand';
    case 'magusRandom': return 'at random: three +1/+1 counters on a creature; or a shield counter and 3 life; or this fights up to one creature';
    case 'pilgrimage': return 'sacrifice a creature; if you do, draw, then put a creature card and/or a land card from your hand onto the battlefield';
    case 'regrowPermUpTo': return `return up to ${e.n} permanent cards from your graveyard to your hand`;
    case 'whistle': return 'reveal until a creature card and put it into your hand; X +1/+1 counters on a creature you control (X = its mana value)';
    case 'countersPlayer': return 'a +1/+1 counter on each creature that player controls';
    case 'detour': return 'its owner puts it on the top or bottom of their library';
    case 'playHiddenIfPower': return `play the hidden card free if you control a creature with power ${e.n} or more`;
    case 'vow': return 'each player keeps one creature (with a vow counter) and sacrifices the rest';
    case 'countersX': return 'those +1/+1 counters on it';
    case 'moveAllCounters': return 'move all counters from the chosen permanent onto it';
    case 'moveOwnCounter': return 'you may move a counter from a creature you control onto another creature you control';
    case 'kimahri': return 'tap it; then you may have this become a copy of it (keeping its name, vigilance and this ability)';
    case 'sinDrain': return 'remove all counters from any number of artifacts, creatures and enchantments; twice that many +1/+1 counters on this';
    case 'tuckSelf': return 'shuffle this card into its owner\'s library';
    case 'subjectKeyword': return `it gains ${e.keyword === 'doubleStrike' ? 'double strike' : e.keyword} until end of turn`;
    case 'landfallDamage': return `${e.n} damage to any target (${e.n + e.bonus} if that land is a Mountain)`;
    case 'punish': return `${e.n} damage to target opponent unless they sacrifice a creature of their choice`;
    case 'payXDamage': return 'you may pay {X}{R}: X damage to any target';
    case 'smelt': return 'destroy target artifact; this gets +X/+0, X is its mana value';
    case 'damageUpToX': return 'that much damage to up to one creature that player controls';
    case 'wheel': return 'each player discards their hand, then draws seven cards';
    case 'animate': return `becomes a ${e.power}/${e.toughness} ${e.types.join(' ')} creature${e.keywords.length ? ` with ${e.keywords.join(', ')}` : ''} until end of turn`;
    case 'emblem': return 'emblem: draw two more cards in your draw step, discard your hand at your end step';
    case 'fightTarget': return e.subject ? 'it fights target creature you don\'t control' : 'it fights target creature you don\'t control';
    case 'fightUpTo': return 'then it fights up to one creature you don\'t control';
    case 'addPool': return `add ${Object.entries(e.mana).map(([c, n]) => `{${c}}`.repeat(n as number)).join('')}${e.allTurn ? ' (kept until end of turn)' : ''}`;
    case 'drawOnDamage': return 'this turn, combat damage it deals to a player draws that many cards';
    case 'doublePower': return 'double its power until end of turn';
    case 'loam': return 'target player shuffles any number of cards from their graveyard into their library';
    case 'eshki': return 'a +1/+1 counter on this; power 4+: draw a card; power 6+: damage equal to its power to each opponent';
    case 'avalanche': return 'draw a card per creature you control with power 4+, then your creatures get +X/+X (X = cards in hand)';
    case 'putFromHand': return 'you may put a permanent card with mana value up to that damage from your hand onto the battlefield';
    case 'steal': return 'gain control of it';
    case 'treasurePerDeath': return 'a Treasure for each nontoken creature that died this turn';
    case 'exertSelf': return 'exert it (it won\'t untap next untap step)';
    case 'selfKeyword': return `it gains ${e.keyword === 'doubleStrike' ? 'double strike' : e.keyword} until end of turn`;
    case 'divide': return `${e.n} damage divided as you choose among up to ${e.max} target${e.max > 1 ? 's' : ''}`;
    case 'monstrosity': return `monstrosity ${e.n}`;
    case 'damageByHand': return 'damage to each opponent equal to the cards in their hand';
    case 'lookPut': return `look at the top ${e.n} cards: you may put a matching card onto the battlefield, the rest on the bottom in a random order`;
    case 'copyToken': return `a token copy of it${e.mods.pt ? `, a ${e.mods.pt[0]}/${e.mods.pt[1]}` : ''}${e.mods.addTypes?.length ? ` ${e.mods.addTypes.join(' ')}` : ''}${e.mods.creature ? ' creature' : ''}${e.mods.addKeywords?.length ? ` with ${e.mods.addKeywords.join(', ')}` : ''}`;
    case 'drawGreatestMv': return 'draw cards equal to the greatest mana value among permanents you control';
    case 'copySpell': return 'copy that spell (a copy of a permanent spell becomes a token)';
    case 'courser': return 'you may put your commander onto the battlefield from the command zone with haste; it returns at the next end step';
    case 'stealMuted': return 'gain control of it while this stays; it loses all abilities and can\'t attack or block';
    case 'territorial': return 'choose an opponent at random it didn\'t attack last combat: it attacks them if able, or it taps';
    case 'stampede': return 'each player votes wild or free: creatures from your library for wild votes, permanents from your hand for free votes';
    case 'mirrorSubject': return 'this may become a copy of it until end of turn, keeping its name';
    case 'manifest': return 'exile it; its controller manifests the top card of their library';
    case 'faceUp': return 'turn it face up';
        case 'goad': return 'goad it (it attacks each combat, someone other than you if able, until your next turn)';
    case 'supportUpTo': return `a +1/+1 counter on each of up to ${e.count} ${e.other ? 'other ' : ''}${e.own ? 'creatures you control' : 'creatures'}`;
    case 'shieldUpTo': return `a shield counter on each of up to ${e.count} creatures`;
    case 'scholarPlains': return 'search for a Plains: onto the battlefield tapped if an opponent has more lands, else to your hand';
    case 'regrowPerm': return e.plainsToField ? 'return a permanent card to hand (to the battlefield for a Plains)' : 'return a permanent card to hand';
    case 'proliferate': return 'add a counter to each permanent you control that has one';
    case 'gainToughness': return 'gain life equal to its toughness';
    case 'gainDamage': return 'gain that much life';
    case 'surveil': return `surveil ${e.n}`;
    case 'fogNon': return `prevent combat damage from non-${e.subtype} creatures this turn`;
    case 'pickOne': return e.bothIfCommander ? 'choose one (both if you control a commander)' : 'choose one of several effects';
    case 'predation': return 'for each opposing creature, make a 4/4 Beast that fights it';
    case 'lootDig': return `look at the top ${e.n}, put a creature onto the battlefield`;
    case 'freeCast': return `put a permanent with mana value ${e.maxMv} or less from hand onto the battlefield`;
    case 'oozeEat': return 'exile a card from a graveyard (creature: +1/+1 counter and 1 life)';
    case 'subjectBoost': return 'boost the creature that entered';
    case 'doubleAll': return 'double the power and toughness of your creatures';
    case 'doubleCounters': return 'put counters on it equal to its power';
    case 'divideDamage': return 'deal damage split among opposing creatures';
    case 'countersUpTo2': return '+1/+1 counter on two creatures';
    case 'hideaway': return `hideaway ${e.n}`;
    case 'playHidden': return 'put the hidden card onto the battlefield';
    case 'exileAllGraveyards': return 'exile all graveyards';
    case 'landDig': return 'reveal until a land, put it onto the battlefield tapped';
    case 'stun': return 'put a stun counter on this';
    case 'grabEquipment': return e.all ? 'attach your unattached Equipment to it' : 'attach an Equipment you control to it';
    case 'attachTargetToSelf': return 'attach the target Equipment to this creature';
    case 'attachBestTo': return 'attach an Equipment you control to target creature';
    case 'attachToSubject': return 'attach this to that creature';
    case 'shuriken': return "tap the defender's strongest creature, +1/+1 counters for the power difference";
    case 'topLandIn': return 'look at the top card: a land goes onto the battlefield tapped';
    case 'damageDefender': return `deal ${e.n} damage to the defending player`;
    case 'countersSelf': return `+${e.n} counter on this`;
    case 'destroyTappedPerOpp': return "destroy each opponent's best tapped creature";
    case 'destroyOppArtifacts': return "destroy each artifact you don't control";
    case 'indestructibleAll': return 'your permanents gain indestructible until end of turn';
    case 'preventDamageToYou': return 'prevent all damage to you this turn';
    case 'meteorDestroy': return 'for each opponent, destroy an artifact or land';
    case 'decimate': return 'destroy an artifact, a creature, an enchantment and a land';
    case 'tapTarget': return 'tap target';
    case 'reattachGear': return `return up to ${e.n} Aura and/or Equipment cards attached to it`;
    case 'phaseOutAll': return 'your nonland permanents phase out';
    case 'untapAll': return 'untap all creatures you control';
    case 'extraCombatIfFirst': return 'if this is the first combat, an additional combat phase follows';
    case 'countersUpTo': return `a +1/+1 counter on each of up to ${e.count} ${e.subtype}s you control`;
    case 'caitSith': return 'exile the top card (playable this turn); the target gets +X/+0, X = its mana value';
    case 'burnBest': return `${e.n} damage to each of up to ${e.count} opposing creatures`;
    case 'noBlockBest': return `up to ${e.count} opposing creatures can't block this turn`;
    case 'kujataFire': return "discard a card, draw two; each opponent takes damage equal to the discarded card's mana value";
    case 'damageOtherOpps': return `if its power is ${e.ifSourcePower} or more, the same damage to each other opponent`;
    case 'stealHeld': return 'gain control of it for as long as you control this';
    case 'stealArtifacts': return 'gain control of all artifacts that player controls';
    case 'winGame': return e.ifArtifacts ? `with ${e.ifArtifacts} or more artifacts, you win the game` : 'you win the game';
    case 'aerith': return 'return it to your hand (to the battlefield if you gained 7 or more life this turn)';
    case 'sephiroth': return 'a cell counter on it; your modified creatures have base 7/5 this turn';
    case 'furiousRise': return 'exile the top card; play it until this exiles another';
    case 'connive': return `${e.who === 'self' ? 'this creature connives' : 'it connives'} (draw a card, then discard a card; a nonland discard puts a +1/+1 counter on it)`;
    case 'syphon': return 'each other player discards a card; you draw a card for each card discarded this way';
    case 'shrinkAll': return 'all creatures get -X/-X until end of turn';
    case 'loseSpellMv': return "that player loses life equal to that spell's mana value";
    case 'extractPower': return 'exile the top card of each library; you may play them free while they stay exiled';
    case 'klaw': return "exile the top card of that player's library; you may play it, spending any mana";
    case 'exileDiscarded': return e.until === 'stash' ? 'you may exile the discarded card' : `you may exile the discarded card and play it ${e.until === 'turn' ? 'this turn' : 'until the end of your next turn'}`;
    case 'unstash': return 'put a card exiled with it into the graveyard: a land makes a Treasure, a nonland a 2/2 Rogue';
    case 'plan': return 'put a +1/+1 counter on that creature and a plan counter here';
    case 'ladyLoki': return 'exile that spell and cards until a nonland card; damage each opponent by the mana value difference; cast it free';
    case 'miracle': return 'you may cast the drawn card for its miracle cost {0}';
    case 'suspend': return 'suspend a card with two time counters';
    case 'unearth': return 'return it from your graveyard with haste; exile it at the next end step';
    case 'pumpPerDefenderArtifact': return 'gets +1/+0 for each artifact defending player controls';
    case 'sacArtifact': return 'that player sacrifices an artifact and you create a Treasure';
    case 'dynasty': return 'tap and goad that creature; its combat damage to a player draws you a card';
    case 'villainous': return 'that player sacrifices a nontoken creature, or loses 2 life and you draw two cards';
    case 'titanDraw': return 'draw a card for each other creature sharing a type with it, then discard a card';
    case 'flashNext': return 'your next spell of the chosen type this turn has flash';
    case 'conniveConvokers': return 'each creature that convoked it connives';
    case 'enchantPlayer': return 'it enchants the attacking player';
    case 'borrow': return `gain control of that permanent until ${e.untilNext ? 'the end of your next turn' : 'end of turn'}`;
    case 'goadNoBlock': return "goad that creature; it can't block this turn";
    case 'laserCopies': return 'an attacking token copy for each card you discarded this turn';
    case 'lokiCopy': return 'an attacking Illusion token copy of that Villain';
    case 'zemo': return 'you may cast that card from your graveyard this turn';
    case 'damageUpToKicked': return 'damage equal to its power to each of up to X creatures (X = times kicked)';
    case 'zackPass': return "it gets this creature's counters and Equipment";
  }
};

export const abilityText = (a: Ability) => a.effects.map(EFFECT_TEXT).join(', ');

export function rulesSummary(def: CardDef): string[] {
  const out: string[] = [];
  if (def.keywords?.length) out.push(def.keywords.join(', '));
  if (def.mana) out.push(`Taps for ${def.mana.amount > 1 ? def.mana.amount + ' ' : ''}${def.mana.any ? 'any colour' : def.mana.colors.join('/') || 'colourless'}`);
  if (def.anthem) {
    const kind = def.anthem.filter?.subtype ? `${def.anthem.filter.subtype}s` : 'creatures';
    out.push(`${def.anthem.other ? `Other ${kind}` : kind[0]!.toUpperCase() + kind.slice(1)} you control get +${def.anthem.power}/+${def.anthem.toughness}`);
  }
  if (def.xCost) out.push('X is chosen when cast');
  if (def.ward) out.push(`Ward ${def.ward}`);
  if (def.improvise) out.push('Improvise');
  if (def.attackTax) out.push(`Creatures can't attack you unless their controller pays ${def.attackTax} each`);
  if (def.spell?.modes) out.push(`Choose ${def.spell.pick === 2 ? 'two' : def.spell.pick === 'any' ? 'one or more' : 'one'}: ` + def.spell.modes.map(abilityText).join(' / '));
  else if (def.spell) out.push(abilityText(def.spell));
  if (def.attach) out.push(`Enchants ${def.attach.replace(/([A-Z])/g, ' $1').toLowerCase()}`);
  if (def.grants) {
    const g = def.grants;
    const bits = [
      g.power || g.toughness ? `${(g.power ?? 0) >= 0 ? '+' : ''}${g.power ?? 0}/${(g.toughness ?? 0) >= 0 ? '+' : ''}${g.toughness ?? 0}` : '',
      ...(g.keywords ?? []),
      g.cantAttack && g.cantBlock ? "can't attack or block" : g.cantAttack ? "can't attack" : g.cantBlock ? "can't block" : '',
    ].filter(Boolean);
    out.push(`Attached creature: ${bits.join(', ')}`);
  }
  if (def.loyalty !== undefined) out.push(`Loyalty ${def.loyalty}`);
  for (const t of def.triggers ?? []) out.push(`${t.on}: ${abilityText(t)}`);
  for (const a of def.activated ?? []) out.push(`${a.loyalty !== undefined ? (a.loyalty > 0 ? '+' : '') + a.loyalty + ':' : ''}${a.tap ? 'T' : ''}${a.mana ? ' ' + costText(a.mana) : ''}${a.sacrifice ? ' sac' : ''}: ${abilityText(a)}`);
  return out;
}

export function targetLabel(s: GameState, names: string[], t: Target): string {
  if (t.t === 'player') return names[t.id] as string;
  if (t.t === 'object') return (s.objects[t.id] as GameObject | undefined)?.def.name ?? 'a creature';
  const item = s.stack.find((i) => i.id === t.id);
  return item ? item.sourceName : 'a spell';
}
