// motion.js — the museum's shared motion language.
// Viewport-aware reveals (transform + opacity only), staggered by --i, and nothing at all
// for visitors who prefer reduced motion. Content is never hidden from assistive tech.

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let io = null;

function observer() {
  if (io || !('IntersectionObserver' in window)) return io;
  io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
  );
  return io;
}

/** Arm every `.reveal` element inside root (call after rendering). */
export function revealIn(root) {
  if (!root) return;
  const els = root.querySelectorAll('.reveal:not(.in)');
  if (reduce() || !observer()) {
    els.forEach((el) => el.classList.add('in'));
    return;
  }
  els.forEach((el) => io.observe(el));
}

/** Image reveal: fade lazy images in once decoded. */
export function initMotion() {
  document.documentElement.classList.toggle('motion-ok', !reduce());
  document.addEventListener(
    'load',
    (e) => {
      const t = e.target;
      if (t.tagName === 'IMG') t.classList.add('is-loaded');
    },
    true
  );
}
