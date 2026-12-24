<script lang="ts">
  import type { Combat } from '../engine';
  import { HUMAN } from './session';

  let { combat, opponent, animate, fast }: {
    combat: Combat; opponent: number; animate: boolean; fast: boolean;
  } = $props();

  type Link = { key: string; block: boolean; path: string; x: number; y: number };
  let layer: SVGSVGElement;
  let links = $state.raw<Link[]>([]);

  // The same host can represent several tokens. Only draw to a visible card,
  // never to a card outside its scrolled lane or on a hidden opponent board.
  function card(id: number) {
    const host = layer.parentElement?.querySelector<HTMLElement>(`[data-oids~="${id}"]`);
    const rect = host?.querySelector('.battlefield')?.getBoundingClientRect();
    if (!host || !rect || !rect.width) return;
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    for (const selector of ['.row', '.rows']) {
      const clip = host.closest(selector)?.getBoundingClientRect();
      if (clip && (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom)) return;
    }
    return rect;
  }

  function measure() {
    const bounds = layer.getBoundingClientRect();
    const next: Link[] = [];
    const seen = new Set<string>();
    function connect(key: string, from: DOMRect, to: DOMRect, block: boolean) {
      const up = from.top > to.top;
      const x = from.left + from.width / 2 - bounds.left;
      const y = (up ? from.top : from.bottom) - bounds.top;
      const tx = to.left + to.width / 2 - bounds.left;
      const ty = (up ? to.bottom : to.top) - bounds.top;
      const mid = (y + ty) / 2;
      const path = `M${x} ${y} C${x} ${mid} ${tx} ${mid} ${tx} ${ty}`;
      if (seen.has(path)) return;
      seen.add(path);
      next.push({ key, block, path, x, y });
    }

    for (const attack of combat.attackers) {
      const attacker = card(attack.id);
      if (!attacker) continue;
      const blocks = combat.blocks.filter(b => b.attacker === attack.id);
      for (const b of blocks) {
        const blocker = card(b.blocker);
        if (blocker) connect(`b-${b.blocker}-${attack.id}`, blocker, attacker, true);
      }
      if (!animate || blocks.length || combat.blocked.includes(attack.id)) continue;
      const target = attack.target === HUMAN ? '.me-avatar' : `[data-testid="opp-${attack.target}"] .avatar`;
      const defender = attack.pw === undefined
        ? layer.parentElement?.querySelector(target)?.getBoundingClientRect()
        : card(attack.pw);
      if (defender) connect(`a-${attack.id}-${attack.target}-${attack.pw ?? 'seat'}`, attacker, defender, false);
    }
    links = next;
  }

  $effect(() => {
    // Rebind after a seat change, declaration, undo or layout change.
    const board = layer.parentElement!;
    const shown = opponent;
    const current = combat;
    const moving = animate;
    let frame = 0;
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (shown === opponent && current === combat && moving === animate) measure();
      });
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(layer);
    board.querySelectorAll('.field .row, .field .host').forEach(el => resize.observe(el));
    board.addEventListener('scroll', schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      board.removeEventListener('scroll', schedule, true);
    };
  });
</script>

<svg bind:this={layer} class:animate class:fast aria-hidden="true">
  <defs>
    <marker id="attack-tip" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <path d="M0 0 7 3.5 0 7 2 3.5Z" fill="#ffca77" />
    </marker>
    <marker id="guard-tip" markerWidth="8" markerHeight="8" refX="4" refY="4">
      <path d="M4 0 8 4 4 8 0 4Z" fill="#102849" stroke="#89edff" />
    </marker>
  </defs>
  {#each links as link (link.key)}
    {#if link.block}
      <g class="block" data-testid="block-link">
        <path d={link.path} stroke="#061627" stroke-width="5" />
        <path d={link.path} stroke="#89edff" stroke-width="1.8" marker-end="url(#guard-tip)" />
        <circle cx={link.x} cy={link.y} r="4" fill="#15384c" stroke="#89edff" stroke-width="2" />
      </g>
    {:else}
      <g class="attack" data-testid="attack-trail">
        <path d={link.path} stroke="#fc793f" stroke-width="5" opacity=".45" />
        <path d={link.path} stroke="#ffdf9b" stroke-width="2" marker-end="url(#attack-tip)" />
        <path d={link.path} pathLength="1" class="spark" stroke="#fff9d9" stroke-width="3" />
      </g>
    {/if}
  {/each}
</svg>

<style>
  svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; fill: none; }
  .block { filter: drop-shadow(0 0 2px #32ceff); }
  .animate .block { animation: guard .22s ease-out; }
  .attack { --duration: 720ms; filter: drop-shadow(0 0 3px #ff813e); animation: trail var(--duration) ease-out both; }
  .fast .attack { --duration: 360ms; }
  .spark { stroke-dasharray: .13 1; animation: travel var(--duration) ease-out both; }
  @keyframes travel { from { stroke-dashoffset: .13; } to { stroke-dashoffset: -1; } }
  @keyframes trail { 0%, 100% { opacity: 0; } 16%, 53% { opacity: 1; } }
  @keyframes guard { from { opacity: .25; } to { opacity: 1; } }
</style>
