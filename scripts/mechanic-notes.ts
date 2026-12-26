/**
 * Hand-written notes for every Magic mechanic on the cards of the fully supported precons, by its printed name.
 * scripts/mechanics.ts finds the mechanics (MTGJSON keywords, ability words, counters, tokens and game concepts)
 * and joins these notes; tests/data/mechanics.test.ts fails when a mechanic found has no note here.
 *
 * - rules:  what the mechanic does in Magic, in one or two sentences.
 * - app:    how it plays in this app: automatic, or the choice the player gets and the screen that asks it.
 * - engine: the engine pieces that implement it (`e:` effect, `f:` card field, `t:` trigger event, `k:` keyword,
 *           `a:` activated-ability field). Each must exist; their rows are in sections 8–12.
 * - status: 'ignored' when the rules text is kept as a note and does nothing; 'partial' when the engine decides
 *           something the player should choose, or leaves part of the rule out. Omitted: built.
 */
export interface MechanicNote {
  rules: string;
  app: string;
  engine?: string[];
  status?: "partial" | "ignored";
}

const AUTO = "Automatic: the engine applies it; no choice.";

/** Keyword abilities, keyword actions and ability words, by MTGJSON name (lower case). */
export const NOTES: Record<string, MechanicNote> = {
  // ---- Keyword abilities ----
  affinity: {
    rules:
      "This spell costs {1} less for each permanent of the named kind you control (affinity for artifacts, Spacecraft, …).",
    app: "Automatic: the cost shown already includes the reduction.",
    engine: ["f:selfReduce"],
  },
  channel: {
    rules: "An ability word for abilities you activate from your hand by discarding the card (207.2c, 602.1a).",
    app: "The hand action in the card's sheet shows the cost (`Activate`, instant speed). For Arashi, choose X with the X buttons.",
    engine: ["a:fromHand"],
  },
  annihilator: {
    rules:
      "Annihilator N: whenever this creature attacks, the defending player sacrifices N permanents (702.86a). Several instances each trigger (702.86b).",
    app: "Before blocks, a sheet asks the defending player which permanents to sacrifice (up-to choice, goal `annihilate`). The creature's sheet shows the number it has now.",
    engine: ["f:annihilator", "e:annihilator", "e:giveAnnihilator"],
  },
  devoid: {
    rules: "This card has no color, in every zone (702.114a). Its color identity doesn't change.",
    app: "Automatic: the card is colorless for every card that asks about colors.",
    engine: ["f:devoid"],
  },
  emerge: {
    rules:
      "You may cast this by paying its emerge cost and sacrificing a creature. The cost is reduced by generic mana equal to that creature's mana value (702.119a).",
    app: "One Cast option for each creature you could sacrifice; it shows the emerge cost, the reduction and the creature.",
    engine: ["f:emerge"],
  },
  blight: {
    rules:
      "Blight N: put N -1/-1 counters on a creature you control (701.68a). With no creature you can't blight (701.68b). Ward\u2014Blight N and \"you may blight N\" are costs.",
    app: "A sheet asks which of your creatures gets the counters (up-to choice, goal `blight`). For ward, first Pay or Don't (`wardBlight`). Burning Curiosity has a second Cast button that says \"and blight 1\".",
    engine: ["e:blight", "f:wardBlight", "f:kickBlight"],
  },
  clash: {
    rules:
      "Clash with an opponent: you and that opponent each reveal your top card, and may put it on the bottom. You win with the greater mana value (701.30).",
    app: "Choose the opponent (goal `clashWith`). Then each of you says whether the revealed card goes to the bottom, you first (`clashBottom`).",
    engine: ["e:greed"],
  },
  compleated: {
    rules:
      "If you paid life for a Phyrexian mana symbol, this enters with two fewer loyalty counters for each one paid that way (702.150a).",
    app: "One Cast button for mana and one for life, which shows the life paid. The loyalty counters follow by themselves.",
    engine: ["f:compleated"],
  },
  exalted: {
    rules:
      "Whenever a creature you control attacks alone, that creature gets +1/+1 until end of turn (702.83a). Each instance triggers separately.",
    app: AUTO,
    engine: ["f:exalted"],
  },
  persist: {
    rules:
      "When this dies, if it had no -1/-1 counters on it, return it to the battlefield under its owner's control with a -1/-1 counter on it (702.79a).",
    app: AUTO,
    engine: ["f:persist", "e:returnSelf"],
  },
  wither: {
    rules:
      "Damage this deals to creatures is not marked: its controller puts that many -1/-1 counters on them (702.80a). Players still lose life.",
    app: "Automatic. The counters show on the card as a \u2212N badge, and in its sheet.",
    engine: ["k:wither", "f:allWither"],
  },
  graft: {
    rules:
      "Graft N: this enters with N +1/+1 counters. Whenever another creature enters, you may move a +1/+1 counter from this onto it (702.58a).",
    app: "The counters are automatic. A Move / Don't sheet asks for each creature that enters, and shows it (`mayDo`).",
    engine: ["e:graft"],
  },
  "level up": {
    rules:
      "{cost}: put a level counter on this. Activate only as a sorcery (702.87a). Its level symbols set its size and abilities at that many counters (711).",
    app: "A level up button in the creature's sheet; the counters show on the card. Its size and abilities follow the level.",
    engine: ["a:levelUp"],
  },
  "split second": {
    rules:
      "As long as this spell is on the stack, players can't cast spells or activate abilities that aren't mana abilities (702.61a).",
    app: "Automatic: nothing else can be cast or activated until it resolves, and a card's sheet says why. Triggers still happen (702.61b).",
    engine: ["f:splitSecond"],
  },
  "basic landcycling": {
    rules:
      "{cost}, discard this card: search your library for a basic land card and put it into your hand.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). In the search sheet, choose a land by name or find nothing.",
    engine: ["a:cycling", "e:ramp"],
  },
  backup: {
    rules:
      "When this creature enters, put that many +1/+1 counters on target creature. If that's another creature, it gains this creature's other printed abilities until end of turn.",
    app: "Choose the target as the trigger goes on the stack; the creature itself is a legal target.",
    engine: ["e:backup"],
  },
  "battle cry": {
    rules:
      "Whenever this creature attacks, each other attacking creature gets +1/+0 until end of turn.",
    app: AUTO,
    engine: ["t:attacks", "e:pumpAll"],
  },
  echo: {
    rules:
      "At the beginning of your upkeep, if it came under your control since your last upkeep, sacrifice it unless you pay its echo cost.",
    app: "A sheet asks at that upkeep: pay the echo cost or sacrifice it (`may`, goal `echo`). It is sacrificed without a question when you can't pay.",
    engine: ["f:echo", "e:echo"],
  },
  eternalize: {
    rules:
      "Pay the cost and exile this card from your graveyard: create a token copy of it, except it's a 4/4 black Zombie in addition to its other types and has no mana cost (702.129a). Sorcery speed.",
    app: "An ability of the card in your graveyard: open the graveyard, tap the card, then the ability.",
    engine: ["e:zombieCopy", "a:exileSelf"],
  },
  encore: {
    rules:
      "Pay the cost and exile this card from your graveyard: for each opponent, create a token copy that attacks that opponent this turn if able. They gain haste; sacrifice them at the next end step. Sorcery speed.",
    app: "An ability of the card in your graveyard. Each token can attack only its own opponent, and has to.",
    engine: ["e:encore", "a:exileSelf"],
  },
  prepared: {
    rules:
      "While a creature is prepared, you may cast a copy of its prepare spell, paying that spell's cost. Doing so unprepares it.",
    app: "The copy waits in your exile zone, next to your other playable cards, until you cast it or the creature leaves. The creature's sheet says it is prepared.",
    engine: ["e:prepare", "f:prepare"],
  },
  blitz: {
    rules:
      'Cast it for its blitz cost: it gains haste and "when this dies, draw a card", and is sacrificed at the next end step.',
    app: 'A separate "Blitz" cast option in the card sheet.',
    engine: ["f:blitz"],
  },
  boast: {
    rules:
      "An activated ability usable only if this creature attacked this turn, once per turn.",
    app: "Appears in the card sheet after it attacked.",
    engine: ["a:boast", "f:boastDiscount"],
  },
  cascade: {
    rules:
      "When you cast this, exile cards from the top until a nonland card with lower mana value; you may cast it free, then put the rest on the bottom in a random order.",
    app: "A sheet asks as the spell is found: cast it for free (choose its mode and target) or not (`play`, goal `freeCast`). A card you don't cast goes to the bottom.",
    engine: ["e:cascade"],
  },
  changeling: {
    rules: "This card is every creature type.",
    app: 'Automatic: it counts as every creature type (lords, "choose a creature type", type checks), but not as an Equipment, land or other non-creature type.',
    engine: ["k:changeling"],
  },
  convoke: {
    rules:
      "Your creatures can help cast this spell: each one tapped pays for {1} or one mana of its colour.",
    app: "Creatures are tapped when lands are short; a sheet then asks which ones, when you have more than it needs (goal `convoke`).",
    engine: ["f:convoke"],
  },
  crew: {
    rules:
      "Crew N: tap any number of your other untapped creatures with total power N or more: this Vehicle becomes an artifact creature until end of turn.",
    app: "An Activate action per set of creatures (`crew` field); the sheet lists the crews.",
    engine: ["a:crew", "e:crew"],
  },
  cycling: {
    rules: "{cost}, discard this card: draw a card.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). A land with cycling can still be played as a land.",
    engine: ["a:cycling", "e:draw"],
  },
  deathtouch: {
    rules: "Any damage this deals to a creature is enough to destroy it.",
    app: AUTO,
    engine: ["k:deathtouch"],
  },
  defender: {
    rules: "This creature can't attack.",
    app: AUTO,
    engine: ["k:defender"],
  },
  delve: {
    rules:
      "Each card you exile from your graveyard while casting this spell pays for {1}.",
    app: "A sheet asks which cards to exile and how many (goal `delve`); your lands pay for the rest, and the sheet says how much that is.",
    engine: ["f:delve"],
  },
  dethrone: {
    rules:
      "Whenever this attacks the player with the most life (or tied), put a +1/+1 counter on it.",
    app: AUTO,
    engine: ["f:dethrone"],
  },
  "double strike": {
    rules: "Deals both first-strike and regular combat damage.",
    app: AUTO,
    engine: ["k:doubleStrike"],
  },
  enchant: {
    rules:
      "An Aura: it enters attached to the kind of permanent or player it names.",
    app: "The Cast action targets what it will enchant.",
    engine: ["f:attach", "f:grants"],
  },
  equip: {
    rules:
      "{cost}: attach to target creature you control. Equip only as a sorcery.",
    app: "An Activate action per creature in the Equipment sheet. Anything that is a creature right now counts (an animated artifact, a crewed Vehicle); it falls off, staying on the battlefield, when that ends.",
    engine: ["e:attach"],
  },
  escalate: {
    rules:
      "Choose any number of modes; pay the escalate cost for each mode beyond the first.",
    app: 'Tick modes to see the extra mana or tap cost on mobile, then cast with the first target. The other modes\' targets are picked right after casting ("target enchantment (mode 2)"). If a tap payment needs a choice, select the creatures after targeting.',
    engine: ["e:modeTarget"],
  },
  evolve: {
    rules:
      "Whenever a creature with greater power or toughness enters under your control, put a +1/+1 counter on this.",
    app: AUTO,
    engine: ["t:creatureEtb", "e:counters"],
  },
  "first strike": {
    rules: "Deals combat damage before creatures without first strike.",
    app: "Automatic: first-strike damage is its own step, with triggers and a chance to respond before regular damage.",
    engine: ["k:firstStrike"],
  },
  flash: {
    rules: "You may cast it any time you could cast an instant.",
    app: "The Cast action is offered whenever you have priority.",
    engine: ["k:flash"],
  },
  flashback: {
    rules:
      "You may cast it from your graveyard for its flashback cost; then it is exiled.",
    app: 'A "Flashback" cast option on the card in your graveyard (graveyard sheet).',
    engine: ["f:flashback"],
  },
  flying: {
    rules: "Can only be blocked by creatures with flying or reach.",
    app: AUTO,
    engine: ["k:flying"],
  },
  foretell: {
    rules:
      "During your turn pay {2} to exile it face down; cast it on a later turn for its foretell cost.",
    app: 'A "Foretell" button in the card sheet (`Foretell` action), then a cast option from exile.',
    engine: ["f:foretell"],
  },
  amass: {
    rules:
      "Amass Zombies N: put N +1/+1 counters on an Army you control. If you don't control one, create a 0/0 black Zombie Army creature token first. The Army is a Zombie in addition to its other types.",
    app: "Automatic. With several Armies a sheet asks which one gets the counters (goal `amassPick`).",
    engine: ["e:amass"],
  },
  corrupted: {
    rules: "An ability that works while an opponent has three or more poison counters.",
    app: "Automatic: Skrelv's Hive gives your creatures with toxic lifelink while it holds (`anthem.cond.corrupted`).",
    engine: ["f:anthems", "f:toxic"],
  },
  eminence: {
    rules: "An ability that works while the card is in the command zone or on the battlefield.",
    app: "Automatic: the cost shown for your other Sphinx spells already includes The Ur-Sphinx's {1} less.",
    engine: ["f:eminence"],
  },
  "empower jace": {
    rules:
      "Empower Jace N: put N loyalty counters on a Jace token you control. If you don't control one, first create a blue Jace planeswalker token with “[−1]: Surveil 1” and “[−3]: Draw a card”.",
    app: "Automatic. With several Jace tokens a sheet asks which one gets the counters (goal `empowerPick`). The token's abilities are on its card sheet.",
    engine: ["e:empowerJace"],
  },
  impending: {
    rules:
      "Impending N—cost: if you cast this for its impending cost, it enters with N time counters and isn't a creature until the last is removed. At the beginning of your end step, remove a time counter from it.",
    app: "The cast sheet lists both ways to cast it (`Cast.alt`). The permanent's sheet shows the time counters left and that it isn't a creature yet.",
    engine: ["f:altCost", "e:impendingTick"],
  },
  incubate: {
    rules:
      "Incubate N: create an Incubator token with N +1/+1 counters and “{2}: Transform this token.” It transforms into a 0/0 Phyrexian artifact creature.",
    app: "Automatic; the token's {2} ability is a button on its card sheet.",
    engine: ["e:sunfall", "e:transform"],
  },
  morph: {
    rules:
      "You may cast this card face down as a 2/2 creature for {3}. Turn it face up any time for its morph cost.",
    app: "The cast sheet lists the face-down cast next to the normal one (`Cast.morph`). Face down it is a nameless 2/2 for everyone; only its owner's sheet names the card, and offers the morph cost as an ability. Turning it face up doesn't use the stack.",
    engine: ["f:morph", "e:faceUp"],
  },
  transform: {
    rules: "Turn a double-faced permanent over to its other face. It keeps its counters, damage and attachments.",
    app: "Automatic, or an ability on the card sheet when it has a cost (an Incubator's {2}).",
    engine: ["e:transform"],
  },
  demonstrate: {
    rules:
      "When you cast this spell, you may copy it. If you do, choose an opponent to also copy it. Players may choose new targets for their copies.",
    app: 'A sheet asks whether to copy the spell (`mayDo`), then which opponent copies it too (goal `demonstrateTo`). Each player may then choose a new target for their copy.',
    engine: ["e:demonstrate"],
  },
  storm: {
    rules: "When you cast this spell, copy it for each other spell that was cast before it this turn, by anyone. You may choose new targets for the copies.",
    app: "Automatic: one trigger on the stack makes all the copies. Each copy asks for what the spell asks for (what to discard, a target, the card to play).",
    engine: ["e:copySpell"],
  },
  retrace: {
    rules: "You may cast this card from your graveyard by discarding a land card as an additional cost.",
    app: "A Cast option on the card in your graveyard while you hold a land card; a sheet then asks which land card to discard (goal `costDiscard`).",
    engine: ["f:retrace"],
  },
  populate: {
    rules: "Create a token that's a copy of a creature token you control.",
    app: "The up-to sheet asks which creature token to copy (goal `populate`).",
    engine: ["e:populate"],
  },
  strive: {
    rules: "The spell costs more for each target beyond the first.",
    app: "The card's sheet has a Targets stepper (the largest number you can pay for is offered first). You choose the first target as you cast, and the others right after.",
    engine: ["f:strive"],
  },
  gift: {
    rules:
      "You may promise an opponent a gift as you cast it; if you do, they get it and the spell gets its extra effect.",
    app: 'A separate "with gift" cast option; a sheet then asks which opponent gets it (goal `giftTo`).',
    engine: ["f:gift"],
  },
  harmonize: {
    rules:
      "Cast it from your graveyard for its harmonize cost; you may tap a creature to reduce the cost by its power. Then it is exiled.",
    app: "A cast option from the graveyard, one per creature that can be tapped.",
    engine: ["f:harmonize"],
  },
  haste: {
    rules:
      "Can attack and use {T} abilities the turn it comes under your control.",
    app: AUTO,
    engine: ["k:haste"],
  },
  hexproof: {
    rules: "Can't be the target of spells or abilities your opponents control.",
    app: AUTO,
    engine: ["k:hexproof"],
  },
  hideaway: {
    rules:
      "When it enters, look at the top N cards, exile one face down and put the rest on the bottom. A later condition lets you play the hidden card free.",
    app: "Choose the card to hide on a sheet (`cards`, goal `hideaway`); only you can see it in exile. Activating the permanent then asks how to play the card (`play`): cast it with its targets, play it as your land for the turn, or leave it hidden.",
    engine: ["e:hideaway", "e:playHidden"],
  },
  improvise: {
    rules:
      "Your artifacts can help cast this spell: each one tapped pays for {1}.",
    app: "Artifacts are tapped when lands are short; a sheet then asks which ones, when you have more than it needs (goal `improvise`).",
    engine: ["f:improvise"],
  },
  indestructible: {
    rules: 'Damage and "destroy" effects don\'t destroy it.',
    app: AUTO,
    engine: ["k:indestructible"],
  },
  intimidate: {
    rules:
      "Can only be blocked by artifact creatures and creatures that share a colour with it.",
    app: AUTO,
    engine: ["k:intimidate"],
  },
  "job select": {
    rules:
      "When this Equipment enters, create a 1/1 Hero creature token and attach this to it.",
    app: AUTO,
    engine: ["e:jobSelect"],
  },
  kicker: {
    rules:
      "You may pay an additional kicker cost as you cast it for an extra effect.",
    app: 'A separate "Kicked" cast option. A card with two kickers has one option for each kicker and one for both (702.33c).',
    engine: ["f:kicker", "f:kickers"],
  },
  landcycling: {
    rules:
      "The cycling abilities that search for a land card (basic landcycling, plainscycling...) instead of drawing.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). In the search sheet, choose a land by name or find nothing.",
    engine: ["a:cycling", "e:ramp"],
  },
  lifelink: {
    rules: "Damage dealt by this also causes you to gain that much life.",
    app: AUTO,
    engine: ["k:lifelink"],
  },
  "living weapon": {
    rules:
      "When this Equipment enters, create a 0/0 black Phyrexian Germ creature token and attach this to it.",
    app: AUTO,
    engine: ["e:livingWeapon"],
  },
  mayhem: {
    rules:
      "If you discarded this card this turn, you may cast it from your graveyard for its mayhem cost.",
    app: 'A "Mayhem" cast option on the card in your graveyard.',
    engine: ["f:mayhem"],
  },
  melee: {
    rules:
      "Whenever this attacks, it gets +1/+1 until end of turn for each opponent you attacked this combat.",
    app: AUTO,
    engine: ["t:attacks", "e:pump"],
  },
  menace: {
    rules: "Can't be blocked except by two or more creatures.",
    app: "It can be blocked only when two creatures can. With one blocker declared, the footer asks for a second one or offers \"Take back\"; blocks can't be finished before that.",
    engine: ["k:menace"],
  },
  mountaincycling: {
    rules:
      "{cost}, discard this card: search your library for a Mountain card and put it into your hand.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). In the search sheet, choose a land by name or find nothing.",
    engine: ["a:cycling", "e:ramp"],
  },
  multikicker: {
    rules:
      "You may pay the multikicker cost any number of times as you cast it.",
    app: "Like X: the largest count is offered, smaller ones with the X buttons in the card sheet.",
    engine: ["f:xCost"],
  },
  myriad: {
    rules:
      "Whenever this attacks, for each other opponent create a token copy attacking that player; exile the tokens at end of combat.",
    app: "For each other opponent, a sheet asks what the token attacks: that player, one of their planeswalkers, or no token (goal `myriad`).",
    engine: ["e:myriad"],
  },
  ninjutsu: {
    rules:
      "{cost}, return an unblocked attacker you control to hand: put this card onto the battlefield tapped and attacking.",
    app: 'After blocks, a "Ninjutsu" option in the hand card\'s sheet (`Ninjutsu` action); the attacker returns to your hand at once, and the ninja enters when the ability resolves. Pass priority to skip.',
    engine: ["f:ninjutsu"],
  },
  overload: {
    rules: 'Cast it for its overload cost to change "target" to "each".',
    app: 'A separate "with overload" cast option. It has no targets (702.96a).',
    engine: ["e:destroyOppArtifacts", "f:altCost"],
  },
  partner: {
    rules: "You can have two commanders if both have partner.",
    app: "Partner pairs are handled by the deck builder.",
    engine: ["e:partnerWith"],
  },
  "partner with": {
    rules:
      "When this enters, target player may put the named partner from their library into their hand.",
    app: "Choose the target player; that player is asked whether to take the card from their library.",
    engine: ["e:partnerWith"],
  },
  plainscycling: {
    rules:
      "{cost}, discard this card: search your library for a Plains card and put it into your hand.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). In the search sheet, choose a land by name or find nothing.",
    engine: ["a:cycling", "e:ramp"],
  },
  protection: {
    rules:
      "Protection from X: can't be blocked, targeted, dealt damage or enchanted/equipped by anything X.",
    app: "Automatic: spells and abilities of that colour can't target it, its creatures can't block it, their damage (combat, fights, sweepers, burn) is prevented, and an Aura or Equipment of that colour falls off. Borg Incursion asks the colour as a mode when cast.",
    engine: ["f:protection", "e:protectAll"],
  },
  prowess: {
    rules:
      "Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.",
    app: AUTO,
    engine: ["t:cast", "e:pump"],
  },
  reach: {
    rules: "Can block creatures with flying.",
    app: AUTO,
    engine: ["k:reach"],
  },
  "read ahead": {
    rules:
      "As this Saga enters, choose the chapter it starts on; earlier chapters don't trigger.",
    app: "Choose the chapter from a list as the Saga enters (`name`, goal `readAhead`).",
    engine: ["f:saga"],
  },
  rebound: {
    rules:
      "If you cast it from your hand, exile it as it resolves; at your next upkeep you may cast it free from exile.",
    app: "At your next upkeep a sheet asks: cast it for free with a new mode and target, or not (`play`, goal `freeCast`).",
    engine: ["f:rebound"],
  },
  riot: {
    rules: "It enters with your choice of a +1/+1 counter or haste.",
    app: 'A "choose one" mode sheet as it enters (`ChooseMode`).',
    engine: ["e:pickOne"],
  },
  squad: {
    rules:
      "As you cast it, pay the squad cost any number of times; when it enters, create that many token copies of it.",
    app: 'The card\'s sheet says "Squad ({cost} each)" with − and + buttons, down to 0. The tokens come from an ability on the stack, even if the creature is gone by then (702.157a).',
    engine: ["e:squad", "f:paidTimes"],
  },
  replicate: {
    rules:
      "As you cast it, pay the replicate cost any number of times; when you cast it, copy it for each time you paid. You may choose new targets for the copies.",
    app: 'The card\'s sheet says "Replicate ({cost} each)" with − and + buttons, down to 0. Each copy may then get a new target.',
    engine: ["e:copySpell", "f:paidTimes"],
  },
  fuse: {
    rules:
      "Cast one half of this split card from your hand, or both halves as one spell for both costs; the left half happens first.",
    app: "The card's sheet offers each half and both together.",
    engine: ["f:fuse"],
  },
  alliance: {
    rules: "Triggers whenever another creature enters under your control.",
    app: "Automatic, or a sheet asks for the option (Lita: each option once a turn).",
    engine: ["t:creatureEtb"],
  },
  station: {
    rules:
      'Tap another untapped creature you control: put charge counters equal to its power on this Spacecraft. Station only as a sorcery. At its threshold ("N+") the Spacecraft becomes an artifact creature and gains the listed abilities.',
    app: 'An Activate action per creature to tap (`crew` field; label "Station: tap …"). Charge counters show on the card.',
    engine: ["a:station", "e:station", "f:station"],
  },
  suspend: {
    rules:
      "Exile it from your hand with N time counters; remove one at each of your upkeeps; when the last is removed, cast it free.",
    app: 'An Activate action on the card in hand ("Suspend"). With the last counter gone, a sheet asks to cast it for free with its mode and target.',
    engine: ["a:suspend", "e:resuspend"],
  },
  tiered: {
    rules: "Choose one tier as you cast it and pay its additional cost.",
    app: "One cast option per tier in the card sheet.",
    engine: ["e:destroyAll"],
  },
  trample: {
    rules:
      "Combat damage beyond lethal to its blockers is dealt to the player.",
    app: "A sheet asks how to divide the damage (`divide`, goal `combatDamage`) when it has more power than lethal: every blocker needs lethal damage before the rest may go to what it attacks. It starts from the engine's suggestion.",
    engine: ["k:trample"],
  },
  typecycling: {
    rules:
      "{cost}, discard this card: search your library for a card of the named type (a land type here) and put it into your hand.",
    app: "The mobile hand action shows the cost and discard effect in the card's sheet (`Activate`, instant speed). In the search sheet, choose a land by name or find nothing.",
    engine: ["a:cycling", "e:ramp"],
  },
  undying: {
    rules:
      "When it dies, if it had no +1/+1 counters, return it with a +1/+1 counter.",
    app: AUTO,
    engine: ["f:undying"],
  },
  unearth: {
    rules:
      "{cost}: return this from your graveyard to the battlefield with haste; exile it at the next end step or if it would leave. Unearth only as a sorcery.",
    app: "An Activate action on the card in your graveyard.",
    engine: ["e:unearth", "a:fromGraveyard"],
  },
  vigilance: {
    rules: "Attacking doesn't cause it to tap.",
    app: AUTO,
    engine: ["k:vigilance"],
  },
  ward: {
    rules:
      "Whenever it becomes the target of an opponent's spell or ability, counter it unless that player pays the ward cost.",
    app: "A ward trigger goes on the stack above the spell or ability. When it resolves, the targeting player chooses Pay or Don't pay in the ward sheet (`ward` up-to ask); not paying counters it. Warded permanents are always legal targets; bots avoid ones they can't pay for.",
    engine: ["f:ward", "e:ward"],
  },

  // ---- Keyword actions ----
  adapt: {
    rules: "Adapt N: if it has no +1/+1 counters, put N +1/+1 counters on it.",
    app: "An Activate action.",
    engine: ["e:adapt"],
  },
  assimilate: {
    rules:
      "Star Trek: put the card onto the battlefield under your control (from any zone) with a +1/+1 counter; it is a Borg artifact creature in addition to its other types.",
    app: "Chosen through an up-to sheet (`assimilate`) when there is a choice; linked cards are tracked (`linked`).",
    engine: [
      "e:assimilate",
      "e:borgReveal",
      "e:giftPerfection",
      "e:assimilateWounded",
      "e:assessorAssimilate",
    ],
  },
  behold: {
    rules:
      "Choose a card of the named kind you control, or reveal one from your hand.",
    app: "Asked when you have one on the battlefield or in hand.",
    engine: ["e:beholdTreasure"],
  },
  connive: {
    rules:
      "Draw a card, then discard a card. If you discarded a nonland card, put a +1/+1 counter on the conniving creature.",
    app: "Draw, then the discard prompt: tap a card in your hand (`Discard`).",
    engine: ["e:connive"],
  },
  discover: {
    rules:
      "Discover N: exile cards from the top until a nonland card with mana value N or less; cast it free or put it into your hand; the rest go to the bottom.",
    app: "A sheet asks as the spell is found: cast it for free (choose its mode and target) or not (`play`, goal `freeCast`). A card you don't cast goes to your hand.",
    engine: ["e:discover"],
    status: "partial",
  },
  double: {
    rules:
      "Double a number: power, life, counters (put that many more counters).",
    app: AUTO,
    engine: ["e:doubleOn", "e:doubleCounters"],
  },
  exert: {
    rules:
      "You may exert it as it attacks; it won't untap during your next untap step.",
    app: 'A "choose one" option on the attack trigger (exert or do nothing), or a "you may" target.',
    engine: ["e:celebrant", "e:exertSelf"],
  },
  explore: {
    rules:
      "Reveal the top card. A land goes to your hand; otherwise put a +1/+1 counter on the creature and you may put the card into your graveyard.",
    app: "A nonland card asks the scry sheet: keep it on top or put it into the graveyard.",
    engine: ["e:explore"],
  },
  fight: {
    rules:
      "Each of two creatures deals damage equal to its power to the other.",
    app: 'The creatures are the spell\'s targets, or an up-to sheet (`fight`) for "may fight".',
    engine: ["e:fightTarget", "e:fightUpTo"],
  },
  goad: {
    rules:
      "Until your next turn, the goaded creature attacks each combat if able, and attacks a player other than you if able.",
    app: 'Targets, or an up-to sheet (`goad`) for "goad up to N". Goaded creatures must attack: the footer says "must attack: choose whom".',
    engine: ["e:goad", "e:goadUpTo", "e:goadAll"],
  },
  investigate: {
    rules: 'Create a Clue token ("{2}, sacrifice: draw a card").',
    app: AUTO,
    engine: ["e:investigate"],
  },
  manifest: {
    rules:
      "Put the top card of a library onto the battlefield face down as a 2/2 creature; it can be turned face up if it is a creature card.",
    app: "Automatic: the manifested card is a 2/2.",
    engine: ["e:manifest"],
    status: "partial",
  },
  mill: {
    rules: "Put the top N cards of a library into its owner's graveyard.",
    app: AUTO,
    engine: ["e:mill"],
  },
  monstrosity: {
    rules:
      "Monstrosity N: if it isn't monstrous, put N +1/+1 counters on it and it becomes monstrous.",
    app: "An Activate action.",
    engine: ["e:monstrosity"],
  },
  proliferate: {
    rules:
      "Choose any number of permanents and players with counters; give each another counter of each kind already there.",
    app: "A sheet lists every permanent with counters, opponents' too (701.34a) under each owner's own heading: choose any number (goal `proliferate`). Players with poison counters are listed too.",
    engine: ["e:proliferate"],
    status: "partial",
  },
  scry: {
    rules:
      "Look at the top N cards of your library; put any of them on the bottom and the rest on top in any order.",
    app: "The scry sheet: each card goes on top or to the bottom (`scry-top`, `scry-bottom`).",
    engine: ["e:scry"],
  },
  support: {
    rules:
      "Support N: put a +1/+1 counter on each of up to N other target creatures.",
    app: "An up-to sheet: choose the creatures.",
    engine: ["e:supportUpTo"],
  },
  surveil: {
    rules:
      "Look at the top N cards; put any of them into your graveyard and the rest on top in any order.",
    app: "The scry sheet in surveil mode: each card stays on top or goes to the graveyard.",
    engine: ["e:surveil"],
  },

  // ---- Ability words (they name a pattern; each card says what it does) ----
  battlefront: {
    rules:
      "Star Trek: triggers that scale with the number of opponents you attacked this turn.",
    app: 'As each card says; "opponents attacked" counts the whole turn.',
    engine: ["t:attacks"],
  },
  celebration: {
    rules:
      "A bonus while two or more nonland permanents entered under your control this turn.",
    app: AUTO,
    engine: ["f:celebration"],
  },
  converge: {
    rules: "Scales with the number of colours of mana spent to cast it.",
    app: "Automatic: the payment uses as many colours as your mana sources can make. Tap mana by hand to pay with fewer.",
    engine: ["f:converge"],
  },
  "council's dilemma": {
    rules: "Each player votes, and the spell does something for each vote.",
    app: "Your vote is an up-to sheet (`vote`, or `name` with goal `voteTime` for Fateful Tempest); every player votes, bots for themselves.",
    engine: ["e:stampede", "e:tempest"],
  },
  coven: {
    rules:
      "A bonus while you control three or more creatures with different powers.",
    app: AUTO,
    engine: ["f:topCastPowers"],
  },
  enrage: {
    rules: "Triggers whenever this creature is dealt damage.",
    app: AUTO,
    engine: ["t:dealtDamage"],
  },
  ferocious: {
    rules: "A bonus while you control a creature with power 4 or greater.",
    app: AUTO,
  },
  formidable: {
    rules: "A bonus while creatures you control have total power 8 or greater.",
    app: AUTO,
    engine: ["t:combatStart"],
  },
  imprint: {
    rules: "Cards exiled with this permanent change what it does.",
    app: AUTO,
    engine: ["e:duplicate"],
  },
  landfall: {
    rules: "Triggers whenever a land enters under your control.",
    app: "Automatic; targeted landfall triggers ask for their target.",
    engine: ["t:landfall"],
  },
  lieutenant: { rules: "A bonus while you control your commander.", app: AUTO },
  magecraft: {
    rules: "Triggers whenever you cast or copy an instant or sorcery spell.",
    app: AUTO,
    engine: ["t:cast"],
  },
  skulk: {
    rules: "This creature can't be blocked by creatures with greater power (702.118b).",
    app: "Automatic: creatures with greater power aren't offered as blockers. The creature's sheet says so.",
    engine: ["k:notByGreater"],
  },
  "spell mastery": {
    rules: "A bonus if there are two or more instant and/or sorcery cards in your graveyard.",
    app: "Automatic: counted while the spell resolves (Animist's Awakening untaps the lands).",
    engine: ["e:revealLands"],
  },
  metalcraft: {
    rules: "A bonus while you control three or more artifacts.",
    app: AUTO,
  },
  "pack tactics": {
    rules:
      "Triggers when it attacks, if you attack with creatures with total power 6 or greater.",
    app: AUTO,
    engine: ["t:attacks"],
  },
  parley: {
    rules:
      "Each player reveals the top card of their library; the effect counts the nonland cards revealed; then each player draws.",
    app: AUTO,
    engine: ["e:parley"],
  },
  "seek out": {
    rules: "Star Trek: triggers whenever you draw your second card each turn.",
    app: 'Automatic; targeted ones ask for their targets (an up-to sheet for "up to N").',
    engine: ["t:youDraw"],
  },
  "strange new worlds": {
    rules:
      "Star Trek: an ability that scales with the number of differently named lands you control.",
    app: "As each card says; the count is automatic.",
    engine: ["e:copySelf"],
  },
  threshold: {
    rules: "A bonus while seven or more cards are in your graveyard.",
    app: AUTO,
    engine: ["e:regrow"],
  },
};

/** Counters, tokens and game concepts, found in the card text by a pattern. */
export interface Concept extends MechanicNote {
  name: string;
  group: "Counters" | "Tokens" | "Card types" | "Game concepts";
  test: RegExp;
}
export const CONCEPTS: Concept[] = [
  // Counters
  {
    group: "Counters",
    name: "+1/+1 and -1/-1 counters",
    test: /[+-]1\/[+-]1 counter/,
    rules:
      "Each changes power and toughness by one; a +1/+1 and a -1/-1 counter on the same permanent cancel out.",
    app: "Shown on the card.",
    engine: ["e:counters", "e:countersAll"],
  },
  {
    group: "Counters",
    name: "Charge counters",
    test: /charge counter/,
    rules:
      "Used by artifacts and Spacecraft (Station). Some abilities need or remove them.",
    app: "Shown on the card (`charge`); Station thresholds count them.",
    engine: ["e:charge", "a:removeCharge", "f:station"],
  },
  {
    group: "Counters",
    name: "Lore counters (Sagas)",
    test: /lore counter/,
    rules:
      "A Saga gets a lore counter as it enters and after your draw step; each counter triggers its chapter; it is sacrificed after the last chapter.",
    app: AUTO,
    engine: ["f:saga"],
  },
  {
    group: "Counters",
    name: "Loyalty counters",
    test: /loyalty/,
    rules:
      "A planeswalker's loyalty; abilities add or remove them; at 0 it goes to the graveyard.",
    app: "Loyalty abilities are Activate actions, once per turn, sorcery speed.",
    engine: ["a:loyalty"],
  },
  {
    group: "Counters",
    name: "Shield counters",
    test: /shield counter/,
    rules:
      "If it would be dealt damage or destroyed, remove a shield counter instead.",
    app: AUTO,
  },
  {
    group: "Counters",
    name: "Stun counters",
    test: /stun counter/,
    rules: "If it would untap, remove a stun counter instead.",
    app: AUTO,
  },
  {
    group: "Counters",
    name: "Time counters",
    test: /time counter/,
    rules: "Used by suspend and similar cards; one is removed each upkeep.",
    app: AUTO,
    engine: ["a:suspend"],
  },
  {
    group: "Counters",
    name: "Finality counters",
    test: /finality counter/,
    rules: "If it would die, exile it instead.",
    app: AUTO,
  },
  {
    group: "Counters",
    name: "Other named counters (vow, page, gold, quest, plan, soul, cell)",
    test: /\b(vow|page|gold|quest|plan|soul|cell) counter/,
    rules: "Counters that only matter to the card that uses them.",
    app: "Counted on the card as its text says.",
  },
  // Tokens
  {
    group: "Tokens",
    name: "Treasure",
    test: /Treasure/,
    rules: "An artifact token: {T}, sacrifice it: add one mana of any colour.",
    app: "Its mana is used to pay costs automatically, or tapped by hand in its sheet.",
    engine: ["e:treasure"],
  },
  {
    group: "Tokens",
    name: "Clue",
    test: /\bClue\b/,
    rules: "An artifact token: {2}, sacrifice it: draw a card.",
    app: "An Activate action in its sheet.",
    engine: ["e:investigate"],
  },
  {
    group: "Tokens",
    name: "Mutagen",
    test: /\bMutagen\b/,
    rules:
      "An artifact token: {1}, {T}, sacrifice it: put a +1/+1 counter on target creature. Activate only as a sorcery (111.10v).",
    app: "An Activate action in its sheet, with the creatures to choose from.",
    engine: ["e:mutagen"],
  },
  {
    group: "Tokens",
    name: "Food",
    test: /\bFood\b/,
    rules: "An artifact token: {2}, {T}, sacrifice it: gain 3 life.",
    app: "An Activate action in its sheet.",
    engine: ["e:food"],
  },
  {
    group: "Tokens",
    name: "Vibranium",
    test: /Vibranium/,
    rules:
      "Marvel: an artifact token attached to a creature that gives it a bonus.",
    app: AUTO,
    engine: ["e:vibranium"],
  },
  {
    group: "Tokens",
    name: "Creature tokens",
    test: /creature token/,
    rules:
      "Tokens that are creatures; they cease to exist when they leave the battlefield.",
    app: AUTO,
    engine: ["e:token"],
  },
  {
    group: "Tokens",
    name: "Token copies",
    test: /token that's a copy|token copy|copies of/i,
    rules: "A token that copies a permanent's copiable values.",
    app: AUTO,
    engine: ["e:copySelf"],
  },
  // Card types
  {
    group: "Card types",
    name: "Equipment",
    test: /\bEquipment\b/,
    rules:
      "An artifact you attach to your creature with its equip ability; it moves only by equipping again.",
    app: "Equip is an Activate action per creature (including an animated artifact or a crewed Vehicle while it is one).",
    engine: ["e:attach"],
  },
  {
    group: "Card types",
    name: "Auras",
    test: /\bAura\b/,
    rules:
      "An enchantment that enters attached to what it enchants; it goes to the graveyard when that leaves.",
    app: "The Cast action targets what it enchants.",
    engine: ["f:attach"],
  },
  {
    group: "Card types",
    name: "Vehicles",
    test: /\bVehicle\b/,
    rules: "Artifacts that become creatures when crewed.",
    app: "Crew is an Activate action.",
    engine: ["a:crew"],
  },
  {
    group: "Card types",
    name: "Spacecraft",
    test: /\bSpacecraft\b/,
    rules:
      "Star Trek artifacts with Station: creatures once they have enough charge counters.",
    app: "Station is an Activate action; see Station.",
    engine: ["f:station"],
  },
  {
    group: "Card types",
    name: "Planets",
    test: /— Planet|Planet\b/,
    rules:
      "Star Trek lands with the Planet type; some cards count differently named lands.",
    app: AUTO,
  },
  {
    group: "Card types",
    name: "Sagas",
    test: /\bSaga\b/,
    rules:
      "Enchantments with chapters that trigger as lore counters are added; sacrificed after the last chapter.",
    app: "Automatic; a read ahead Saga asks which chapter it starts on.",
    engine: ["f:saga"],
  },
  {
    group: "Card types",
    name: "Classes",
    test: /\bClass\b.*Level 2|Level 2/s,
    rules:
      "Enchantments that start at level 1. Pay the cost of the next level at sorcery speed to add its ability.",
    app: "Each level is an ability in the card's sheet, offered only from the level before it; the sheet shows the current level.",
    engine: ["a:levelTo", "e:level"],
  },
  {
    group: "Card types",
    name: "Planeswalkers and emblems",
    test: /planeswalker|emblem/i,
    rules:
      "Permanents with loyalty abilities; emblems are permanent effects in the command zone.",
    app: "Loyalty abilities are Activate actions. Creatures can attack an opponent's planeswalker (an `Attack` action with `pw`, listed after the one for its player); its combat damage removes loyalty and the planeswalker's controller can block.",
  },
  {
    group: "Card types",
    name: "Adventures",
    test: /Adventure/,
    rules:
      "A card with an instant or sorcery half; cast that half, then cast the creature later from exile.",
    app: "The card's sheet offers both halves by name and cost. The adventure half goes to exile when it resolves; the creature is then cast from there.",
  },
  {
    group: "Card types",
    name: "Legendary permanents",
    test: /Legendary|legendary/,
    rules:
      "The legend rule: if you control two legendary permanents with the same name, put one into the graveyard.",
    app: "A state-based check: the controller chooses the one to keep in the up-to sheet (`legend`, no option to keep both); the others go to the graveyard. Bots keep the one that is ready and carries the most. Council of Reeds and similar cards turn it off (`noLegendRule`).",
    engine: ["f:noLegendRule"],
  },
  // Game concepts
  {
    group: "Game concepts",
    name: "Commander",
    test: /your commander|command zone/i,
    rules:
      "Your commander starts in the command zone; it costs {2} more each time you cast it from there; 21 combat damage from one commander loses the game.",
    app: "Cast from the command zone (commander sheet); commander tax and damage are tracked. When it would leave the battlefield for good, a sheet asks whether it goes to the command zone (`may`, goal `commandZone`).",
  },
  {
    group: "Game concepts",
    name: "The monarch",
    test: /monarch/i,
    rules:
      "The monarch draws an extra card at their end step; dealing combat damage to the monarch takes it.",
    app: "Automatic: the draw and the crown changing hands are triggers on the stack. If the monarch leaves the game, the active player becomes the monarch.",
    engine: ["e:monarch"],
  },
  {
    group: "Game concepts",
    name: "Sacrifice",
    test: /sacrific/i,
    rules:
      "Put a permanent you control into its owner's graveyard (a cost or an effect).",
    app: 'Costs: one Activate or Cast option per permanent to sacrifice. "Each player sacrifices": the sacrifice prompt.',
    engine: ["e:sacrifice", "a:sacCreature"],
  },
  {
    group: "Game concepts",
    name: "Copying spells and permanents",
    test: /\bcop(y|ies)\b/i,
    rules:
      "A copy has the original's copiable values; copies of spells go on the stack.",
    app: 'Spell copies are stack items named after the original; "enter as a copy" uses the up-to sheet (`copy`).',
    engine: ["e:copySpell", "e:copyTrigger"],
  },
  {
    group: "Game concepts",
    name: "Extra combats",
    test: /additional combat/i,
    rules:
      "An additional combat phase after this one (and often an extra main phase).",
    app: 'The footer offers "Extra combat".',
    engine: ["e:extraCombat"],
  },
  {
    group: "Game concepts",
    name: "Exile and play",
    test: /you may (play|cast) (that|those|it|them|cards exiled)/i,
    rules: "Cards exiled by an effect that you may play for a limited time.",
    app: "Those cards show in your exile and can be played from its sheet.",
    engine: ["e:impulse"],
  },
  {
    group: "Game concepts",
    name: "Casting without paying the mana cost",
    test: /without paying (its|their) mana costs?/i,
    rules: "Cast a spell free; additional costs must still be paid.",
    app: "A free Cast option, or a sheet with each way to cast it (cascade, discover, rebound, suspend, miracle and cards that exile one).",
  },
  {
    group: "Game concepts",
    name: "X costs",
    test: /\{X\}/,
    rules: "You choose X as you cast it and pay that much more.",
    app: "The largest X is offered; the X buttons choose a smaller one. Some effects ask to pay X (Pay X sheet).",
    engine: ["f:xCost"],
  },
  {
    group: "Game concepts",
    name: "Voting",
    test: /\bvote/i,
    rules: "Each player votes for an option.",
    app: "Your vote: the vote sheet.",
    engine: ["e:stampede"],
  },
  {
    group: "Game concepts",
    name: "Mana of any colour",
    test: /mana of any (one )?colou?r/i,
    rules: "Add one mana of a colour you choose.",
    app: "Automatic: the engine picks the colour that pays (choose by tapping by hand).",
    status: "partial",
  },
  {
    group: "Game concepts",
    name: "Discard",
    test: /\bdiscard/i,
    rules: "Put a card from your hand into your graveyard.",
    app: 'The discard prompt: tap a card in your hand; optional discards add "Don\'t discard".',
    engine: ["e:discard"],
  },
  {
    group: "Game concepts",
    name: "Poison counters",
    test: /poison counter|\btoxic\b/i,
    rules: "A player with ten or more poison counters loses the game.",
    app: "A skull pill beside the graveyard counts them, and the seat sheet says how many it takes to lose. Proliferate can choose a player who has some.",
    engine: ["f:toxic"],
  },
  {
    group: "Game concepts",
    name: "Phasing",
    test: /phases? out/i,
    rules:
      "A phased-out permanent is treated as though it doesn't exist until its controller's next untap step.",
    app: 'Phased-out permanents leave the board, with what is attached to them. A "PH" pill beside the graveyard counts them and the seat sheet lists them; they return before that player untaps.',
    engine: ["e:phaseOutTarget"],
  },
  {
    group: "Game concepts",
    name: "Gaining control",
    test: /gain control/i,
    rules: "Take control of another player's permanent.",
    app: AUTO,
    engine: ["e:steal"],
  },
  {
    group: "Game concepts",
    name: "Tapped and attacking",
    test: /tapped and attacking/i,
    rules: "Enters already attacking; it was never declared as an attacker.",
    app: AUTO,
  },
  {
    group: "Game concepts",
    name: "Can't be countered",
    test: /can't be countered/i,
    rules: "Counterspells don't affect it.",
    app: AUTO,
  },
  {
    group: "Game concepts",
    name: "Counterspells",
    test: /counter target (spell|activated|triggered)/i,
    rules: "Counter a spell or ability on the stack.",
    app: "A Cast action that targets the stack item.",
    engine: ["e:counter"],
  },
  {
    group: "Game concepts",
    name: "Board wipes",
    test: /destroy all|exile all|each creature/i,
    rules: "Effects that hit every creature or permanent of a kind.",
    app: AUTO,
    engine: ["e:wrath"],
  },
  {
    group: "Game concepts",
    name: "Divided damage",
    test: /divided as you choose/i,
    rules: "Divide the damage among the targets as you cast it.",
    app: "The divide sheet: +/- per target, then Done.",
    engine: ["e:divide"],
  },
  {
    group: "Game concepts",
    name: "Cost reduction",
    test: /costs? \{\d+\} less|cost \{\d+\} less/i,
    rules: "Spells or abilities cost less.",
    app: "Automatic: the cost shown already includes it.",
  },
  {
    group: "Game concepts",
    name: "Library search",
    test: /search your library/i,
    rules: "Look through your library for a card, then shuffle.",
    app: "Basic lands: the search sheet (choose by name, or find nothing). Other searches: the engine picks.",
    engine: ["e:ramp"],
    status: "partial",
  },
  {
    group: "Game concepts",
    name: "Wheels",
    test: /discards? (their|your) hand.*draw/i,
    rules: "Discard a hand and draw a new one.",
    app: AUTO,
    engine: ["e:wheelMay"],
  },
  {
    group: "Game concepts",
    name: "Flicker (exile and return)",
    test: /exile .* return .* to the battlefield|return (it|that card|them) to the battlefield/i,
    rules:
      "Exile a permanent and return it, often at the next end step; it comes back as a new object.",
    app: "Automatic; it returns at the next end step if the card says so.",
    engine: ["e:flicker"],
  },
  {
    group: "Game concepts",
    name: "Life gain and loss",
    test: /gain .* life|loses? .* life/i,
    rules: "Changes to a player's life total; some cards trigger on them.",
    app: AUTO,
    engine: ["e:gain", "e:lose"],
  },
];

/** MTGJSON keywords that aren't mechanics on these cards (covered elsewhere or digital-only). */
export const SKIP_KEYWORDS = new Set(["seek", "treasure", "food"]);
