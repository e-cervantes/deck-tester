/** A quick tap keeps the normal button action. Holding only inspects, even on release. */
export function inspectTouch(node: HTMLElement, show: (id?: number) => void) {
  let timer: ReturnType<typeof setTimeout>;
  let pointer: number | undefined;
  let startX = 0, startY = 0;
  let holding = false;
  let scrollStart = 0;
  let sliding = false;
  let suppressClick = false;

  function finish() {
    clearTimeout(timer);
    if (holding) show();
    sliding = holding = false;
    pointer = undefined;
  }

  function down(e: PointerEvent) {
    suppressClick = false;
    if (!e.isPrimary || e.pointerType === 'mouse') return;
    finish();
    scrollStart = node.scrollLeft;
    const tile = (e.target as Element).closest<HTMLElement>('[data-peek]');
    if (!tile) return;
    startX = e.clientX;
    startY = e.clientY;
    pointer = e.pointerId;
    timer = setTimeout(() => {
      if (!tile.isConnected) return;
      holding = suppressClick = true;
      show(Number(tile.dataset.peek));
    }, 320);
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (!holding) {
      if (sliding || Math.hypot(e.clientX - startX, e.clientY - startY) > 9) {
        if (!node.classList.contains('hand')) return finish();
        clearTimeout(timer);
        sliding = suppressClick = true;
        node.scrollLeft = scrollStart + startX - e.clientX;
      }
      return;
    }
    // Touch implicitly captures the first button. Hit-test the new position along the fan.
    const next = document.elementFromPoint(e.clientX, startY)?.closest<HTMLElement>('[data-hid]');
    if (next && node.contains(next)) show(Number(next.dataset.hid));
  }

  function up(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    if (holding) e.stopPropagation();
    finish();
  }

  function click(e: MouseEvent) {
    if (!suppressClick || !e.detail) return;
    suppressClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function menu(e: MouseEvent) {
    if (holding) e.preventDefault();
  }

  const controller = new AbortController();
  const opts = { signal: controller.signal };
  node.addEventListener('pointerdown', down, opts);
  node.addEventListener('pointermove', move, opts);
  node.addEventListener('pointerup', up, opts);
  node.addEventListener('pointercancel', finish, opts);
  node.addEventListener('click', click, { ...opts, capture: true });
  node.addEventListener('contextmenu', menu, opts);
  window.addEventListener('blur', finish, opts);
  return () => { clearTimeout(timer); controller.abort(); };
}
