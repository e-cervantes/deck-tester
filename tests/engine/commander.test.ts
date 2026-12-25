import { describe, expect, it } from 'vitest';
import {
  applyAction,
  checkInvariants,
  createGame,
  legalActions,
  makeTestCommander,
  makeTestDeck,
  randomBot,
  replayGame,
  runGame,
} from '../../src/engine';
import { act, attack, basic, blankGame, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

const commanderDef = creature('Cmdr', 4, 4, {
  cost: { generic: 2, G: 1 },
  legendary: true,
  keywords: ['haste'],
  identity: ['G'],
});

function withCommander() {
  const s = blankGame({ commanders: [commanderDef, commanderDef, undefined, undefined] });
  const id = s.players[0]!.command[0]!;
  return { s, id };
}

describe('commander layer', () => {
  it('starts at 40 life with the commander in the command zone', () => {
    const { s, id } = withCommander();
    expect(s.players.every((p) => p.life === 40)).toBe(true);
    expect(s.players[0]!.command).toEqual([id]);
    expect(s.objects[id]!.isCommander).toBe(true);
    checkInvariants(s);
  });

  it('can be cast from the command zone and the tax rises by 2 each time', () => {
    let { s, id } = withCommander();
    giveLands(s, 0, ['G', 'G', 'G', 'G', 'G', 'G', 'G']);
    const castCmd = () => find(s, (a) => a.type === 'Cast' && a.id === id);
    s = resolveAll(act(s, castCmd()));
    expect(s.players[0]!.battlefield).toContain(id);

    // Kill it: it returns to the command zone instead of the graveyard.
    const bolt = give(s, 1, spell('Doom', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    give(s, 1, basic('G'), 'battlefield', { ready: true });
    s.step = 'main1';
    s.decider = 1;
    s.active = 1;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === bolt && a.target?.id === id)));
    expect(s.players[0]!.command).toEqual([id]);
    expect(s.players[0]!.graveyard).not.toContain(id);

    // Tax is now 2: cost 3 + 2 = 5 mana. Seat 0 has 7 lands, but only after untapping.
    for (const l of s.players[0]!.battlefield) s.objects[l]!.tapped = false;
    s.active = 0;
    s.decider = 0;
    expect(s.objects[id]!.castCount).toBe(1);
    const costBefore = legalActions(s).some((a) => a.type === 'Cast' && a.id === id);
    expect(costBefore).toBe(true);
    // With only four untapped lands (cost 5) it must not be castable.
    s.players[0]!.battlefield.slice(0, 3).forEach((l) => (s.objects[l]!.tapped = true));
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === id)).toBe(false);
  });

  it('commander damage accumulates per commander and 21 eliminates', () => {
    let { s, id } = withCommander();
    s.players[0]!.command = [];
    s.players[0]!.battlefield.push(id);
    s.objects[id]!.summoningSick = false;
    s.players[2]!.life = 100; // life is not what kills them
    for (let turn = 0; turn < 6; turn++) {
      s = attack(s, [id], 2);
      s.step = 'main1';
      s.decider = 0;
      s.active = 0;
      s.objects[id]!.tapped = false;
      if (s.players[2]!.eliminated) break;
    }
    expect(s.players[2]!.commanderDamage[id]).toBeGreaterThanOrEqual(21);
    expect(s.players[2]!.eliminated).toBe(true);
    expect(s.status).toBe('playing'); // three players remain, the game goes on
    checkInvariants(s);
  });

  it('a four-player game continues until one player remains', () => {
    let s = blankGame();
    s.players[1]!.life = 0;
    s = act(s, { type: 'PassMain' });
    expect(s.players[1]!.eliminated).toBe(true);
    expect(s.status).toBe('playing');
    s.players[2]!.life = 0;
    s.players[3]!.life = 0;
    s = act(s, { type: 'DoneAttacking' });
    expect(s.status).toBe('won');
    expect(s.winner).toBe(0);
  });

  it('turn order skips eliminated players', () => {
    let s = blankGame();
    s.players[1]!.life = 0;
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'DoneAttacking' });
    s = act(s, { type: 'PassMain' });
    expect(s.active).toBe(2);
  });

  it('eliminated players lose their cards and spells', () => {
    let s = blankGame();
    const spellId = give(s, 1, creature('Gone', 1, 1), 'battlefield');
    s.players[1]!.life = -3;
    s = act(s, { type: 'PassMain' });
    expect(s.players[1]!.battlefield).toHaveLength(0);
    expect(s.players[1]!.exile).toContain(spellId);
  });

  it('commander games with synthetic decks finish and replay exactly', () => {
    let finished = 0;
    const games = 25;
    for (let g = 0; g < games; g++) {
      const seed = 5000 + g;
      const colors = (i: number) => (i % 2 === 0 ? (['R', 'G'] as const) : (['U', 'B'] as const));
      const cfg = {
        seed,
        decks: [0, 1, 2, 3].map((i) => makeTestDeck(seed * 4 + i, 99, [...colors(i)])),
        commanders: [0, 1, 2, 3].map((i) => makeTestCommander(seed + i, [...colors(i)])),
      };
      const bots = [0, 1, 2, 3].map((i) => randomBot(seed + i));
      const r = runGame(cfg, bots, { onStep: checkInvariants, maxTurns: 300 });
      if (r.outcome !== 'timeout') {
        finished++;
        expect(JSON.stringify(replayGame(cfg, r.actions))).toBe(JSON.stringify(r.state));
      }
    }
    expect(finished).toBeGreaterThan(games * 0.4);
  }, 120_000);

  it('applyAction never mutates its input', () => {
    const s = createGame({ seed: 4, decks: [0, 1, 2, 3].map((i) => makeTestDeck(i, 99)) });
    const before = JSON.stringify(s);
    applyAction(s, legalActions(s)[0]!);
    expect(JSON.stringify(s)).toBe(before);
  });
});
