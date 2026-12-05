// Only what sentry.js uses: import('@sentry/browser') directly would bundle the whole SDK
// (Session Replay, Feedback widget...), about 3x the size.
export { init, captureException } from '@sentry/browser';
