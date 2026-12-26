<script lang="ts">
  import { encodeQR } from 'qr';

  /** A QR code as large as its box, dark on white with the quiet edge scanners need. */
  let { text }: { text: string } = $props();
  const rows = $derived(encodeQR(text, 'raw', { ecc: 'medium', border: 4 }));
  const path = $derived(rows.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join(''));
</script>

<svg viewBox={`0 0 ${rows.length} ${rows.length}`} role="img" aria-label="QR code" data-testid="qr" data-code={text} shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="#fff" /><path d={path} fill="#000" />
</svg>

<style>
  svg { display: block; flex: none; width: min(100%, 52svh, 380px); margin: 0 auto; border-radius: 12px; }
  @media (orientation: landscape) and (max-height: 520px) { svg { width: calc(100svh - 84px); } }
</style>
