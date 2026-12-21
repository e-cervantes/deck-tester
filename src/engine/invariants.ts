import type { GameState, Player } from './types';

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
  for (const p of s.players) {
    for (const zone of ['library', 'hand', 'battlefield', 'graveyard', 'exile'] as const) {
      for (const id of p[zone]) {
        const o = s.objects[id];
        if (!o) fail(`P${p.id} ${zone} references unknown object ${id}`);
        else if (o.owner !== p.id) fail(`object ${id} in P${p.id} ${zone} but owned by P${o.owner}`);
        const prev = seen.get(id);
        if (prev) fail(`object ${id} in two zones: ${prev} and P${p.id} ${zone}`);
        seen.set(id, `P${p.id} ${zone}`);
      }
    }
  }

  const total = Object.keys(s.objects).length;
  if (seen.size !== total) fail(`${total - seen.size} object(s) are in no zone`);

  const onBattlefield = new Set(s.players.flatMap((p) => p.battlefield));
  for (const key in s.objects) {
    const o = s.objects[Number(key)]!;
    if (!onBattlefield.has(o.id) && (o.tapped || o.damage > 0 || o.summoningSick)) {
      fail(`object ${o.id} has battlefield-only state outside the battlefield`);
    }
  }

  for (const p of s.players) {
    if (!Number.isFinite(p.life)) fail(`P${p.id} life is not finite`);
    if (p.landsPlayed < 0 || p.landsPlayed > 1) fail(`P${p.id} landsPlayed=${p.landsPlayed}`);
    if (p.eliminated) {
      const live = p.library.length + p.hand.length + p.battlefield.length + p.graveyard.length;
      if (live > 0) fail(`eliminated P${p.id} still has cards in play zones`);
    } else if (s.status === 'playing' && p.life <= 0) {
      fail(`P${p.id} has life ${p.life} but was not eliminated`);
    }
  }

  const alive = s.players.filter((p: Player) => !p.eliminated);
  if (s.status === 'playing') {
    if (alive.length < 2) fail('game still playing with fewer than two players alive');
    const d = s.players[s.decider];
    if (!d || d.eliminated) fail('decider is missing or eliminated');
    if ((s.players[s.active] as Player).eliminated) fail('active player is eliminated');
  } else if (s.status === 'won') {
    if (alive.length !== 1 || s.winner !== alive[0]?.id) fail('winner does not match survivor');
  } else if (alive.length !== 0 || s.winner !== null) {
    fail('draw state is inconsistent');
  }

  if (s.combat) {
    const bf = new Set(s.players.flatMap((p) => p.battlefield));
    for (const a of s.combat.attackers) {
      if (!bf.has(a.id)) fail(`attacker ${a.id} not on battlefield`);
    }
    for (const b of s.combat.blocks) {
      if (!bf.has(b.blocker)) fail(`blocker ${b.blocker} not on battlefield`);
    }
  }
}
