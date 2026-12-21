import { rngNext, shuffleInPlace } from './rng';
import type {
  Action,
  Color,
  Cost,
  GameConfig,
  GameObject,
  GameState,
  Player,
} from './types';

const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];
const MAX_HAND = 7;

// ---------------------------------------------------------------------------
// Helpers (all mutate the state they are given; callers pass a clone)
// ---------------------------------------------------------------------------

function rand(s: GameState): number {
  const [v, n] = rngNext(s.rngState);
  s.rngState = n;
  return v;
}

function obj(s: GameState, id: number): GameObject {
  const o = s.objects[id];
  if (!o) throw new Error(`Unknown object ${id}`);
  return o;
}

function removeFrom(list: number[], id: number): void {
  const i = list.indexOf(id);
  if (i < 0) throw new Error(`Object ${id} not in expected zone`);
  list.splice(i, 1);
}

type ZoneName = 'library' | 'hand' | 'battlefield' | 'graveyard' | 'exile';

/** Move an object between zones of its owner, resetting battlefield-only state. */
function move(s: GameState, id: number, from: ZoneName, to: ZoneName): void {
  const o = obj(s, id);
  const p = s.players[o.owner] as Player;
  removeFrom(p[from], id);
  p[to].push(id);
  if (from === 'battlefield') {
    o.tapped = false;
    o.damage = 0;
    o.summoningSick = false;
  }
}

function log(s: GameState, msg: string): void {
  if (s.logging) s.log.push(`T${s.turn} P${s.active}: ${msg}`);
}

/**
 * Copy a state for the next step. Card definitions are immutable and shared,
 * so only mutable fields are copied. Much faster than structuredClone.
 */
export function cloneState(s: GameState): GameState {
  const objects: Record<number, GameObject> = {};
  for (const id in s.objects) objects[id] = { ...(s.objects[id] as GameObject) };
  return {
    ...s,
    players: s.players.map((p) => ({
      ...p,
      library: p.library.slice(),
      hand: p.hand.slice(),
      battlefield: p.battlefield.slice(),
      graveyard: p.graveyard.slice(),
      exile: p.exile.slice(),
    })),
    objects,
    combat: s.combat && {
      attackers: s.combat.attackers.map((a) => ({ ...a })),
      blocks: s.combat.blocks.map((b) => ({ ...b })),
      pendingDefenders: s.combat.pendingDefenders.slice(),
    },
    log: s.log.slice(),
  };
}

function nextAlive(s: GameState, from: number): number {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (!(s.players[idx] as Player).eliminated) return idx;
  }
  return from;
}

function draw(s: GameState, p: Player): void {
  const id = p.library.pop();
  if (id === undefined) {
    p.drewFromEmpty = true;
    return;
  }
  p.hand.push(id);
}

// ---------------------------------------------------------------------------
// Mana
// ---------------------------------------------------------------------------

/**
 * Find untapped lands that pay `cost`, or null. Each land makes one mana of a
 * single colour, so taking coloured requirements first and generic from the
 * remainder is exact.
 */
export function findPayment(s: GameState, playerId: number, cost: Cost): number[] | null {
  const p = s.players[playerId] as Player;
  const free = p.battlefield.filter((id) => {
    const o = obj(s, id);
    return o.def.type === 'land' && !o.tapped;
  });
  const chosen: number[] = [];
  const used = new Set<number>();
  for (const c of COLORS) {
    let need = cost[c] ?? 0;
    for (const id of free) {
      if (need === 0) break;
      if (!used.has(id) && obj(s, id).def.produces === c) {
        used.add(id);
        chosen.push(id);
        need--;
      }
    }
    if (need > 0) return null;
  }
  let generic = cost.generic;
  for (const id of free) {
    if (generic === 0) break;
    if (!used.has(id)) {
      used.add(id);
      chosen.push(id);
      generic--;
    }
  }
  return generic > 0 ? null : chosen;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

export function createGame(cfg: GameConfig): GameState {
  const startingLife = cfg.startingLife ?? 40;
  const handSize = cfg.handSize ?? 7;
  if (cfg.decks.length < 2) throw new Error('Need at least two players');

  const s: GameState = {
    seed: cfg.seed,
    rngState: cfg.seed | 0,
    startingLife,
    turn: 1,
    active: 0,
    step: 'main1',
    decider: 0,
    players: [],
    objects: {},
    combat: null,
    status: 'playing',
    winner: null,
    logging: cfg.log ?? false,
    log: [],
  };

  let nextId = 1;
  cfg.decks.forEach((deck, owner) => {
    const p: Player = {
      id: owner,
      life: startingLife,
      library: [],
      hand: [],
      battlefield: [],
      graveyard: [],
      exile: [],
      eliminated: false,
      landsPlayed: 0,
      drewFromEmpty: false,
    };
    for (const def of deck) {
      const id = nextId++;
      s.objects[id] = { id, def, owner, tapped: false, damage: 0, summoningSick: false };
      p.library.push(id);
    }
    s.players.push(p);
  });

  for (const p of s.players) {
    shuffleInPlace(p.library, () => rand(s));
    for (let i = 0; i < handSize; i++) draw(s, p);
  }

  s.active = Math.floor(rand(s) * s.players.length);
  beginTurn(s, true);
  return s;
}

function beginTurn(s: GameState, firstTurnOfGame: boolean): void {
  let skipDraw = firstTurnOfGame;
  for (;;) {
    const p = s.players[s.active] as Player;
    s.step = 'main1';
    s.decider = s.active;
    s.combat = null;
    p.landsPlayed = 0;
    for (const id of p.battlefield) {
      const o = obj(s, id);
      o.tapped = false;
      o.summoningSick = false;
    }
    if (!skipDraw) draw(s, p);
    skipDraw = false;
    log(s, 'begins turn');
    stateBasedActions(s);
    if (s.status !== 'playing') return;
    if (!p.eliminated) return;
    s.active = nextAlive(s, s.active);
    s.turn++;
  }
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

export function legalActions(s: GameState): Action[] {
  if (s.status !== 'playing') return [];
  const p = s.players[s.decider] as Player;
  const out: Action[] = [];

  switch (s.step) {
    case 'main1':
    case 'main2': {
      if (p.landsPlayed < 1) {
        for (const id of p.hand) {
          if (obj(s, id).def.type === 'land') out.push({ type: 'PlayLand', id });
        }
      }
      for (const id of p.hand) {
        const o = obj(s, id);
        if (o.def.type === 'creature' && findPayment(s, p.id, o.def.cost)) {
          out.push({ type: 'Cast', id });
        }
      }
      out.push({ type: 'PassMain' });
      break;
    }
    case 'attackers': {
      const already = new Set((s.combat?.attackers ?? []).map((a) => a.id));
      const targets = s.players.filter((q) => !q.eliminated && q.id !== p.id);
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (o.def.type !== 'creature' || o.tapped || o.summoningSick || already.has(id)) continue;
        for (const t of targets) out.push({ type: 'Attack', id, target: t.id });
      }
      out.push({ type: 'DoneAttacking' });
      break;
    }
    case 'blockers': {
      const combat = s.combat;
      if (!combat) break;
      const attackers = combat.attackers.filter((a) => a.target === p.id);
      const busy = new Set(combat.blocks.map((b) => b.blocker));
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (o.def.type !== 'creature' || o.tapped || busy.has(id)) continue;
        for (const a of attackers) out.push({ type: 'Block', blocker: id, attacker: a.id });
      }
      out.push({ type: 'DoneBlocking' });
      break;
    }
  }
  return out;
}

export function sameAction(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------------------
// Applying actions
// ---------------------------------------------------------------------------

export function applyAction(
  state: GameState,
  action: Action,
  opts: { validate?: boolean } = {},
): GameState {
  if (state.status !== 'playing') throw new Error('Game is over');
  if (opts.validate !== false && !legalActions(state).some((a) => sameAction(a, action))) {
    throw new Error(`Illegal action: ${JSON.stringify(action)}`);
  }
  const s = cloneState(state);
  const p = s.players[s.decider] as Player;

  switch (action.type) {
    case 'PlayLand': {
      move(s, action.id, 'hand', 'battlefield');
      p.landsPlayed++;
      log(s, `plays ${obj(s, action.id).def.name}`);
      break;
    }
    case 'Cast': {
      const o = obj(s, action.id);
      const pay = findPayment(s, p.id, o.def.cost);
      if (!pay) throw new Error('Cannot pay');
      for (const id of pay) obj(s, id).tapped = true;
      move(s, action.id, 'hand', 'battlefield');
      o.summoningSick = true;
      log(s, `casts ${o.def.name}`);
      break;
    }
    case 'PassMain': {
      if (s.step === 'main1') {
        s.step = 'attackers';
        s.combat = { attackers: [], blocks: [], pendingDefenders: [] };
      } else {
        endTurn(s);
      }
      break;
    }
    case 'Attack': {
      obj(s, action.id).tapped = true;
      (s.combat as NonNullable<typeof s.combat>).attackers.push({
        id: action.id,
        target: action.target,
      });
      break;
    }
    case 'DoneAttacking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const targets = new Set(combat.attackers.map((a) => a.target));
      const order: number[] = [];
      let idx = s.active;
      for (let i = 0; i < s.players.length; i++) {
        idx = (idx + 1) % s.players.length;
        if (targets.has(idx)) order.push(idx);
      }
      if (order.length === 0) {
        s.combat = null;
        s.step = 'main2';
        s.decider = s.active;
      } else {
        combat.pendingDefenders = order;
        s.step = 'blockers';
        s.decider = order[0] as number;
      }
      break;
    }
    case 'Block': {
      (s.combat as NonNullable<typeof s.combat>).blocks.push({
        blocker: action.blocker,
        attacker: action.attacker,
      });
      break;
    }
    case 'DoneBlocking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      combat.pendingDefenders.shift();
      if (combat.pendingDefenders.length > 0) {
        s.decider = combat.pendingDefenders[0] as number;
      } else {
        resolveCombat(s);
        stateBasedActions(s);
        s.combat = null;
        s.step = 'main2';
        s.decider = s.active;
      }
      break;
    }
  }

  stateBasedActions(s);
  return s;
}

function resolveCombat(s: GameState): void {
  const combat = s.combat as NonNullable<typeof s.combat>;
  const damage: Record<number, number> = {};
  const lifeLoss = s.players.map(() => 0);
  const add = (id: number, n: number) => {
    damage[id] = (damage[id] ?? 0) + n;
  };

  for (const atk of combat.attackers) {
    const a = obj(s, atk.id);
    const blockers = combat.blocks.filter((b) => b.attacker === atk.id).map((b) => b.blocker);
    if (blockers.length === 0) {
      lifeLoss[atk.target] = (lifeLoss[atk.target] ?? 0) + a.def.power;
      continue;
    }
    // Attacker assigns lethal damage to each blocker in order; the rest goes to the last.
    let remaining = a.def.power;
    blockers.forEach((bid, i) => {
      const b = obj(s, bid);
      const lethal = Math.max(0, b.def.toughness - b.damage);
      const assign = i === blockers.length - 1 ? remaining : Math.min(remaining, lethal);
      add(bid, assign);
      remaining -= assign;
      add(atk.id, b.def.power);
    });
  }

  for (const [id, n] of Object.entries(damage)) obj(s, Number(id)).damage += n;
  s.players.forEach((pl, i) => {
    const loss = lifeLoss[i] ?? 0;
    if (loss > 0) {
      pl.life -= loss;
      log(s, `P${pl.id} takes ${loss} (life ${pl.life})`);
    }
  });
}

function endTurn(s: GameState): void {
  const p = s.players[s.active] as Player;
  for (const id of Object.keys(s.objects)) (s.objects[Number(id)] as GameObject).damage = 0;
  while (p.hand.length > MAX_HAND) {
    const id = p.hand[p.hand.length - 1] as number;
    move(s, id, 'hand', 'graveyard');
  }
  s.active = nextAlive(s, s.active);
  s.turn++;
  beginTurn(s, false);
}

function eliminate(s: GameState, p: Player): void {
  for (const zone of ['library', 'hand', 'battlefield', 'graveyard'] as const) {
    for (const id of [...p[zone]]) move(s, id, zone, 'exile');
  }
  p.eliminated = true;
  log(s, `P${p.id} is eliminated`);
}

function stateBasedActions(s: GameState): void {
  for (const p of s.players) {
    for (const id of [...p.battlefield]) {
      const o = obj(s, id);
      if (o.def.type === 'creature' && o.damage >= o.def.toughness) {
        move(s, id, 'battlefield', 'graveyard');
      }
    }
  }
  for (const p of s.players) {
    if (!p.eliminated && (p.life <= 0 || p.drewFromEmpty)) eliminate(s, p);
  }

  const alive = (id: number) => !(s.players[id] as Player).eliminated;
  const onField = (id: number) => (s.players[obj(s, id).owner] as Player).battlefield.includes(id);
  if (s.combat) {
    s.combat.attackers = s.combat.attackers.filter((a) => onField(a.id) && alive(a.target));
    const attackerIds = new Set(s.combat.attackers.map((a) => a.id));
    s.combat.blocks = s.combat.blocks.filter(
      (b) => onField(b.blocker) && attackerIds.has(b.attacker),
    );
    s.combat.pendingDefenders = s.combat.pendingDefenders.filter(alive);
  }

  const living = s.players.filter((p) => !p.eliminated);
  if (living.length <= 1 && s.status === 'playing') {
    s.status = living.length === 1 ? 'won' : 'draw';
    s.winner = living.length === 1 ? (living[0] as Player).id : null;
  }
}
