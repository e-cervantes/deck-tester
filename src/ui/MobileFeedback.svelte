<script lang="ts">
  import { tick } from 'svelte';
  import type { Action, GameState } from '../engine';

  let { me }: { me: number } = $props();

  type Point = { x: number; y: number };
  type Cue = {
    key: number;
    kind: 'land' | 'cast' | 'mana' | 'enter';
    start: Point;
    end: Point;
    name: string;
    art?: string;
    tint: string;
    ms: number;
  };

  let layer: HTMLDivElement;
  let cues = $state.raw<Cue[]>([]);
  let sequence = 0;
  const card = (id: number) => `[data-oids~="${id}"]`;
  const item = (id: number) => `[data-item="${id}"]`;

  // Skip off-screen cards in scrolled rows. A hidden opponent hand has no source image.
  function locate(selector: string) {
    const node = layer.parentElement?.querySelector<HTMLElement>(selector);
    if (!node) return;
    const box = node.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (!box.width || !box.height || x < 0 || x > innerWidth || y < 0 || y > innerHeight) return;
    for (const clip of ['.row', '.rows', '.hand', '.stackbox']) {
      const bounds = node.closest(clip)?.getBoundingClientRect();
      if (bounds && (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom)) return;
    }
    return { x, y, art: node.querySelector('img')?.src };
  }

  // Capture the source before Svelte updates the table. Never delay a turn for an effect.
  export function play(prev: GameState, next: GameState, action: Action | undefined, fast: boolean) {
    if (!action) return;
    const p = prev.players[prev.decider]!;
    const mine = p.id === me;
    const meter = '[data-testid="my-mana"]';

    async function fly(kind: Cue['kind'], id: number, from: string, to: string, tint: string) {
      const start = locate(from);
      if (!start) return;
      await tick();
      if (!layer?.isConnected) return;
      const end = locate(to);
      if (!end) return;
      const name = next.objects[id]?.def.name ?? '';
      const ms = fast ? 250 : kind === 'mana' ? 420 : 540;
      cues = [...cues.slice(-5), { key: ++sequence, kind, start, end, tint, name, art: start.art ?? end.art, ms }];
    }

    if (action.type === 'TapMana' && mine) {
      void fly('mana', action.id, card(action.id), meter, `var(--${action.color}, #cfdeec)`);
    }
    if ((action.type === 'Cast' || action.type === 'PlayLand') && p.hand.includes(action.id)) {
      const id = action.id;
      const source = mine ? `[data-hid="${id}"]` : '[data-testid="opp-hand"]';
      if (action.type === 'PlayLand') void fly('land', id, source, card(id), '#ffda8a');
      else {
        const spell = next.stack.find(s => s.kind === 'spell' && s.objectId === id);
        if (spell) void fly('cast', id, source, item(spell.id), '#7eeaff');
      }
    }
    const spell = prev.stack.at(-1);
    const id = spell?.objectId;
    if (spell?.kind === 'spell' && id !== undefined && next.players.some(q => q.battlefield.includes(id))) {
      void fly('enter', id, item(spell.id), card(id), '#b2f8d2');
    }
  }
</script>

<div class="layer" data-testid="mobile-feedback" bind:this={layer} aria-hidden="true" inert>
  {#each cues as cue (cue.key)}
    <div class="flight" data-testid={`flight-${cue.kind}`} style:left={cue.end.x+'px'} style:top={cue.end.y+'px'}
      style:--dx={cue.start.x - cue.end.x+'px'} style:--dy={cue.start.y - cue.end.y+'px'}
      style:--tint={cue.tint} style:--ms={cue.ms+'ms'}
      onanimationend={event => {
        if (event.target === event.currentTarget) cues = cues.filter(c => c.key !== cue.key);
      }}>
      {#if cue.kind === 'mana'}
        <div class="orb"></div>
      {:else}
        <div class="printing">
          {#if cue.art}<img src={cue.art} alt="" />{:else}{cue.name}{/if}
        </div>
      {/if}
      <div class="pulse"></div>
    </div>
  {/each}
</div>

<style>
  .layer { position: fixed; inset: 0; z-index: 10; pointer-events: none; overflow: hidden; }
  .flight { position: absolute; animation: vanish var(--ms) linear both; }
  .orb, .printing {
    position: absolute; translate: -50% -50%; animation: travel var(--ms) ease-out both;
    box-shadow: 0 0 10px var(--tint), 0 5px 10px #0009; border: 1px solid var(--tint);
  }
  .printing {
    width: 50px; height: 70px; border-radius: 5px; padding: 3px; background: #101d30;
    overflow: hidden; overflow-wrap: anywhere; font: 600 9px/1.2 Inter, sans-serif;
  }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
  .orb {
    width: 16px; height: 16px; border-radius: 50%;
    background: radial-gradient(circle at 40% 35%, white 10%, var(--tint) 60%, #111a30);
  }
  .pulse {
    width: 52px; height: 52px; translate: -50% -50%; border: 2px solid var(--tint); border-radius: 50%;
    box-shadow: inset 0 0 10px var(--tint); animation: arrive var(--ms) ease-out both;
  }
  @keyframes vanish { from, 85% { opacity: 1; } to { opacity: 0; } }
  @keyframes travel {
    from { transform: translate(var(--dx), var(--dy)) scale(.76); }
    36% { transform: translate(calc(var(--dx) * .45), calc(var(--dy) * .45 - 18px)) rotate(-6deg) scale(1.12); }
    70% { transform: none; opacity: 1; }
    85%, to { transform: scale(.68); opacity: 0; }
  }
  @keyframes arrive {
    from, 58% { opacity: 0; transform: scale(.4); }
    70% { opacity: 1; }
    to { opacity: 0; transform: scale(1.48); }
  }
</style>
