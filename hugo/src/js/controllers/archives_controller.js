import Controller from '../base_controller';

// Same animation as the smooth-scroll library used before: easeOutCubic, 100 ms per 1000 px,
// at most 400 ms. Native smooth scrolling differs a lot between browsers (Chrome: up to 1.5 s).
let frame; // a new scroll cancels the running one, as the library did
function animateScroll(to, done) {
  const from = window.scrollY;
  const distance = to - from;
  const duration = Math.min((Math.abs(distance) / 1000) * 100, 400);
  const start = performance.now();
  const step = (now) => {
    const t = duration ? Math.min(Math.max((now - start) / duration, 0), 1) : 1;
    window.scrollTo(0, Math.floor(from + distance * (1 - (1 - t) ** 3)));
    if (t < 1) frame = requestAnimationFrame(step);
    else done();
  };
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(step);
}

// Year links scroll smoothly to their section without changing the URL.
function smoothScrollToAnchor(e) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab etc.
  const link = e.target.closest('a[href^="#"]');
  const target = link && document.getElementById(decodeURIComponent(link.hash.slice(1)));
  if (!target) return;
  e.preventDefault();
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const to = Math.min(Math.max(target.getBoundingClientRect().top + window.scrollY, 0), max);
  // focus once there, like the library: Safari < 15 ignores preventScroll and would jump
  const focus = () => {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.style.outline = 'none';
    target.focus({ preventScroll: true });
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, to);
    focus();
  } else animateScroll(to, focus);
}

export default class extends Controller {
  static targets = ['range', 'list'];

  ranges;

  initialize() {
    super.initialize();

    if (this.data.get('initialized')) return;
    this.data.set('initialized', '1');

    this.ranges = this.listTargets.map((list) => {
      const numbered = Array.from(list.children).filter((post) =>
        post.querySelector('.podcast-title-number')
      );
      const latest = numbered[0];
      const earliest = numbered[numbered.length - 1];
      return [...new Set([latest, earliest])]
        .map((post) => {
          if (post) return post.querySelector('.podcast-title-number').textContent;
        })
        .filter((s) => s)
        .join(' – ');
    });

    this.rangeTargets.forEach((target, index) => (target.textContent = this.ranges[index]));
  }

  // in connect, not initialize: initialize bails out on pages restored from the navigation cache
  connect() {
    super.connect();
    this.element.addEventListener('click', smoothScrollToAnchor);
  }

  disconnect() {
    super.disconnect();
    this.element.removeEventListener('click', smoothScrollToAnchor);
  }
}
