<script lang="ts">
  // All positions are relative to the play area, including on wide screens.
  type Point = { x: number; y: number };
  type Cue = {
    id: number;
    kind: 'strike' | 'spell';
    path?: string;
    end: Point;
    duration: number;
  };
  let layer: SVGSVGElement;
  let sequence = 0;
  let cues = $state.raw<Cue[]>([]);

  function center(el: Element): Point {
    const box = el.getBoundingClientRect();
    const bounds = layer.getBoundingClientRect();
    return { x: box.left + box.width / 2 - bounds.left, y: box.top + box.height / 2 - bounds.top };
  }

  export function play(kind: Cue['kind'], from: Element, to: Element, duration: number) {
    if (!layer?.isConnected || !from.isConnected || !to.isConnected) return;
    const start = center(from);
    const end = center(to);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    let path: string | undefined;
    if (length > 44) {
      const curve = Math.min(54, length * .22) / length;
      // Bend toward the center of the table and stop just short of the target's label.
      const bend = (start.x + end.x < layer.clientWidth ? 1 : -1) * (dy < 0 ? -1 : 1) * curve;
      const cx = start.x + dx / 2 + dy * bend;
      const cy = start.y + dy / 2 - dx * bend;
      const gap = 18 / length;
      path = `M${start.x} ${start.y} Q${cx} ${cy} ${end.x - dx * gap} ${end.y - dy * gap}`;
    }
    cues = [...cues, { id: ++sequence, kind, path, end, duration }];
  }
</script>

<svg bind:this={layer} aria-hidden="true" class="effects">
  <defs>
    {#each ['strike', 'spell'] as kind}
      <marker id={`arrow-${kind}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <path class={kind} d="M0 0 6 3 0 6 1.6 3Z" fill="currentColor" />
      </marker>
    {/each}
  </defs>
  {#each cues as cue (cue.id)}
    <g class={`cue ${cue.kind}`} data-testid={`fx-${cue.kind}`} style:--duration={`${cue.duration}ms`}
      onanimationend={(event) => {
        if (event.target === event.currentTarget) cues = cues.filter((c) => c.id !== cue.id);
      }}>
      {#if cue.path}
        <path d={cue.path} pathLength="1" class="arc" marker-end={`url(#arrow-${cue.kind})`} />
      {/if}
      <g transform={`translate(${cue.end.x} ${cue.end.y})`}>
        <g class="burst">
          <circle r="23" />
          {#if cue.kind === 'strike'}
            <path d="M-25 -25 -13 -13 M13 13 25 25 M-25 25 -13 13 M13 -13 25 -25" />
          {:else}
            <path d="M0 -34 9 -9 34 0 9 9 0 34 -9 9 -34 0 -9 -9Z" />
          {/if}
        </g>
      </g>
    </g>
  {/each}
</svg>

<style>
  .effects { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 8; }
  .strike { color: #ff9361; }
  .spell { color: #82edff; }
  .cue {
    fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round;
    filter: drop-shadow(0 0 3px currentColor); animation: fade var(--duration) linear both;
  }
  .arc { stroke-dasharray: 1; animation: aim var(--duration) ease-out both; }
  .burst { animation: impact var(--duration) ease-out both; }
  @keyframes aim {
    from { stroke-dashoffset: 1; }
    48% { stroke-dashoffset: 0; opacity: 1; }
    75%, to { opacity: 0; }
  }
  @keyframes impact {
    0%, 45% { opacity: 0; transform: scale(.3); }
    55% { opacity: 1; transform: scale(.85); }
    to { opacity: 0; transform: scale(1.45); }
  }
  @keyframes fade { 0%, 100% { opacity: 0; } 12%, 70% { opacity: 1; } }
</style>
