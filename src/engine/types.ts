export type Color = 'W' | 'U' | 'B' | 'R' | 'G';
export const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

export interface Cost {
  /** The cost being paid contains {X} (Elementalist's Palette). */
  hasX?: boolean;
  generic: number;
  W?: number;
  U?: number;
  B?: number;
  R?: number;
  G?: number;
  /** {C}: payable only with colorless mana (107.4c). */
  C?: number;
  /** Hybrid symbols: one of these colours each, or two generic mana ('2', as in {2/W}). */
  hybrid?: (Color | '2' | 'C')[][];
  /** How many of the coloured symbols are Phyrexian: each can be paid with 2 life instead (107.4f). */
  phyrexian?: Partial<Record<Color, number>>;
}

export type CardType = 'land' | 'creature' | 'instant' | 'sorcery' | 'artifact' | 'enchantment' | 'planeswalker';

export type Keyword =
  /** Damage it deals to creatures is dealt in the form of -1/-1 counters (702.80). */
  | 'wither'
  | 'flying'
  | 'reach'
  | 'haste'
  | 'vigilance'
  | 'trample'
  | 'deathtouch'
  | 'lifelink'
  | 'firstStrike'
  | 'doubleStrike'
  | 'defender'
  /** Can't attack this turn (Endbringer). */
  | 'cantAttack'
  | 'flash'
  | 'hexproof'
  | 'indestructible'
  | 'menace'
  /** Attacks each combat if able. */
  | 'mustAttack'
  /** Cannot be blocked by Walls. */
  | 'noWalls'
  /** Cannot be blocked (this turn, when it comes from a temporary effect). */
  | 'unblockable'
  /** Cannot be the target of spells or abilities, not even its controller's. */
  | 'shroud'
  /** Cannot be blocked while the defending player controls a nonbasic land. */
  | 'nonbasicLandwalk'
  /** Can't block (until end of turn, from an effect). */
  | 'cantBlock'
  /** Cannot be blocked while the defending player controls an Island. */
  | 'islandwalk'
  /** Can't be blocked except by artifact creatures and/or creatures that share a colour with it. */
  | 'intimidate'
  /** Can't be blocked by creatures with greater power (Locke). */
  | 'notByGreater'
  /** Can't be blocked by creatures with less power than its own (Elusive Otter). */
  | 'notByLesser'
  /** Changeling: this card is every creature type. */
  | 'changeling';

/** Changes to a copy: a different name, legendary, extra types and keywords, a set power and toughness, a creature. */
export interface CopyMods {
  name?: string;
  legendary?: boolean;
  addTypes?: string[];
  addKeywords?: Keyword[];
  pt?: [number, number];
  creature?: boolean;
  /** An artifact and no other card type (Espers to Magicite). */
  artifactOnly?: boolean;
  /** Not legendary (Spark Double, Living Laser's tokens). */
  nonLegendary?: boolean;
  /** Enters with an extra +1/+1 counter (Spark Double). */
  plusCounter?: boolean;
  /** The token is exiled at the next end step (Reg Barclay). */
  exileEnd?: boolean;
  /** Power and toughness come from this count (Colossal Clone Master). */
  dynamicPT?: Count;
  /** An artifact in addition to its other types (Feldon of the Third Path). */
  artifact?: boolean;
  /** The token is sacrificed at the next end step (Feldon of the Third Path). */
  sacEnd?: boolean;
}

/** Picks cards by type, subtype, colour and size. Used by lords, cost reducers, triggers and sweepers. */
export interface CardFilter {
  /** Not this card. */
  notId?: number;
  /** Has devoid (Corrupted Crossroads). */
  devoid?: boolean;
  maxToughness?: number;
  /** Base power or base toughness at most this (Angelic Aberration). */
  maxBaseEither?: number;
  /** A creature right now, whatever its card is (Novijen), or not one (`false`, Terastodon). */
  creatureNow?: boolean;
  /** Has no rules text and was given no ability (Ruxa, Patient Professor). */
  noAbilities?: boolean;
  /** Has {X} in its mana cost (Quandrix Unlimited). */
  hasX?: boolean;
  /** Its base power is this: no counters, no "gets +N/+N" (Primo, the Unbounded). */
  basePower?: number;
  /** Has toxic. */
  toxic?: boolean;
  type?: CardType;
  subtype?: string;
  notSubtype?: string;
  color?: Color;
  artifact?: boolean;
  artifactOrEnchantment?: boolean;
  nontoken?: boolean;
  token?: boolean;
  minPower?: number;
  minToughness?: number;
  maxMv?: number;
  /** Only permanents that aren't legendary (Muddle). */
  nonlegendary?: boolean;
  /** Only creatures with this keyword (e.g. flying). */
  keyword?: Keyword;
  notKeyword?: Keyword;
  notType?: CardType;
  /** The creature type or colour chosen as the source entered (Herald's Horn, banners). */
  chosen?: 'type' | 'color';
  /** Not of the type chosen for the source (Kindred Dominance). */
  notChosen?: boolean;
  /** Controlled by this player (set when a trigger is queued: "that player controls"). */
  controller?: number;
  /** Not controlled (or owned, for cards) by the source's controller: an opponent's. */
  notYours?: boolean;
  /** Controlled by the source's controller. */
  yours?: boolean;
  /** Not the source itself. */
  notSelf?: boolean;
  maxPower?: number;
  /** Not of this colour (Snuff Out: nonblack). */
  notColor?: Color;
  /** Matches any of these filters (on top of the other fields). */
  or?: CardFilter[];
  tapped?: boolean;
  /** Not an artifact. */
  nonartifact?: boolean;
  /** Has no colour. */
  colorless?: boolean;
  /** Has at least one colour. */
  colored?: boolean;
  /** A land that is not basic. */
  nonbasic?: boolean;
  /** Has any of these subtypes. */
  subtypeAny?: string[];
  /** Mana value at least this. */
  minMv?: number;
  /** Is a commander. */
  commander?: boolean;
  /** Is any of these card types. */
  typeAny?: CardType[];
  /** An Equipment is attached to it. */
  equipped?: boolean;
  /** Is attacking right now. */
  attacking?: boolean;
  /** Has a counter, an Equipment or an Aura its controller controls attached ("modified"). */
  modified?: boolean;
  legendary?: boolean;
  /** Artifact, legendary or Saga. */
  historic?: boolean;
  /** Has any counter ('any'), a +1/+1 counter ('plus'), or no counters at all ('none'). */
  counters?: 'any' | 'plus' | 'minus' | 'none';
  /** Entered the battlefield this turn. */
  enteredThisTurn?: boolean;
  /** A card put into the graveyard from the battlefield this turn (Continue?). */
  diedThisTurn?: boolean;
  /** Mana value at most the X the spell was cast with (Here Comes a New Hero!): `maxMv` once it is cast. */
  maxMvX?: boolean;
  /** Mana value at most the number of counters among permanents this player controls right now (Dimension X Pizzasaur). */
  mvToCounters?: number;
  /** Is attacking or blocking right now. */
  inCombat?: boolean;
}

/** A number counted from the game: permanents, cards in hand, graveyard cards or devotion. */
export interface Count {
  of: 'experience' | 'greatestMv' | 'diedNontoken' | 'attackers' | 'identity' | 'namedLands' | 'greatestArtifactMv' | 'permanents' | 'hand' | 'graveyard' | 'devotion' | 'greatestPower' | /** How many different powers creatures you control have (Golden Ratio). */ 'differentPowers' | 'attackingYou' | 'oppMoreCards' | 'opponents' | 'totalPower' | /** The greatest mana value among your commanders, wherever they are. */ 'commanderMv' | /** Among commanders you control. */ 'commanderMvHere' | 'colorsAmong' | 'oppMoreCreatures' | 'opponentsAttacked' | 'greatestNoncreatureMv'
    /** Spells you cast this turn; instants and sorceries among them, and the greatest mana value among those. */
    | 'spellsCast' | 'instantsCast' | 'greatestInstantMv'
    /** Unspent mana you have (Omnath, Locus of the Void). */
    | 'poolMana'
    /** Your life total; the life you gained this turn. */
    | 'life' | 'lifeGained'
    /** Cards in exile; the total mana value of cards in the graveyard. */
    | 'exile' | 'graveyardMv';
  filter?: CardFilter;
  /** Whose cards: you (default), opponents, or everyone. */
  scope?: 'you' | 'opp' | 'all';
  color?: Color;
  /** Round half the count down. */
  half?: boolean;
  /** Add another count. */
  plus?: Count;
}

/** Kinds of counters a permanent can have. */
export type CounterKind = 'plus' | 'minus' | 'stun' | 'cell' | 'shield' | 'loyalty' | 'lore' | 'charge';

/** What an ability or spell must target. Chosen when it goes on the stack. */
export type TargetSpec =
  | 'creatureLandWalker'
  | 'permanentOrOpponent'
  | 'sorcerySpell'
  | 'creature'
  | 'opponentCreature'
  /** A creature or planeswalker you don't control. */
  | 'opponentCreatureOrWalker'
  | 'opponentArtifactOrEnchantment'
  | 'ownCreature'
  | 'any'
  | 'player'
  | 'opponent'
  | 'spell'
  | 'graveyardCreature'
  | 'creatureSpell'
  | 'noncreatureSpell'
  | 'artifact'
  | 'enchantment'
  | 'artifactOrEnchantment'
  | 'creatureOrEnchantment'
  | 'nonartifactCreature'
  | 'bigCreature'
  | 'permanent'
  | 'opponentNonland'
  | 'opponentSpell'
  | 'creatureOrPlaneswalkerSpell'
  /** An artifact or enchantment spell (Quandrix Command). */
  | 'artifactOrEnchantmentSpell'
  /** An artifact card in your graveyard; the Other form excludes the source itself. */
  | 'graveyardArtifact'
  | 'graveyardArtifactOther'
  /** Any card in any graveyard. */
  | 'graveyardCard'
  | 'nontokenCreature'
  | 'graveyardCreatureAny'
  | 'graveyardCreatureOther'
  /** Haven of the Spirit Dragon: a Dragon creature card or an Ugin planeswalker card. */
  | 'graveyardDragon'
  | 'graveyardZombie'
  | 'attackingCreature'
  /** An artifact, an enchantment, or a creature with power 4 or greater (Exorcise). */
  | 'artEnchBig'
  /** A nonland permanent card in your graveyard. */
  | 'graveyardPermanent'
  /** A creature other than the source. */
  | 'otherCreature'
  /** A commander on the battlefield. */
  | 'commanderCreature'
  /** A commander on the battlefield, creature or planeswalker (Forge of Heroes). */
  | 'commander'
  /** A permanent you control. */
  | 'ownPermanent'
  /** Any card in your own graveyard (narrow it with targetFilter). */
  | 'ownGraveyardCard'
  | 'tappedCreature'
  /** An artifact you don't control. */
  | 'opponentArtifact'
  /** A creature attacking you. */
  | 'creatureAttackingYou'
  /** A creature you control other than the source. */
  | 'otherOwnCreature'
  /** A creature the player the source attacks controls, with power less than the source's power plus one (Auron). */
  | 'defenderCreatureWeaker'
  /** An artifact, an enchantment or a tapped creature an opponent controls (Summon: Yojimbo). */
  | 'oppArtEnchTapped'
  /** A creature with power 4 or greater. */
  | 'powerCreature'
  /** A spell, a nonland permanent, or a card in a graveyard (Endless Detour). */
  | 'detour'
  /** A Human or an artifact an opponent controls (Opportunistic Dragon). */
  | 'oppHumanOrArtifact'
  /** An artifact, creature or planeswalker (Bedevil). */
  | 'artifactCreatureOrWalker'
  /** A creature or planeswalker (Lethal Scheme). */
  | 'creatureOrWalker'
  /** A spell, activated ability or triggered ability on the stack (Disallow). */
  | 'stackItem'
  /** A creature the player the source attacks controls (Tyrant's Familiar). */
  | 'defenderCreature'
  /** A card exiled with the source (Quintorius, Loremaster). */
  | 'linkedCard'
  /** A player or planeswalker (Balefire Liege). */
  | 'playerOrWalker'
  /** An instant or sorcery spell you control (Rootha, Mercurial Artist). */
  | 'ownInstantSpell'
  /** An instant or sorcery spell, whoever controls it (Dualcaster Mage). */
  | 'instantSpell'
  /** A spell or ability whose targets are all the same permanent or player (Radiant Performer). */
  | 'singleTargetItem'
  /** An instant or sorcery spell an opponent controls (Venser, Fervent Forger). */
  | 'opponentInstantSpell'
  /** A spell or a creature (Fatehold Charm). */
  | 'spellOrCreature'
  /** A creature with flying / without flying. */
  | 'flyingCreature'
  | 'nonflyingCreature';

export type Effect = XScaled &
  (
  /** Annihilator (702.86a): the target player sacrifices n permanents of their choice. */
  /** Put N -1/-1 counters on the target, or on the source. */
  | { k: 'minus'; n: number; self?: boolean }
  /** N -1/-1 counters on each creature that matches (`other`: not the source). */
  | { k: 'minusEach'; n: number; filter?: CardFilter; other?: boolean; /** Only the creatures your opponents control. */ opp?: boolean }
  /** N -1/-1 counters on each of up to `count` target creatures. */
  | { k: 'minusUpTo'; n: number; count: number }
  /** Blight N (701.68). */
  | { k: 'blight'; n: number }
  /** Auntie Ool: a card if you control that creature, else its controller loses 1 life. */
  | { k: 'auntie' }
  /** The creature card that died goes onto the battlefield under your control. */
  | { k: 'claimDead' }
  /** Dread Tiller: a land card from your hand or graveyard onto the battlefield tapped. */
  | { k: 'tillLand' }
  /** Eventide's Shadow: any number of counters off permanents, a card and 1 life for each. */
  | { k: 'stripAny' }
  /** Up to N counters off the target permanent (Glissa Sunslayer). */
  | { k: 'stripUpTo'; n: number }
  /** Ferrafor: as many Saprolings as there are counters among the creatures the target player controls. */
  | { k: 'ferrafor' }
  /** Twice as many counters of each kind on the target. */
  | { k: 'doubleKinds' }
  /** Hoarder's Greed: lose 2, draw two, clash; again after a win. `foe`: who clashes with you. */
  | { k: 'greed'; foe?: number }
  /** Tree of Perdition: the target opponent's life total and this creature's toughness are exchanged. */
  | { k: 'swapLife' }
  /** The target is a Treasure artifact and nothing else from now on. */
  | { k: 'becomeTreasure' }
  /** The target player gets poison counters up to N. */
  | { k: 'poisonTo'; n: number }
  /** A tapped 2/2 Scarecrow for each charge counter the source had. */
  | { k: 'scarecrows' }
  /** Oft-Nabbed Goat: a card, control of it, a -1/-1 counter on it; and what happens when it dies. */
  | { k: 'goat' }
  | { k: 'goatDies' }
  /** Puppeteer Clique: under your control with haste, exiled at your next end step. */
  | { k: 'puppet' }
  /** The Scorpion God: back to its owner's hand at the next end step. */
  | { k: 'handAtEnd' }
  /** The target and the picks (creature cards in graveyards) onto the battlefield under your control, each with N -1/-1 counters. */
  | { k: 'raisePicks'; minus: number }
  | { k: 'untapSelf' }
  /** N charge counters on the source. */
  | { k: 'chargeSelf'; n: number }
  | { k: 'annihilator'; n: number }
  /** Creatures you control that match gain annihilator n (and keywords) until end of turn (Azlask). */
  | { k: 'giveAnnihilator'; n: number; filter: CardFilter; keywords?: Keyword[] }
  /** You get experience counters. */
  | { k: 'experience'; n: number }
  /** Ulalek: copy all spells you control, then all other activated and triggered abilities you control. */
  | { k: 'copyAllMine' }
  /** The target (or each creature you control, with `each`) gains protection from each colour until end of turn. */
  | { k: 'protectColors'; each?: boolean }
  /** Selective Obliteration: each player chooses a colour (`chosen`: seat and colour so far), then what isn't colourless or only that colour is exiled. */
  | { k: 'obliterate'; chosen?: [number, Color][] }
  /** Benthic Anomaly: a creature of each opponent (`chosen` so far, `seats` still to go), and a token copy of one with their total size. */
  | { k: 'benthic'; chosen?: number[]; seats?: number[] }
  /** Angelic Aberration: sacrifice any number of creatures with base power or toughness 1 or less, for a 4/4 Angel each. */
  | { k: 'aberration' }
  /** Bismuth Mindrender: that player exiles until a nonland card, which you may cast for life equal to its mana value. */
  | { k: 'mindrender' }
  /** Twins of Discord: odd or even; creatures with such a mana value can't block this turn. */
  | { k: 'discord' }
  /** Mutated Cultist: remove all counters from the target permanent or player; your next spell this turn costs that much less. */
  | { k: 'stripCounters' }
  /** Exile the target, then return it to the battlefield under its owner's control. */
  | { k: 'blinkTarget'; tapped?: boolean }
  /** Switch the power and toughness of any number of target creatures until end of turn (613.4d). */
  | { k: 'switchUpTo' }
  /** Ugin, the Ineffable: exile the top card face down and look at it; a Spirit token brings it to your hand when it leaves. */
  | { k: 'uginExile' }
  /** The card exiled that way is put into its owner's hand (`at`: its `GameObject.moves`). */
  | { k: 'release'; id: number; at: number }
  /** Eldrazi Monument: sacrifice a creature; if you can't, sacrifice the source. */
  | { k: 'monument' }
  /** Oblivion Sower: the target exiles four cards; any number of their land cards in exile enter under your control. */
  | { k: 'sower' }
  /** Exile the source from your graveyard; if you do, it deals n damage to each creature (Kozilek's Return). */
  | { k: 'returnBlast'; n: number }
  /** Ulamog's Nullifier: put n cards your opponents own from exile into their graveyards; if you can't, nothing more happens. */
  | { k: 'process'; n: number }
  /** Exile the top n cards of your library (Mystic Forge). */
  | { k: 'exileTopCard'; n: number; /** From the target player's library instead (Sire of Stagnation). */ target?: boolean }
  /** Suffer the Past: exile the picked cards; the target player loses that much life and you gain it. */
  | { k: 'sufferPast' }
  /**
   * Create a 0/0 green and blue Fractal, then put n +1/+1 counters on it: `charge`: as many as the source's named counters; `lands`:
   * as many as the lands you control. `attach`: attach the source to it. `name`: a legendary one (Primo, the Indivisible).
   */
  | { k: 'fractal'; n: number; charge?: boolean; lands?: boolean; attach?: boolean; name?: string }
  /** Proliferate X times (Expansion Algorithm). */
  | { k: 'proliferateX' }
  /** Move every counter from the target onto the permanent picked after it (Nexus Mentality). */
  | { k: 'nexusMove'; pick: number }
  /** Remove every counter from the target and draw a card for each one. */
  | { k: 'nexusDraw' }
  /** Double the +1/+1 counters on any number of other creatures (Kinetic Ooze). */
  | { k: 'oozeDouble' }
  /** Until end of turn you may pay 1 life for {C} whenever you could activate a mana ability (Channel). */
  | { k: 'channel' }
  /** The source becomes prepared if the target has at least this much power (Yavimaya Bloomsage). */
  | { k: 'prepareIf'; power: number }
  /** Counters on each picked target, and keywords until end of turn (Run the Play, Silkguard). */
  | { k: 'countersPicks'; n: number; keywords?: Keyword[] }
  /** Exile each picked creature; its controller creates a 2/2 green Boar for each (Curse of the Swine). */
  | { k: 'swine' }
  /** The target player draws a card for each time they've cast a commander from the command zone (Commander's Insight). */
  | { k: 'drawCasts' }
  /** Remove a +1/+1 counter from the source and draw a card (Ingenious Prodigy). */
  | { k: 'counterForCard' }
  /** Double the X of the spell that set this off (Unbound Flourishing). */
  | { k: 'doubleX' }
  /** You may cast spells this turn as though they had flash (Alchemist's Refuge). */
  | { k: 'flashTurn' }
  /** Return every creature that matches to its owner's hand. */
  | { k: 'bounceEach'; filter: CardFilter }
  /** Zimone's Hypothesis: a counter on a creature if you like, then odd or even. */
  | { k: 'hypothesis'; step?: 'parity' }
  /** Lands from the top X cards (or, `until`, from the top until X of them) onto the battlefield tapped; the rest to the bottom at random. `mastery`: untapped with two instants and sorceries in your graveyard. */
  | { k: 'revealLands'; until?: boolean; mastery?: boolean }
  /** Tapped Treasures. */
  | { k: 'treasuresTapped'; n: number }
  /** Counter the target spell unless its controller pays {n}. */
  | { k: 'counterUnless'; n: number }
  /** The cards picked after the target leave their graveyard for that player's library, which is shuffled (Quandrix Command). */
  | { k: 'gyShuffle'; pick: number; count: number }
  /** Other creatures you control have base power and toughness equal to the source's until end of turn (Tanazir Quandrix). */
  | { k: 'tanazir' }
  /** Exile every creature; each player makes a Fractal with the total power they lost in counters (Oversimplify). */
  | { k: 'oversimplify' }
  /** Auras, Equipment and modified creatures you control gain hexproof until end of turn (Silkguard). */
  | { k: 'hexproofModified' }
  /** The creatures you control have base power and toughness X/X until end of turn (Biomass Mutation). */
  | { k: 'biomass' }
  /** The target has this base power and toughness until end of turn. */
  | { k: 'basePT'; power: number; toughness: number }
  /** The target fights the creature picked after it (Decisive Denial). */
  | { k: 'fightPick'; pick: number }
  /** X +1/+1 counters distributed on casting among creatures you control (Grove's Bounty). */
  | { k: 'divideCounters' }
  /** Draw a card, or two while you control this many lands. */
  | { k: 'drawLands'; at: number }
  | { k: 'damage'; n: number; subjectPower?: boolean }
  /** "You may discard a card. If you do, draw n cards." The engine discards its least valuable card. */
  | { k: 'rummage'; n: number; /** The discard is not optional (Flush Out). */ must?: boolean; /** Then mill this many (Quintorius, History Chaser). */ mill?: number }
  | { k: 'lose'; n: number; who: 'you' | 'target' | 'eachOpp'; /** It is damage from the source (120.3), not just life lost. */ dealt?: boolean }
  | { k: 'gain'; n: number; who?: 'target' }
  /** A triggered ability of the rules or of an effect that has no card text of its own (the monarch, suspend, "at the beginning of the next end step ..."). */
  | { k: 'rule'; do: RuleTrigger; text: string; ids?: number[]; /** `GameObject.moves` of each id as it triggered: a card that left since is a new object. */ at?: number[]; n?: number; seat?: number; kw?: Keyword[] }
  /** Each opponent loses n life and you gain n life once; `lost`: you gain life equal to the life lost this way. */
  | { k: 'drain'; n: number; lost?: boolean }
  | { k: 'draw'; n: number; who?: 'you' | 'target' | 'targetOwner' }
  | { k: 'destroy' }
  | { k: 'exile'; lifeToController?: boolean; /** Only while you control this many artifacts (metalcraft). */ ifArtifacts?: number }
  | { k: 'wrath' }
  /** Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. */
  | { k: 'ramp'; n: number; tapped: boolean; toHand?: number; types?: string[]; /** The lands must also be basic (Archaeomancer's Map). */ basic?: boolean; /** The target's controller searches instead (Path to Exile). */ forTarget?: boolean; /** Untap it if you control at least this many lands (Fabled Passage). */ untapIfLands?: number; /** All lands found share a land type (Myriad Landscape). */ share?: boolean; /** One land of each of `types` (Krosan Verge). */ each?: boolean }
  /** You may play this many more lands this turn (Explore). */
  | { k: 'landThisTurn'; n: number }
  /** You lose life equal to the target's mana value (Feed the Swarm). */
  | { k: 'loseTargetMv' }
  /** Exile every nonland permanent that matches (Urza's Ruinous Blast, Merciless Eviction). */
  | { k: 'exileMatching'; filter: CardFilter }
  | { k: 'treasure'; n: number; /** The target's controller makes them (Excavation Technique). */ who?: 'targetOwner'; /** Only if the source has at least this much power. */ ifSourcePower?: number }
  | { k: 'regrow'; drawIf?: string; /** Threshold: onto the battlefield instead with at least this many cards in your graveyard. */ fieldIfGy?: number }
  /** Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. */
  | { k: 'scry'; n: number }
  | {
      k: 'token';
      /** Only while you are (or aren't) the monarch as it resolves (Court of Grace). */
      ifMonarch?: boolean;
      n: number;
      power: number;
      toughness: number;
      name: string;
      keywords?: Keyword[];
      colors?: Color[];
      /** Tokens enter tapped. */
      tapped?: boolean;
      /** The token's mana ability (Eldrazi Scion). */
      mana?: ManaSource;
      /** Its power and toughness are this count (Dokai). */
      ptFrom?: Count;
      /** Its power and toughness stay equal to this count (Digsite Engineer's Construct). */
      dynamicPT?: Count;
      /** Its power and toughness are the ability's X (Manaform Hellkite). */
      ptX?: boolean;
      /** X of them (Secure the Wastes). */
      nX?: boolean;
      /** Toxic N; can't block (Phyrexian Mite). */
      toxic?: number;
      cantBlock?: boolean;
      /** Gains these until end of turn (Windcrag Siege). */
      tempKeywords?: Keyword[];
      /** Exiled at the beginning of the next end step. */
      exileStep?: boolean;
      /** The target's controller (or the target player) gets the tokens. */
      forTarget?: boolean;
      artifact?: boolean;
      /** A legendary token (Karox Bladewing). */
      legendary?: boolean;
      /** Subtypes of the token (its type line). */
      subtypes?: string[];
      /** Abilities of the token (Nesting Dragon's Dragon Egg). */
      triggers?: Trigger[];
      activated?: Activated[];
    }
  | { k: 'pump'; power: number; toughness: number; keywords?: Keyword[]; /** Only if this ability dealt damage to it (Provoke the Trolls). */ ifHurt?: boolean; /** X adds to power only. */ powerOnly?: boolean; /** Pumps the trigger's subject (granted melee). */ subject?: boolean }
  | { k: 'counters'; n: number }
  /** Mutagen tokens (111.10v): "{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery." */
  | { k: 'mutagen'; n: number }
  /** Double the number of +1/+1 counters on the source, or on the creature it is attached to; then that creature's controller draws if its power is `drawAt` or more (Level Up). */
  | { k: 'doublePlus'; host?: boolean; drawAt?: number; /** The target's (Tanazir Quandrix). */ target?: boolean }
  /** n +1/+1 counters on each of the creatures that caused the trigger (Heroes in a Half Shell). */
  | { k: 'countersCards'; n: number }
  /** For each opponent, a 1/1 black Ninja token tapped and attacking that player (Endless Foot Assault). */
  | { k: 'ninjaEach' }
  /** For each opponent other than the one attacked (the trigger's X), a nonlegendary copy tapped and attacking them, sacrificed at end of combat (Shredder). `def` is what the source last was. */
  | { k: 'shredderCopies'; def?: CardDef }
  /** The target player loses half their life, rounded up. */
  | { k: 'loseHalf' }
  /** Draw X cards and lose X life, X being the counters on the source (Bebop). */
  | { k: 'drawPerCounter' }
  /** When counters were put this way: destroy up to one target creature with mana value up to the counters among your permanents (Dimension X Pizzasaur). */
  | { k: 'pizzasaur' }
  /** Sacrifice the subject (the equipped creature) and draw cards equal to its power (Foot Chopper). */
  | { k: 'sacHostDraw' }
  /** Destroy each creature you don't control that was dealt damage this turn (Swift Demise). */
  | { k: 'destroyDamaged' }
  /** Until end of turn, whenever another creature dies, the source deals 1 damage to each non-Wall creature (Electric Seaweed). */
  | { k: 'seaweed' }
  /** The source becomes a copy of the target, except it keeps its name and this ability (Irma). */
  | { k: 'irma' }
  /** n damage to each picked target, and a Mutagen for each creature dealt damage this way (Shellshock). */
  | { k: 'shellshock'; n: number }
  /** The target deals damage equal to its power to the target picked at `pick`; then you sacrifice it (Special Move). */
  | { k: 'toss'; pick: number }
  /** Draw a card if you control a creature with the greatest power on the battlefield (High Score). */
  | { k: 'highScore' }
  /** Return the target and every picked card from the graveyard to the battlefield, all at once (Continue?). */
  | { k: 'returnPicks' }
  /** Return each creature without a +1/+1 counter on it to its owner's hand (Wave Goodbye). */
  | { k: 'bounceNoPlus' }
  /** A flying counter on the target, and base power and toughness 5/5 until end of turn (Double Jump). */
  | { k: 'doubleJump' }
  /** The source deals n damage to you (City of Brass). */
  | { k: 'damageYou'; n: number }
  /** The target player gains n life (Everything Pizza). */
  | { k: 'gainTarget'; n: number }
  | { k: 'counter' }
  /** For each attacking creature, its owner puts it on the top or bottom of their library (Aetherspouts). */
  | { k: 'spouts'; /** Owners still to choose, in turn order (set as it resolves). */ seats?: number[]; top?: number[]; bottom?: number[] }
  /** Add this much mana of any one color; the player names it (Apex of Power). */
  | { k: 'poolOne'; n: number }
  /** A matching card at random from your graveyard to your hand (Charmbreaker Devils). */
  | { k: 'regrowRandom'; filter: CardFilter }
  /** The damaged player exiles cards from the top of their library until an instant or sorcery card; you may cast it free (Dazzling Sphinx). */
  | { k: 'sphinxDig' }
  /** The top X cards: you may cast matching spells with mana value X or less from among them free. `one`: only one; `reveal`: they stay in the library until cast. */
  | { k: 'castTop'; filter?: CardFilter; one?: boolean; reveal?: boolean; rest?: 'graveyard' | 'instantsHand' }
  /** Exile the top card of each player's library; you may cast any number of them free (Etali). */
  | { k: 'etaliExile' }
  /** Discard a card, then draw a card; a nonland card discarded deals its mana value in damage (Fiery Encore). */
  | { k: 'encoreDiscard' }
  /** The targeted player gains control of the source (Humble Defector). */
  | { k: 'giveSelf' }
  /** You may sacrifice the source; if you do, you may cast the card exiled with it free (Living Lore). */
  | { k: 'loreCast' }
  /** Shuffle, exile the top card and play it free this turn (Mind's Desire). */
  | { k: 'desire' }
  /** Copy the target spell or ability for each other permanent or player it could target (Radiant Performer, 707.10d). */
  | { k: 'copyForEach' }
  /** Counter the target spell; you may cast a spell with equal or lesser mana value from your hand free (Reinterpret). */
  | { k: 'reinterpret' }
  /** Goad the target; it can't be blocked until your next turn either (Sly Instigator). */
  | { k: 'goadSlip' }
  /** The target card goes to your hand; damage equal to its mana value to each creature your opponents control (Volcanic Vision). */
  | { k: 'regrowBlast' }
  /** A player at random exiles an instant or sorcery card from their graveyard; you may cast a copy free (Wildfire Devils). */
  | { k: 'devils' }
  /** Damage to an opponent chosen at random (Zaffai). */
  | { k: 'hitRandomOpp'; n: number }
  /** Ward: the targeting player pays (the up-to ask 'ward') or the stack item whose id is the trigger's `x` is countered. */
  | { k: 'ward' }
  | { k: 'bounce' }
  | { k: 'reanimate'; /** With this many -1/-1 counters. */ minus?: number; counterIf?: { subtype: string; n: number }; tapped?: boolean; /** Under your control, from any graveyard; `loseMv`: you lose life equal to its mana value. */ mine?: boolean; loseMv?: boolean }
  /** Attach the source (an Equipment) to the target creature. */
  | { k: 'attach' }
  /** Damage to every matching creature (and optionally each opponent). */
  | { k: 'sweep'; n: number; filter?: CardFilter; /** Only the creatures your opponents control. */ opp?: boolean; opponents?: boolean; walkers?: boolean; /** Not the source itself. */ other?: boolean; /** Only opponents' creatures, which are also tapped (Thundermaw Hellkite). */ oppTap?: boolean }
  /** Destroy every matching creature (a filterless wrath is `wrath`). */
  | { k: 'destroyAll'; filter: CardFilter; countersSelf?: boolean; /** You gain this much life for each creature destroyed (Ob Nixilis, the Ascended). */ gainEach?: number }
  /** Target opponent, or each opponent, sacrifices their weakest creature. */
  | { k: 'sacrifice'; who: 'eachOpp' | 'each' | 'target'; n?: number; nontoken?: boolean; zombies?: boolean; greatest?: boolean; /** Only opponents who lost life this turn (Papalymo). */ lostLife?: boolean }
  | { k: 'monarch' }
  | { k: 'investigate'; n: number; who?: 'targetOwner' }
  | { k: 'discard'; n: number; who?: 'target' | 'eachOpp' }
  /** Each other player draws n cards. */
  | { k: 'oppDraw'; n: number }
  | { k: 'mill'; n: number }
  | { k: 'exileGraveyard' }
  /** Your creatures get +power/+toughness and keywords until end of turn. */
  /** Your creatures matching the filter gain protection from this colour until end of turn (Borg Incursion). */
  | { k: 'protectAll'; /** Left out: the colour chosen as it resolves (`chooseNow`). */ color?: Color; filter?: CardFilter }
  | { k: 'pumpAll'; power: number; toughness: number; keywords?: Keyword[]; filter?: CardFilter; all?: boolean; /** Not the source itself. */ others?: boolean; /** Only up to this many of them, chosen (Shuttlecraft Galileo). */ upTo?: number }
  /** Your strongest creature deals damage equal to its power to the target. */
  | { k: 'bite'; trampleExcess?: boolean }
  /** Create a 0/0 Germ and attach the source (living weapon). */
  | { k: 'livingWeapon' }
  /** A Vehicle becomes a creature until end of turn. */
  | { k: 'crew' }
  /** Each player sacrifices every coloured permanent they control. */
  | { k: 'sacColored' }
  /** Return all attacking creatures to their owners' hands. */
  | { k: 'bounceAttackers' }
  /** Exile every permanent of these types (Farewell). */
  | { k: 'exileAllTypes'; types: CardType[] }
  /** Destroy every permanent of these types. */
  | { k: 'destroyAllTypes'; /** Every nonland permanent (Ondu Inversion). */ nonland?: boolean; types: CardType[]; /** Put a +1/+1 counter on the source for each permanent destroyed (Bane of Progress). */ selfCounters?: boolean }
  /** Exile the target card from a graveyard. */
  | { k: 'exileCard' }
  /** Exile each opponent's graveyard. */
  /** Each opponent's graveyard, or with `target` those of any number of target players. */
  | { k: 'exileOppGraveyards'; target?: boolean }
  /** Draw three cards, then discard two unless you discard an artifact. */
  | { k: 'thirst' }
  /** A +1/+1 counter on each of your creatures that match. */
  | { k: 'countersAll'; filter: CardFilter }
  /** You may put an artifact card from your hand onto the battlefield (the player chooses). */
  | { k: 'putArtifact' }
  /** Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. */
  | { k: 'digArtifact'; n: number }
  /** Tap any number of your untapped Myr (the player chooses): this gets +X/+0 and deals X damage to the player or planeswalker it attacks. */
  | { k: 'tapMyr' }
  /** Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. */
  | { k: 'destroyMvDamaged' }
  /** Exile the target creature; this becomes a copy of its power, toughness and creature types. */
  | { k: 'duplicate' }
  /** The player chooses what the target attacking creature attacks instead: another player or planeswalker, or no change. */
  | { k: 'redirect' }
  /** Tap the creature this Aura enchants. */
  | { k: 'tapAttached' }
  /** Exile the source from the graveyard (Undead Butler's "you may exile it"). */
  | { k: 'exileSelfFromGy' }
  /** The target card in your graveyard may be cast this turn. */
  | { k: 'allowCast' }
  /** Put the target creature card from your graveyard on top of your library. */
  | { k: 'topdeck' }
  /** Put the source (from the graveyard or exile) third from the top of its owner's library. */
  | { k: 'libraryThird' }
  /** Each player draws a card, then discards a card. */
  | { k: 'eachLoot' }
  /** Return the source from the graveyard to the battlefield with counters. */
  | { k: 'returnSelf'; counters: number; /** With this many -1/-1 counters (persist). */ minus?: number; tapped?: boolean; /** Attacking the player the first attacker attacks (Interceptor). */ attacking?: boolean }
  /** If the gift was promised, return a creature card of your choice from your graveyard to hand. */
  | { k: 'regrowBest' }
  /** Sacrifice lands you do not need, then draw that many cards (God-Eternal Bontu). */
  | { k: 'bontu' }
  /** Exile up to n more artifacts and enchantments of your choice besides the target. */
  | { k: 'exileExtra'; n: number }
  /** For each opponent, exile their best nonland permanent until the source leaves the battlefield. */
  | { k: 'holdExile' }
  /** Exile the target until the source leaves the battlefield (Summon: Ixion). */
  | { k: 'exileHeld' }
  /** "Put a +1/+1 counter on each of up to N target creatures" / support N: the controller chooses (own: only creatures they control; other: not the source). */
  | { k: 'supportUpTo'; count: number; own?: boolean; other?: boolean; /** Count is the X paid for the source (Blitzball Stadium). */ countX?: boolean }
  /** A shield counter on each of up to N target creatures (Protection Magic). */
  | { k: 'shieldUpTo'; count: number }
  /** Search for a Plains card: onto the battlefield tapped if an opponent controls more lands, else into your hand (Scholar of New Horizons). */
  | { k: 'scholarPlains' }
  /** Return the target nonland permanent card to hand, or to the battlefield when the land that triggered this is a Plains. */
  | { k: 'regrowPerm'; plainsToField?: boolean }
  /** Add a counter to each of your permanents that has one. */
  | { k: 'proliferate' }
  /** Gain life equal to the toughness of the creature that triggered this. */
  | { k: 'gainToughness' }
  /** Gain life equal to the damage that triggered this. */
  | { k: 'gainDamage' }
  /** Look at the top n cards; each one stays or goes to the graveyard. */
  | { k: 'surveil'; n: number }
  /** Prevent all combat damage this turn from creatures that are not of this subtype. */
  | { k: 'fogNon'; subtype: string }
  /** The engine picks one of these effect lists ("choose one" on a trigger). */
  | { k: 'pickOne'; options: Effect[][]; /** What each option targets, chosen after the option (Venser, Fervent Forger). */ targets?: ({ target: TargetSpec; targetFilter?: CardFilter; /** One the player dealt damage controls (Parapet Thrasher). */ ofDamaged?: boolean } | null)[]; /** Always one at random (Umaro). */ random?: boolean; /** Every option instead, while you control a commander. */ bothIfCommander?: boolean; /** One option at random, unless you discarded a card this turn (then you choose: Typhoid Mary). */ randomUnlessDiscarded?: boolean; /** With `unused`: options chosen on an earlier turn are open again (Lita). */ eachTurn?: boolean; /** Only options the source hasn't chosen yet (Kimoyo Beads). */ unused?: boolean }
  /** For each creature your opponents control, make a 4/4 Beast that fights it. */
  | { k: 'predation' }
  /** Look at the top n cards; a creature with mana value up to your land count goes onto the battlefield, the rest to the bottom. */
  | { k: 'lootDig'; n: number }
  /** Put the best permanent card with mana value up to n from your hand onto the battlefield. */
  | { k: 'freeCast'; maxMv: number }
  /** Exile the target graveyard card; a creature card gives this a counter and you 1 life. */
  | { k: 'oozeEat' }
  /** Counters and/or haste for the creature that set off the trigger. */
  | { k: 'subjectBoost'; counters?: number; haste?: boolean }
  /** Double the power and toughness of each of your creatures until end of turn. */
  | { k: 'doubleAll' }
  /** Put counters on the target creature equal to its power. */
  | { k: 'doubleCounters' }
  /** Deal damage equal to your greatest power as the spell was cast, divided as the caster chooses among creatures. */
  | { k: 'divideDamage' }
  /** Hideaway: exile one of the top n cards face down (the player chooses), the rest to the bottom in a random order. */
  | { k: 'hideaway'; n: number }
  /** The player may play the hidden card without paying its mana cost, now, whatever its timing. */
  | { k: 'playHidden' }
  /** Exile every graveyard. */
  | { k: 'exileAllGraveyards' }
  /** Reveal until a land: it enters tapped, the rest go to the bottom. */
  | { k: 'landDig' }
  /** Put a stun counter on this. */
  | { k: 'stun' }
  /** A stun counter on the target (Lulu). */
  | { k: 'stunTarget' }
  /** Shelinda: a counter on the entering creature if its power is less than the source's, else on the source. */
  | { k: 'shelinda' }
  /** A +1/+1 counter on each other creature you control. */
  | { k: 'countersOthers' }
  /** +1/+1 counters equal to the source's power on the target (Maester Seymour). */
  | { k: 'countersByPower' }
  /** Monstrosity X, X = counters among creatures you control (once: the source becomes monstrous). */
  | { k: 'monstrosityCounters' }
  /** Proliferate once for each nontoken creature you control that entered this turn (Tromell). */
  | { k: 'proliferateEntered' }
  /** The subject (or the source) explores. */
  | { k: 'explore' }
  /** Move +1/+1 counters from the source onto other creatures, one each, chosen by its controller (Forgotten Ancient). */
  | { k: 'moveCountersOut' }
  /** Adapt n: n +1/+1 counters if the source has none. */
  | { k: 'adapt'; n: number }
  /** A +1/+1 counter on the target commander, or a loyalty counter if it is a planeswalker (Forge of Heroes). */
  | { k: 'commanderCounter' }
  /** The counter removed for this ability's cost goes on the target (Nesting Grounds, Rikku). */
  | { k: 'addMovedCounter' }
  /** The subject can't be blocked this turn (Rikku). */
  | { k: 'unblockableSubject' }
  /** When the target dies this turn, it returns to its owner's hand (Together Forever). */
  | { k: 'markReturn' }
  /** The dead subject returns to the battlefield with a flying counter (Luminous Broodmoth). */
  | { k: 'broodmoth' }
  /** Damage to the target this turn is prevented and becomes +1/+1 counters (Gatta and Luzzu). */
  | { k: 'damageToCounters' }
  /** Destroy up to one artifact the target player controls, chosen by the controller (Wakka). */
  | { k: 'destroyUpToArtifact' }
  /** Exile the target until the source leaves, if its power is still less than the source's (Auron). */
  | { k: 'exileHeldWeaker' }
  /** Exile the target creature card from a graveyard and make a 1/1 flying Spirit, with a counter if its mana value is 4 or more. */
  | { k: 'sending' }
  /** Until end of turn the target can't be blocked and draws a card per kind of counter on it when it deals combat damage to a player. */
  | { k: 'goForGoal' }
  /** Until your next turn, creatures can't attack you unless their controller pays {2} each (Summon: Yojimbo). */
  | { k: 'yojimboTax' }
  /** A Treasure for each opponent who controls a creature with power 4 or greater. */
  | { k: 'yojimboTreasure' }
  /** Each opponent returns a creature with the greatest mana value among theirs to its owner's hand. */
  | { k: 'bounceGreatestMv' }
  /** Summon: Magus Sisters: one of three modes at random (three counters, shield and 3 life, or fight). */
  | { k: 'magusRandom' }
  /** Sacrifice a creature (chosen); if you do, draw, then put a creature card and/or a land card from your hand onto the battlefield. */
  | { k: 'pilgrimage' }
  /** Return up to n permanent cards from your graveyard to your hand (chosen). */
  | { k: 'regrowPermUpTo'; n: number }
  /** Reveal until a creature card: it goes to hand, the rest to the bottom; then X +1/+1 counters on a creature you control. */
  | { k: 'whistle' }
  /** A +1/+1 counter on each creature the target player controls. */
  | { k: 'countersPlayer' }
  /** The target's owner puts it on the top or bottom of their library. */
  | { k: 'detour' }
  /** Play the hideaway card if you control a creature with this much power. */
  | { k: 'playHiddenIfPower'; n: number }
  /** Each player keeps one creature (with a vow counter) and sacrifices the rest. */
  | { k: 'vow' }
  /** X +1/+1 counters (X from the trigger) on the target. */
  | { k: 'countersX' }
  /** Move every counter from the permanent chosen for the cost onto the target (Resourceful Defense). */
  | { k: 'moveAllCounters' }
  /** You may move a counter from a creature you control onto another creature you control, both chosen (Tidus). */
  | { k: 'moveOwnCounter' }
  /** Tap the target; then you may have the source become a copy of it, keeping its name, vigilance and this ability (Kimahri). */
  | { k: 'kimahri' }
  /** Remove all counters from any number of chosen artifacts, creatures and enchantments; twice that many +1/+1 counters on the source (Sin). */
  | { k: 'sinDrain' }
  /** Shuffle the source card from its owner's graveyard into their library. */
  | { k: 'tuckSelf' }
  /** The subject (the attacking creature) gains a keyword until end of turn (Atarka). */
  | { k: 'subjectKeyword'; keyword: Keyword }
  /** n damage to any target, plus `bonus` if the subject land is a Mountain (Akoum Hellkite). */
  | { k: 'landfallDamage'; n: number; bonus: number }
  /** The target opponent takes n damage unless they sacrifice a creature of their choice. */
  | { k: 'punish'; n: number }
  /** You may pay {X}{R}: X damage to the target (Flameblast Dragon). */
  | { k: 'payXDamage' }
  /** Destroy the target artifact; the source gets +X/+0, X = its mana value (Hoard-Smelter Dragon). */
  | { k: 'smelt' }
  /** Up to one creature the damaged player controls takes X damage, X from the trigger (Mordant Dragon). */
  | { k: 'damageUpToX' }
  /** Each player discards their hand, then draws seven cards. */
  | { k: 'wheel' }
  /** The source becomes a creature until end of turn (Sarkhan, Atarka Monument). */
  | { k: 'animate'; power: number; toughness: number; types: string[]; /** Its colours meanwhile; without them it keeps its own. */ colors?: Color[]; keywords: Keyword[]; /** Only during your turn (Restless Spire). */ yourTurnKeywords?: Keyword[] }
  /** You get an emblem. */
  | { k: 'emblem'; name: 'sarkhan' | 'daretti' | 'elspeth' | 'jaya' }
  /** The source (or the subject) fights the target. */
  | { k: 'fightTarget'; subject?: boolean }
  /** The target fights up to one creature you don't control, chosen (Primal Might). */
  | { k: 'fightUpTo' }
  /** Merciful Mandate: in a combat phase, you may end it (attackers and blockers leave combat; every spell and ability on the stack, and this spell, is exiled). */
  | { k: 'mayEndCombat' }
  /** Tuvok: during the declare attackers step, up to `n` attacking creatures, chosen; then the player says what each one attacks instead. */
  | { k: 'reselect'; n: number }
  /** Add mana to your pool; `allTurn`: it stays until end of turn. */
  | { k: 'addPool'; mana: Partial<Record<Color | 'C', number>>; allTurn?: boolean; /** Spend it only on these spells (Jaya Ballard). */ only?: CardFilter; /** Plus {C} for each counter removed (Mage-Ring Network). */ plusX?: boolean }
  /** This turn, when the target deals combat damage to a player, its controller draws that many cards. */
  | { k: 'drawOnDamage' }
  /** Double the target's power until end of turn. */
  | { k: 'doublePower' }
  /** The target player shuffles any number of cards from their graveyard into their library, chosen. */
  | { k: 'loam' }
  /** Eshki: a +1/+1 counter on the source; draw if the cast spell has power 4+, and damage equal to the source's power to each opponent at 6+. */
  | { k: 'eshki' }
  /** Draw a card per creature you control with power 4+, then your creatures get +X/+X, X = cards in hand (Become the Avalanche). */
  | { k: 'avalanche' }
  /** You may put a permanent card with mana value up to the trigger's X from your hand onto the battlefield (Broodcaller Scourge). */
  | { k: 'putFromHand' }
  /** Gain control of the target, for good (Keiga). */
  | { k: 'steal' }
  /**
   * Turn a double-faced permanent over. `if`: only when it holds as this resolves. `may`: its controller is asked.
   * `untap`: untap it too. `next`: at the beginning of the next upkeep. `exile`: exile it, then return it with the back up.
   */
  | { k: 'transform'; if?: { lands?: number; gyCards?: number; charge?: number; targetCounters?: number }; may?: boolean; untap?: boolean; next?: boolean; exile?: boolean }
  /** Treasure Map: with three or more landmark counters, remove them, transform it and make three Treasures. */
  | { k: 'treasureMap' }
  /** Journey to Eternity: the subject returns to the battlefield under your control, then the source, transformed. */
  | { k: 'journey' }
  /** Untap the target attacking creature and remove it from combat (Spires of Orazca). */
  | { k: 'untapFromCombat' }
  /** Mill cards, then put one that matches into your hand (Free the Fae). */
  | { k: 'millTake'; n: number; filter: CardFilter; /** You may put it onto the battlefield instead (Mole Module). */ field?: boolean }
  /** Look at the top cards and take one that matches; `anyOrder` as for lookTake. */
  | { k: 'lookTakeAny'; n: number; filter: CardFilter; anyOrder?: boolean }
  /** Return every matching card from your graveyard to your hand (Dawn). */
  | { k: 'regrowAll'; filter: CardFilter }
  /** Each player shuffles their graveyard into their library (Survive). */
  | { k: 'shuffleGraveyards' }
  /** A Treasure for each nontoken creature that died this turn (Gadrak). */
  | { k: 'treasurePerDeath' }
  /** The source is exerted: it won't untap during its controller's next untap step. */
  | { k: 'exertSelf' }
  /** The source gains a keyword until end of turn. */
  | { k: 'selfKeyword'; keyword: Keyword }
  /** n damage divided as its controller chooses among up to `max` targets (`walkers`: planeswalkers too; `players`: players too), opponents' only unless `any`. */
  | { k: 'divide'; n: number; max: number; walkers?: boolean; players?: boolean; any?: boolean; /** X damage (Fire Covenant). */ ofX?: boolean }
  /** Monstrosity n: if the source isn't monstrous, n +1/+1 counters and it becomes monstrous; otherwise the rest of the ability does nothing. */
  | { k: 'monstrosity'; n: number }
  /** Damage to each opponent equal to the number of cards in their hand (Stormbreath Dragon). */
  | { k: 'damageByHand' }
  /** Goad the target until your next turn. */
  | { k: 'goad' }
  /** Connive: draw a card, then discard a card; a nonland discard puts a +1/+1 counter on the conniver (this, the target or the subject). */
  | { k: 'connive'; who: 'self' | 'target' | 'subject' }
  /** Each other player discards a card; you draw a card for each card discarded this way (Syphon Mind). */
  | { k: 'syphon' }
  /** All creatures get -X/-X until end of turn (X from the spell). */
  | { k: 'shrinkAll' }
  /** The player who cast the triggering spell loses life equal to its mana value. */
  | { k: 'loseSpellMv' }
  /** Look at and exile the top card of each player's library; you may play them free for as long as they stay exiled. */
  | { k: 'extractPower' }
  /** Exile the top card of the damaged player's library; you may play it, spending any mana (Klaw). */
  | { k: 'klaw' }
  /** The discarded card (the subject) may be exiled: playable until the end of your next turn ('next'), this turn ('turn'), or kept with the source ('stash'). */
  | { k: 'exileDiscarded'; until: 'next' | 'turn' | 'stash' }
  /** Currency Converter: put a stashed card into its owner's graveyard; a land makes a Treasure, a nonland a 2/2 black Rogue. */
  | { k: 'unstash' }
  /** Glorious Purpose: +1/+1 counter on the subject and a plan counter here; the sixth sacrifices this and exiles four cards to cast free. */
  | { k: 'plan' }
  /** Lady Loki: exile the spell, then cards until a nonland card; damage each opponent by the mana value difference; cast that card free. */
  | { k: 'ladyLoki' }
  /** Miracle {0}: cast the drawn card (the subject) free if it is still in hand. */
  | { k: 'miracle' }
  /** Exile cards from the top until a nonland card; it gets two time counters and suspend (Kang Prime); or the target graveyard card (target). */
  | { k: 'suspend'; target?: boolean }
  /** Unearth: return this from your graveyard with haste; exile it at the next end step or if it would leave. */
  | { k: 'unearth' }
  /** Killmonger: +1/+0 for each artifact the defending player controls. */
  | { k: 'pumpPerDefenderArtifact' }
  /** The damaged player sacrifices an artifact of their choice. */
  | { k: 'sacArtifact' }
  /** Tap the target, goad it; until your next turn its combat damage to a player draws you a card (Kang Dynasty). */
  | { k: 'dynasty' }
  /** Villainous choice: the damaged player sacrifices a nontoken creature, or loses 2 life and you draw two cards. */
  | { k: 'villainous' }
  /** Draw a card for each other creature you control sharing a creature type with this; if you do, discard a card. */
  | { k: 'titanDraw' }
  /** The next spell of the chosen type you cast this turn can be cast as though it had flash. */
  | { k: 'flashNext' }
  /** Each creature that convoked this spell connives. */
  | { k: 'conniveConvokers' }
  /** Archnemesis: it enchants that player now (the attacking player, or the target). */
  | { k: 'enchantPlayer' }
  /** Gain control of the target until end of turn (`untilNext`: until the end of your next turn); untap it, haste, extra types. */
  | { k: 'borrow'; untilNext?: boolean; /** It can't be sacrificed for as long (Stilt-Man). */ noSac?: boolean; keywords?: Keyword[]; annihilator?: number; untap?: boolean; haste?: boolean; addType?: string }
  /** A goaded target that can't block this turn either (Puppet Master). */
  | { k: 'goadNoBlock' }
  /** Living Laser: a nonlegendary token copy, tapped and attacking, for each card you discarded this turn; exiled at the next end step. */
  | { k: 'laserCopies' }
  /** Loki: a nonlegendary Illusion token copy of the target, tapped and attacking; sacrificed (exiled) at the next end step. */
  | { k: 'lokiCopy' }
  /** Helmut Zemo: you may cast the target card from your graveyard this turn; it is exiled after; casting it gives the source a counter. */
  | { k: 'zemo' }
  /** Coin of Fate: exile two creature cards from your graveyard; an opponent puts one on the bottom of your library, the other returns tapped; you become the monarch. */
  | { k: 'coinOfFate' }
  /** Exile each opponent's graveyard; a token copy of the target creature card (now exiled) that is an artifact and no other card type. */
  | { k: 'espers' }
  /** Sacrifice the source. */
  | { k: 'sacSelf' }
  /** Mill three, then each opponent chooses a creature card in your graveyard; return those under your control. */
  | { k: 'rejoin' }
  /** Shadow: you may sacrifice another nonland permanent; if you do, draw two and each opponent loses life equal to its mana value. */
  | { k: 'throw' }
  /** Gogo: becomes a copy of the target until end of turn (keeping its name); both get +2/+0 and haste and attack if able. */
  | { k: 'gogo' }
  /** Each player may discard their hand and draw `n`; `damage` to each opponent who did. */
  | { k: 'wheelMay'; n: number; damage?: number }
  /** Strago and Relm: the target opponent exiles cards until an instant, sorcery or creature card; you may cast it free (a creature gets haste and is sacrificed at the next end step). */
  | { k: 'strago' }
  /** Esper Valigarmanda I: exile an instant or sorcery card from each graveyard (kept with the Saga). */
  | { k: 'valigarmandaExile' }
  /** Esper Valigarmanda II-IV: add {R} per lore counter; the cards it exiled can be cast this turn with any mana. */
  | { k: 'valigarmandaCast' }
  /** Kefka: exile a card at random from each opponent's graveyard; cast the spells free; their owners lose life equal to their mana value. */
  | { k: 'kefka' }
  /** Locke: each player mills a card; a land makes a Treasure; you may cast one spell from among them this turn. */
  | { k: 'mug' }
  /** Mog: each player may discard a card, then draws; a creature card makes a Moogle, a noncreature card +1/+1 counters on your Moogles. */
  | { k: 'mogDance' }
  /** Flip a coin; win: two tapped Treasures (Setzer). */
  | { k: 'coinTreasure' }
  /** Create The Blackjack, a legendary 3/3 flying Vehicle artifact token with crew 2. */
  | { k: 'blackjack' }
  /** Tragic Arrogance: you choose an artifact, creature, enchantment and planeswalker of each player; the other nonland permanents are sacrificed. */
  | { k: 'tragic' }
  /** Archfiend of Depravity: that player keeps up to two creatures and sacrifices the rest. */
  | { k: 'keepTwo' }
  /** Put all creature cards from all graveyards onto the battlefield under your control. */
  | { k: 'riseAll' }
  /** Combustible Gearhulk: the target opponent lets you draw three, or you mill three and it deals their total mana value to them. */
  | { k: 'gearhulk' }
  /** Exile the target and all tokens its controller controls with the same name. */
  | { k: 'exileSameName' }
  /** Palace Jailer: exile the target until an opponent becomes the monarch. */
  | { k: 'jail' }
  /** Demolition Field: destroy the target land; its controller may search for a basic land, then you may. */
  | { k: 'demolish' }
  /** Phoenix Down: return the target creature card (mana value 4 or less) tapped, or exile the target Skeleton, Spirit or Zombie. */
  | { k: 'phoenixDown' }
  /** Destroy all nonland permanents your opponents control (Ruinous Ultimatum). */
  | { k: 'destroyOppNonland' }
  /** G'raha Tia: pay life equal to the spell's mana value for a 1/1 Hero with that many +1/+1 counters (once a turn). */
  | { k: 'grahaHero' }
  /** Partner with: the controller may put the named card from their library into their hand. */
  | { k: 'partnerWith'; name: string }
  /** The target pump's "one or two targets": the same for up to one more, chosen (K't'inga, Vic Fontaine). */
  | { k: 'pumpAlso'; power: number; toughness: number; keywords?: Keyword[]; filter?: CardFilter; own?: boolean }
  /** The target player chooses a colour and adds one mana of it (The Warring Triad). */
  | { k: 'triadMana' }
  /** Create a token with this card definition (a copy of a permanent spell). */
  | { k: 'tokenOf'; def: CardDef }
  /** Cmdr. Troi: the opponent whose turn it is may cast a spell from hand free; you copy it, or draw a card. */
  | { k: 'troi' }
  /** Job select: create a 1/1 colorless Hero creature token and attach the source to it. */
  | { k: 'jobSelect' }
  /** Good King Mog XII, II and III: noncreature spells you cast this turn copy a non-Saga token you control. */
  | { k: 'mogCopyOn' }
  /** Put +1/+1 counters on the creature the source is attached to. */
  | { k: 'countersHost'; n: number }
  /** Thancred Waters: the target legendary permanent is indestructible while you control the source. */
  | { k: 'guard' }
  /** Blue Mage's Cane: exile an instant or sorcery card from the defending player's graveyard; pay {3} to cast a copy. */
  | { k: 'blueMage' }
  /** Untap the target. */
  | { k: 'untapTarget' }
  /** Fandaniel: each opponent sacrifices a nontoken creature or loses 2 life per instant and sorcery card in your graveyard. */
  | { k: 'fandaniel' }
  /** Reaper's Scythe: a counter on the source for each player who lost life this turn. */
  | { k: 'soulCounters' }
  /** Estinien: draw X and lose X life, X = opponents dealt combat damage by Estinien or a Dragon this turn. */
  | { k: 'estinien' }
  /** Krile: return a creature card with the cast spell's mana value from your graveyard to your hand (once a turn). */
  | { k: 'krile' }
  /** Urianger: look at the top card and exile it face down with the source. */
  | { k: 'uriangerLook' }
  /** Urianger: cards exiled with the source can be played this turn, spells for {2} less. */
  | { k: 'uriangerPlay' }
  /** Put a land card from your hand onto the battlefield. */
  | { k: 'landFromHand' }
  /** Look at the top `n` cards; `take` go to your hand, the rest to the bottom. */
  | { k: 'dig'; n: number; take: number }
  /** Counter an activated or triggered ability of the caster's choice (Sublime Epiphany). */
  | { k: 'counterAbility' }
  /** Pavel Chekov: ask how this player's draws go until their next upkeep (`Player.chekovMode`). */
  | { k: 'chekovAsk' }
  /** Cast the target instant card from your graveyard without paying its mana cost; exile it afterwards. */
  | { k: 'castFreeExile' }
  /** Put the source (just died) on the bottom of its owner's library. */
  | { k: 'bottomSelf' }
  /** Remove the enchanted creature from combat; draw a card per tapped creature its controller controls. */
  | { k: 'stasis' }
  /** Add one mana of the colour you need most. */
  | { k: 'addPoolAny'; n: number }
  /** Hildibrand: castable from the graveyard as its Adventure until the end of your next turn. */
  | { k: 'adventureFromGy' }
  /** Create a tapped Treasure token. */
  | { k: 'treasureTapped' }
  /** Create tapped Vibranium tokens (indestructible artifacts: {T}: add {C}, not for nonartifact spells). */
  | { k: 'vibranium'; n: number }
  /** Add this much mana in the colours your hand needs (the engine picks; it empties as the step ends). */
  | { k: 'poolAny'; n: number; /** The mana stays until end of turn. */ allTurn?: boolean; /** The colours are already decided (no 'poolMix' ask). */ decided?: boolean }
  /** Station: put charge counters equal to the tapped creature's power (`item.x`) on the source. */
  | { k: 'station' }
  /** Create N Food tokens. */
  | { k: 'food'; n: number }
  /** A +1/+1 counter on the source if the subject has greater power (Ensign Kim). */
  | { k: 'kimGrow' }
  /** Squad: a token copy of the source for each time its squad cost was paid (X). */
  | { k: 'squad' }
  /** The target opponent exiles from the top until a creature card; you assimilate it; the rest go to the bottom (The Borg Queen). */
  | { k: 'borgReveal' }
  /** Gift of Perfection: each opponent reveals until a creature card; you assimilate one of them (the engine's pick); the rest go to the bottom. */
  | { k: 'giftPerfection' }
  /** Destroy all creatures; a 1/1 Borg artifact token for each nonartifact creature destroyed. */
  | { k: 'joinCollective' }
  /** A 1/1 Borg artifact token for each charge counter on the source. */
  | { k: 'chamberTokens' }
  /** Mill five; you may put up to two artifact cards milled this way into your hand. */
  | { k: 'transwarp' }
  /** Võx: the next artifact creature spell and the next Spacecraft spell you cast this turn have undaunted. */
  | { k: 'vox' }
  /** For each opponent, you may assimilate a creature card put into their graveyard from the battlefield this turn. */
  | { k: 'assimilateWounded' }
  /** Exile the target opponent's graveyard (linked to the source). */
  | { k: 'assessorExile' }
  /** You may assimilate a creature card exiled with the source. */
  | { k: 'assessorAssimilate' }
  /** Exile the Borg assimilated with the source, then return it under its owner's control. */
  | { k: 'releaseLinked' }
  /** Exile the target; 1/1 Borg artifact tokens equal to its mana value. */
  | { k: 'deliverChaos' }
  /** Hugh: replicate {2}{U} for the artifact spell cast (paid once when affordable; the engine decides). */
  | { k: 'hughReplicate' }
  /** Add one mana of any one colour for each charge counter on the source. */
  | { k: 'diamond' }
  /** Put the target card from your graveyard on top of your library. */
  | { k: 'topFromGy' }
  /** Conquest Mission: a quest counter on the source, then one Borg token (two at six or more counters). */
  | { k: 'conquest' }
  /** Commander Spock: reveal the top card; cast it free if its mana value is at most your differently named lands, put a land onto the battlefield tapped; if it is still on top, draw. */
  | { k: 'spockReveal' }
  /** Captain Kirk: put a basic land card or Starship Enterprise from your library or graveyard into your hand. */
  | { k: 'kirkSearch' }
  /** Create a token copy of the source. */
  | { k: 'copySelf' }
  /** Untap up to N other target creatures. */
  | { k: 'untapUpTo'; n: number }
  /** Tap up to N other target creatures. */
  | { k: 'tapUpTo'; n: number; /** Any permanents, not only creatures. */ any?: boolean }
  /** Uhura: the target opponent exiles the top X cards; you may cast an instant or sorcery among them free; the rest go to the bottom. */
  | { k: 'uhura' }
  /** Janice Rand: a +1/+1 counter on the subject, then reveal until a land and put it onto the battlefield tapped; the rest go to the bottom. */
  | { k: 'janice' }
  /** T'Pring: your strongest other creature may fight the target; you draw when either dies this turn. */
  | { k: 'tpring' }
  /** The subject (a sacrificed creature) returns to the battlefield at the beginning of the next end step. */
  | { k: 'returnSubjectEnd' }
  /** A +1/+1 counter on the source for each land the damaged player controls. */
  | { k: 'planetKiller' }
  /** S.S. Botany Bay: each opponent exiles a card from their graveyard; you may exile one of yours (linked to the source). */
  | { k: 'botanyExile' }
  /** Return each creature card you own exiled with the source to the battlefield. */
  | { k: 'botanyReturn' }
  /** Starfleet Communicator: draw X, then put up to X lands from hand tapped (X: other creatures with a Communicator). */
  | { k: 'communicator' }
  /** The target phases out (until its controller's next untap step). */
  | { k: 'phaseOutTarget' }
  /** Jace, Multiverse Architect: the active player may pay {2}; if they don't, their creatures can't attack your Jaces this turn. */
  | { k: 'jaceTax' }
  /** Then put a card from your hand on the bottom of your library. */
  | { k: 'handToBottom' }
  /** Goes on only the first time the source's ability resolves each turn (Nissa, Leyline Tamer). */
  | { k: 'firstResolution' }
  /** Dack Fayden, Helping Hand: one creature from your library for each opponent, goaded for the rest of the game. */
  | { k: 'dackGift' }
  /** Teferi's Reproach: protection from everything, a life total that can't change, and nonland permanents phase out. */
  | { k: 'reproach' }
  /** The subject returns under your control at the beginning of the next end step (Avacyn, Angel of Horror). */
  | { k: 'comeback' }
  /** Jhoira, Weatherlight Corsair: the target opponent's first historic permanent card is yours; lose its mana value in life. */
  | { k: 'jhoira' }
  /** Copy the target spell this many times (Venser, Fervent Forger). */
  /** You may pay X life; draw that many cards (Niv-Mizzet, Ghost Counsel). */
  | { k: 'payLifeDraw' }
  /** Tap the creatures the trigger is about and put a stun counter on each (Tamiyo, Upriser Crowned). */
  | { k: 'tapStunCards' }
  /** The Ur-Sphinx: each player mills X; then one free cast for each player in `left`, among `cards`. */
  | { k: 'urMill' }
  | { k: 'urCast'; left: { seat: number; cards: number[] }[] }
  /** Create a Gingerbrute token; its own ability: only creatures with haste can block it this turn. */
  | { k: 'gingerbrute' }
  | { k: 'hasteOnlySelf' }
  /** Create a Map token. */
  | { k: 'map' }
  /** Impending: remove a time counter from the source. */
  | { k: 'impendingTick' }
  /** The target creature explores (a Map token). */
  | { k: 'exploreTarget' }
  /** Create an Incubator token with this many +1/+1 counters; `exiled`: exile all creatures first and use their number (Sunfall). */
  | { k: 'sunfall' }
  /** White Sun's Twilight. */
  | { k: 'twilight' }
  /** Exile your creatures; put as many creature cards from your library onto the battlefield, now or at the next end step (`later`). */
  | { k: 'massPolymorph'; later?: boolean }
  | { k: 'revealCreatures'; n: number }
  /** Occult Epiphany: draw X, discard X, a Spirit for each card type discarded. */
  | { k: 'occultEpiphany' }
  /** Each opponent loses the life they already lost this turn (Archfiend of Despair). */
  | { k: 'lossAgain' }
  /** The target player sacrifices a permanent of these types (Archon of Cruelty). */
  | { k: 'targetSacrifices'; types: CardType[] }
  /** Amass: put counters on an Army you control (made first if there is none), which becomes this creature type too. */
  | { k: 'amass'; n: number; subtype: string }
  /** The trigger's subject gains these until end of turn. */
  | { k: 'subjectKeywords'; keywords: Keyword[] }
  /** Proteus Staff. */
  | { k: 'proteus' }
  /** Put N loyalty counters on a Jace token you control, made first if there is none. */
  | { k: 'empowerJace'; n: number }
  /** Fact or Fiction: an opponent separates the top five cards into two piles. */
  | { k: 'factOrFiction' }
  /** The source becomes a copy of the target until end of turn (not legendary, a Robot artifact). */
  | { k: 'shoreLeave' }
  /** Each player shuffles their hand and graveyard into their library, then draws seven. */
  | { k: 'echoOfEons' }
  /** Scute Swarm: a 1/1 Insect, or a copy of the source with six or more lands. */
  | { k: 'scute' }
  /** Guardian Project: draw if the subject's name is unique among your creatures and creature cards in your graveyard. */
  | { k: 'guardianProject' }
  /** Brainstorm: draw three, then put two cards from your hand on top (the engine picks the worst). */
  | { k: 'brainstorm'; /** Draw this many instead of three (Brainsurge). */ n?: number }
  /** Ponder: look at the top three, keep them in the best order or shuffle (the engine decides). */
  | { k: 'ponder' }
  /** Satyr Wayfinder: reveal the top four, a land into your hand, the rest into your graveyard. */
  | { k: 'satyr' }
  /** Destroy all permanents matching the filter. */
  | { k: 'destroyPermanents'; filter: CardFilter }
  /** You may sacrifice another creature (matching the filter); the rest of the ability happens only if you do. */
  | { k: 'sacThen'; filter?: CardFilter }
  /** Return all other matching creature cards from your graveyard to the battlefield. */
  | { k: 'reanimateAll'; filter: CardFilter }
  /** Until end of turn, a creature that deals combat damage to you is destroyed and you create a 2/1 red Klingon Warrior with haste. */
  | { k: 'vengeance' }
  /** Goad up to N target creatures (chosen from creatures you don't control). */
  | { k: 'goadUpTo'; n: number }
  /** Exile up to N target permanents matching the filter. */
  | { k: 'exileUpTo'; n: number; filter: CardFilter; /** Only if cast during your main phase (Return to Dust). */ mainOnly?: boolean; /** Not the spell's own target. */ notTarget?: boolean }
  /** Goad every creature you don't control. */
  | { k: 'goadAll' }
  /** Koloth: each player creates two 1/1 white Tribbles that can't block; all Tribbles are goaded while you control the source. */
  | { k: 'tribbles' }
  /** Alexander: each player reveals the top card and draws; damage equal to the greatest mana value revealed to a random opponent. */
  | { k: 'alexander' }
  /** A tapped and attacking 2/1 red Klingon Warrior with haste for each opponent attacked, attacking that player. */
  | { k: 'riteTokens' }
  /** Exile the target player's graveyard; each opponent loses 1 life per creature card exiled. */
  | { k: 'sinsExile' }
  /** Concerted Effort: your creatures share flying, first strike, double strike, trample, vigilance and protection until end of turn. */
  | { k: 'concerted' }
  /** The subject gets +1/+0 for each other attacking creature that shares a creature type with it. */
  | { k: 'animosity' }
  /** An extra combat after the second main phase; creatures that attacked this turn untap as it begins. */
  | { k: 'worldAtWar' }
  /** Exert the source: untap your other creatures and add a combat phase after this one. */
  | { k: 'celebrant' }
  /** Do nothing (the "no" option of a choice). */
  | { k: 'pass' }
  /** Untap all creatures that attacked this turn. */
  | { k: 'untapAttackedTurn' }
  /** Grilka: the target deals combat damage this turn makes that many tapped Treasures for you. */
  | { k: 'grilkaHit' }
  /** Goad the target and the source while you control the source (Kang). */
  | { k: 'goadLinked' }
  /** You may return up to one matching card from your graveyard to your hand. */
  | { k: 'regrowUpTo'; filter: CardFilter }
  /** You may put a matching card from your hand onto the battlefield. */
  | { k: 'putHandUpTo'; filter: CardFilter; /** Up to this many (default 1). */ n?: number; tapped?: boolean; /** Extra +1/+1 or charge counters: the number of differently named lands you control. */ namedBonus?: boolean; /** It gains haste; at the next end step it goes to the bottom of your library and you draw (U.S.S. Farragut). */ farragut?: boolean }
  /** B'Elanna Torres: reveal the top card; an artifact draws a card, otherwise two +1/+1 counters on the source. */
  | { k: 'belanna' }
  /** The spell is exiled with this many time counters (suspended again: Chronomantic Escape). */
  | { k: 'resuspend'; time: number }
  /** Parley: each player reveals their top card and draws; a +1/+1 counter on the source for each nonland card. */
  | { k: 'parley' }
  /** Double each kind of counter on the target. */
  | { k: 'doubleOn' }
  /** Guinan: a +1/+1 counter on each creature you control that entered this turn; draw if two or more. */
  | { k: 'guinan' }
  /** Kes: a time counter on the source, draw that many; sacrifice it at nine. */
  | { k: 'kes' }
  /** Draw a card, then discard one (the engine picks); a nonland discard puts two charge counters on your best artifact. */
  | { k: 'lootCharge' }
  /** Exile the target permanent; it returns under its owner's control at the beginning of the next end step. */
  | { k: 'flicker'; /** Also exile your next most valuable other permanent (Temporal Tribulation's second target). */ second?: boolean }
  /** The target's owner draws two cards, then shuffles it into their library. */
  | { k: 'tuckDraw' }
  /** Put a Spacecraft card from your hand or graveyard onto the battlefield (the engine's pick). */
  | { k: 'putSpacecraft' }
  /** Discard your hand, then draw that many cards. */
  | { k: 'redrawHand' }
  /** A token that is tapped and attacking the source's defender; exiled at the next end step. */
  | { k: 'attackingToken'; power: number; toughness: number; name: string; keywords?: Keyword[]; subtypes?: string[] }
  /** Tap all creatures your opponents control. */
  | { k: 'tapOppCreatures' }
  /** Fevered Visions: that player draws (done by the turn's own trigger); 2 damage if it is an opponent with four or more cards. */
  | { k: 'feveredBurn' }
  /** Exile the target nonland permanent; each other player creates a token copy of it. */
  | { k: 'fracture' }
  /** Put your commander from the command zone into your hand. */
  | { k: 'beacon' }
  /** Until your next turn, creatures can't attack you. */
  | { k: 'noAttackYou' }
  /** Untap up to N lands you control. */
  | { k: 'untapLands'; n: number }
  /** The target's controller creates a token (Pongify's Ape, Bovine Intervention's Ox). */
  | { k: 'tokenForTarget'; power: number; toughness: number; name: string; colors: Color[] }
  /** Put N charge counters: on the target, on the source (`self`), or on your best Spacecraft or artifact (`best`). */
  | { k: 'charge'; n: number; self?: boolean; best?: boolean; /** As many as there are (Paradox Zone). */ double?: boolean }
  /** Assimilate: the target creature card (or permanent) comes under your control with a +1/+1 counter as a Borg artifact creature. */
  | { k: 'assimilate' }
  /** Up to N permanents you control gain indestructible until end of turn (the engine picks your most valuable). */
  | { k: 'upToIndestructible'; n: number }
  /** Copy the triggered ability you control nearest the top of the stack this many times (Mister Fantastic). */
  | { k: 'copyTrigger'; n: number }
  /** Human Torch: his combat damage to an opponent this turn is also dealt to each other opponent. */
  | { k: 'torch' }
  /** Double the counters (not stun counters) on each permanent you control (The Thing). */
  | { k: 'doubleCountersAll' }
  /** Search your library for a card with this name and put it into your hand. */
  | { k: 'tutorName'; name: string }
  /** Until the end of your next turn, the target attacks the damaged player each combat if able (Silver Surfer). */
  | { k: 'surferForce' }
  /** Exile all creatures and graveyards (Ultimate Nullification). */
  | { k: 'nullify' }
  /** Create a token copy of the source. */
  | { k: 'copySelfToken'; n?: number }
  /** A +1/+1 counter on the source; it and the target can't be blocked this turn (Lockjaw). */
  | { k: 'lockjaw' }
  /** Each player gains control of the creatures they own (Alicia Masters). */
  | { k: 'returnControl' }
  /** The target deals damage equal to its power to each other creature (Nova Flame). */
  | { k: 'novaFlame' }
  /** Damage to each opponent equal to the number of colours of the cast spell (Crystal). */
  | { k: 'crystal' }
  /** Draw X and gain X life, X = colours among your permanents and spells you cast this turn (First Family). */
  | { k: 'firstFamily' }
  /** Other creatures you control attacking the same player get +2/+0 if that player has more life than you (Namor). */
  | { k: 'namor' }
  /** Exile a random instant or sorcery card from your graveyard; cast it for free at your next upkeep (Power Pack). */
  | { k: 'powerPack' }
  /** You draw; the damaged opponent draws and can't attack you during their next turn (Willie Lumpkin). */
  | { k: 'lumpkin' }
  /** The source Vehicle becomes an artifact creature until end of turn. */
  | { k: 'animateSelf' }
  /** Sacrifice the source and create four 4/4 flying, haste Constructs (The Fantasticar). */
  | { k: 'fantasticar' }
  /** Exile the target card from an opponent's graveyard; draw if it was a creature card (Negative Zone Portal). */
  | { k: 'portalExile' }
  /** With four or more creature cards exiled with it, flip a coin; on a loss sacrifice it and return one of them at random (Negative Zone Portal). */
  | { k: 'portalFlip' }
  /** Draw cards equal to the number of cards in the target player's hand (Recurring Insight). */
  | { k: 'drawTargetHand' }
  /** Cascade: exile until a nonland card with lower mana value, cast it for free, the rest to the bottom. */
  | { k: 'cascade'; mv: number }
  /** Untap the target creature; an additional combat follows this main phase (Seize the Day). */
  | { k: 'seizeDay' }
  /** The next instant or sorcery you cast this turn is copied (Galvanic Iteration). */
  | { k: 'galvanic' }
  /** Goad all creatures your opponents control; they can't block until your next turn (Taunt from the Rampart). */
  | { k: 'taunt' }
  /** The source becomes a copy of the target until end of turn (Mirage Mirror). */
  | { k: 'mirrorTarget' }
  /** The casting opponent exiles their top card; you may cast it for free if it is a nonland card (Mind's Dilation). */
  | { k: 'dilation' }
  /** Top five: permanents onto the battlefield, the rest into your hand (Genesis Ultimatum). */
  | { k: 'genesis' }
  /** The target's controller creates a 2/2 white Ox (Bovine Intervention). */
  | { k: 'oxForTarget' }
  /** Top three: the best to your hand, one exiled and playable this turn, one on the bottom (Expressive Iteration). */
  | { k: 'expressive' }
  /** Destroy an opponent's best enchantment (Hull Breach's third mode, with the artifact as the target). */
  | { k: 'destroyBestEnchantment' }
  /** Destroy all creatures; you gain 1 life for each one destroyed (Avenge). */
  | { k: 'wrathGain' }
  /** Attacking creatures (you control) get keywords and/or +X/+0 where X is the source's power (Iron Man, War Machine, Firebird). */
  | { k: 'grantAttackers'; keywords?: Keyword[]; modified?: boolean; others?: boolean; sourcePower?: boolean }
  /** Put +1/+1 counters on the trigger's subject. */
  | { k: 'countersSubject'; n: number }
  /** Draw X; with X of 5 or more you may cast a Hero spell from your hand for free (West Coast Expansion). */
  | { k: 'westCoast' }
  /** Add X mana of one colour that lasts until end of turn (Photon). */
  | { k: 'poolX' }
  /** The two attackers gain first strike and get a counter when they deal combat damage to a player (Love on the Battlefield). */
  | { k: 'loveBattle' }
  /** Exile the top two face down; you may cast a Hero or noncreature card exiled with the source for free (Scarlet Witch). */
  | { k: 'witch' }
  /** Put a creature card that matches from your hand onto the battlefield (Avengers Quinjet). */
  | { k: 'fromHandToField'; filter: CardFilter }
  /** Return the best matching card from your graveyard to your hand. */
  | { k: 'regrowFiltered'; filter: CardFilter }
  /** Put the source back onto the battlefield from your graveyard, tapped and attacking (Jocasta). */
  | { k: 'returnAttacking' }
  /** The source phases out until your next turn (Vision). */
  | { k: 'phaseOutSelf' }
  /** For each opponent, up to one target permanent of theirs that matches is destroyed (Dismantling Wave). */
  | { k: 'perOppDestroy'; filter: CardFilter }
  /** Destroy all artifacts and enchantments. */
  | { k: 'destroyArtEnch' }
  /** Return the subject card to the battlefield; the source returns attached to it at the next end step (Gift of Immortality). */
  | { k: 'giftReturn' }
  /** Choose a creature type (the engine picks yours most common); return all other creatures to their owners' hands. */
  | { k: 'palisade' }
  /** The target creature can't be blocked this turn except by creatures with haste (Speed). */
  | { k: 'hasteOnlyBlock' }
  /** Damage dealt to you and your creatures this turn is dealt to the target instead (Heroic Sacrifice). */
  | { k: 'heroicSacrifice' }
  /** Counter the target spell; its controller draws two and you draw one at the next upkeep (Arcane Denial). */
  | { k: 'arcaneDenial' }
  /** Return the target to its owner's hand; if it was an artifact, put a +1/+1 counter on the source (Rescue). */
  | { k: 'rescue' }
  /** Put +1/+1 counters on the source equal to X. */
  | { k: 'countersSelfX' }
  /** The target player becomes the monarch. */
  | { k: 'monarchTarget' }
  /** The source deals damage equal to its power to the subject creature (Storm). */
  | { k: 'damageSubjectByPower' }
  /** Destroy all permanents except those of these types (Scourglass). */
  | { k: 'destroyAllExcept'; types: CardType[] }
  /** 1/1 white Soldiers, one for each +1/+1 counter on the source (Royal Talon Fighter Jet). */
  | { k: 'soldiersPerCounters' }
  /** The target gets +X/+0 and these keywords, X = the source's power (Storm). */
  | { k: 'pumpBySourcePower'; keywords?: Keyword[] }
  /** Create a creature token and attach the source Equipment to it (Midnight Angel Armor). */
  | { k: 'attachToken'; name: string; power: number; toughness: number; colors: Color[] }
  /** Okoye: a +1/+1 counter on the target; when it attacks the monarch this turn, double strike and trample. */
  | { k: 'okoye' }
  /** Shuri: draw with 3+ artifacts; then with 6+ artifacts, creatures you control get +2/+2. */
  | { k: 'shuri' }
  /** Reveal the top N; a permanent onto the battlefield with an indestructible counter, one into your hand, the rest into the graveyard. */
  | { k: 'wakandaForever'; n: number }
  /** Mill N, then an artifact or land card from among them into your hand (T'Chaka). */
  | { k: 'millTakeArtLand'; n: number }
  /** Heart-Shaped Herb: blink one of your creatures with three +1/+1 counters, then become the monarch. */
  | { k: 'herb' }
  /** Look at the top card: a permanent may go onto the battlefield, otherwise into your hand (N'Yami-Class Mother Ship). */
  | { k: 'topToField' }
  /** Martial Coup: X 1/1 Soldiers; with X 5 or more, destroy all other creatures first. */
  | { k: 'martialCoup' }
  /** A token copy of the creature this Equipment is attached to (Helm of the Host). */
  | { k: 'copyHost'; mods: CopyMods }
  /** Attach the subject Equipment to the target creature (Hammer of Nazahn). */
  | { k: 'attachSubjectTo' }
  /** Conduit of Worlds: the target permanent card may be cast from your graveyard this turn; no more spells after it. */
  | { k: 'conduit' }
  /** Return the target artifact card from your graveyard to the battlefield with a finality counter. */
  | { k: 'reanimateFinal' }
  /** Exile the source, then return it to the battlefield (Kimoyo Beads' Prime Bead). */
  | { k: 'blinkSelf' }
  /** Hatut Zeraze: a token copy of the source for each time you cast your commander from the command zone. */
  | { k: 'copyPerCommanderCast' }
  /** Fight for the Throne: the subject creature fights the target; if the target dies and you control your commander, become the monarch. */
  | { k: 'throneFight' }
  /** Discard your hand, then draw this many cards. */
  | { k: 'discardHandDraw'; n: number }
  /** Deal this much damage to one target of the engine's choice: an opposing creature it kills, else the opponent with the least life. */
  | { k: 'damageBestAny'; n: number }
  /** Deal damage equal to the source's power to each opponent. */
  | { k: 'powerToEachOpp' }
  /** Batroc: damage equal to its power to each of up to X creatures, X the times it was kicked (chosen). */
  | { k: 'damageUpToKicked' }
  /** Look at the top n cards: you may put a matching card onto the battlefield; the rest go to the bottom in a random order (Ureni). */
  | { k: 'lookPut'; n: number; filter: CardFilter }
  /** A token copy of the target permanent, with changes (Will of the Temur). */
  | { k: 'copyToken'; mods: CopyMods; /** The tokens gain haste. */ haste?: boolean; /** One plus this many copies (Rionya). */ onePlus?: Count; /** Kicked: this many copies instead (Rite of Replication). */ kickedN?: number; /** This many copies, sacrificed at the beginning of the next end step (Venser, Fervent Forger). */ copies?: number; sacEnd?: boolean }
  /** The target player (or you) draws cards equal to the greatest mana value among permanents you control. */
  | { k: 'drawGreatestMv' }
  /** A token copy of the cast spell (Reflections of Littjara: a copy of a permanent spell becomes a token). */
  | { k: 'copySpell'; /** X times (replicate). */ nX?: boolean; /** Once for each time you cast your commander from the command zone this game (Thunderclap Drake). */ perCommanderCast?: boolean }
  /** Copy the target instant or sorcery spell (Rootha, Mercurial Artist). */
  | { k: 'copyTargetSpell'; n?: number }
  /** When you next cast an instant or sorcery spell this turn, copy it once per cast of your commander (Thunderclap Drake). */
  | { k: 'copyNextSpell' }
  /** The caster copies the spell for each other creature they control that it could target (Mirrorwing Dragon). */
  | { k: 'mirrorwing' }
  /** `then` when X is at least `min`, else `otherwise` (Prismari Pianist). */
  | { k: 'ifX'; min: number; then: Effect[]; otherwise: Effect[] }
  /** The source becomes a copy of the target until end of turn, except it has myriad (Muddle). */
  | { k: 'mirrorMyriad' }
  /** For each opponent, two 3/3 flying hasty Elementals that attack that opponent this turn if able (Furygale Flocking). */
  | { k: 'flocking' }
  /** Exile the target instant or sorcery card from your graveyard and copy it; you may cast the copy free (Renegade Bull). */
  | { k: 'exileCopyCast' }
  /** Copy the exiled card (the subject); you may cast the copy free (Surge to Victory). */
  | { k: 'castCopy' }
  /** Surge to Victory: exile the target card, creatures you control get +X/+0, and their combat damage this turn casts copies. */
  | { k: 'surge' }
  /** Create a token that's a copy of a creature token you control; it has haste and is sacrificed at the next end step (Determined Iteration). */
  /** `temp`: the token gains haste and is sacrificed at the next end step (Determined Iteration). */
  | { k: 'populate'; temp?: boolean }
  /** Create a Junk token. */
  | { k: 'junk' }
  /** Your life total becomes the number of cards in your library (Invincible Hymn). */
  | { k: 'lifeFromLibrary' }
  /** Put a creature card with mana value X or less from your library or graveyard onto the battlefield (Finale of Devastation). */
  | { k: 'finale' }
  /** With X at least `min`, your creatures get +X/+X and haste (Finale of Devastation). */
  | { k: 'finalePump'; min: number }
  /** Gain life equal to the target's mana value or toughness. */
  | { k: 'gainStat'; of: 'mv' | 'toughness' }
  /** Gain 1 life for each colour of the spell that was cast (Ancient Cornucopia). */
  | { k: 'gainColors' }
  /** X +1/+1 counters on each creature you control, or only on those with this name. */
  | { k: 'countersAllX'; named?: string }
  /** The +1/+1 counters divided as the ability was put on the stack (Lathiel). */
  | { k: 'distribute' }
  /** The trigger's subject's controller creates a token copy of it (Bramble Sovereign). */
  | { k: 'copySubject'; /** You create the token, not the subject's controller (Theoretical Duplication). */ mine?: boolean }
  /** Crafty Cutpurse: tokens created under an opponent's control this turn are created under yours. */
  | { k: 'cutpurse' }
  /** Theoretical Duplication: a copy of each nontoken creature that enters under an opponent's control this turn. */
  | { k: 'duplication' }
  /** Champion of Wits: draw cards equal to its power, then discard two. */
  | { k: 'witsDraw' }
  /** Coiling Oracle: the top card goes onto the battlefield (a land) or into your hand. */
  | { k: 'coilingOracle' }
  /** Kaseto: the target can't be blocked this turn, and gets +N/+N when it has the subtype. */
  | { k: 'slither'; subtype: string; n: number }
  /** Graft (702.58): move a +1/+1 counter from the source onto the creature that entered. */
  | { k: 'graft' }
  /** Primal Empathy: draw with the greatest power on the battlefield, else a +1/+1 counter on a creature you control. */
  | { k: 'primalEmpathy' }
  /** Terastodon: destroy the chosen permanents; each one's controller gets an Elephant for it. */
  | { k: 'terastodon' }
  /** A token copy of each creature token you control (Rhys the Redeemed). */
  | { k: 'copyEachToken' }
  /** A 4/4 black Zombie token copy: of the source, a Zombie too and without a mana cost (eternalize), or of the exiled target, a Zombie only (Lazotep Quarry). */
  | { k: 'zombieCopy'; of: 'self' | 'target' }
  /** Ghalta and Mavren: an attacking Dinosaur (0), or a Vampire for each other attacker (1). */
  | { k: 'ghalta'; mode: 0 | 1 }
  /** Until your next turn, creatures you control have "{T}: Add one mana of any color" (Song of Freyalise). */
  | { k: 'lendMana' }
  /** Sacrifice the source; when you do, find a basic land of these types and gain 1 life (Brokers Hideout). */
  | { k: 'hideout'; types: string[] }
  /** Shuffle, reveal until a nonland card, exile it (the rest go to the bottom); you may cast it free (Creative Technique). */
  | { k: 'creativeTechnique' }
  /** Shuffle, then exile the top card as often as you like; with total mana value 13 or less, cast any of them free (Dance with Calamity). */
  | { k: 'calamity' }
  /** One more card from Dance with Calamity: `ids` were exiled so far. */
  | { k: 'calamityMore'; ids: number[] }
  /** You may cast up to `n` spells from among these exiled cards free, one after the other. */
  | { k: 'castAmong'; ids: number[]; n: number; /** Afterwards, what happens to the cards exiled this way that weren't cast. */ rest?: 'graveyard' | 'instantsHand'; all?: number[] }
  /** Each player exiles cards until a nonland card; you choose which opponent chooses (Plargg and Nassari). */
  | { k: 'plarggExile' }
  /** That opponent chooses one of the nonland cards; you may cast up to two of the others free. */
  | { k: 'plarggPick' }
  /** Two piles of four from the top of your library, one face down and one face up; you choose which opponent chooses (Abstract Performance). */
  | { k: 'piles' }
  /** That opponent chooses the pile that goes to your graveyard; you may cast a spell from the other free, and the rest go to your hand. */
  | { k: 'pilePick' }
  /** For each creature token you control that entered this turn, a tapped and attacking copy, sacrificed at the next end step (Redoubled Stormsinger). */
  | { k: 'stormsinger' }
  /** You may choose a token you control; each other token you control becomes a copy of it (Brudiclad). */
  | { k: 'brudiclad' }
  /** Add {R} for each card in the target player's hand; it stays until end of turn (Rousing Refrain). */
  | { k: 'refrain' }
  /** A hasty token copy of each target, exiled at the next end step (Twinflame). */
  | { k: 'twinflame' }
  /** Creatures with this name can't be blocked this turn (Leitmotif Composer). */
  | { k: 'unblockNamed'; name: string }
  /** Damage to each creature and planeswalker your opponents control: the number of spells you cast this turn (Volcanic Torrent). */
  | { k: 'torrent' }
  /** You may put a commander you own from the command zone onto the battlefield with haste; it returns at the next end step (Hellkite Courser). */
  | { k: 'courser' }
  /** Gain control of the target while the source stays; it loses all abilities and can't attack or block (Opportunistic Dragon). */
  | { k: 'stealMuted' }
  /** Territorial Hellkite: choose an opponent at random it didn't attack last combat; it must attack them, or it taps. */
  | { k: 'territorial' }
  /** Council's dilemma, wild or free (Selvala's Stampede). */
  | { k: 'stampede' }
  /** The source may become a copy of the subject until end of turn, keeping its name and becoming legendary (Sarkhan, Soul Aflame). */
  | { k: 'mirrorSubject' }
  /** Its controller manifests the top card of their library. */
  | { k: 'manifest' }
  /** Turn a manifested card face up. */
  | { k: 'faceUp' }
  /** Rooms: unlock this door (0 the left half, 1 the right). A special action, so it never uses the stack. */
  | { k: 'unlock'; door: 0 | 1; name: string }
  /** Meld: with a permanent named `with` you own and control too, exile both and put them onto the battlefield as `into`. */
  | { k: 'meld'; with: string; into: CardDef }
  /** Exile the top n cards face up; you may play them until the end of this turn ('turn'), your next turn ('next'). `burn`: at the end step, n damage per card still exiled. */
  | { k: 'impulse'; n: number; /** This many instead when the spell was kicked. */ kickedN?: number; until: 'turn' | 'next'; burn?: number; /** Exile X cards instead (X from the trigger: combat damage dealt). */ byTrigger?: boolean; /** Only spells may be cast from among them (no lands). */ spellsOnly?: boolean }
  /** Exile cards until a nonland card (mana value up to maxMv): cast it free when its mana value is at most castMv, else take it. Treasures for the difference when treasureDiff. */
  | { k: 'discover'; castMv: number; maxMv?: number; treasureDiff?: boolean }
  /** The target creature you control deals damage equal to its power to each other creature and each opponent. */
  | { k: 'ignite' }
  /** The owner shuffles the target permanent into their library, then reveals the top card: a permanent goes onto the battlefield. */
  | { k: 'chaosWarp' }
  /** Damage to up to `count` opponents other than the target player (lowest life first). */
  | { k: 'spread'; n: number; count: number }
  /** Until end of turn this becomes a Dragon (and base power and toughness if given) with flying. */
  | { k: 'selfDragon'; power?: number; toughness?: number }
  /** Untap all attacking creatures. */
  | { k: 'untapAttackers' }
  /** After this combat there is an additional combat phase. */
  | { k: 'extraCombat' }
  /** Put the best Dragon creature card from your hand onto the battlefield tapped and attacking. */
  | { k: 'putDragonAttacking' }
  /** For each opponent other than the defender, a token copy attacks that player; exiled at end of combat. */
  | { k: 'myriad' }
  /** Destroy the best artifact the damaged opponent controls. */
  | { k: 'destroyOppArtifact' }
  /** Damage to each opponent other than the player this trigger is about. */
  | { k: 'burnOthers'; n: number }
  /** Pay as much {R} as you can: that much damage to the target. */
  | { k: 'dieBurn' }
  /** Look at the top n cards: a card of this subtype goes to hand, the rest to the bottom. */
  /** `anyOrder`: its controller orders the cards that go to the bottom (else they go there in a random order). */
  | { k: 'lookTake'; n: number; subtype: string; anyOrder?: boolean }
  /** If the top card matches the filter, put it into your hand. */
  | { k: 'topToHand'; filter: CardFilter }
  /** As this artifact enters it may become a copy of the best creature until end of turn, with haste. */
  /** Untap up to n of your lands (mana that is added and spent at once). */
  | { k: 'ritual'; n: number; perTappedOppLand?: boolean }
  /** Return this card from your graveyard to your hand. */
  | { k: 'toHandSelf' }
  /** Return this permanent to its owner's hand. */
  | { k: 'bounceSelf' }
  /** Create a Treasure if you control a Dragon or hold one in hand (behold). */
  | { k: 'beholdTreasure' }
  /** Discard lands you have no use for, then draw that many cards. */
  | { k: 'rummageAny'; /** At most this many cards (Daretti). */ max?: number }
  /** Create tokens that are copies of the card exiled for the cost (Osgir). */
  | { k: 'tokensOfSubject'; n: number }
  /** Sacrifice a permanent that matches (your choice); the rest happens only if you do (Daretti). */
  | { k: 'sacOneThen'; filter: CardFilter }
  /** Reveal cards until one matches: it enters, the rest go to the bottom; `hurt`: that many damage to you (Audacious Reshapers). */
  | { k: 'revealUntil'; filter: CardFilter; hurt?: boolean }
  /** Token copy of the target creature card in a graveyard. */
  | { k: 'copyCard'; mods: CopyMods }
  /** The target can't block this turn. */
  | { k: 'cantBlockTarget' }
  /** Demonstrate: copy this spell, then an opponent you choose copies it too. */
  | { k: 'demonstrate' }
  /** The source becomes prepared: a copy of its prepare spell waits in exile, castable while it is prepared. */
  | { k: 'prepare' }
  /** A Class gains this level. */
  | { k: 'level'; n: number }
  /** Echo: pay it or sacrifice the source. */
  | { k: 'echo' }
  /** Encore: a token copy of the source for each opponent, which attacks that opponent this turn if able. */
  | { k: 'encore' }
  /** Backup: +1/+1 counters on the target; another creature also gains these abilities until end of turn. */
  | { k: 'backup'; n: number; keywords?: Keyword[]; triggers?: Trigger[] }
  /** Excava: the target graveyard card returns with a finality counter as a 1/1 flying Spirit creature besides its other types. */
  | { k: 'raiseSpirit' }
  /** Restore Relic: exile the target graveyard card and create a token that's a copy of it. */
  | { k: 'relic' }
  /** Augusta: each player exiles a card from their graveyard; then that many counters for the nonland ones. */
  | { k: 'eachExileGy' }
  /** Ceaseless Conflict: destroy all creatures, then a 3/2 Spirit for each nontoken creature you lost. */
  | { k: 'conflict' }
  /** Advanced Reconstruction: mill a card, then exile a random card from your graveyard; you may play it this turn. */
  | { k: 'millExileRandom' }
  /** Fateful Tempest: the past or present vote. */
  | { k: 'tempest' }
  /** Spirit of Resilience: become a copy of an artifact or creature card among the cards that left, until end of turn. */
  | { k: 'becomeLeft' }
  /** Wave of Reckoning: each creature deals damage to itself equal to its power. */
  | { k: 'reckoning' }
  /** Ao: any number of nonland permanent cards with total mana value `mv` or less among the top `n` onto the battlefield. */
  | { k: 'digField'; n: number; mv: number }
  /** +1/+1 counters on each permanent you control that matches. */
  | { k: 'countersEach'; n: number; filter: CardFilter; /** Everyone's, not only yours (Oran-Rief). */ all?: boolean }
  /** Claim Jumper: a Plains onto the battlefield tapped, if an opponent controls more lands than you. */
  | { k: 'catchUpPlains' }
  /** Sevinne's Reclamation: cast from a graveyard, it may be copied with a new target. */
  | { k: 'copyIfGy' }
  /** Skyclave Apparition: exile the target for good, remembered by the source; the tokens when the source leaves. */
  | { k: 'exileLinked' }
  | { k: 'illusionsForExiled' }
  /** Conspiracy Theorist: exile one of the discarded cards and cast it this turn. */
  | { k: 'exileOneDiscarded' }
  /** Hofri Ghostforge: exile the creature that died for a Spirit copy; the card goes back to the graveyard when the token leaves. */
  | { k: 'ghostforge' }
  | { k: 'returnExiledToGy' }
  /** Quintorius, Loremaster: the target exiled card may be cast free this turn, and goes to the bottom of the library after. */
  | { k: 'playLinkedFree' }
  /** Lotus Field: sacrifice this many of your permanents that match. */
  | { k: 'sacOwn'; n: number; filter: CardFilter }
  /** Lorehold Charm: each opponent sacrifices a permanent that matches. */
  | { k: 'oppsSacrifice'; filter: CardFilter }
  /** Perpetual Timepiece: any number of cards from your graveyard into your library. */
  | { k: 'loamSelf' }
  /** Mistveil Plains: the target graveyard card goes to the bottom of your library. */
  | { k: 'bottomCard' }
  /** Serra Paragon: the card is exiled and you gain life when what it brought back dies. */
  | { k: 'paragonExile' }
  /** Every card in your graveyard that matches returns to the battlefield. */
  | { k: 'returnAll'; filter: CardFilter; haste?: boolean }
  /** Copy the activated ability on the stack that set off the trigger (Battlemage's Bracers). */
  | { k: 'copyAbility' }
  /** Return a permanent you control that matches to its owner's hand (bounce lands): your choice. */
  | { k: 'returnOwn'; filter: CardFilter }
  /** Attach your best Equipment (unattached ones first) to the source; `all`: every unattached Equipment. */
  | { k: 'grabEquipment'; all?: boolean }
  /** Attach the target Equipment (yours) to the source creature (Cloud, Ex-SOLDIER). */
  | { k: 'attachTargetToSelf' }
  /** Attach the source (an Equipment) to the creature that set off the trigger. */
  | { k: 'attachToSubject' }
  /** Attach your best Equipment (unattached ones first) to the target creature. */
  | { k: 'attachBestTo'; /** To the source instead of the target. */ self?: boolean }
  /** Conformer Shuriken: tap the defending player's strongest untapped creature; counters on the attacker for the power difference. */
  | { k: 'shuriken' }
  /** Look at the top card: a land goes onto the battlefield tapped. */
  | { k: 'topLandIn' }
  /** Damage to the player the source is attacking. */
  | { k: 'damageDefender'; n: number }
  /** +1/+1 counters on the source, whatever the ability targets. */
  | { k: 'countersSelf'; n: number }
  /** Zack Fair: the sacrificed source's counters (item.x) and Equipment (item.subject) go to the target creature. */
  | { k: 'zackPass' }
  /** Destroy the best tapped creature of each opponent. */
  | { k: 'destroyTappedPerOpp' }
  /** Destroy each artifact you don't control. */
  | { k: 'destroyOppArtifacts' }
  /** Permanents you control gain indestructible until end of turn. */
  /** Permanents you control (that match) gain indestructible, or these keywords, until end of turn. */
  | { k: 'indestructibleAll'; keywords?: Keyword[]; filter?: CardFilter }
  /** Choose a creature type or a colour as it resolves (`GameObject.chosen` of the source). */
  | { k: 'chooseNow'; what: 'type' | 'color' }
  /** Prevent all damage that would be dealt to you this turn. */
  | { k: 'preventDamageToYou' }
  /** For each opponent, destroy their best artifact or land. */
  | { k: 'meteorDestroy' }
  /** Destroy an artifact, a creature, an enchantment and a land (opponents' first). */
  | { k: 'decimate' }
  /** Tap the target permanent. */
  | { k: 'tapTarget' }
  /** Return up to n Aura and/or Equipment cards from your graveyard attached to the target creature. */
  | { k: 'reattachGear'; n: number }
  /** Your nonland permanents phase out until your next turn. */
  | { k: 'phaseOutAll'; /** Only your other creatures (Guardian of Faith). */ creatures?: boolean }
  /** Untap all creatures you control. */
  | { k: 'untapAll' }
  /** An additional combat phase, only if this is the first combat phase of the turn. */
  | { k: 'extraCombatIfFirst' }
  /** A +1/+1 counter on each of up to `count` creatures you control of this subtype. */
  | { k: 'countersUpTo'; n: number; count: number; subtype: string }
  /** Scry 1, exile the top card (playable this turn); the target gets +X/+0, X = that card's mana value. */
  | { k: 'caitSith' }
  /** n damage to each of up to `count` opposing creatures, the engine's pick. */
  | { k: 'burnBest'; n: number; count: number }
  /** Up to `count` opposing creatures can't block this turn, the engine's pick. */
  | { k: 'noBlockBest'; count: number }
  /** Discard a card, draw two; damage equal to the discarded card's mana value to each opponent. */
  | { k: 'kujataFire' }
  /** The damage just dealt (X) is dealt to each other opponent too, if the source has this much power. */
  | { k: 'damageOtherOpps'; ifSourcePower: number }
  /** Gain control of the target for as long as you control the source. */
  | { k: 'stealHeld' }
  /** Gain control of all artifacts the target player controls. */
  | { k: 'stealArtifacts' }
  /** You win the game (if you control this many artifacts). */
  | { k: 'winGame'; ifArtifacts?: number }
  /** Return the target creature card to hand, or to the battlefield if you gained 7 or more life this turn. */
  | { k: 'aerith' }
  /** A cell counter on the target; each modified creature you control has base 7/5 until end of turn. */
  | { k: 'sephiroth' }
  /** Exile the top card; it is playable until this source exiles another card. */
  | { k: 'furiousRise' }
  /** Espers to Magicite: a target among the creature cards just exiled (`StackItem.cards`) becomes an artifact token. */
  | { k: 'espersPick' }
  /** One of several chosen modes starts: the next `n` effects use its own target (-1: the Cast's, else `picks[pick]`); skipped if that target is no longer legal. */
  | { k: 'modeTarget'; pick: number; n: number });

/** Effects whose amounts can grow with X. Applied when the spell resolves: n (or pump power) += byX * X. */
export interface XScaled {
  /** Happens only if the spell was cast from exile (foretold). */
  onlyFromExile?: boolean;
  /**
   * "You may": asked as it resolves. 'all': declining skips the rest of the ability too; 'target': the targeted player
   * is asked (Tataru Taru). `once`: "do this only once each turn", counted when the answer is yes.
   */
  may?: true | 'all' | 'target';
  once?: boolean;
  /** Happens only if the spell was cast from its owner's hand (Transpose). */
  onlyFromHand?: boolean;
  byX?: number;
  /** Use a counted value as X instead of the chosen X. */
  xFrom?: Count;
  /** Half of X, rounded that way, before it is scaled. */
  half?: 'up' | 'down';
}

export interface Ability {
  /** "You may pay {n}. If you do ...": the effects happen only if the controller can and does pay when it resolves. */
  pay?: Cost;
  target?: TargetSpec;
  effects: Effect[];
  /** "Choose one": the caster picks one of these when casting; the chosen mode becomes the spell's ability. */
  modes?: Ability[];
  /** "Choose two" (2) or "choose one or more" ('any'): the caster picks that many of the modes (their effects run in order). */
  /** 3: "choose three. You may choose the same mode more than once" (Eldrazi Confluence). */
  pick?: 2 | 3 | 'any';
  /** With pick 'any' over two modes: both only while you control a commander (Will of the Temur). */
  bothIfCommander?: boolean;
  /** Escalate: pay this for each mode chosen beyond the first (mana, or tapping untapped creatures you control). */
  escalate?: { mana?: Cost; tap?: number };
  /** A set of "one or more" modes: untapped creatures you control to tap as an additional cost (escalate). */
  tapCost?: number;
  /** A set of "one or more" modes with several targets: the targets of the other targeted modes, chosen right after casting (`PickTarget`, kind "{label} (mode n)"). `target` is the first targeted mode's. */
  extraTargets?: { target: TargetSpec; targetFilter?: CardFilter; kind: PickKind; friendly: boolean; /** "Up to" or "one or two": this target and the ones after it may be left out. */ upTo?: boolean; /** One spell with several targets: each must be a different one. */ distinct?: boolean; /** Only cards in the graveyard of the player chosen for that target (an index like `other`; -1 is the first target). */ gyOf?: number; /** Each "up to" target stands alone: leaving it out doesn't leave out the ones after it. */ alone?: boolean; /** Must differ from the target picked at this place (-1: the first target), "any other target". */ other?: number }[];
  /** "X target creatures": X of these are chosen right after casting (`up`: up to X). They become `extraTargets` as the spell is cast. */
  xTargets?: { target: TargetSpec; targetFilter?: CardFilter; kind: PickKind; friendly: boolean; up?: boolean; /** Only from the graveyard of the spell's target player. */ gyOf?: number };
  /** The target's mana value must be exactly X, so choosing it sets X (Entrancing Melody). */
  mvX?: boolean;
  /** The effect's X is that of the spell that set it off, as it is now (Hydroid Krasis with Unbound Flourishing). */
  liveX?: boolean;
  /** "For each opponent, choose up to one target ... that player controls": filled in as the spell is cast (Shellshock). */
  perOppTargets?: { target: TargetSpec; what: string };
  /** "Up to": with no worthwhile target the ability does nothing. */
  optional?: boolean;
  /** "You may ... target": the controller may choose no target (`DeclineTarget`). */
  mayTarget?: boolean;
  /** Declining the target (or having none) skips only this many effects, from the first (Jean-Luc Picard: 1, Sephiroth: 0). */
  restOnDecline?: number;
  /** Narrows the targets of `target` further. */
  targetFilter?: CardFilter;
  /** The trigger's "if" condition, checked again as it resolves (603.4). */
  recheck?: NonNullable<Trigger['cond']>;
  /** Tiered: this mode costs this much more mana. */
  extraCost?: Cost;
}

export type RuleTrigger =
  | 'gyToHand' | 'draw' | 'crown' | 'suspendTick' | 'suspendCast' | 'rebound' | 'upkeepDraws' | 'turnOver' | 'counters' | 'sacrifice' | 'exile' | 'toCommand'
  | 'seaweed' | 'discardHand' | 'toBottom' | 'returnTo' | 'returns' | 'giftBack' | 'burnExiled' | 'toHand' | 'treasures' | 'vengeance' | 'burnOthers' | 'pump' | 'jewel' | 'untap' | 'seatDraws' | 'ninjutsu' | 'landLock';

export type TriggerOn =
  /** One or more -1/-1 counters are put on a creature, anyone's (subject: that creature). */
  | 'minusPut'
  /** The source leaves the battlefield, wherever it goes. */
  | 'leavesField'
  /** This creature deals combat damage to anything: a player, a planeswalker or a creature (Living Lore). */
  | 'dealsCombat'
  /** This creature becomes monstrous (701.37); X is the monstrosity ability's (701.37c). */
  | 'monstrous'
  /** Rooms: this half's door is unlocked. */
  | 'unlock'
  /** This Class reached the level in `cond.level`. */
  | 'levelUp'
  /** This permanent transforms into this face (Avacyn, the Purifier). */
  | 'transforms'
  | 'cast'
  | 'combatDamage'
  | 'endStep'
  | 'etb'
  | 'dies'
  | 'attacks'
  | 'landfall'
  | 'creatureEtb'
  | 'anyDies'
  | 'upkeep'
  | 'youDraw'
  | 'oppDraw'
  /** This permanent is put into a graveyard from the battlefield (any type). */
  | 'leavesToGy'
  | 'leavesToExile'
  /** A creature attacks you. */
  | 'attackedYou'
  /** Any creature enters, whoever controls it. */
  | 'anyEtb'
  /** Any permanent (matching the filter) enters under your control. */
  | 'permanentEtb'
  /** The creature this Equipment is attached to attacks. */
  | 'equippedAttacks'
  /** You gain life. */
  | 'youGainLife'
  /** Another permanent you control leaves the battlefield (filter: it had counters). */
  | 'permLeaves'
  /** A creature you control (matching the filter) attacks. */
  | 'creatureAttacks'
  /** You attack with two or more creatures. */
  | 'youAttack2'
  /** Another player attacks with two or more creatures. */
  | 'otherAttack2'
  /** This permanent is dealt damage. */
  | 'dealtDamage'
  /** One or more +1/+1 counters are put on this permanent. */
  | 'countersAdded'
  /** This creature blocks. */
  | 'blocks'
  /** The beginning of combat (yours, or every player's with who: 'any'). */
  | 'combatStart'
  /** The creature this Equipment is attached to dies. */
  | 'equippedDies'
  /** One or more creatures you control become the target of an activated ability. */
  | 'ownCreatureTargeted'
  /** An opponent activates an ability of an artifact they control (mana abilities included). */
  | 'oppActivatesArtifact'
  /** You attack with one or more creatures. */
  | 'youAttack'
  /** One or more creatures dealt combat damage to you while you were the monarch (`cards`: which). */
  | 'monarchHit'
  /** You sacrifice a permanent (matching the filter). */
  | 'youSacrifice'
  /** You put one or more counters on a creature you don't control (Generous Patron). */
  | 'youCounterOpp'
  /** You put one or more counters on a creature (the subject; Rikku). */
  | 'youCounterCreature'
  /** An opponent attacks you with one or more creatures (once per combat; Lulu). */
  | 'oppAttacksYou'
  /** The beginning of each of your main phases (Frontier Siege, Khans). */
  | 'mainStart'
  /** A goaded creature attacks (preTarget: its controller; Vengeful Ancestor, any controller's). */
  | 'goadedAttacks'
  /** One or more goaded creatures attack (any controller's; once per combat). */
  | 'goadedAttackOnce'
  /** One or more creatures attack (any player's; once per combat). */
  | 'anyAttack'
  /** The source becomes tapped (Lieutenant Sulu). */
  | 'selfTapped'
  /** You discard one or more cards (one trigger per discard event; `landOnly`: only if a land card was among them). */
  | 'youDiscard'
  /** A creature you control connives (the subject is that creature). */
  | 'connives'
  /** One or more cards are put into exile from your library or graveyard (Laelia). */
  | 'youExiled'
  /** An artifact you control is put into a graveyard from the battlefield (the subject; the source itself counts; Scrap Trawler). */
  | 'artifactDies'
  /** An ability of the creature this Equipment is attached to is activated, not a mana ability (X: its stack item; Battlemage's Bracers). */
  | 'equippedActivates'
  /** A creature enters the battlefield from your graveyard, or cast from it (subject: that creature). */
  | 'gyEnter'
  /** One or more cards (matching the filter) leave your graveyard (`cards`: which ones). */
  | 'gyLeave'
  /** You create one or more creature tokens (Staff of the Storyteller). */
  | 'youCreateToken'
  /** This permanent leaves the battlefield, wherever it goes (`cards`: the ones exiled with it). */
  | 'leaves'
  /** The beginning of your second main phase (after combat). */
  | 'secondMain'
  /** One or more opponents lose life (once per batch of damage or loss). */
  | 'oppLoseLife'
  /** A land enters under an opponent's control (subject: that land). */
  | 'oppLandEtb'
  /** This permanent becomes untapped (in its controller's untap step). */
  | 'untaps'
  /** The beginning of your first (precombat) main phase only (Black Market Connections). */
  | 'firstMain'
  /** You play a card from exile (Klaw). */
  | 'playFromExile'
  /** One or more goaded creatures deal combat damage to one of your opponents (once per opponent). */
  | 'goadedDamage'
  /** You attack the player this Aura enchants (Archnemesis). */
  | 'attackEnchanted'
  /** This permanent becomes the target of a spell (Goldspan Dragon). */
  | 'spellTargeted'
  /** A player casts an instant or sorcery spell that targets only this permanent (Mirrorwing Dragon). */
  | 'onlyTargeted'
  /** You activate an ability with {X} in its cost (X: its stack item; Unbound Flourishing). */
  | 'youActivateX';

export interface Trigger extends Ability {
  /** minusPut: only when its controller puts them there (Hapatra). */
  byYou?: boolean;
  /** anyDies: remembers how many counters the creature had, as the greatest mana value of the target (Puca's Covenant). */
  mvUpToCounters?: boolean;
  /** anyEtb: the effect's target player is whoever controls the creature that entered (Suture Priest). */
  subjectPlayer?: boolean;
  on: TriggerOn;
  /** Cast triggers: targets may have mana value up to the cast spell's (Hammerhead Tyrant). */
  spellMvCap?: boolean;
  /** Combat damage triggers with `once`: X is all the damage matching creatures dealt that player (Broodcaller Scourge). */
  sumDamage?: boolean;
  /** youDiscard: only when at least one land card was discarded. */
  landOnly?: boolean;
  /** creatureAttacks: not the source itself ("other creatures you control have melee"). */
  notSelf?: boolean;
  /** cast: only the caster's first spell with {X} in its mana cost this turn. */
  firstX?: boolean;
  /** etb: X is the X the permanent was cast with. */
  xPaid?: boolean;
  /** cast: only the caster's first noncreature spell this turn (The Frightful Four). */
  firstNoncreature?: boolean;
  /** cast: only the first spell each turn that matches `filter`, counting those cast before this arrived (Lady Loki). */
  firstMatch?: boolean;
  /** combatDamage: damage to a planeswalker counts too. */
  orWalker?: boolean;
  /** cast: the spell's mana value is at least this (Y'shtola). */
  minSpellMv?: number;
  /** cast: only spells cast from the caster's hand (Dirgur Focusmage). */
  castFromHand?: boolean;
  /** cast: storm, X is the number of spells cast before this one this turn, by anyone (702.40a). */
  storm?: boolean;
  /** cast: X is the spell's mana value (Renegade Bull), or the mana spent to cast it (Manaform Hellkite). */
  xSpell?: 'mv' | 'spent' | /** The X chosen for the spell (as it is when the ability resolves). */ 'x';
  /** One copy of this trigger per opponent, each targeting only what that player controls, and each optional ("for each opponent, up to one target"). */
  perOpp?: boolean;
  /** youDiscard: one trigger for each card discarded (its subject), not one per discard. */
  eachCard?: boolean;
  /** combatDamage: the target must be controlled by the damaged player ("target ... that player controls"). */
  targetOfDamaged?: boolean;
  /** With fromGraveyard (Endless Ranks of HYDRA): when your commander enters or attacks. */
  commanderOnly?: boolean;
  /** The attack trigger caps its graveyard target's mana value at the source's power (Helmut Zemo). */
  mvCapPower?: boolean;
  /** Limits creatureEtb, anyDies, dies and cast triggers to matching cards. */
  filter?: CardFilter;
  /** Counts the source itself too ("whenever ~ or another..."). */
  includeSelf?: boolean;
  /** Intervening if: checked when the trigger would go on the stack. */
  cond?: { /** It was kicked with its first (1) or second (2) kicker. */ kickedWith?: 1 | 2; /** dies: it had a -1/-1 counter on it. */ hadMinus?: boolean; /** You gained at least this much life this turn. */ gainedAtLeast?: number; /** The source isn't a token. */ notToken?: boolean; /** It is your turn. */ yourTurn?: boolean; /** You attacked this turn (raid). */ attacked?: boolean; /** attacks: the source attacks a player, not a planeswalker. */ attacksPlayer?: boolean; /** You cast an instant or sorcery spell this turn. */ instantCast?: boolean; /** The source (a Class) has at least this level. */ level?: number; /** At least this many artifact and/or creature cards in your graveyard. */ gyArtCreatures?: number; /** A player has this many cards in hand or fewer. */ anyHandAtMost?: number; /** You control at least this many Plains. */ plains?: number; /** At least one of your attackers matches (Alibou). */ attackerMatch?: CardFilter; /** Only during the declare attackers step (Portal Mage, Tuvok). */ attackersStep?: boolean; /** The source has at least this many charge counters (Station abilities). */ charge?: number; hasCreatureWithPower?: number; monarch?: boolean; hasArtifact?: boolean; secondDraw?: boolean; greatestArtifact?: boolean; gyCreatures?: number; lands?: number; kicked?: boolean; untapped?: boolean; oppMoreLife?: boolean; oppMoreCreatures?: boolean; firstGain?: boolean; hadCounters?: boolean; totalPower?: number; noOtherSubtype?: string; greatestPower?: boolean; commander?: boolean; subtypeCount?: { name: string; n: number }; combatPower?: number; attackMostLife?: boolean; chosen?: string; gainedLife?: boolean; artifactsAtLeast?: number; /** You put a counter on a creature this turn. */ putCounter?: boolean; /** A counter was put on the source this turn (Wakka). */ selfCountered?: boolean; /** permLeaves: only when it goes to a graveyard. */ toGraveyard?: boolean; /** A card left your graveyard this turn (Gau). */ gyLeft?: boolean; /** youAttack: a legendary creature is among the attackers (Interceptor). */ legendaryAttacker?: boolean; /** A player lost at least this much life this turn (Y'shtola). */ playerLost?: number; /** oppDraw: not during the drawing player's turn (Tataru). */ notTheirTurn?: boolean; /** cast: your second spell this turn (Alphinaud). */ secondSpell?: boolean; /** youAttack: at least this many attackers, or one of this subtype (Champions from Beyond, Hermes). */ attackers?: number; attackerSubtype?: string; /** An opponent controls more lands than you (Dora Milaje Elite). */ oppMoreLands?: boolean; /** There is no monarch. */ noMonarch?: boolean; /** You control an artifact with at least this mana value (W'Kabi). */ artifactMv?: number; /** youAttack: your commander is among the attackers. */ commanderAttacks?: boolean; /** oppAttacksYou: at least this many creatures attack you. */ attackersAtYou?: number; /** equippedAttacks: the equipped creature attacks the monarch (its target is limited to that player's permanents). */ attacksMonarch?: boolean; /** etb: the permanent was cast (King Solomon's Frogs). */ wasCast?: boolean; /** etb: you cast it from your hand (Radiant Performer). */ handCast?: boolean; /** You cast a noncreature spell this turn. */ noncreatureCast?: boolean; /** Negative Zone Portal: four or more creature cards exiled with it. */ portalFour?: boolean; /** youAttack: exactly this many attackers (Love on the Battlefield). */ exactAttackers?: number; /** oppDraw: the drawing opponent's second card this turn (Black Widow). */ theirSecondDraw?: boolean; /** anyDies: the source dealt damage to the dying creature this turn (Hawkeye). */ hitBySelf?: boolean; /** youDraw: your third card this turn (Astrologian's Planisphere). */ thirdDraw?: boolean; /** A land entered under your control this turn (Zimone, All-Questioning). */ landIn?: boolean; /** You control a prime number of lands. */ primeLands?: boolean; /** The source has no charge counters (Mana Bloom). */ noCharge?: boolean; /** The source has a +1/+1 counter (Ingenious Prodigy). */ plusOn?: boolean };
  /** Works while the card is in its owner's graveyard (Spit Flame). */
  fromGraveyard?: boolean;
  /** Triggers only once each turn. */
  oncePerTurn?: boolean;
  /** cast: the spell itself triggers it as it is cast ("When you cast this spell"). */
  castSelf?: boolean;
  /** cast: magecraft, copying an instant or sorcery spell counts too. */
  magecraft?: boolean;
  /** A graveyard target's mana value must be less than the subject's (Scrap Trawler). */
  mvBelowSubject?: boolean;
  /** cast: the caster's first or second spell this turn (Mind's Dilation, Monologue Tax). */
  casterSpellN?: number;
  /** cast: your fourth noncreature spell this turn (The Fantasticar). */
  fourthNoncreature?: boolean;
  /** Triggers once for tokens entering together (Mister Fantastic, Reed Richards). */
  batch?: boolean;
  /** ownCreatureTargeted: Black Bolt's version, for an opponent's spell or ability targeting it. */
  byOpp?: boolean;
  /** cast: only when it isn't the caster's turn (Vision). */
  offTurn?: boolean;
  /** cast: the spell shares a creature type with a commander creature you control (Folk Hero). */
  sharesCommanderType?: boolean;
  /** attacks: the target must be controlled by the defending player (The Wasp). */
  defenderTarget?: boolean;
  /** attacks: a graveyard target's mana value is at most the source's power (Winter Soldier). */
  mvUpToPower?: boolean;
  /** combatDamage: a graveyard target's mana value is at most the damage dealt (Venerable Warsinger). */
  mvUpToDamage?: boolean;
  /** countersAdded: only when the tenth +1/+1 counter is put on it (Shang-Chi). */
  tenth?: boolean;
  /** cast and combatDamage triggers: whose spell or creature counts (default you). */
  who?: 'you' | 'opp' | 'any';
  /** combatDamage: only the source itself dealing damage counts. */
  self?: boolean;
  /** anyDies: only your own creatures count. */
  yours?: boolean;
  /** combatDamage: "one or more" matching creatures trigger it once per damage step. */
  once?: boolean;
  /** combatDamage: only the creature this Equipment is attached to counts. */
  equippedHost?: boolean;
  /** X is the life you gained this turn, as it triggers (Aerith). */
  xLifeGained?: boolean;
  /** youGainLife: X is the life gained this time (Niv-Mizzet, Ghost Counsel). */
  xGained?: boolean;
  /** youAttack: X is the number of your attacking creatures that match (The Ur-Sphinx). */
  xAttackers?: CardFilter;
  /** combatDamage with `once`: the trigger remembers every matching creature that dealt that player damage (Heroes in a Half Shell). */
  collect?: boolean;
  /** dies: X is the creature's last +1/+1 counters or power (Chasm Skulker, Rampant Rejuvenator). */
  lastKnown?: 'counters' | 'power' | 'minus';
  /** creatureEtb: evolve, only when the entering creature has greater power or toughness than this one. */
  evolve?: boolean;
  /** countersAdded: once for each counter put on it (Fathom Mage). */
  perCounter?: boolean;
}

export interface Activated extends Ability {
  /** Only opponents of its controller may activate it (Oft-Nabbed Goat). */
  byOpp?: boolean;
  /** Cost: remove a -1/-1 counter from the source. */
  removeMinus?: boolean;
  /** Cost: put this many -1/-1 counters on the source. */
  putMinus?: number;
  /** "Up to one target": it can be activated without one (Key to the City). */
  upToOne?: boolean;
  /** Untap this many tapped creatures you control (Halo Fountain). */
  untapCreatures?: number;
  /** Remove any number of charge counters: X is how many (Mage-Ring Network). */
  removeChargeX?: boolean;
  /** Remove all charge counters: X is how many (Geometric Nexus). */
  removeChargeAll?: boolean;
  /** {X} is this many times in the cost (Hydra Broodmaster: {X}{X}{G}). */
  xTimes?: number;
  /** Level up (702.87a). */
  levelUp?: boolean;
  /** While its card is being compiled: the level symbol the next abilities belong to (711.2). */
  levelNow?: { charge: number; chargeMax?: number };
  /** The ability's X is the life paid as the source entered (Phyrexian Processor). */
  xPaid?: boolean;
  /** The target's mana value is X (Lazotep Quarry). */
  xTargetMv?: boolean;
  tap: boolean;
  /** Cost: pay this much life. */
  life?: number;
  /** Only at sorcery speed (main phase, empty stack): Equip, planeswalker abilities. */
  sorcery?: boolean;
  /** Planeswalker ability: loyalty change (+1, -3...). Once per planeswalker per turn. */
  loyalty?: number;
  mana?: Cost;
  /** Sacrifice the source as a cost. */
  sacrifice?: boolean;
  /** Crew N: tap untapped creatures with total power N or more. */
  crew?: number;
  /** Cost: sacrifice this many creatures (Westvale Abbey), never the source. */
  sacCreatures?: number;
  /** Cost: sacrifice this many artifacts you control. */
  sacArtifacts?: number;
  /** Activated from your hand by discarding the card (cycling). */
  fromHand?: boolean;
  /** Cycling or landcycling: the discard from hand is the cost ("when you cycle" counts it). */
  cycling?: boolean;
  /** Cost: mill this many cards (The Warring Triad). */
  mill?: number;
  /** Cost: tap this many untapped artifacts you control (summoning sickness does not matter). */
  tapArtifacts?: number;
  /** Cost: pay life equal to the number of colours in your commander's identity. */
  payLifeIdentity?: boolean;
  /** Cost: put this many named counters (`GameObject.charge`) on the source. */
  addCharge?: number;
  /** Cost: return an artifact you control to its owner's hand. */
  returnArtifact?: boolean;
  /** Cost: return the source to its owner's hand (Rootha, Mercurial Artist). */
  returnSelf?: boolean;
  /** {X} in the cost: the activator chooses X. */
  xCost?: boolean;
  /** Only once each turn. */
  once?: boolean;
  /** The generic part of the cost is reduced by a count (excluding the source when `excludeSelf`). */
  reduce?: { count: Count; per: number; excludeSelf?: boolean };
  /** Class: gain this level (only from the level before). */
  levelTo?: number;
  /** Only while this holds. */
  cond?: { /** An opponent controls at least this many lands (Tectonic Edge). */ oppLands?: number; /** Only during your upkeep (Scourglass). */ upkeep?: boolean; /** Only during your turn, before attackers are declared (Loyal Retainers). */ beforeAttack?: boolean; /** Only during your turn. */ yourTurn?: boolean; /** You control at least this many artifacts. */ artifacts?: number; /** You created a token this turn. */ madeToken?: boolean; /** You control at least this many green permanents. */ greenPermanents?: number; /** You cast an instant or sorcery spell this turn (Hall of Oracles). */ instantCast?: boolean; /** You control at least this many white permanents. */ whitePermanents?: number; /** Only if the source has a +1/+1 counter on it. */ selfCounter?: boolean; /** You control this many creatures of this type (Bloodline Keeper). */ subtypes?: { name: string; n: number }; artifactInHand?: boolean; sameNameLands?: number; creaturePower?: number; lifeOver?: number; totalPower?: number; dragonNow?: boolean; oppDamaged?: number; /** At least this many creature cards in your graveyard. */ gyCreatures?: number; /** Only while you control your commander. */ commander?: boolean; /** Only in your first main phase (Scourglass: the upkeep has no priority here). */ firstMain?: boolean; /** You control a creature with toughness at least this (Baxter Building). */ toughness?: number; /** A triggered ability you control is on the stack (Mister Fantastic). */ triggerOnStack?: boolean; /** The source has at most this many charge (level) counters: the end of a LEVEL range (711.2a). */ chargeMax?: number; /** The source has at least this many charge counters (Station abilities). */ charge?: number; /** Only during an opponent's turn. */ oppTurn?: boolean };
  /** Cost: remove a +1/+1 counter from the source. */
  removeCounter?: boolean;
  /** Cost: remove a counter from a permanent you control (nonland ones only, or any). */
  removeCounterFrom?: 'nonland' | 'any' | 'oppCreature' | 'ownAll';
  /** Cost: sacrifice a creature (another one when `other`); its power becomes X for the effects. */
  /** `permanent`: any matching permanent, not only a creature; `mv`: X is its mana value instead (Bosh, Iron Golem). */
  sacCreature?: { filter?: CardFilter; other: boolean; permanent?: boolean; mv?: boolean };
  /** Targets after the first, chosen right after activating (Everything Pizza). */
  extraTargets?: Ability['extraTargets'];
  /** Cost: exile a card that matches from your graveyard, its mana value being X (Osgir); chosen in `from`. */
  exileGyX?: CardFilter;
  /** Cost: discard this many cards. */
  discard?: number;
  /** Cost: tap this many untapped creatures that match (summoning sickness does not matter). */
  tapFilter?: { n: number; filter: CardFilter };
  /** Boast: only if the source attacked this turn, once each turn. */
  boast?: boolean;
  /** Cost: exile the source from your graveyard. */
  exileSelf?: boolean;
  /** Works only from the graveyard. */
  fromGraveyard?: boolean;
  /** Costs {1} less for each named counter (`GameObject.charge`) on the source (Exploding Barrel). */
  reduceCharge?: boolean;
  /** Generic cost reduced by n when the count reaches `atLeast`. */
  reduceFlat?: { count: Count; atLeast: number; n: number };
  /** Cost: sacrifice a permanent you control that matches (a Treasure). */
  sacPermanent?: CardFilter;
  /** Station: tap another creature you control (chosen in `crew`); its power is X. */
  station?: boolean;
  /** Cost: remove this many +1/+1 counters from among creatures you control. */
  removePlus?: number;
  /** Cost: remove this many charge counters (or other counters) from the source. */
  removeCharge?: number;
  /** Suspend from hand: exile the card with this many time counters (sorcery speed). */
  suspend?: number;
}

/** One mana in a pool that remembers where it came from. */
export interface PoolTag {
  color: Color | 'C';
  /** The permanent that made it. */
  from: number;
  /** Spendable only on spells that match (a chosen creature type is already filled in). Omitted: on anything. */
  only?: CardFilter;
  /** `only` mana that also pays abilities of a matching source. */
  abilities?: boolean;
  /** Made by Path of Ancestry: scry 1 when it is spent on a creature spell sharing a type with your commander. */
  ancestry?: boolean;
  /** Made by an artifact (Coin of Mastery counts it). */
  artifact?: boolean;
  /** Made by Pyromancer's Goggles: a red instant or sorcery spell it is spent on is copied. */
  goggles?: boolean;
  /** Made by Study Hall or Opal Palace: spent on your commander, its number of casts from the command zone counts (see ManaSource.commanderCast). */
  commanderCast?: 'scry' | 'counters';
}

/** A permanent that taps for mana. `any` means any colour in the player's commander identity. */
export interface ManaSource {
  /** Its mana ability also takes a -1/-1 counter off it (Channeler Initiate). */
  unminus?: boolean;
  /** Pyromancer's Goggles: a red instant or sorcery spell this mana is spent on is copied. */
  goggles?: boolean;
  /** Elementalist's Palette: a second mana ability, {C} for each charge counter on it, only for costs that contain {X}. */
  xCharge?: boolean;
  /** Brass Infiniscope: the next spell with {X} you cast this turn draws a card and gains half X life. */
  nextX?: boolean;
  /** No tapping: a charge counter comes off instead, once each turn (Mana Bloom). */
  noTap?: boolean;
  /** Tapping it also mills this many cards (Millikin, The Warring Triad). */
  millOnTap?: number;
  colors: Color[];
  /** Any colour when paying for a spell that matches (Haven of the Spirit Dragon). */
  anyFor?: CardFilter;
  /** The anyFor mana also pays abilities of a matching source (Avengers Tower, Villainous Hideout, Secluded Courtyard). */
  anyForAbilities?: boolean;
  /**
   * Its coloured mana needs mana first. 'hybrid' (Fetid Heath): {T} for {C}, or pay one mana of either of `colors` and tap for
   * two mana in any mix of them. 'generic' (Skycloud Expanse): pay {1} and tap for one mana of each of `colors`; nothing without it.
   * 'prism' (Study Hall): {T} for {C}, or pay {1} and tap for one mana of any colour.
   */
  filter?: 'hybrid' | 'generic' | 'prism';
  /** Makes one mana of each of its two `colors` at once (the bounce lands: "{T}: Add {R}{W}"); `amount` is 2. */
  pair?: boolean;
  /**
   * Its coloured mana spent to cast your commander: scry X (Study Hall), or it enters with X more +1/+1 counters (Opal
   * Palace), where X is how often it has been cast from the command zone.
   */
  commanderCast?: 'scry' | 'counters';
  /** Only a sacrifice, no tapping: a tapped or new creature can do it too (Eldrazi Spawn and Scions). */
  sacOnly?: boolean;
  /** A Dragon creature spell paid with this mana gains haste. */
  hasteDragon?: boolean;
  /** Its coloured mana costs 1 life instead of dealing damage (with `pain`; Corrupted Crossroads). */
  payLife?: boolean;
  /** Its coloured mana takes a charge counter off it, and needs one (with `pain`; Tendo Ice Bridge). */
  uncharge?: boolean;
  /** A second ability: this much {C}, only for what matches (Eldrazi Temple, Shrine of the Forsaken Gods). */
  boost?: { amount: number; only: CardFilter; /** Abilities of matching permanents too. */ abilities?: boolean; minLands?: number };
  any?: boolean;
  amount: number;
  /** Yuna: the next creature spell you cast this turn enters with two more +1/+1 counters. */
  grandSummon?: boolean;
  /** Sacrificed when tapped for mana (Treasure). */
  sacrifice?: boolean;
  /** Deals 1 damage to its controller when it pays for coloured mana (painlands; Spire of Industry). */
  pain?: boolean;
  /** Coloured mana (of `colors`, or any with `any`) only while you control an artifact; otherwise {C}. */
  colorIfArtifact?: boolean;
  /** Any colour that a land an opponent controls could produce (Exotic Orchard). */
  oppColors?: boolean;
  /** Path of Ancestry: scry 1 when this pays for a creature spell that shares a creature type with your commander. */
  ancestry?: boolean;
  /** Spells paid with this mana must match; abilities can use it (Vibranium). */
  onlySpells?: CardFilter;
  /** Any colour among legendary permanents you control (Plaza of Heroes). */
  legendColors?: boolean;
  /** Spend this mana only to cast spells that match. */
  only?: CardFilter;
  /** Makes nothing unless another land you control could make mana (Reflecting Pool). */
  needsLand?: boolean;
  /** Produces mana of the colour chosen as it entered. */
  chosen?: boolean;
  /** One mana of its own colour or of the colour chosen as it entered (the Thriving lands). */
  orChosen?: boolean;
  /** Tapping it puts a counter (`GameObject.charge`) on it (Exploding Barrel). */
  chargeOnTap?: boolean;
  /** As much mana as the source's power (Mona Lisa). */
  perPower?: boolean;
  /** Its coloured mana needs one of these land types on your battlefield (the Tainted lands); {C} otherwise. */
  colorIfType?: string[];
  /** Works only while its controller has at least this many lands. */
  minLands?: number;
  /** A creature that taps for mana even while summoning sick (Hulking Raptor adds its mana in the main phase). */
  noSick?: boolean;
  /** Produces this much instead while its controller has a creature with this much power. */
  bonusIf?: { power: number; amount: number };
  /** One mana for each +1/+1 counter on the source (Gyre Sage). */
  perCounter?: boolean;
  /** Any type of mana a land you control could produce (Incubation Druid). */
  ownLandColors?: boolean;
  /** Three mana instead of one while the source has a +1/+1 counter (Incubation Druid). */
  tripleIfCounter?: boolean;
}

/** Static card data. Immutable and shared between all copies of a state. */
export interface CardDef {
  /** Annihilator N (702.86). */
  annihilator?: number;
  devoid?: boolean;
  /** Matching creatures you control have bloodthirst N (702.54a). */
  bloodthirst?: { filter: CardFilter; n: number };
  /** Emerge cost (702.119a). */
  emerge?: Cost;
  /** "Kicker [A] and/or [B]" (702.33c): each may be paid once. */
  kickers?: [Cost, Cost];
  /** Spells you cast that match cost one mana of each colour less, coloured mana only (Morophon). */
  reducePips?: { filter: CardFilter };
  /** Untaps during each other player's untap step (Endbringer). */
  untapsAlways?: boolean;
  /** Ward—Sacrifice a permanent that matches. */
  wardSac?: CardFilter;
  /** Ward—Blight N. */
  wardBlight?: number;
  /** `topCast` gives nothing else to the spell (Mystic Forge; Thundermane Dragon gives haste). */
  topCastPlain?: boolean;
  id: string;
  name: string;
  type: CardType;
  cost: Cost;
  power: number;
  toughness: number;
  keywords?: Keyword[];
  legendary?: boolean;
  basic?: boolean;
  /** Colour identity, used for commanders. */
  identity?: Color[];
  mana?: ManaSource;
  entersTapped?: boolean;
  /** Enters tapped unless this condition holds when it enters. */
  entersTappedUnless?: { /** Your opponents control this many lands (Turbulent lands). */ oppLands?: number; otherLands?: number; basics?: number; opponents?: number; types?: string[]; otherSubtype?: { name: string; n: number }; /** You may reveal a card of one of these land types from your hand. */ revealTypes?: string[]; /** You may reveal a card of this subtype from your hand (Temple of the Dragon Queen). */ revealSubtype?: string };
  spell?: Ability;
  triggers?: Trigger[];
  activated?: Activated[];
  anthem?: {
    power: number;
    toughness: number;
    other?: boolean;
    /** Which creatures: default every creature you control. */
    filter?: CardFilter;
    keywords?: Keyword[];
    /** Affects every player's matching creatures. */
    all?: boolean;
    /** Only while this condition holds. */
    cond?: { /** The source has at least this many +1/+1 counters. */ plusCounters?: number; /** The source has at least this many charge counters. */ charge?: number; commander?: boolean; artifacts?: number; life?: number; lifeOver?: number; untapped?: boolean; yourTurn?: boolean; /** An opponent has three or more poison counters (corrupted). */ corrupted?: boolean };
    /** Base power and toughness become these values. */
    setPT?: [number, number];
    /** Affects only the source itself. */
    self?: boolean;
    /** The source has the keywords too while it isn't a creature (K'Vort-Class Raider). */
    itself?: boolean;
    /** They have this creature type too (Graaz). */
    addSubtype?: string;
    /** Times the number of counters on the source (Door of Destinies). */
    perCounter?: boolean;
    /** `self`: times this count (Storm-Kiln Artist). */
    perCount?: Count;
    /** Times how often you cast your commander from the command zone (Vanguard of the Restless). */
    perCommanderCast?: boolean;
  };
  /** Extra static effects beyond `anthem` (a card with two lord lines). */
  anthems?: NonNullable<CardDef['anthem']>[];
  /** As it enters, the controller chooses a creature type or a colour. */
  chooseType?: 'type' | 'color';
  /** `chooseType: 'color'`: any colour but this one. */
  chooseNot?: Color;
  /** Squad (702.157) and replicate (702.56): this may be paid any number of times as the spell is cast; the number is the Cast's X. */
  paidTimes?: { kind: 'squad' | 'replicate'; cost: Cost };
  /** Tokens you create come with a Mutagen token (Donatello, the Brains). */
  mutagenWithTokens?: boolean;
  /** Creatures you control with counters on them deal double damage (Raphael, the Muscle). */
  counterDamageDouble?: boolean;
  /** Twice as many +1/+1 counters are put on creatures you control (Corpsejack Menace). */
  counterDouble?: boolean;
  /** Damage to your other creatures is prevented and becomes +1/+1 counters (Vigor). */
  vigor?: boolean;
  /** When it is put into a graveyard from anywhere, it is shuffled into its owner's library (Vigor). */
  graveyardTuck?: boolean;
  /** Triggers of your permanents caused by a player drawing trigger an additional time (Krang). */
  drawDouble?: boolean;
  /** Foods you control have "{T}, Sacrifice this artifact: Add one mana of any color" (Ninja Pizza). */
  foodMana?: boolean;
  /** Your creatures enter with a +1/+1 counter for each mana from an artifact spent to cast them (Coin of Mastery). */
  artifactManaCounters?: boolean;
  /** Cost reduction for spells you cast that match the filter (generic mana only). */
  reduce?: { filter: CardFilter; n: number; /** Per +1/+1 counter on the source. */ perCounter?: boolean };
  /** This spell costs {n} less for each thing counted. */
  selfReduce?: { count: Count; per: number };
  /** Power and toughness equal to a count (characteristic-defining ability). */
  dynamicPT?: Count;
  /** Card colours when they differ from the mana cost (tokens). */
  colors?: Color[];
  /** Aura: what it can enchant (chosen when cast). */
  attach?: TargetSpec;
  /** What an Aura or Equipment gives the creature it is attached to. */
  grants?: {
    power?: number;
    toughness?: number;
    keywords?: Keyword[];
    cantAttack?: boolean;
    cantBlock?: boolean;
    /** Does not untap during its controller's untap step unless that player is the monarch. */
    frozenUnlessMonarch?: boolean;
    /** The creature loses all abilities and has these base power and toughness (Kenrith's Transformation). */
    blank?: [number, number];
    /** The creature is just this colour and creature type; `creature`: it loses its other card types too (205.1a, 205.1b). */
    remake?: { color: Color; subtype: string; creature?: boolean };
    /** The creature is an Insect artifact creature with this power and toughness and nothing else (Darksteel Mutation). */
    mutate?: [number, number];
    /** The creature gains this creature type. */
    addSubtype?: string;
    /** The creature has annihilator N. */
    annihilator?: number;
    /** The permanent is a colorless land with "{T}: Add {C}" and nothing else (Imprisoned in the Moon). */
    imprison?: boolean;
    /** The creature has these triggered abilities: it is their source and its controller is "you" (Astrologian's Planisphere). */
    triggers?: Trigger[];
    /** +power/+toughness for each thing counted (the controller of the Aura or Equipment counts). */
    perCount?: { count: Count; power: number; toughness: number };
    /** Protection from these colours. */
    protection?: Color[];
    /** Keywords only while the creature is legendary. */
    legendaryKeywords?: Keyword[];
    /** The creature loses these keywords. */
    loseKeywords?: Keyword[];
    /** Base power and toughness become these values. */
    basePT?: [number, number];
    /** Can't be blocked by creatures with less power than this. */
    minBlockerPower?: number;
    /** The creature has "{T}: Add this colour". */
    mana?: Color;
    /** +power/+toughness for each counter on the Aura or Equipment (Reaper's Scythe). */
    perOwnCounter?: [number, number];
    /** Other commanders the controller controls get this (Dancer's Chakrams). */
    otherCommanders?: { power: number; toughness: number; keywords?: Keyword[] };
    /** The creature loses all abilities (keeps its power and toughness; Observed Stasis). */
    loseAll?: boolean;
    /** The creature is goaded by the Aura's controller (Eye of Nidhogg). */
    goad?: boolean;
    /** Damage that would be dealt to the creature is prevented and becomes +1/+1 counters (Panther Habit). */
    damageToCounters?: boolean;
    /** The creature has "Whenever this creature deals combat damage to a player, draw a card." */
    drawOnHit?: boolean;
  };
  /** Up to X targets, each with this effect (Pest Infestation). */
  xTargets?: { target: TargetSpec; targetFilter?: CardFilter; kind: PickKind; effect: Effect };
  /** Creature spells you cast have convoke (Dazzling Theater). */
  creaturesConvoke?: boolean;
  /** Planeswalkers you control have hexproof (Shalai). */
  walkersHexproof?: boolean;
  /** Your lands tapped for mana make this much more of a type they produced (Mirari's Wake). */
  landManaBonus?: number;
  /** A land an opponent taps for mana doesn't untap during its controller's next untap step (Vorinclex). */
  landLock?: boolean;
  /** As it enters, its controller pays any amount of life (kept in `GameObject.xPaid`). */
  entersPayLife?: boolean;
  /** If you would gain life, you gain twice that much instead (Boon Reflection, Rhox Faithmender). */
  lifeDouble?: boolean;
  /** Riot (702.136): it enters with a +1/+1 counter or haste. */
  riot?: boolean;
  /** Sin: as it enters, counters come off other permanents (614.1c). */
  entersDrain?: boolean;
  /** X is this count as the spell is cast (Lifestream's Blessing). */
  xAtCast?: Count;
  /** Vehicle: a creature only while crewed. */
  vehicle?: boolean;
  /** Additional cost to cast: discard this many other cards. */
  extraDiscard?: number;
  /** Cannot block. */
  cantBlock?: boolean;
  /** Creatures cannot attack the controller unless their controller pays this much generic mana for each. */
  attackTax?: number;
  /** Whenever you tap a permanent for {C}, add this many additional {C}. */
  colorlessBonus?: number;
  /** You have no maximum hand size. */
  noMaxHand?: boolean;
  /** You may cast spells that match as though they had flash. */
  flashFor?: CardFilter;
  /** More spells you may cast as though they had flash (any filter matching; Whirlwing Stormbrood). */
  flashForAny?: CardFilter[];
  /** Artifacts you control can help pay this spell's generic cost (Improvise). */
  improvise?: boolean;
  /** Ward {n}: opposing spells and abilities that target this need n extra generic mana. */
  ward?: number;
  /** Kicker cost: an optional extra cost when casting. */
  kicker?: Cost;
  /** Flashback cost: may be cast from the graveyard, then exiled. */
  flashback?: Cost;
  /** May be cast from the graveyard while you control a permanent matching this. */
  castFromGy?: { controls: CardFilter };
  /** Ward—Pay N life. */
  wardLife?: number;
  /** Enters with a +1/+1 counter for each thing counted. */
  entersCounters?: Count;
  /** As it enters, exile a matching card from your graveyard; its power and toughness are that card's mana value (Living Lore). */
  entersExile?: CardFilter;
  /** Nontoken creatures an opponent controls are exiled instead of dying, and you get a 2/2 Zombie. */
  exileOppDying?: boolean;
  /** The chosen creature type (`chooseType`) is one of its types too (Metallic Mimic). */
  chosenIsType?: boolean;
  /** Council of Reeds, Cadric, The Master, Sliver Gravemother: the legend rule doesn't apply to your permanents that match all of these. */
  /** Leyline Tyrant: you don't lose unspent red mana as steps and phases end. */
  keepRedMana?: boolean;
  /** Omnath, Locus of the Void: unspent mana becomes colorless instead of being lost. */
  voidMana?: boolean;
  /** With this mode chosen, triggers of your permanents caused by a creature attacking happen an additional time (Windcrag Siege). */
  attackDouble?: string;
  /** Morph: may be cast face down as a 2/2 for {3}, and turned face up for this cost. */
  morph?: Cost;
  /** Toxic N: combat damage to a player also gives that many poison counters. */
  toxic?: number;
  /** Eminence: other matching spells you cast cost less while this is in the command zone or on the battlefield. */
  eminence?: { filter: CardFilter; n: number };
  /** Your opponents can't gain life (Archfiend of Despair). */
  oppsNoGain?: boolean;
  /** You and creatures you control have protection from the chosen card type (Serra's Emissary). */
  typeWard?: boolean;
  /** Creatures you control can't have -1/-1 counters put on them (nothing here puts any). */
  noMinusCounters?: boolean;
  /** Enters with this many -1/-1 counters. */
  entersMinus?: number;
  /** Persist (702.79). */
  persist?: boolean;
  /** Exalted (702.83): one for each instance. */
  exalted?: number;
  /** All damage is dealt as though its source had wither; damage can't be prevented; players can't gain life (Everlasting Torment). */
  allWither?: boolean;
  noPrevent?: boolean;
  noGain?: boolean;
  /** Creatures your opponents control with counters on them can't attack or block (Kulrath Knight). */
  counterLock?: boolean;
  /** Spells you control can't be countered (Chimil). */
  spellsUncounterable?: boolean;
  /** The kicker is "you may blight N" (Burning Curiosity). */
  kickBlight?: number;
  noLegendRule?: { creature?: boolean; token?: boolean; subtype?: string };
  /** Gift a card: you may promise it when casting. */
  gift?: boolean;
  /** Matching creatures you control enter with additional +1/+1 counters (n each, or n per matching creature already there). */
  enterBonus?: { filter: CardFilter; n: number; perMatching?: boolean; /** As many as the source's power (Master Biomancer). */ power?: boolean; /** They also enter as this creature type. */ addType?: string };
  /** Tokens created under your control are doubled (Adrix and Nev). */
  tokenDouble?: boolean;
  /** The first tokens you create on each of your turns may be copies of a creature instead (Esix). */
  tokensAsCopies?: boolean;
  /** Split second (702.61): no spells or abilities other than mana abilities while it is on the stack. */
  splitSecond?: boolean;
  /** Your creatures with no abilities may assign combat damage as though they weren't blocked (Ruxa). */
  throughDamage?: boolean;
  /** You may cast creature spells matching this from the top of your library; they gain haste (Thundermane Dragon). */
  topCast?: CardFilter;
  /** While in your graveyard and you control a Mountain, your creatures have haste (Anger). */
  gyHaste?: boolean;
  /** A Dragon you control that an opponent's spell or ability targets: that player takes this much damage. */
  onDragonTargeted?: number;
  /** +1/+1 counter when attacking the player with the most life. */
  dethrone?: boolean;
  /** Becomes this while two or more nonland permanents entered under your control this turn (Goddric). */
  celebration?: { power: number; toughness: number; subtype: string; keywords: Keyword[] };
  /** Gets this while you control your commander. */
  lieutenant?: { power: number; toughness: number };
  /** The engine picks one of these as it enters (Outpost Siege). */
  chooseMode?: string[];
  /** A Saga with read ahead: chapter abilities in order. */
  saga?: (Ability & { perOpp?: boolean })[];
  /** Enters with this many counters. */
  entersWith?: number;
  /** You have hexproof. */
  playerHexproof?: boolean;
  /** You can't lose the game and your opponents can't win. */
  cantLose?: boolean;
  /** Daybound (the back face has nightbound): turned over only as day becomes night and night becomes day (702.145). */
  daybound?: boolean;
  /** Room (709.5): its two halves; each has a door, and only unlocked halves have their name, cost and abilities. */
  room?: [CardDef, CardDef];
  /** Brisela: opponents can't cast spells with this mana value or less. */
  oppsNoCheap?: number;
  /** A token copy of the back of a double-faced card: the front it can turn back to (707.8a). */
  copyFront?: CardDef;
  /** Compleated: enters with two fewer loyalty counters for each Phyrexian symbol paid with life. */
  compleated?: boolean;
  /** All combat damage that would be dealt to this is prevented. */
  preventCombat?: boolean;
  /** Each time you would gain life, you gain this much more. */
  lifeBonus?: number;
  /** Hardened Scales: +1/+1 counters put on your creatures get one more. */
  extraCounter?: /** Creatures you control other than this. */ true | /** Artifacts and creatures you control, this one too (Ozolith). */ 'artifactOrCreature' | /** Any permanent you control (Kami of Whispered Hopes). */ 'permanent';
  /** The first spell with {X} you cast each turn costs {1} less for each +1/+1 counter on this (Zimone, Infinite Analyst). */
  firstXReduce?: boolean;
  /** Protection from multicolored. */
  protectMulti?: boolean;
  /** X can't be greater than the number of players in the game (Open the Way). */
  maxXPlayers?: boolean;
  /** Keywords while it has at least this many +1/+1 counters (Primordial Hydra). */
  keywordsAt?: { counters: number; keywords: Keyword[] };
  /** X here is times kicked: the mana cost has no {X}. */
  kickX?: boolean;
  /** While attacking, each creature that blocks costs this much generic mana. */
  blockTax?: number;
  /** The attack tax applies only while this is untapped. */
  taxUntapped?: boolean;
  /** Clues you control have exalted. */
  cluesExalted?: boolean;
  /** Cannot be cast during your first n-1 turns. */
  noCastBefore?: number;
  /** Alternative cost: pay this mana and tap creatures that match. */
  altCost?: { mana: Cost; /** Overload (702.96a): what the spell does instead. */ overload?: Ability; /** Evoke: it is sacrificed when it enters. */ evoke?: boolean; tap?: { n: number; filter: CardFilter }; /** Pay this much life instead (Snuff Out), only while you control a permanent with `ifSubtype`. */ life?: number; ifSubtype?: string; /** Only while you control a commander (Flawless Maneuver). */ commander?: boolean; /** Impending: it enters with this many time counters (`GameObject.charge`) and isn't a creature until the last is removed. */ impending?: number };
  /** Exiles permanents until it leaves the battlefield (Grasp of Fate). */
  holdsExile?: boolean;
  /** You may play this many additional lands each turn. */
  extraLand?: number;
  /** Can't attack or block unless you control another creature with power 4 or greater. */
  needsBigAlly?: boolean;
  /** Can't be blocked by creatures with less power than this. */
  minBlockerPower?: number;
  /** Your creatures with power 4 or greater can't be blocked by more than one creature. */
  singleBlockBig?: boolean;
  /** Your creatures with a counter on them tap for {G}. */
  counterMana?: boolean;
  /** An Aura that returns to its owner's hand when the creature it enchants dies. */
  returnOnDeath?: boolean;
  /** Exiled (and its controller gains life) once it has this many named counters (`GameObject.charge`). */
  counterExile?: { at: number; gain: number };
  /** Cannot be countered. */
  /** It may enter as a copy of any creature on the battlefield (Altered Ego). */
  enterAsCopy?: boolean;
  /** Combat damage that would be dealt to your attacking artifact creatures is prevented (Losheel). */
  shieldsArtifactAttackers?: boolean;
  /** Abilities of your creatures can be activated as though they had haste (Thousand-Year Elixir). */
  abilityHaste?: boolean;
  /** It can be cast as though it had flash for this much more (Rout). */
  flashExtra?: Cost;
  /** Limits and changes for entering as a copy (Deceptive Frostkite: your creatures with power 4+, a Dragon with flying too). */
  copyOf?: { /** Only until end of turn (Cursed Mirror). */ temp?: boolean; /** Your planeswalkers too (Spark Double). */ walkers?: boolean; /** Any artifact on the battlefield (Sculpting Steel). */ artifact?: boolean; ownPower?: number; own?: boolean; mods?: CopyMods; /** Copy a creature card in your graveyard that died this turn (Ezri Dax). */ diedThisTurn?: boolean; /** Copy a creature card in any graveyard (Voq). */ anyGraveyard?: boolean };
  /** The omen half of the card, cast from hand as a sorcery and then shuffled into its owner's library. */
  omen?: CardDef;
  /** This definition is an omen half being cast: the card goes back to its own face and into the library. */
  omenFace?: boolean;
  /** This omen half is a half of a split card: the card goes to the graveyard (exile with `aftermath`, which is cast from the graveyard only). */
  split?: boolean;
  aftermath?: boolean;
  /** The other face of a double-faced card. */
  back?: CardDef;
  /** Modal double-faced: the back can be cast or played from the hand instead of the front. */
  mdfc?: boolean;
  /** Split card with fuse: both halves as one spell. */
  fuse?: CardDef;
  /** Can't attack unless you control a 1/1 creature (Lovestruck Beast). */
  attackNeeds11?: boolean;
  /** Can block only creatures with flying (Brazen Borrower). */
  blocksOnlyFlying?: boolean;
  /** Harmonize: castable from the graveyard (`flashback` cost, X added); tapping a creature reduces it by its power. */
  harmonize?: boolean;
  /** Mayhem: castable from your graveyard for this cost if you discarded it this turn. */
  mayhem?: Cost;
  /** As an additional cost, pay X life (Toxic Deluge): X is paid in life, not mana. */
  xLife?: boolean;
  /** The second spell you cast each turn costs this much less (Alisaie). */
  secondSpellReduce?: number;
  /** Spells you cast from your graveyard cost this much less (Emet-Selch). */
  gyReduce?: number;
  /** Costs `n` less while an opponent has `oppGy` or more cards in their graveyard (Into the Story). */
  selfReduceIf?: { /** You have at least this many matching cards in your graveyard (Octavia). */ ownGy?: { n: number; filter: CardFilter }; oppGy?: number; /** A player has half their starting life or less (Game Over). */ halfLife?: boolean; n: number };
  /** Creatures your opponents control enter tapped (Authority of the Consuls). */
  oppCreaturesEnterTapped?: boolean;
  /** Avenge, Heroic Return: costs this much less if a player attacked you since your last turn (`now`: a creature is attacking you). */
  reduceAttacked?: { n: number; now?: boolean };
  /** She-Hulk: a Hero you control that becomes blocked gets a +1/+1 counter for each blocker. */
  heroBlockedCounters?: boolean;
  /** Captain Marvel: copies the +1/+1 counters you put on another non-Kree creature. */
  copyCounters?: boolean;
  /** Quicksilver: while it is tapped you may cast spells as though they had flash. */
  flashWhileTapped?: boolean;
  /** Captain Mar-Vell: flash for your spells once an opponent has cast a spell this turn. */
  flashIfOppCast?: boolean;
  /** Thor: other sources you control deal 1 more damage to opponents and their permanents. */
  thorBonus?: boolean;
  /** Captain America, Living Legend: creatures you control untap the first time they become tapped during your turn. */
  untapFirst?: boolean;
  /** Annie Joins Up: triggered abilities of your legendary creatures trigger an additional time. */
  annieDouble?: boolean;
  /** Triggered abilities of Shamans and other Wizards you control trigger an additional time (Harmonic Prodigy). */
  prodigyDouble?: boolean;
  /** Abilities of your permanents that trigger on you casting or copying an instant or sorcery trigger an additional time (Veyran). */
  veyranDouble?: boolean;
  /** Your Treasures make two mana of one colour (Goldspan Dragon). */
  richTreasures?: boolean;
  /** Your artifacts tap for one mana of any colour, only for instant and sorcery spells (Galazeth Prismari). */
  artifactSpellMana?: boolean;
  /** Strive: this much more mana for each target beyond the first; X is the number of targets (Twinflame). */
  strive?: Cost;
  /** Retrace: castable from your graveyard by discarding a land card as well (Throes of Chaos). */
  retrace?: boolean;
  /** Galactus: attacks an opponent with the most life each combat if able, unless you control Silver Surfer. */
  mustAttackMostLife?: boolean;
  /** Chromatic Lantern: your lands tap for any colour. */
  lanternLands?: boolean;
  /** An additional cost: sacrifice a creature that matches (Ultimate Nullification). */
  sacToCast?: CardFilter;
  /** Flashback also costs this much life (Deep Analysis). */
  flashbackLife?: number;
  /** Castable from your graveyard by discarding a card as well (Dragon Man). */
  gyDiscard?: boolean;
  /** Where the spell goes after it resolves, instead of the graveyard. */
  resolveTo?: 'bottom' | 'exile' | 'library';
  /** Black Bolt: its "becomes the target of an opponent's spell or ability" trigger. */
  lethalVoice?: boolean;
  /** Station: a Spacecraft that is an artifact creature with at least this many charge counters. */
  station?: { at: number };
  /** Can't be blocked while you control a permanent that matches (Geordi La Forge). */
  unblockableIf?: CardFilter;
  /** Alhammarret's Archive: life gain is doubled and draws (except the first in your draw step) are doubled. */
  archive?: boolean;
  /** Howling Mine: while untapped, each player draws an extra card in their draw step. */
  howling?: boolean;
  /** Enters with this many charge counters (Reconnaissance Partition); 'x': X of them (Astral Cornucopia). */
  entersCharge?: number | 'x';
  /** Artifact creatures you control have "{T}: Add {C}" for artifact spells and abilities (Ambulatory Reactor). */
  artifactCreatureMana?: boolean;
  /** Artifact creatures you control: whenever a creature blocks one, the blocker gets -1/-1 until end of turn (Extraction Integrant). */
  blockShrink?: boolean;
  /** Untap all artifacts you control during each other player's untap step (Unwinding Clock). */
  unwinding?: boolean;
  /** The Immortal Sun: no loyalty abilities can be activated; you draw an extra card in your draw step. */
  immortalSun?: boolean;
  /** As an additional cost, discard a card or pay this much life: the caster chooses (`Cast.payLife`, else a discard of their choice). */
  /** Converge: the spell's X is the number of colours of mana spent to cast it, as many as its caster can make. */
  converge?: boolean;
  discardOrLife?: number;
  /** Pavel Chekov: draws may become "reveal until a land or nonland card" (the engine decides). */
  chekov?: boolean;
  /** Ancient Greenwarden: landfall triggers of your permanents trigger an additional time. */
  greenwarden?: boolean;
  /** You may play lands from the top of your library (Augur of Autumn). */
  landsFromTop?: boolean;
  /** `topCast` only while you control this many creatures with different powers. */
  topCastPowers?: number;
  /** Optimization Annex: charge counters put on your artifacts get one more. */
  chargeBonus?: boolean;
  /** Can't attack or block unless its controller controls this many creatures (Bast). */
  attackNeedsCreatures?: number;
  /** While its controller is the monarch, creatures with this much power or less can't attack them (Queen Mother Ramonda). */
  monarchGuard?: number;
  /** Creatures attacking the monarch, when that player is an opponent of its controller, get +1/+1 and trample (M'Baku). */
  monarchPump?: boolean;
  /** Prevent this much of the damage a source an opponent controls would deal to its controller (Heart-Shaped Herb). */
  preventFromOpp?: number;
  /** Creature tokens its controller would create are 4/4 white Angels with flying and vigilance instead (Divine Visitation). */
  divineVisitation?: boolean;
  /** Its controller may play lands from their graveyard (Conduit of Worlds). */
  landsFromGy?: boolean;
  /** Costs {X} less, X = the total mana value of noncreature artifacts you control (Metalwork Colossus). */
  reduceByArtifactMv?: boolean;
  /** Has these keywords while monstrous (Fleecemane Lion). */
  monstrousKeywords?: Keyword[];
  /** Enters tapped unless its controller controls this many other lands or fewer (fast lands). */
  entersTappedOver?: number;
  /** Rebound: cast from your hand, it is exiled and cast again free at your next upkeep. */
  rebound?: boolean;
  /** Delve: each card exiled from your graveyard while casting pays for {1}. */
  delve?: boolean;
  /** An Adventure half (cast from hand, then exiled; the creature may be cast later from exile). */
  adventure?: boolean;
  /** Keywords while you have cast at least `noncreatureSpells` noncreature spells this turn (Lyse Hext). */
  keywordsIf?: { noncreatureSpells: number; keywords: Keyword[] };
  /** Whenever one or more creatures attack you unblocked, their controller draws three and gains control of it (Coveted Jewel). */
  jewel?: boolean;
  /** Undying: when it dies without a +1/+1 counter, it returns with one. */
  undying?: boolean;
  /** It is a creature only while its controller has at least this many cards in the graveyard (The Warring Triad). */
  creatureIfGy?: number;
  /** Blitz cost (with `discard` extra cards); `fromGraveyard`: it may also be cast from the graveyard for it (Sabin). */
  blitz?: { cost: Cost; discard?: number; fromGraveyard?: boolean };
  /** Once during each of your turns, cast a spell matching this from your graveyard (Banon: only cards put there this turn from anywhere but the battlefield; Edgar: artifacts, entering tapped). */
  /** `lands`: or play a land from there; `paragon`: what it brings back is exiled when it dies, for 2 life (Serra Paragon). */
  pray?: { filter: CardFilter; thisTurn?: boolean; tapped?: boolean; lands?: boolean; paragon?: boolean };
  /** Prepare: the spell a prepared creature lets you cast a copy of. */
  prepare?: CardDef;
  /** Echo: at your next upkeep after it came under your control, pay this or sacrifice it. */
  echo?: Cost;
  /** Creatures you control untap during each other player's untap step (Drumbellower). */
  untapsOwnCreatures?: boolean;
  /** Spells you cast from anywhere but your hand cost this much less, from this Class level on (Advanced Reconstruction). */
  notHandReduce?: { n: number; level: number };
  /** Nonland cards in your hand have miracle {0} (Molecule Man). */
  miracleZero?: boolean;
  /** Enchant opponent (Archnemesis): cast targeting an opponent, it enchants that player. */
  enchantOpponent?: boolean;
  /** Boast abilities you activate cost {1} less for each permanent of yours with this subtype. */
  boastDiscount?: string;
  /** Whenever a creature you control fights, it gets two +1/+1 counters at the next end step (Foe-Razer Regent). */
  fightBonus?: boolean;
  /** Protection from these colours: can't be blocked, targeted or dealt combat damage by them. */
  protection?: Color[];
  /** It can't attack unless you control this many artifacts (Gadrak). */
  attackNeedsArtifacts?: number;
  /** Costs {n} less while you control a permanent of this subtype (Draconic Lore). */
  reduceIfSubtype?: { subtype: string; n: number };
  uncounterable?: boolean;
  /** The spell has {X} in its cost; the caster chooses X when casting. */
  xCost?: boolean;
  /** {X}{X}: X is paid this many times (Walking Ballista). */
  xTimes?: number;
  /** Permanent enters with X +1/+1 counters (2: twice X). */
  xCounters?: boolean | 2;
  /** Starting loyalty of a planeswalker. */
  loyalty?: number;
  /** Land subtypes (Forest, Island, ...) for land-fetching effects. */
  landTypes?: string[];
  /** Foretell: during your turn pay {2} to exile it face down; cast it on a later turn for this cost. */
  foretell?: Cost;
  /** Convoke: your untapped creatures can each pay for {1} or one mana of their colour. */
  convoke?: boolean;
  /** Equip abilities of your Equipment cost {0} while you control this many artifacts (Puresteel Paladin). */
  equipFree?: { artifacts: number };
  /** Equip abilities that target this cost this much less. */
  equipDiscount?: number;
  /** `topCast` works only while this Equipment is attached to a creature, and gives no haste. */
  topCastAttached?: boolean;
  /** Nonartifact spells you cast have improvise (Inspiring Statuary). */
  improviseOthers?: boolean;
  /** While this Equipment is attached, your opponents can't cast spells during your turn. */
  silenceOpps?: boolean;
  /** The first activated ability you activate during your turn that targets your creature costs {2} less (Professor Hojo). */
  hojo?: boolean;
  /** Ninjutsu: return an unblocked attacker you control to hand to put this onto the battlefield attacking. */
  ninjutsu?: Cost;
  /** Power equal to a count (toughness is printed). */
  dynamicPower?: Count;
  /** Other artifacts you control have ward {n}. */
  wardOthers?: number;
  /** One, Borg Evolved: artifact creatures you control (this one included) have ward {n}. */
  wardArtifactCreatures?: number;
  /** A Saga without read ahead: it starts at chapter I. Creature Sagas keep lore apart from +1/+1 counters. */
  plainSaga?: boolean;
  /** Set when some of the card's text is not implemented; the card then plays as its supported part only. */
  flagged?: string;
  /** Parts of the text that are ignored because they cannot change this engine's games (devoid, companion...). */
  notes?: string[];
  typeLine?: string;
  text?: string;
  scryfallId?: string;
}

/** One physical card (or token) in a game. Zones hold object ids, never the objects themselves. */
export interface GameObject {
  /** Has "{T}: Add one mana of any color" until this turn begins (Song of Freyalise). */
  manaUntil?: number;
  /** A token that was a copy of a permanent spell: it isn't "created" (608.3f). */
  spellCopy?: boolean;
  /** Protection from these colours until end of turn (Borg Incursion, Concerted Effort). */
  tmpProtection?: Color[];
  id: number;
  def: CardDef;
  owner: number;
  tapped: boolean;
  damage: number;
  summoningSick: boolean;
  /** +1/+1 counters. */
  counters: number;
  /** -1/-1 counters. */
  minus?: number;
  /** It had this many -1/-1 counters when it last left the battlefield. */
  lastMinus?: number;
  /** -1/-1 counters it enters with, put on it by an effect. */
  bonusMinus?: number;
  /** Damage from a source with deathtouch and wither since the last check (704.5h): nothing is marked on it. */
  withered?: boolean;
  /** Its base toughness was set for good (Tree of Perdition), and when. */
  fixedT?: number;
  fixedAt?: number;
  /** How often its "you may create a token" was asked this turn. */
  mayRuns?: { turn: number; n: number };
  /** Keywords it has for as long as it stays on the battlefield ("it gains haste"). */
  gained?: Keyword[];
  /** Exiled at the beginning of this player's next end step (Puppeteer Clique). */
  exileOwn?: number;
  /** Until-end-of-turn modifiers. */
  modPower: number;
  modToughness: number;
  /** Rooms: which doors are unlocked. */
  doors?: [boolean, boolean];
  /** Melded (712.4): the other card, which is in exile under it and goes where this goes. */
  melded?: number;
  /** Timestamps (613.7): when it entered, when it was attached to `attachSeen`, and when `tmpBase` was set. */
  stamp?: number;
  attachAt?: number;
  attachSeen?: number;
  tmpBaseAt?: number;
  /** "Loses flying" Equipment: how often the creature had gained each keyword until end of turn when this was attached; more since then win. */
  lostSeen?: Record<string, number>;
  /** How many times this card or token changed zones: after a move it is a new object. */
  moves?: number;
  tempKeywords: Keyword[];
  deathtouched: boolean;
  isToken: boolean;
  isCommander: boolean;
  /** Times this card was cast from the command zone (commander tax). */
  castCount: number;
  /** The creature type or colour chosen as it entered. */
  chosen?: string;
  /** Aura or Equipment: the creature it is attached to. */
  attachedTo?: number;
  /** Planeswalker loyalty counters. */
  loyalty: number;
  /** Vehicle crewed this turn. */
  crewed: boolean;
  /** A loyalty ability was already used this turn. */
  loyaltyUsed: boolean;
  /** Was kicked as it was cast. */
  kicked: boolean;
  /** Which kickers were paid (see `Cast.kicks`). */
  kicks?: number;
  /** Annihilator gained until end of turn, one number for each instance. */
  tmpAnni?: number[];
  /** Its power and toughness are switched until end of turn. */
  switched?: boolean;
  /** When it leaves the battlefield this exiled card is put into its owner's hand (Ugin, the Ineffable). */
  releases?: { id: number; at: number; by: number };
  /** May be cast from the graveyard this turn. */
  gyCastable: boolean;
  /** Stun counters: skips untapping. */
  stun: number;
  /** Lost all abilities to an Aura. */
  blank: boolean;
  /** The card hidden face down with hideaway. */
  hidden: number | undefined;
  /** Exiled until this object leaves the battlefield. */
  heldBy: number | undefined;
  /** Exiled for good by this permanent (Duplicant's imprint): shown under it while it stays on the battlefield. */
  imprintedOn?: number;
  /** The turn a counter was last put on it. */
  counteredTurn?: number;
  /** The turn it entered the battlefield. */
  enteredTurn?: number;
  /** Monstrosity was used. */
  monstrous?: boolean;
  /** Keyword counters (flying counter: Luminous Broodmoth). */
  counterKeywords?: Keyword[];
  /** Returns to its owner's hand if it dies this turn (Together Forever). */
  returnTurn?: number;
  /** Damage dealt to it this turn becomes +1/+1 counters (Gatta and Luzzu). */
  dmgToCounters?: number;
  /** X paid when it was cast (Blitzball Stadium's support X). */
  xPaid?: number;
  /** Its base power where something other than the card itself sets it, worked out like other grants. */
  baseP?: number;
  /** Draws per kind of counter when it deals combat damage to a player this turn (Blitzball Stadium). */
  goalTurn?: number;
  /** Vow counter: can't attack this player (Promise of Loyalty). */
  vowFor?: number;
  /** Extra +1/+1 counters it enters with (Yuna's Grand Summon), set as it is cast. */
  bonusCounters?: number;
  /** Waiting for its controller to choose what it enters as a copy of: state-based actions leave it alone. */
  copyPending?: boolean;
  /** While it is a copy until end of turn: the lasting copy it already was, and is again afterwards. */
  copyUnder?: CardDef;
  /** A noncreature permanent that is a creature until end of turn. */
  animated?: boolean;
  /** The colours it has while animated (Restless Prairie: green and white). */
  animColors?: Color[];
  /** Territorial Hellkite: the player it attacked and the controller's turn count then; the player it must attack this turn. */
  lastAttack?: { turns: number; target: number };
  /** It attacks this player this combat if able; `or`: other players that also satisfy it (Galactus among tied opponents). */
  mustAttackP?: { turn: number; player: number; or?: number[] };
  /** Opportunistic Dragon: muted while held (loses abilities, can't attack or block); undone when control returns. */
  heldMute?: boolean;
  /** Locke: this player may cast it from its graveyard this turn (one spell of the group). */
  gyCastBy?: { player: number; turn: number; group: number };
  /** Palace Jailer: exiled until an opponent of this player becomes the monarch. */
  jailedBy?: number;
  /** Thancred Waters: the legendary permanent it keeps indestructible while you control both. */
  guarding?: number;
  /** It entered the battlefield by being cast (King Solomon's Frogs). */
  wasCast?: boolean;
  /** It was cast from its owner's hand. */
  handCast?: boolean;
  /** Can't be blocked until this turn starts (Sly Instigator). */
  slipUntil?: number;
  /** Love on the Battlefield: gets a +1/+1 counter when it deals combat damage to a player this turn. */
  loveTurn?: number;
  /** Hawkeye: the sources that dealt it damage this turn. */
  hitBy?: { turn: number; ids: number[] };
  /** Speed: can't be blocked this turn except by creatures with haste. */
  hasteOnlyTurn?: number;
  /** Captain America, Living Legend: the turn it was untapped after its first tap. */
  firstTapTurn?: number;
  /** Gift of Immortality: returns attached to this object at the next end step. */
  giftFor?: number;
  /** Scarlet Witch: the cards exiled with it. */
  witchIds?: number[];
  /** Human Torch: the turn his combat damage spreads to each other opponent. */
  torchTurn?: number;
  /** Silver Surfer: attacks this player each combat if able, through this turn. */
  forcedAt?: { player: number; until: number };
  /** Taunt from the Rampart: can't block before this turn. */
  tauntUntil?: number;
  /** Negative Zone Portal: the cards exiled with it. */
  portalIds?: number[];
  /** Named counters: charge, gold, page, quest, soul and others (`namedCounters` gives kind and count). Never +1/+1. */
  charge?: number;
  /** Cards exiled or assimilated with this permanent. */
  linked?: number[];
  /** Power Pack: exiled instead of going to the graveyard once cast. */
  exileAfterCast?: boolean;
  /** Okoye: attacking the monarch on this turn gives double strike and trample. */
  okoyeTurn?: number;
  /** Conduit of Worlds: castable from its owner's graveyard on this turn. */
  conduitTurn?: number;
  /** A finality counter: exiled instead of going to a graveyard. */
  finality?: boolean;
  /** "Choose one that hasn't been chosen": options used so far (Kimoyo Beads). */
  modesUsed?: number[];
  /** The turn `modesUsed` is about, for modes that open again each turn (Lita). */
  modesTurn?: number;
  /** Counters of any kind it had as it last left the battlefield. */
  lastCounters?: number;
  /** Its named counters as it last left the battlefield (Lattice Library). */
  lastCharge?: number;
  /** Its power and toughness as it last left the battlefield (Tanazir Quandrix). */
  lastPT?: [number, number];
  /** The turn it was last dealt damage (Swift Demise). */
  damagedTurn?: number;
  /** Its "put into a graveyard" trigger is on its way (Vigor). */
  tuckDue?: boolean;
  /** Mana from artifacts spent to cast it (Coin of Mastery). */
  artMana?: number;
  /** Sacrificed at end of combat (Shredder's tokens). */
  sacEndCombat?: boolean;
  /** Rebound: cast from exile without paying its mana cost at its owner's next upkeep. */
  rebound?: boolean;
  /** Hildibrand: castable from the graveyard as its Adventure until this turn. */
  advGyUntil?: number;
  /** The Warring Triad: not a creature now (too few cards in the graveyard). */
  dormant?: boolean;
  /** Sacrificed at the beginning of the next end step (blitz, Strago and Relm); `blitzDraw`: its controller draws when it dies. */
  sacEnd?: boolean;
  blitzDraw?: boolean;
  /** Archnemesis: the player this Aura enchants. */
  enchantedPlayer?: number;
  /** Unearthed: exiled at the next end step, or if it would leave the battlefield. */
  unearthed?: boolean;
  /** Temporary control: control goes back when this turn ends (Loki's Scepter, Stilt-Man). */
  returnTurn2?: number;
  /** Helmut Zemo: cast from the graveyard through this source (exiled after, the source gets a counter). */
  zemoFrom?: number;
  /** Cards exiled with this permanent (Currency Converter). */
  stash?: number[];
  /** Hellkite Courser: goes back to the command zone at the next end step. */
  commandEnd?: boolean;
  /** Goaded: attacks each combat if able, a player other than `by` if able, until turn `until` starts. */
  goaded?: { by: number; until: number };
  /** Exerted: it won't untap during its controller's next untap step. */
  exerted?: boolean;
  /** +1/+1 counters it gets at the beginning of the next end step (Foe-Razer Regent). */
  endCounters?: number;
  /** This turn, combat damage it deals to a player draws that many cards. */
  drawDmgTurn?: number;
  /** Creature types granted by Auras. */
  grantTypes: string[] | undefined;
  /** Damage already reported to "is dealt damage" triggers. */
  damageSeen: number;
  /** The turn this object last used a once-per-turn trigger. */
  trigTurn: number;
  /** The card's own definition while a copy effect has replaced `def` (Duplicant). */
  baseDef?: CardDef;
  /** Darksteel Mutation: the Aura that changed it, and its definition before (restored when the Aura goes). */
  /** It can't be sacrificed until this turn ends (Stilt-Man). */
  noSacUntil?: number;
  mutated?: { aura: number; def: CardDef; base?: CardDef };
  /** The back face is up (`def`): this is the front, which it has everywhere but on the stack and the battlefield. */
  frontDef?: CardDef;
  /** It transforms at the beginning of the next upkeep (Archangel Avacyn). */
  turnOver?: boolean;
  /** Exiled and playable until this turn number; `burn` = damage per card still exiled at the end step. */
  impulse: {
    until: number;
    burn?: number;
    /** Exiled by this source (Furious Rise): playable until it exiles another. */ from?: number;
    /** Spells only: a land can't be played (Dream Pillager). */ spellsOnly?: boolean;
    /** Without paying its mana cost (Extract Power, Glorious Purpose). */ free?: boolean;
    /** The player who may play it, when not its owner (Klaw, Extract Power). */ by?: number;
    /** Mana of any type can be spent to cast it (Klaw). */ anyMana?: boolean;
    /** Put into its owner's hand when the turn ends if it is still in exile (Glorious Purpose). */ handAfter?: boolean;
    /** Spells cast this way cost this much less generic mana (Urianger). */ reduce?: number;
  } | undefined;
  /** Creature types gained until end of turn. */
  tmpTypes: string[] | undefined;
  /** Creature types it entered with in addition to its own (Master Biomancer). */
  enterTypes: string[] | undefined;
  /** Base power and toughness until end of turn. */
  tmpBase: [number, number] | undefined;
  /** A token exiled at the end of combat (Myriad). */
  exileEnd: boolean;
  /** Exiled at the beginning of the next end step (unearth, Reg Barclay's token). */
  exileStep?: boolean;
  /** Prepared: the copy of its prepare spell waiting in exile (that copy: `preparedBy` this permanent). */
  prepared?: number;
  preparedBy?: number;
  /** Class level (1 when unset). */
  level?: number;
  /** Echo is still to be paid at its controller's next upkeep. */
  echoDue?: boolean;
  /** Triggered abilities gained until end of turn (backup). */
  tempTriggers?: Trigger[];
  /** Brought back by Serra Paragon: exiled when it dies. */
  paragon?: boolean;
  /** Cast through Quintorius, Loremaster: goes to the bottom of the library instead of the graveyard. */
  bottomAfter?: boolean;
  /** Copy effect that ends at end of turn (Cursed Mirror). */
  mirror: boolean;
  /** Bonuses from attached Auras and Equipment; recomputed after every action. */
  grantP?: number;
  grantT?: number;
  grantKw?: Keyword[];
  noAttack?: boolean;
  noBlock?: boolean;
  /** Exiled face down by hideaway: only this player may look at it. */
  faceDown?: number;
  /** Foretold (exiled face down) on this turn. */
  foretold?: number;
  /** Phased out until its controller's turn with this number. */
  phasedUntil?: number;
  /** The turn one of its "first time this turn" abilities last resolved (Nissa, Leyline Tamer). */
  resolvedTurn?: number;
  /** Controlled by `owner` (which zones follow) but owned by this player: control changes back when it leaves the battlefield. */
  realOwner?: number;
  /** Control lasts only while this object stays under the new controller (Yuffie). */
  ctrlHeldBy?: number;
  /** Shield counters: the next damage or destroy is prevented and one is removed instead. */
  shield?: number;
  /** Cell counters (Sephiroth): they make the creature modified. */
  cell?: number;
  /** Lore counters of a creature Saga (other Sagas use `counters`). */
  lore?: number;
  /** Keywords removed by an attached Equipment. */
  lostKw?: Keyword[];
  /** Can't be blocked by creatures with less power (from an Equipment). */
  grantMinBlock?: number;
  /** Taps for this colour (from an Equipment). */
  grantMana?: Color;
}

export interface Player {
  /** Conduit of Worlds: no more spells this turn. */
  noSpellsTurn?: number;
  /** Willie Lumpkin: during this player's next turn (`turn` once it starts) they can't attack `who`. */
  lumpkin?: { who: number; turn?: number };
  /** Pavel Chekov: how this player's draws go until their next upkeep (unset: the engine picks each time). */
  chekovMode?: 'land' | 'nonland' | 'draw';
  /** The colours of spells cast this turn (First Family). */
  castColors?: { turn: number; colors: Color[] };
  /** Galvanic Iteration: the next instant or sorcery this turn is copied. */
  galvanicTurn?: number;
  /** Thunderclap Drake: the next instant or sorcery this turn is copied, once for each of these abilities. */
  copyNext?: { turn: number; n: number };
  /** Instants and sorceries cast this turn: how many, and the greatest mana value among them. */
  instants?: { turn: number; n: number; mv: number };
  /** Surge to Victory: the exiled cards your creatures' combat damage copies this turn. */
  surges?: { turn: number; ids: number[] };
  /** Creature cards put into this player's graveyard from the battlefield this turn. */
  diedIds?: { turn: number; ids: number[] };
  /** Electric Seaweeds whose "whenever another creature dies" is on this turn. */
  seaweeds?: { turn: number; ids: number[] };
  /** Crafty Cutpurse: resolved this many times this turn. */
  cutpurse?: { turn: number; n: number };
  /** Theoretical Duplication: the spells resolved this turn. */
  duplications?: { turn: number; ids: number[] };
  /** Creatures can't attack this player until this turn starts (Chronomantic Escape). */
  noAttackUntil?: number;
  /** A player attacked this one since this one's last turn began (Avenge). */
  attackedSince?: boolean;
  /** Heroic Sacrifice: damage to you and your creatures this turn goes to this creature. */
  redirect?: { turn: number; id: number; by?: number };
  /** Arcane Denial: cards to draw at the next upkeep. */
  upkeepDraws?: { turn: number; n: number; /** "May draw up to" this many of them. */ may?: number };
  id: number;
  /** The last turn this player put a counter on a creature. */
  counterTurn?: number;
  /** Creatures attacking this player cost {2} each until this turn number (Summon: Yojimbo). */
  yojimboUntil?: number;
  /** Yuna's Grand Summon: the next creature spell this player casts this turn enters with 2n more +1/+1 counters. */
  grandSummon?: { turn: number; n: number };
  /** Emblems (Sarkhan, the Dragonspeaker: two more cards each draw step, discard your hand at your end step). */
  emblems?: ('sarkhan' | 'daretti' | 'elspeth' | 'jaya')[];
  /** Nontoken creatures that died this turn, all players' (Gadrak). */
  deaths?: { turn: number; n: number };
  /** The creatures this player attacked with this turn (boast). Kept here, not on each object, so objects keep one shape (cloneState speed). */
  attacked?: { turn: number; ids: number[]; /** The players attacked this turn. */ opps?: number[] };
  /** Right of Vengeance is active this turn. */
  vengeanceTurn?: number;
  /** Võx: undaunted for the next artifact creature spell and the next Spacecraft spell this turn. */
  vox?: { turn: number; creature: boolean; craft: boolean };
  /** T'Pring: creatures whose death this turn draws this player a card. */
  tpring?: { turn: number; ids: number[] };
  /** Grilka: this creature's combat damage to players makes tapped Treasures this turn. */
  grilka?: { turn: number; id: number };
  life: number;
  /** Top of the library is the END of the array. */
  library: number[];
  hand: number[];
  battlefield: number[];
  graveyard: number[];
  exile: number[];
  /** Permanents that are phased out: they come back as their controller's next untap step begins. */
  phased?: number[];
  /** Poison counters: a player with ten or more loses. */
  poison?: number;
  experience?: number;
  /** The next spell cast this turn costs this much less (Mutated Cultist). */
  nextSpellCut?: { turn: number; n: number };
  /** Synthetic Destiny: creature cards to reveal at the next end step. */
  polymorphs?: { source: number; name: string; n: number }[];
  /** Teferi's Reproach: protection from everything and a life total that can't change, until this player's next turn. */
  sealed?: boolean;
  /** Card types this player and their creatures have protection from (Serra's Emissary), worked out like other grants. */
  typeWards?: string[];
  /** The active player didn't pay for attacking this player's Jaces this turn. */
  jaceTurn?: number;
  command: number[];
  eliminated: boolean;
  /** More land plays this turn (Explore). */
  moreLands?: number;
  landsPlayed: number;
  /** Set when the player had to draw from an empty library; checked as a state-based action. */
  drewFromEmpty: boolean;
  monarch: boolean;
  /**
   * Mana the player tapped for by hand (TapMana), spent before any other source. It empties when the
   * step changes: it only counts while `turn` and `step` match the game's.
   */
  pool?: { mana: Partial<Record<Color | 'C', number>>; turn: number; step: Step; /** Stays until end of turn (Savage Ventmaw). */ allTurn?: boolean; /** Mana that remembers its source: spending limits and Path of Ancestry. */ tagged?: PoolTag[] };
  /** Cards drawn this turn. */
  drawsThisTurn: number;
  /** Cards discarded this turn (mayhem, "if you discarded a card this turn"). */
  discarded?: { turn: number; ids: number[] };
  /** Noncreature spells cast this turn (The Frightful Four). */
  noncreatureCast?: { turn: number; n: number };
  /** Every spell this player cast this turn, in order. */
  castIds?: { turn: number; ids: number[] };
  /** Spells with {X} in their mana cost cast this turn. */
  xSpells?: { turn: number; n: number };
  /** Brass Infiniscope: how many abilities wait for the next spell with {X} this turn. */
  nextX?: { turn: number; n: number };
  /** Spells may be cast as though they had flash this turn (Alchemist's Refuge). */
  flashTurn?: number;
  /** Channel is on this turn: 1 life for {C}. */
  channelTurn?: number;
  /** The last turn a land entered under this player's control. */
  landInTurn?: number;
  /** The last turn a card left this player's graveyard. */
  gyLeftTurn?: number;
  /** Life lost this turn (damage and loss). */
  lostTurn?: { turn: number; n: number };
  /** Spells cast this turn. */
  spellsTurn?: { turn: number; n: number };
  /** Opponents dealt combat damage this turn by a Dragon or Estinien. */
  dragonHits?: { turn: number; ids: number[] };
  /** Good King Mog XII, chapters II and III: noncreature spells cast this turn copy a token. */
  mogCopyTurn?: number;
  /** Cards put into this player's graveyard this turn from anywhere but the battlefield (Banon). */
  gyNew?: { turn: number; ids: number[] };
  /** Once-per-turn graveyard casts used (Banon, Edgar): source ids and the turn. */
  prayed?: { turn: number; ids: number[] };
  /** Suspended cards this player owns (in exile) and their time counters. */
  suspended?: { id: number; time: number }[];
  /** Kang Dynasty: until that turn, combat damage to a player by these creatures draws this player a card. */
  dynasty?: { until: number; ids: number[] };
  /** Progenitor's Icon: the next spell of this creature type this turn has flash. */
  flashType?: { turn: number; type: string };
  /** Times this player gained life this turn. */
  gainsThisTurn: number;
  /** Total life gained this turn. */
  lifeGainedThisTurn: number;
  /** The last turn this player created a token (Idol of Oblivion). */
  tokenTurn?: number;
  /** The turn this player last activated an ability targeting their own creature during their turn (Professor Hojo). */
  ownTargetTurn: number;
  /** All damage that would be dealt to this player is prevented during this turn. */
  preventDamageTurn: number;
  /** Turns this player has taken. */
  turns: number;
  /** Objects that dealt combat damage to this player this turn. */
  damagedBy: number[];
  /** Commander colour identity (all five when the player has no commander). */
  identity: Color[];
  /** Combat damage received, keyed by the commander's object id. */
  commanderDamage: Record<number, number>;
  /** Nonland permanents that entered under this player's control this turn. */
  etbThisTurn: number;
  /** Damage and life loss taken this turn. */
  dmgTaken: number;
}

export type Step = 'main1' | 'attackers' | 'blockers' | 'main2';

export interface Combat {
  /** `tapped`: attacking tapped it; `taxed`: an attack tax was paid (such an attack cannot be cancelled). */
  /** `target` is the defending player; `pw` is set when the creature attacks a planeswalker that player controls. */
  attackers: { id: number; target: number; pw?: number; tapped?: boolean; taxed?: boolean }[];
  /** `taxed`: a block tax was paid (such a block cannot be cancelled). */
  blocks: { blocker: number; attacker: number; taxed?: boolean; /** Extraction Integrant already shrank this blocker. */ shrunk?: boolean }[];
  /** Attackers that were declared blocked (stay blocked if the blocker dies). */
  blocked: number[];
  /** Defending players still to declare blockers, in turn order. */
  pendingDefenders: number[];
  /** Every defending player has declared blockers, and what triggers on that has triggered. */
  blocksDone?: boolean;
  /** The priority window after blockers are declared was given. */
  blockWindow?: boolean;
  /** Creatures that dealt first-strike damage, set once that step is over (empty without one). */
  struck?: number[];
  /** The damage divisions for the next damage step were asked for. */
  splitAsked?: boolean;
  /** Ruxa: the attackers that assign their damage as though they weren't blocked, chosen just before each damage step. */
  throughAsked?: boolean;
  through?: number[];
  /** How each attacker divides its damage in the next damage step: [permanent or -(seat + 1), damage] pairs. */
  split?: Record<number, [number, number][]>;
  /** The end of combat step has begun. */
  ending?: boolean;
  /** Regular combat damage was dealt; the end of combat step follows once its triggers have resolved. */
  damageDone?: boolean;
}

export type Target = { t: 'player'; id: number } | { t: 'object'; id: number } | { t: 'item'; id: number };

/** What the subject of a trigger was as it last existed on the battlefield (608.2h). */
export interface LastKnown {
  def: CardDef;
  toughness: number;
  power?: number;
  owner: number;
}

export interface StackItem {
  /** A mana ability waiting for its costs: it resolves as soon as they are paid, without using the stack (605.3b). */
  mana?: boolean;
  /** Its subject has left the battlefield since. */
  lki?: LastKnown;
  id: number;
  /** `GameObject.moves` of each object it targets, as it was targeted: one that changed zones since is a new object (400.7). */
  seen?: Record<number, number>;
  /** Phyrexian symbols paid with life (compleated planeswalkers enter with two fewer loyalty counters for each). */
  phy?: number;
  /** "Divided as you choose", decided as it went on the stack: [permanent or -(seat + 1), damage, the permanent's `moves`]. */
  divided?: [number, number, number][];
  /** Targets chosen as it went on the stack by effects with their own question (`askAims`), by effect: permanents, cards, stack items or -(seat + 1). */
  aimed?: Record<string, number[]>;
  /** A trial run that only asks for those targets. */
  aiming?: boolean;
  /** Who controlled its target as it began to resolve: "its controller" once the target is gone (608.2h). */
  theirs?: number;
  /** It dealt damage to its target. */
  hurt?: boolean;
  /** The kind of counter removed for the cost, put on the target by `addMovedCounter`. */
  moved?: CounterKind;
  kind: 'spell' | 'trigger' | 'ability';
  /**
   * A copy, not an original: `of` says whether it copies a spell (Galvanic Iteration, Ral's copies) or a triggered or
   * activated ability (Mister Fantastic); `from` is the id of the stack item it copied, which may already be gone.
   */
  copy?: { of: 'spell' | 'ability'; from: number };
  /** A copy of a spell: the card face it copied, and whether that was kicked. */
  face?: CardDef;
  kicked?: boolean;
  /** "When you cast this, copy it": the spell as it last was, when it left the stack first. */
  copied?: StackItem;
  /** The color named for "add mana of any one color" (`Activate.color`). */
  color?: Color;
  /** Object that created the item (the card itself for spells). */
  source: number;
  sourceName: string;
  controller: number;
  /** For spells: the card on the stack. */
  objectId?: number;
  ability: Ability;
  target: Target | null;
  /** The value chosen for X when the spell was cast. */
  x?: number;
  /** Cast with flashback: exiled afterwards. */
  flashback?: boolean;
  /** The gift was promised, and the opponent who gets it. */
  gift?: boolean;
  giftTo?: number;
  /** Effects (by index) whose "you may" was answered yes. */
  ok?: number;
  /** Cast free with suspend or by Strago and Relm: the creature has haste, and is sacrificed at the end step. */
  haste?: boolean;
  sacEnd?: boolean;
  /** Bite: the creature of yours that deals the damage. */
  with?: number;
  /** The target was chosen by its controller, so ward is paid then. */
  wardDue?: boolean;
  /** Ward was not paid: the spell or ability does nothing. */
  fizzle?: boolean;
  /** Cast from a graveyard (Celes, Flayer of the Hatebound). */
  fromGy?: boolean;
  /** Cast from its owner's hand (Transpose, rebound). */
  fromHand?: boolean;
  /** Cast for its blitz cost: haste, draws a card when it dies, sacrificed at the next end step. */
  blitz?: boolean;
  /** Cast for its evoke cost. */
  evoked?: boolean;
  /** Enters tapped (Edgar's graveyard artifact casts). */
  enterTapped?: boolean;
  /** Convoke: the creatures tapped to help cast it (Lethal Scheme: each connives). */
  convokers?: number[];
  /** The object that set off a trigger (a creature that entered). */
  /** Cast triggers: the spell that was cast. */
  spell?: number;
  subject?: number;
  /** The cards a trigger is about (see PendingTrigger.cards). */
  cards?: number[];
  /** The option chosen for a "choose one" trigger (index into its pickOne options). */
  mode?: number;
  /** The spell was cast from exile (foretold or impulse). */
  fromExile?: boolean;
  /** Decimate: the permanents its caster chose, one of each kind. Several modes: the targets of `ability.extraTargets`, in order. */
  picks?: number[];
  /** Several modes: the target chosen with the Cast, kept while `modeTarget` switches between the modes' targets. */
  castTarget?: Target | null;
  /** A copy whose controller chooses new targets: the ones after the first are chosen next. */
  repick?: boolean;
  /** Abstract Performance: the face-down pile, then the face-up one. */
  piles?: [number[], number[]];
  /** Cast for its impending cost, or face down for {3} (morph). */
  impending?: number;
  morph?: boolean;
  /** The opponent chosen to make a choice (Abstract Performance, Plargg and Nassari). */
  oppPick?: number;
}

export interface PendingTrigger {
  lki?: LastKnown;
  source: number;
  sourceName: string;
  controller: number;
  ability: Ability;
  preTarget?: Target;
  subject?: number;
  /** An amount carried by the trigger (damage dealt). */
  x?: number;
  /** Cast triggers: the spell that was cast. */
  spell?: number;
  /** The cards the trigger is about (cards that left a graveyard, were discarded or exiled with the source). */
  cards?: number[];
  /** Set once its controller has ordered their simultaneous triggers: 1 resolves first. */
  ord?: number;
  key?: number;
  /** Its name in that question: with a number when one permanent has two different abilities waiting. */
  label?: string;
}

export type Status = 'playing' | 'won' | 'draw';

export interface GameState {
  /** Creatures with an odd (or even) mana value can't block this turn (Twins of Discord). */
  noBlockMv?: { turn: number; odd: boolean }[];
  /** Until end of turn: combat damage from creatures without this subtype is prevented. */
  fogSubtype: string | null;
  /** Additional combat phases still to come this turn. */
  extraCombats: number;
  /** Leitmotif Composer: creatures with these names can't be blocked this turn. */
  unblockNamed?: { turn: number; names: string[] };
  /** Combat phases begun this turn. */
  combatsThisTurn: number;
  /** Seize the Day cast in the second main phase: another combat follows it. */
  combatAfterMain?: number;
  /** Exiled cards that return to the battlefield under their owner's control at the next end step. */
  returns?: number[];
  /** Cards in graveyards that return to the battlefield under this player's control at the next end step (Avacyn, Angel of Horror). */
  comebacks?: { id: number; to: number }[];
  /** Cards in graveyards that go back to their owner's hand at the next end step (The Scorpion God); `at`: the object it was. */
  handBacks?: { id: number; to: number; at: number }[];
  /** World at War: the extra combat after the second main phase untaps the creatures that attacked this turn. */
  warUntap?: number;
  /** Cards that go to the bottom of their owner's library at the next end step, their controller drawing a card (U.S.S. Farragut). */
  bottoms?: number[];
  seed: number;
  rngState: number;
  startingLife: number;
  turn: number;
  active: number;
  step: Step;
  /** The player who must choose the next action (priority holder while the stack is non-empty). */
  decider: number;
  /** Consecutive passes (with the stack non-empty, or in an open priority window). */
  passes: number;
  /**
   * A priority window with an empty stack: each player in turn order, from the active player, may cast instants and
   * use abilities; when all pass, the game moves on. `upkeep` and `draw` come before the first main phase (the step
   * still reads `main1`), `attack` after attackers are declared, `block` after blockers are declared (before combat
   * damage), and `end` is the end step (the step still reads `main2`). `main` is the end of a main phase (the active player
   * passed; when someone acts, the main phase goes on), `combat` the beginning of combat (before attackers are declared),
   * `firstStrike` and `damage` follow each combat damage step, `endCombat` is the end of combat step, and `cleanup` only
   * opens when something triggers or a state-based action happens in the cleanup step. Players with nothing to do are passed for.
   */
  window?: 'upkeep' | 'draw' | 'main' | 'combat' | 'attack' | 'block' | 'firstStrike' | 'damage' | 'endCombat' | 'end' | 'cleanup';
  players: Player[];
  objects: Record<number, GameObject>;
  nextObjectId: number;
  nextItemId: number;
  stack: StackItem[];
  pending: PendingTrigger[];
  /** Cards a player must choose to discard, oldest first. Nothing else happens until they are chosen. */
  discards: PendingDiscard[];
  /** Players who still have to choose creatures to sacrifice ("each player sacrifices a creature of their choice"), oldest first. */
  sacrifices: PendingSacrifice[];
  /** Alternative costs that tap creatures (Sephara): the caster still has to choose which ones, oldest first. */
  tapAsks: PendingTap[];
  /** Spells with several targets of different kinds (Decimate) whose caster is still choosing them, oldest first. */
  pickAsks: PendingPick[];
  /** Scry and surveil choices, oldest first. */
  scryAsks: PendingScry[];
  /** "Up to N" creature choices (SOLDIER Military Program), oldest first. */
  upToAsks: PendingUpTo[];
  /** Library searches for lands (Evolving Wilds, Cultivate) waiting for the player to choose, oldest first. */
  searchAsks: PendingSearch[];
  /** Stack items (modal triggers) whose controller still has to choose a mode, oldest first. */
  modeAsks: number[];
  /**
   * Before the first turn: seats still choosing whether to keep their opening hand. `taken` counts
   * mulligans so far (the first is free with more than two players); `putBack` is how many cards are still to go back.
   */
  mulligan: { seats: number[]; /** Seats that take a mulligan once everyone has decided. */ going: number[]; taken: number; putBack: number } | null;
  /** Day and night (731): neither until something makes it day. */
  dayNight?: 'day' | 'night';
  /** Spells the last active player cast on their own turn. */
  castLastTurn?: number;
  /** Commanders that just went to a graveyard, exile, a hand or a library: their owners are asked about the command zone. */
  cmdMoved?: { id: number; zone: 'graveyard' | 'exile' | 'hand' | 'library' }[];
  /** Triggers waiting for their controller to pick a target (stack item ids). */
  targetAsks: number[];
  combat: Combat | null;
  status: Status;
  winner: number | null;
  /** When false, no log lines are kept (faster batch simulation). */
  logging: boolean;
  log: string[];
}

export interface PendingSearch {
  player: number;
  /** The card or ability searching, for the prompt. */
  sourceName: string;
  /** Lands still to put onto the battlefield, then still to put into the hand. */
  field: number;
  hand: number;
  tapped: boolean;
  /** Land types to search for; without them, basic lands. */
  types?: string[];
  /** Only basic lands of those types. */
  basic?: boolean;
  share?: boolean;
  each?: boolean;
  /** Cultivate-style searches (some to the battlefield, some to the hand): the lands chosen so far, still in the library. */
  found?: number[];
  /** All lands are found: the player now chooses which go onto the battlefield. */
  placing?: boolean;
  /** Fabled Passage: the land untaps if you control at least this many lands. */
  untapIfLands?: number;
  /** The ability goes on once the search is done (Claim Jumper). */
  then?: { item: StackItem; next: number };
}

/** "Up to N creatures" (+1/+1 counters, Kujata's damage or can't-block): the player picks them one by one, or stops early. */
/** What a generic up-to ask ('cards', 'may' or 'name') is for. */
export type UpToGoal =
  | 'blight' | 'minusUpTo' | 'tillLand' | 'stripAny' | 'stripKind' | 'clashWith' | 'clashBottom'
  | 'annihilate' | 'obliterate' | 'benthic' | 'benthicModel' | 'aberration' | 'discord' | 'switchPT' | 'monument' | 'sower' | 'process'
  | 'celes' | 'throw' | 'rejoin' | 'tragic' | 'espers' | 'coinExile' | 'coinPick' | 'blueMage' | 'dig' | 'herb'
  | 'wakandaField' | 'wakandaHand' | 'tchaka' | 'communion' | 'heroToField' | 'witch' | 'westCoast' | 'indestructible'
  | 'uhura' | 'ponderOrder' | 'satyr' | 'botany' | 'botanyOwn' | 'gift' | 'sevenCharge'
  | 'wheel' | 'lumpkin' | 'spockLand' | 'spockCast' | 'ponderShuffle' | 'replicate' | 'payTrigger'
  | 'poolColor' | 'poolMix' | 'chosen' | 'chekov' | 'gearhulk' | 'graha'
  | 'hideaway' | 'regrow' | 'myr' | 'costSac' | 'costReturn' | 'costTap' | 'readAhead' | 'counterAbility' | 'redirect'
  | 'freeCast' | 'mayDo' | 'toField' | 'scholar' | 'drawUpTo' | 'giftTo' | 'myriad' | 'copyTrigger' | 'counterKind'
  | 'proliferate' | 'double' | 'phaseOut' | 'flicker' | 'untapLands' | 'expressiveHand' | 'expressiveExile' | 'genesis'
  | 'freePick' | 'meteor' | 'reattach' | 'take' | 'takeField' | 'grab' | 'shuriken' | 'unstash' | 'gyExile' | 'pumpPick'
  | 'bontu' | 'returnOwn' | 'demonstrateTo' | 'attachTo' | 'dragonAttack' | 'destroyOne' | 'valigarmanda' | 'tokenCopy' | 'bounceOwn' | 'spread' | 'sacOne'
  | 'krile' | 'chargeShip' | 'delve' | 'convoke' | 'improvise' | 'bottomOrder'  | 'plusCost' | 'triadColor'
  | 'commandZone' | 'auraHost' | 'triggerOrder' | 'combatDamage' | 'gyEach' | 'becomeLeft' | 'aoField' | 'exilePlay' | 'echo' | 'voteTime'
  | 'spacecraft' | 'commander' | 'moveCount' | 'moveKind' | 'revealLand'
  | 'populate' | 'tokenModel' | 'castAmong' | 'calamity' | 'whichOpp' | 'plarggPick' | 'pilePick' | 'pileCast' | 'stormsinger' | 'newTargets' | 'costDiscard'
  | 'hypothesis' | 'parity' | 'doublePlus' | 'divideCounters'
  | 'jacePay' | 'handBottom' | 'dackTo' | 'urPick' | 'fofSplit' | 'fofPick' | 'amassPick' | 'empowerPick' | 'epiphany'
  | 'costUntap' | 'finale' | 'finaleZone' | 'dinoAttack' | 'payLife' | 'riot' | 'distribute'
  | 'spoutsTop' | 'invocation' | 'loreExile' | 'devilsPick' | 'radiantOrder'
  | 'esix' | 'empathy' | 'throughDamage';

/** Casting a card without paying its mana cost, as something resolves ('play' with goal 'freeCast'). */
export interface FreeCast {
  /** The zone it is cast from when that isn't exile (miracle, Rishkar's Expertise, Commander Spock, Torrential Gearhulk). */
  from?: 'hand' | 'library' | 'graveyard';
  /** Where the card goes when it isn't cast ('draw': its player draws it). */
  no: 'exile' | 'hand' | 'draw' | 'bottom' | 'graveyard';
  /** A creature cast this way has haste (suspend), and is sacrificed at the end step (Strago and Relm). */
  haste?: boolean;
  sacEnd?: boolean;
  /** Its owner loses life equal to its mana value (Kefka). */
  loseMv?: boolean;
  /** This much life is paid instead of the mana cost (Bismuth Mindrender). */
  life?: number;
  /** It is exiled when it leaves the stack (Torrential Gearhulk). */
  flashback?: boolean;
  /** Not free: this is paid (Blue Mage's Cane). */
  pay?: Cost;
  /** A copy of the card is cast; the card stays in exile. */
  copy?: boolean;
  /** Cmdr. Troi: this player copies the spell, or draws a card when nothing is cast. */
  copier?: number;
}

export interface PendingUpTo {
  player: number;
  /** The answer is the targets of this spell or ability on the stack, not carried out yet (`StackItem.aimed`). */
  aim?: { item: number; key: string };
  /** Already answered when the ability went on the stack: `chosen` is carried out at once. */
  auto?: boolean;
  /** 'exile': until this permanent leaves the battlefield (Grasp of Fate). */
  holdBy?: number;
  sourceName: string;
  /** What happens to the chosen creatures (default: +1/+1 counters). */
  what?: 'counters' | 'damage' | 'noBlock' | 'shield' | 'move' | 'destroy' | 'fight' | 'sacrifice' | 'keep' | 'toHand' | 'toBattlefield' | 'copy' | 'drain' | 'punish' | 'payX' | 'shuffleIn' | 'divide' | 'fromTop' | 'vote' | 'courser' | 'goad' | 'exile' | 'sacThen' | 'untap' | 'tap' | 'assimilate' | 'legend' | 'ward' | 'reselect' | 'endCombat' | 'putBack' | 'search' | 'cards' | 'may' | 'name' | 'play';
  /**
   * 'cards': what the chosen cards are for (any zone: hand, graveyard, exile, looked-at library cards); 'may': the yes/no
   * question (`x: 1` = yes); 'name': what the named option (`x` = index into `names`) is for.
   */
  goal?: UpToGoal;
  /** 'play' (freeCast): how the card is cast, and what happens when it isn't. */
  free?: FreeCast;
  /** 'name' (giftTo): the player behind each name. 'cards' (gyExile, spread, proliferate): a negative candidate -(seat+1) is a player. */
  seats?: number[];
  /** 'payX': the colour X is paid in (Leyline Tyrant). */
  xColor?: Color;
  /** 'cards' (delve): the spell being paid for (mana with a spending limit may still pay for it). */
  costFor?: number;
  /** 'name' (moveCount): the kind of counter moved (`carry`: from, to and how many there are). */
  counter?: CounterKind;
  /** 'cards' (aoField): the chosen cards' total mana value may not exceed this. */
  budget?: number;
  /** 'cards' (take): the rest go to the bottom in an order the player chooses. */
  anyOrder?: boolean;
  /** 'cards' (convoke): the coloured mana the chosen creatures must be able to pay. */
  pips?: Color[];
  /** 'may': the effects skipped when the answer is no (default: only the one that asks). */
  skipAll?: boolean;
  /** 'may' and 'cards': power, toughness and keywords given (pumpPick). */
  pump?: { power: number; toughness: number; keywords?: Keyword[] };
  /** 'copy' as the permanent enters, and where it came from: it enters once this is answered (rule 707.5). */
  entering?: 'library' | 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'command' | 'stack';
  /** 'cards': exactly `max` must be chosen (or every candidate when there are fewer): no stopping early. */
  exact?: boolean;
  /** 'cards': cards chosen by earlier asks of the same chain (Rejoin the Fight, Tragic Arrogance), for the last one. 'name' (counterAbility): the stack item behind each name. */
  carry?: number[];
  /** 'name': the options; the engine's pick is `best[0]` (an index). */
  names?: string[];
  /** 'name' (redirect): the attacking creature, and what it attacks with each name (the first is what it attacks now). */
  attack?: { id: number; to: { target: number; pw?: number }[] };
  /** 'may' (wheel): damage dealt to an opponent who says yes. */
  damage?: number;
  /** 'triggerOrder': the pending triggers being ordered (`PendingTrigger.key`), in the order they would resolve. */
  keys?: number[];
  /** 'combatDamage': what a trampling attacker attacks; it takes damage only once every blocker has lethal damage. */
  trampleTo?: number;
  /** 'divide': how many different targets may share the damage (`n` is the damage). */
  maxTargets?: number;
  /** 'zone': whose zone the cards are in (default the asking player). For 'assimilate' it is only a display hint, set when every card has the same owner: each card is looked for in its own owner's graveyard and exile. */
  zoneOf?: number;
  /** 'ward': the spell or ability countered unless its controller pays `xCost` (mana) or `wardLife` life. */
  wardItem?: number;
  wardLife?: number;
  wardSac?: CardFilter;
  /** Ward—Blight N. */
  wardBlight?: number;
  /** 'ward': not ward but a spell's own "unless its controller pays" (Quandrix Charm). */
  unless?: boolean;
  /** 'payX': the mana paid besides X, the largest X payable and the engine's pick. */
  xCost?: Cost;
  xBest?: number;
  /** 'copy': keep the source's name, add vigilance and the source's own copy trigger (Kimahri). */
  keepName?: boolean;
  /** 'copy': changes the copy gets (name kept, extra types and keywords), and whether it lasts until end of turn only. */
  copyMods?: CopyMods;
  copyTemp?: boolean;
  /** 'punish' (villainous choice): choosing nothing loses this much life instead of damage, and this player draws two cards. */
  loseDrawFor?: number;
  /** 'punish': choosing nothing loses this much life (Fandaniel). */
  loseOnly?: boolean;
  /** 'fromTop': the cards looked at, which go to the bottom in a random order. */
  looked?: number[];
  /** 'vote': the players still to vote and the votes so far. */
  voters?: number[];
  votes?: { wild: number; free: number };
  /** The candidates are cards in this zone of the asking player (not permanents). */
  zone?: 'hand' | 'graveyard' | 'exile' | 'library';
  /** 'shield': also gain this much life. */
  gain?: number;
  /** 'toBattlefield': the cards enter tapped, get this many extra counters, or are U.S.S. Farragut's. */
  tapped?: boolean;
  bonus?: number;
  farragut?: boolean;
  /** 'fight': T'Pring (the fighters draw a card when they die this turn). */
  tpring?: boolean;
  /** 'keep': the player whose spell made the vow (Promise of Loyalty). */
  caster?: number;
  /** 'move': the permanent the counters come from (Forgotten Ancient). */
  source?: number;
  /** The engine's own pick (bots take these, then stop). Absent: every candidate is fine. */
  best?: number[];
  /** The creatures that may be chosen, the engine's pick first. */
  candidates: number[];
  /** At most this many. */
  max: number;
  /** +1/+1 counters (or damage) each chosen creature gets. */
  n: number;
  chosen: number[];
  /** The ability whose remaining effects run once the choice is made. */
  resume?: { item: StackItem; next: number };
}

/** Scry or surveil: the player puts each looked-at card on top or on the bottom (or into the graveyard). */
export interface PendingScry {
  player: number;
  sourceName: string;
  /** The cards looked at, still on top of the library (top first). */
  cards: number[];
  /** Kept on top, in the order chosen: the first ends up on top. */
  top: number[];
  /** Put on the bottom (or into the graveyard), in the order chosen. */
  bottom: number[];
  /** Surveil: the others go to the graveyard. */
  toGraveyard?: boolean;
  /** The ability whose remaining effects run once every card is placed. */
  resume?: { item: StackItem; next: number };
}

/** Decimate's kinds, or `tapped:N`: up to one tapped creature seat N controls (Blade Beam; may be skipped). */
/** Decimate's kinds, Blade Beam's tapped creature per player, and a mode's own target ("enchantment (mode 2)"). */
export type PickKind = 'artifact' | 'creature' | 'enchantment' | 'land' | `tapped:${number}` | `${string} (mode ${number})` | `${string} (mode ${number}, choice ${number})` | `target ${string}`;

export interface PendingPick {
  player: number;
  /** The spell on the stack; chosen targets go to its `picks`. */
  item: number;
  /** Kinds still to choose, in order. */
  kinds: PickKind[];
}

export interface PendingTap {
  player: number;
  /** Creatures still to tap. */
  n: number;
  filter: CardFilter;
}

export interface PendingSacrifice {
  player: number;
  /** Creatures still to sacrifice. */
  n: number;
  /** Each creature sacrificed gives this player a 2/2 black Zombie. */
  zombiesFor?: number;
  /** Only nontoken creatures. */
  nontoken?: boolean;
  /** Only creatures tied for the greatest power among that player's (Crackling Doom). */
  greatest?: boolean;
}

export interface PendingDiscard {
  player: number;
  /** Cards still to discard. */
  n: number;
  /** Mog: the player who gets a Moogle (creature card discarded) or counters on Moogles (noncreature). */
  mog?: number;
  /** Draw this many cards once done (rummage: "discard a card, then draw"). */
  draw?: number;
  /** Then mill this many (Quintorius, History Chaser). */
  mill?: number;
  /** Discarding down to hand size: the turn ends once done. */
  endTurn?: boolean;
  /** "You may discard": the player can decline (and then draws nothing). */
  optional?: boolean;
  /** "Discard two cards unless you discard an artifact card" (Thirst for Knowledge): an artifact as the first discard ends it. */
  artifactEnds?: boolean;
  /** Each opponent takes damage equal to the discarded card's mana value (Summon: Kujata). */
  burnMv?: boolean;
  /** Fiery Encore (its source): a nonland card discarded deals its mana value in damage to a target. */
  encore?: number;
  /** Connive: a discarded nonland card puts a +1/+1 counter on this creature, then "connives" triggers fire. */
  connive?: number;
  /** Seven of Nine: a discarded nonland card puts this many charge counters on your best Spacecraft or artifact. */
  charge?: number;
}

export type Action =
  | { type: 'PlayLand'; id: number; /** Modal double-faced card: its back face. */ back?: true }
  /** Pay {2} and exile a card with foretell from your hand face down. */
  | { type: 'Foretell'; id: number }
  /** After blocks: return the unblocked `attacker` to hand and put card `id` from hand onto the battlefield attacking. */
  | { type: 'Ninjutsu'; id: number; attacker: number }
  /** Opening hand: keep it. */
  | { type: 'Keep' }
  /** Opening hand: shuffle it away and draw a new one (the first is free with more than two players, then one card goes back per extra mulligan). */
  | { type: 'Mulligan' }
  /** After keeping a mulligan: put this card on the bottom of the library. */
  | { type: 'PutBack'; id: number }
  /** The controller picks the target of a triggered ability as it goes on the stack. */
  | { type: 'ChooseTarget'; item: number; target: Target }
  /** "You may": choose no target, and the trigger does nothing. */
  | { type: 'DeclineTarget'; item: number }
  | { type: 'Cast'; id: number; target?: Target; /** Bite: your creature that deals the damage. */ with?: number; x?: number; mode?: number; gy?: 'flashback' | 'static' | 'exile' | 'top' | 'foretell' | 'mayhem' | 'blitz' | 'blitzGy'; kicked?: true; /** Which of two kickers are paid: 1 the first, 2 the second, 3 both. */ kicks?: number; /** Emerge: the creature in `sac` is sacrificed. */ emerge?: true; gift?: true; alt?: true; /** Morph: face down, as a 2/2 creature for {3}. */ morph?: true; choose?: string; /** Cast the card's omen half. */ omen?: true; /** Modal double-faced card: its back face. */ back?: true; /** Split card: both halves. */ fuse?: true; /** Harmonize: the creature tapped to reduce the cost. */ harmonize?: number; /** Paid extra to cast it as though it had flash (Rout). */ flash?: true; /** Bitter Triumph: pay the extra cost with life instead of a discard. */ payLife?: true; /** Phyrexian mana symbols paid with 2 life each. */ phy?: number; /** The creature sacrificed to cast it (Ultimate Nullification). */ sac?: number }
  | { type: 'Activate'; id: number; ability: number; /** Phyrexian mana symbols paid with 2 life each. */ phy?: number; target?: Target; x?: number; sac?: number; /** Crew: the creatures that tap. */ crew?: number[]; /** The permanent a counter is removed from (O'aka). */ from?: number; /** "Add mana of any one color": the color chosen (else the engine picks). */ color?: Color }
  | { type: 'PassPriority' }
  | { type: 'PassMain' }
  | { type: 'Attack'; id: number; target: number; /** Attack this planeswalker of the target player instead of the player. */ pw?: number }
  | { type: 'DoneAttacking' }
  | { type: 'Block'; blocker: number; attacker: number }
  | { type: 'DoneBlocking' }
  | { type: 'Discard'; id: number }
  /** Choose a creature to sacrifice for a pending "sacrifices a creature of their choice". */
  | { type: 'SacrificeChoice'; id: number }
  /** Choose a creature to tap for a cost (Sephara's "tap four untapped creatures with flying"). */
  | { type: 'TapChoice'; id: number }
  /** Choose the permanent a Grasp of Fate exiles from one opponent; without `id`, exile nothing ("up to one"). */
  /** Choose the next target of a spell with several kinds of targets (Decimate: artifact, creature, enchantment, land). */
  /** No id: choose nothing for an optional pick (Blade Beam). */
  | { type: 'PickTarget'; id?: number }
  /** Put a card being scried on top (`top`) or on the bottom / into the graveyard. */
  | { type: 'ScryChoice'; id: number; top: boolean }
  /** Choose one more creature for an "up to N" effect; no id: stop choosing. */
  | { type: 'UpToChoice'; id?: number; /** 'payX': the X paid. */ x?: number }
  /** Choose the land a library search finds, by name; without `name`, find nothing and stop searching. */
  | { type: 'SearchChoice'; name?: string }
  /** Tap a mana source by hand: its mana goes to your pool until the step ends. Not listed by legalActions (see manaActions). */
  | {
      type: 'TapMana';
      id: number;
      color: Color | 'C';
      /** Filter lands: the second mana made. */
      color2?: Color;
      /** Filter lands: the mana from your pool that pays for it. */
      pay?: Color | 'C';
      /** The mana keeps the land's spending limit (Haven of the Spirit Dragon, Avengers Tower). */
      limited?: true;
    }
  /** Take back a declared attacker (before attacks are done). Listed by undoActions, not legalActions. */
  | { type: 'Unattack'; id: number }
  /** Take back a declared block (before blocks are done). Listed by undoActions, not legalActions. */
  | { type: 'Unblock'; blocker: number }
  | { type: 'DeclineDiscard' }
  /** Channel: pay this much life for that much {C}. legalActions lists only the engine's amount; see manaActions for the others. */
  | { type: 'ChannelMana'; n: number }
  | { type: 'ChooseMode'; item: number; mode: number };

export interface GameConfig {
  seed: number;
  /** Library for each seat (without the commander). */
  decks: CardDef[][];
  /** Optional commander per seat. */
  commanders?: (CardDef | CardDef[] | undefined)[];
  startingLife?: number;
  handSize?: number;
  /** Redraw up to twice (free with more than two players) when the opening hand has fewer than 2 or more than 5 lands. Default true. */
  autoMulligan?: boolean;
  /** Seats that see their opening hand and choose Keep or Mulligan themselves (no automatic redraw for them). */
  chooseMulligan?: number[];
  /** Keep a human-readable game log. Off by default for speed. */
  log?: boolean;
}
