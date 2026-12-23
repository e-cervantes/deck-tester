<script lang="ts">
  import CommanderArt from './CommanderArt.svelte';
  import type { CardDef, Player } from '../engine';

  let { player, commander, showImages, active }: {
    player: Player;
    commander?: CardDef;
    showImages: boolean;
    active: boolean;
  } = $props();
</script>

<span class="seal" class:active title={commander?.name} data-testid={`portrait-${player.id}`}
  style:--accent={`var(--${player.identity[0] ?? 'gold'})`}
  style:--second={`var(--${player.identity.at(-1) ?? 'gold'})`}>
  <span class="bezel">
    <CommanderArt id={showImages ? commander?.scryfallId : undefined} identity={player.identity} heraldry />
  </span>
  {#if active || player.monarch}
    <span class="jewel" aria-hidden="true">{player.monarch ? '♛' : ''}</span>
  {/if}
</span>

<style>
  .seal {
    position: absolute; inset: 0; border-radius: 50%; padding: 3px;
    background: conic-gradient(#fff4c7, #957243 14%, var(--accent) 26%, #4c3725 45%, #efd79b 55%, var(--second) 76%, #916036 88%, #fff4c7);
    box-shadow: 0 0 0 1px #171217, 0 3px 6px #000c;
  }
  .bezel { display: block; position: relative; width: 100%; height: 100%; border-radius: inherit; border: 1px solid #100e1c; }
  .active { box-shadow: 0 0 0 1px #ffde8f, 0 0 11px #ffc150ae, 0 3px 6px black; }
  .jewel {
    position: absolute; top: -3px; left: 50%; translate: -50%;
    width: 10px; height: 9px; clip-path: polygon(50% 0,100% 40%,50% 100%,0 40%);
    background: linear-gradient(135deg, white, #ffdb80 48%, #c77a29 50%, #ffd46f);
  }
  .jewel:not(:empty) {
    clip-path: none; border-radius: 5px; color: #ffdc7c; background: #271d18;
    font: bold 14px/14px Georgia, serif; width: 17px; height: 15px;
  }
</style>
