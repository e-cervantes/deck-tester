<script lang="ts">
  import type { Aim } from './mobileDrag';
  let { aim, label, ready }: { aim: Aim; label: string; ready: boolean } = $props();
  const bend = $derived(Math.min(42, Math.abs(aim.y - aim.startY) / 4));
</script>

<div class="guide" class:ready data-testid="touch-aim">
  <svg width="100%" height="100%" aria-hidden="true">
    <defs>
      <marker id="drag-tip" orient="auto" markerWidth="7" markerHeight="7" refX="6" refY="3.5">
        <path d="M0 0 7 3.5 0 7 2 3.5Z" fill="currentColor" />
      </marker>
    </defs>
    <path d={`M${aim.startX} ${aim.startY} Q${aim.startX} ${(aim.y + aim.startY)/2 - bend} ${aim.x} ${aim.y}`}
      stroke="currentColor" stroke-width="3" fill="none" marker-end="url(#drag-tip)" />
    <circle cx={aim.x} cy={aim.y} r="22" stroke="currentColor" stroke-width="2" fill="none" />
  </svg>
  <span style:left={`clamp(110px, ${aim.x}px, 100% - 110px)`} style:top={(aim.y < 90 ? aim.y + 40 : aim.y - 84)+'px'}>{label}</span>
</div>

<style>
  .guide { position: fixed; inset: 0; pointer-events: none; z-index: 45; color: #ffdc96; }
  .ready { color: #89faff; }
  svg { filter: drop-shadow(0 1px 3px #001226); }
  span {
    position: absolute; translate: -50% 0; left: 50%; margin: 0;
    width: 210px; text-align: center; background: #091525f5; border: 1px solid;
    box-shadow: 0 3px 12px #000a; border-radius: 18px; font-size: 12px;
    font-weight: 700; padding: 7px 10px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  }
</style>
