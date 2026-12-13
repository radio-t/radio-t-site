import Controller from '../base_controller';
import { fetchJSON } from '../http-get';

const limit = 30;

// Calls fn once, the first time el enters the viewport (was lozad). Like lozad, marks el with
// data-loaded: a page restored from the navigation cache keeps its avatars instead of reloading.
function onceVisible(el, fn) {
  if (el.getAttribute('data-loaded') === 'true') return;
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting || e.intersectionRatio > 0)) return;
    observer.disconnect();
    el.setAttribute('data-loaded', 'true');
    fn();
  });
  observer.observe(el);
}

// Resolves when the image has loaded or failed (was imagesloaded with `background`).
function imageSettled(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = resolve;
    img.src = src;
  });
}

export default class extends Controller {
  connect() {
    super.connect();
    onceVisible(this.element, async () => {
      this.element.classList.add('loaded');
      let data;
      try {
        data = await this.getComments();
      } catch (e) {
        // remark42 unreachable: no avatars, and the next visit to the page tries again
        this.element.classList.remove('loaded');
        this.element.removeAttribute('data-loaded');
        return;
      }
      const pictures = [
        ...new Set((data?.comments ?? []).map((c) => c?.user?.picture).filter(Boolean)),
      ].reverse();
      this.element.innerHTML = '';
      pictures.slice(0, limit).forEach((picture, index) => {
        if (!picture) return;
        const div = document.createElement('DIV');
        div.style.backgroundImage = `url('${picture}')`;
        div.classList.add('comments-counter-avatars-item');
        div.style.transitionDelay = `${(limit - index) * 20}ms`;
        this.element.appendChild(div);
      });
      // todo limit waiting time before showing images
      await Promise.all(pictures.slice(0, limit).map(imageSettled));
      this.reflow();
      this.element.classList.remove('loaded');
    });
  }

  async getComments() {
    const url = this.data.get('url');

    return fetchJSON(
      `https://remark42.radio-t.com/api/v1/find?url=https://radio-t.com${url}&sort=-time&site=radiot&view=user`
    );
  }
}
