import type { GameState, Player } from './types';
import { isCreature } from './game';

/**
 * Throws if the state is internally inconsistent. Called after every action in
 * fuzz tests, so any engine bug that loses, duplicates or misplaces a card is
 * caught at the action that caused it.
 */
export function checkInvariants(s: GameState): void {
  const fail = (msg: string): never => {
    throw new Error(`Invariant violated: ${msg}`);
  };

  const seen = new Map<number, string>();
  const see = (id: number, where: string, owner?: number) => {
    const o = s.objects[id];
    if (!o) fail(`${where} references unknown object ${id}`);
    else if (owner !== undefined && o.owner !== owner) fail(`object ${id} in ${where} but owned by P${o.owner}`);
    const prev = seen.get(id);
    if (prev) fail(`object ${id} in two zones: ${prev} and ${where}`);
    seen.set(id, where);
  };
  for (const p of s.players) {
    for (const zone of ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'] as const) {
      for (const id of p[zone]) see(id, `P${p.id} ${zone}`, p.id);
    }
    // Phased out: Auras of other players go with the creature they are attached to.
    for (const id of p.phased ?? []) {
      see(id, `P${p.id} phased`);
      if (s.objects[id]?.phasedUntil === undefined) fail(`object ${id} is in a phased-out list without being phased out`);
    }
  }
  for (const item of s.stack) {
    if (item.kind === 'spell') see(item.objectId as number, 'stack');
  }

  const total = Object.keys(s.objects).length;
  if (seen.size !== total) fail(`${total - seen.size} object(s) are in no zone`);

  const onBattlefield = new Set(s.players.flatMap((p) => p.battlefield));
  const phased = new Set(s.players.flatMap((p) => p.phased ?? []));
  for (const key in s.objects) {
    const o = s.objects[Number(key)]!;
    if (phased.has(o.id)) continue;
    const onBf = onBattlefield.has(o.id);
    if (!onBf && (o.tapped || o.damage > 0 || o.summoningSick || o.counters > 0 || o.loyalty > 0 || o.attachedTo !== undefined)) {
      fail(`object ${o.id} has battlefield-only state outside the battlefield`);
    }
    if (onBf && o.attachedTo !== undefined) {
      const host = s.objects[o.attachedTo];
      if (!host || !onBattlefield.has(host.id) || !(isCreature(host) || (o.def.attach === 'creatureLandWalker' && (host.def.type === 'land' || host.def.type === 'planeswalker')))) fail(`object ${o.id} attached to a missing creature`);
    }
    if (onBf && o.def.type === 'planeswalker' && o.loyalty <= 0) fail(`planeswalker ${o.id} at ${o.loyalty} loyalty`);
    // The copy of a prepare spell waits in exile (or is on the stack) without being a card.
    if (o.isToken && !onBf && o.preparedBy === undefined) fail(`token ${o.id} outside the battlefield`);
    if (o.isCommander && o.isToken) fail('commander is a token');
  }

  for (const p of s.players) {
    if (!Number.isFinite(p.life)) fail(`P${p.id} life is not finite`);
    // One land a turn, plus this turn's effects and every permanent that allows another (one may have left since).
    const lands = 1 + (p.moreLands ?? 0) + Object.values(s.objects).reduce((n, o) => n + (o.def.extraLand ?? 0), 0);
    if (p.landsPlayed < 0 || (s.active === p.id && p.landsPlayed > lands)) fail(`P${p.id} landsPlayed=${p.landsPlayed} of ${lands}`);
    if (p.eliminated) {
      const live =
        p.library.length + p.hand.length + p.battlefield.length + p.graveyard.length + p.command.length + (p.phased?.length ?? 0);
      if (live > 0) fail(`eliminated P${p.id} still has cards in play zones`);
    } else if (s.status === 'playing' && p.life <= 0 && !p.battlefield.some((id) => s.objects[id]?.def.cantLose)) {
      fail(`P${p.id} has life ${p.life} but was not eliminated`);
    }
    for (const id of p.command) {
      if (!s.objects[id]?.isCommander) fail(`non-commander ${id} in command zone`);
    }
  }

  const alive = s.players.filter((p: Player) => !p.eliminated);
  if (s.status === 'playing') {
    if (alive.length < 2) fail('game still playing with fewer than two players alive');
    const d = s.players[s.decider];
    if (!d || d.eliminated) fail('decider is missing or eliminated');
    if (s.pending.length > 0 && !s.upToAsks.some((a) => a.goal === 'triggerOrder')) fail('triggers left pending between actions');
  } else if (s.status === 'won') {
    if (alive.length !== 1 || s.winner !== alive[0]?.id) fail('winner does not match survivor');
  } else if (alive.length !== 0 || s.winner !== null) {
    fail('draw state is inconsistent');
  }

  if (s.combat) {
    for (const a of s.combat.attackers) {
      if (!onBattlefield.has(a.id)) fail(`attacker ${a.id} not on battlefield`);
    }
    for (const b of s.combat.blocks) {
      if (!onBattlefield.has(b.blocker)) fail(`blocker ${b.blocker} not on battlefield`);
    }
  }
}
