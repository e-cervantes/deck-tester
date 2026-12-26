import type { Action } from '../../src/engine';
import type { Session } from '../../src/ui/session';

/**
 * Two plans a person could follow with Multiverse Reforged to control two tokens that would otherwise be one.
 * 'jace': an opponent's Teferi's Reproach phases out your permanents, a Jace token of Plan for All Outcomes among them. Fatehold
 * Charm then makes a new one (701.71a), and the first phases in again.
 * 'army': with the emblem of Elspeth, Sun's Champion (+2/+2) copies of an Army live. Venser, Fervent Forger copies an opponent's
 * twice in the end step before your turn, and they stay until the next end step, so Dreadhorde Invasion finds both.
 */
export type Ambush = 'jace' | 'army';

const VENSER = 'Venser, Fervent Forger';
const CHARM = 'Fatehold Charm';
const ELSPETH = "Elspeth, Sun's Champion";

/** Seat 0's action by the plan, or undefined when the plan has nothing to say. `legal` loses what the plan holds back. */
export function ambush(session: Session, plan: Ambush, legal: Action[]): { act?: Action; legal: Action[] } {
  const s = session.state;
  const me = s.players[0]!;
  const name = (id: number | undefined) => (id === undefined ? undefined : s.objects[id]?.def.name);
  const token = plan === 'jace' ? 'Jace' : 'Zombie Army';
  const isToken = (id: number) => !!s.objects[id]?.isToken && name(id) === token;
  const casts = (card: string) => legal.filter((a) => a.type === 'Cast' && name(a.id) === card);
  const inHand = (card: string) => me.hand.some((id) => name(id) === card);
  const has = (card: string) => me.battlefield.some((id) => name(id) === card);
  const mine = me.battlefield.filter(isToken).length;
  const wait = () => legal.find((a) => a.type === 'PlayLand') ?? legal.find((a) => a.type === 'PassMain');
  const mana = me.battlefield.filter((id) => s.objects[id]!.def.mana).length;
  if (plan === 'jace') {
    if (mine === 0 && (me.phased ?? []).some(isToken)) {
      const now = casts(CHARM).find((a) => a.type === 'Cast' && a.mode === 0);
      if (now) return { act: now, legal };
    }
    if (mine > 1) {
      const spell = legal.find((a) => a.type === 'Cast' && s.objects[a.id]!.def.type !== 'creature' && !a.back);
      if (spell && has('Plan for All Outcomes')) return { act: spell, legal };
    }
    const early = casts('Plan for All Outcomes')[0];
    if (early) return { act: early, legal };
    // Leave the mana for the Charm open, and the token alone.
    if (mine === 1 && inHand(CHARM) && mana < 8) {
      const act = wait();
      if (act) return { act, legal };
    }
    return { legal: legal.filter((a) => !(a.type === 'Cast' && name(a.id) === CHARM) && !(a.type === 'Activate' && isToken(a.id))) };
  }
  const emblem = !!me.emblems?.includes('elspeth');
  const there = s.players.some((p) => p.id !== 0 && !p.eliminated && p.battlefield.some(isToken));
  const asked = s.modeAsks.length ? s.stack.find((i) => i.id === s.modeAsks[0]) : undefined;
  if (asked?.sourceName === VENSER && there) return { act: legal.find((a) => a.type === 'ChooseMode' && a.mode === 1), legal };
  const aim = legal.find((a) => a.type === 'ChooseTarget' && a.target?.t === 'object' && isToken(a.target.id) && s.objects[a.target.id]!.owner !== 0);
  if (aim) return { act: aim, legal };
  const last = [...s.players].reverse().find((p) => !p.eliminated)!.id;
  if (emblem && there && s.window === 'end' && s.active === last && casts(VENSER)[0]) return { act: casts(VENSER)[0], legal };
  const loyal = legal.filter((a) => a.type === 'Activate' && name(a.id) === ELSPETH) as Extract<Action, { type: 'Activate' }>[];
  const grow = loyal.find((a) => a.ability === 2) ?? loyal.find((a) => a.ability === 0);
  if (grow) return { act: grow, legal };
  const early = casts(ELSPETH)[0] ?? casts('Dreadhorde Invasion')[0];
  if (early) return { act: early, legal };
  if (emblem && there && inHand(VENSER) && mana >= 5) {
    const act = wait();
    if (act) return { act, legal };
  }
  return { legal: legal.filter((a) => !(a.type === 'Cast' && name(a.id) === VENSER)) };
}
