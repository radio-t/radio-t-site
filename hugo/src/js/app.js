import './sentry';
import './stimulus';
import { startTurbolinks } from './turbolinks';
import { startQuicklink } from './quicklink';

// dev runs without Turbolinks unless VITE_TURBO=1 (`npm run dev:turbo`), so HMR stays simple
if (import.meta.env.PROD || import.meta.env.VITE_TURBO) {
  startTurbolinks();
  startQuicklink();
}
