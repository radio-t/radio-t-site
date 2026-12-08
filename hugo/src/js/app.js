import './sentry';
import './stimulus';
import { startNav, onFirstLoad } from './nav';
import { externalLinksInNewTab } from './utils';
import { startQuicklink } from './quicklink';

// dev runs without in-place navigation unless VITE_NAV=1 (`npm run dev:nav`), so HMR stays simple
if (import.meta.env.PROD || import.meta.env.VITE_NAV) {
  startNav();
  document.addEventListener('nav:load', externalLinksInNewTab);
  onFirstLoad();
  startQuicklink();
}
