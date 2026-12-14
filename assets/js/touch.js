// touch.js — swipe-down-to-dismiss for panels on touch screens.
// The gesture starts only when the panel's scrollable content is at its top, is clearly vertical,
// follows the finger, and either closes (distance/velocity) or springs back.

export function swipeToClose(panel, { scroller = panel, onClose, isOpen = () => true, threshold = 90 }) {
  if (!panel) return;
  let id = null, y0 = 0, x0 = 0, dy = 0, t0 = 0, on = false, decided = false;
  const reset = (animate) => {
    panel.style.transition = animate ? 'transform .25s cubic-bezier(.2,.8,.2,1)' : '';
    panel.style.transform = '';
    on = false; decided = false; dy = 0;
    if (animate) setTimeout(() => (panel.style.transition = ''), 260);
  };
  panel.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || !isOpen()) return;
    // ignore gestures that begin inside something that scrolls sideways or is a form control
    if (e.target.closest('input,textarea,select,[data-noswipe],canvas')) { id = null; return; }
    id = e.touches[0].identifier; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now();
    dy = 0; on = false; decided = false;
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (id === null) return;
    const t = [...e.touches].find((q) => q.identifier === id);
    if (!t) return;
    const mx = t.clientX - x0, my = t.clientY - y0;
    if (!decided) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      decided = true;
      on = my > 0 && Math.abs(my) > Math.abs(mx) * 1.2 && scroller.scrollTop <= 1;
    }
    if (!on) return;
    dy = Math.max(0, my);
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${dy * 0.9}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (id === null) return;
    id = null;
    if (!on) return;
    const v = dy / Math.max(1, performance.now() - t0);
    if (dy > threshold || v > 0.7) {
      panel.style.transition = 'transform .2s ease-out';
      panel.style.transform = 'translateY(110%)';
      setTimeout(() => { reset(false); onClose(); }, 180);
    } else reset(true);
  };
  panel.addEventListener('touchend', end);
  panel.addEventListener('touchcancel', () => { id = null; reset(true); });
}
