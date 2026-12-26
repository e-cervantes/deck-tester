import { annihilators, attackedThisTurn, creatureStats, hasKeyword, isCreature, type GameObject, type GameState, type Keyword } from '../engine';

const KEYWORDS: [Keyword, string][] = [
  ['flying', 'Flying'],
  ['reach', 'Reach'],
  ['haste', 'Haste'],
  ['vigilance', 'Vigilance'],
  ['wither', 'Wither'],
  ['trample', 'Trample'],
  ['deathtouch', 'Deathtouch'],
  ['lifelink', 'Lifelink'],
  ['firstStrike', 'First strike'],
  ['doubleStrike', 'Double strike'],
  ['defender', 'Defender'],
  ['cantAttack', "Can't attack this turn"],
  ['hexproof', 'Hexproof'],
  ['indestructible', 'Indestructible'],
  ['menace', 'Menace'],
  ['mustAttack', 'Attacks each combat'],
  ['noWalls', "Can't be blocked by Walls"],
  ['unblockable', "Can't be blocked"],
  ['notByGreater', "Can't be blocked by creatures with greater power"],
  ['notByLesser', "Can't be blocked by creatures with lesser power"],
  ['changeling', 'Every creature type'],
];

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const pt = (p: number, t: number) => `${signed(p)}/${signed(t)}`;

export interface ObjectStatus {
  /** Current power/toughness ("24/19"), with toughness after damage. */
  stats?: string;
  /** Where the difference from the printed card comes from. */
  parts: string[];
  /** Keywords it has right now, printed or gained. */
  keywords: string[];
  /** Keywords it has now but not printed. */
  gained: string[];
  /** Tapped, summoning sick, stunned... */
  flags: string[];
}

/** What a permanent is like right now, beyond its printed text: the "creature view" of the card sheet. */
export function objectStatus(s: GameState, o: GameObject, attached: GameObject[] = []): ObjectStatus {
  const parts: string[] = [];
  const flags: string[] = [];
  let stats: string | undefined;
  if (o.def.type === 'creature') {
    const [p, t] = creatureStats(s, o);
    const [bp, bt] = o.tmpBase ?? [o.def.power, o.fixedT ?? o.def.toughness];
    stats = `${p}/${t - o.damage}`;
    if (o.tmpBase) parts.push(`Base ${bp}/${bt} until end of turn`);
    else parts.push(o.fixedT !== undefined ? `Base ${bp}/${bt} (its toughness was exchanged)` : `Printed ${bp}/${bt}`);
    if (o.counters) parts.push(`${pt(o.counters, o.counters)} from ${o.counters} +1/+1 counter${o.counters > 1 ? 's' : ''}`);
    const minus = o.minus ?? 0;
    if (minus) parts.push(`-${minus}/-${minus} from ${minus} -1/-1 counter${minus > 1 ? 's' : ''}`);
    // Each attached Aura or Equipment's own bonus; anything left over comes from lords, anthems and counts.
    let knownP = 0;
    let knownT = 0;
    for (const a of attached) {
      const g = a.def.grants;
      if (!g) {
        parts.push(`${a.def.name}: attached`);
        continue;
      }
      const bits: string[] = [];
      if (g.power || g.toughness) {
        bits.push(pt(g.power ?? 0, g.toughness ?? 0));
        knownP += g.power ?? 0;
        knownT += g.toughness ?? 0;
      }
      if (g.perCount) bits.push(`${pt(g.perCount.power, g.perCount.toughness)} for each counted permanent`);
      if (g.keywords?.length) bits.push(g.keywords.map((k) => KEYWORDS.find(([x]) => x === k)?.[1] ?? k).join(', '));
      if (g.cantAttack) bits.push("can't attack");
      if (g.cantBlock) bits.push("can't block");
      parts.push(`${a.def.name}: ${bits.join(', ') || 'attached'}`);
    }
    if (o.switched) parts.push('Power and toughness switched until end of turn');
    if (o.modPower || o.modToughness) parts.push(`${pt(o.modPower, o.modToughness)} until end of turn`);
    const [np, nt] = o.switched ? [t, p] : [p, t];
    const restP = np - bp - o.counters + minus - knownP - o.modPower;
    const restT = nt - bt - o.counters + minus - knownT - o.modToughness;
    if (restP || restT) parts.push(`${pt(restP, restT)} from other effects (lords, anthems, counts)`);
    if (o.damage) parts.push(`${o.damage} damage marked`);
  }
  if (o.def.type === 'planeswalker') stats = `Loyalty ${o.loyalty}`;
  const printed = new Set(o.def.keywords ?? []);
  const keywords: string[] = [];
  const gained: string[] = [];
  for (const [k, label] of KEYWORDS) {
    if (!hasKeyword(o, k)) continue;
    keywords.push(label);
    if (!printed.has(k)) gained.push(label);
  }
  if (o.tapped) flags.push('Tapped');
  if (o.animated) flags.push('A creature until end of turn');
  if (o.goaded && s.turn < o.goaded.until) flags.push(`Goaded: attacks each combat, and a player other than the one who goaded it if able`);
  if (o.mustAttackP?.turn === s.turn) flags.push('Attacks the player it was told to this turn if able');
  if (o.exerted) flags.push("Exerted: won't untap during its controller's next untap step");
  if (o.monstrous) flags.push('Monstrous');
  if (o.def.protection?.length) flags.push(`Protection from ${o.def.protection.map((c) => ({ W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' })[c]).join(' and ')}`);
  if (o.def.protectMulti && !o.blank) flags.push('Protection from multicolored');
  if (o.drawDmgTurn === s.turn) flags.push('Combat damage to a player draws that many cards this turn');
  if (o.endCounters) flags.push(`Gets ${o.endCounters} +1/+1 counters at the next end step`);
  if (attackedThisTurn(s, o) && o.def.activated?.some((a) => a.boast)) flags.push('Attacked this turn: boast is ready');
  if (o.summoningSick && o.def.type === 'creature' && !hasKeyword(o, 'haste')) flags.push('Summoning sick');
  if (o.stun) flags.push(`${o.stun} stun counter${o.stun > 1 ? 's' : ''}`);
  if (o.shield) flags.push(`${o.shield} shield counter${o.shield > 1 ? 's' : ''} (prevents the next damage or destroy)`);
  for (const k of o.counterKeywords ?? []) flags.push(`${k} counter`);
  if (o.returnTurn !== undefined) flags.push('Returns to hand if it dies this turn');
  if (o.dmgToCounters !== undefined) flags.push('Damage to it becomes +1/+1 counters this turn');
  if (o.vowFor !== undefined) flags.push(o.vowFor === 0 ? "Vow counter (can't attack you)" : `Vow counter (can't attack seat ${o.vowFor + 1})`);
  if (o.def.id === 'manifest') flags.push('Face down');
  else if (o.baseDef && o.baseDef.name !== o.def.name) flags.push(`Copy of ${o.def.name} (${o.baseDef.name})`);
  else if (o.baseDef && o.baseDef.name === o.def.name && o.def.id !== o.baseDef.id) flags.push('Copy of another creature');
  if (o.goalTurn !== undefined) flags.push('Draws a card per kind of counter when it deals combat damage to a player this turn');
  if (o.blank) flags.push('Has lost all abilities');
  if (o.dormant && o.def.altCost?.impending) flags.push(`Impending: not a creature until its last time counter is removed (${o.charge ?? 0} left)`);
  for (const n of annihilators(s, o)) flags.push(`Annihilator ${n}: when it attacks, the defending player sacrifices ${n} permanent${n === 1 ? '' : 's'}`);
  if (o.def.toxic && !o.blank) flags.push(`Toxic ${o.def.toxic}`);
  const wards = isCreature(o) ? s.players[o.owner]?.typeWards : undefined;
  if (wards?.length) flags.push(`Protection from ${wards.map((w) => `${w.toLowerCase()}s`).join(' and ')}`);
  if (o.noAttack) flags.push("Can't attack");
  if (o.noBlock) flags.push("Can't block");
  if (o.chosen) flags.push(`Chosen: ${o.chosen}`);
  const types = [...(o.grantTypes ?? []), ...(o.tmpTypes ?? [])];
  if (types.length) flags.push(`Also a ${types.join(' ')}`);
  return { stats, parts, keywords, gained, flags };
}
