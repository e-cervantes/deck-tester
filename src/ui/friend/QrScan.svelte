<script lang="ts">
  import { onMount } from 'svelte';
  import { decodeQR } from 'qr/decode.js';

  /** Shows the camera and reports every QR code it reads. */
  let { stream, onText }: { stream: MediaStream; onText: (text: string) => void } = $props();
  let video: HTMLVideoElement;

  onMount(() => {
    video.srcObject = stream;
    void video.play().catch(() => {});
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let timer: ReturnType<typeof setTimeout>;
    let last = '';
    function look() {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (ctx && w && h) {
        // The square in the middle, small enough to read several times a second on a phone.
        const side = Math.min(w, h);
        const size = Math.min(side, 640);
        canvas.width = canvas.height = size;
        ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
        try {
          const text = decodeQR(ctx.getImageData(0, 0, size, size));
          if (text !== last) onText((last = text));
        } catch {
          last = ''; // no code in this picture
        }
      }
      timer = setTimeout(look, 120);
    }
    look();
    return () => {
      clearTimeout(timer);
      video.srcObject = null;
    };
  });
</script>

<!-- svelte-ignore a11y_media_has_caption -->
<div class="view"><video bind:this={video} playsinline muted autoplay data-testid="camera"></video><span></span></div>

<style>
  .view { position: relative; flex: none; width: min(100%, 52svh, 380px); aspect-ratio: 1; margin: 0 auto; overflow: hidden; border-radius: 12px; background: #000; }
  video { width: 100%; height: 100%; object-fit: cover; }
  span { position: absolute; inset: 12%; border: 3px solid #ffe0a3cc; border-radius: 14px; }
  @media (orientation: landscape) and (max-height: 520px) { .view { width: calc(100svh - 84px); } }
</style>
