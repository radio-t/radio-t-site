import { test, expect, settle } from '../support/fixtures';

// Sentry is loaded lazily on the first error (src/js/sentry.js) and then reports it.
test('first error lazy-loads sentry and reports it', async ({ page, context }) => {
  const envelopes: string[] = [];
  // registered after the global stub, so it takes precedence for sentry hosts
  await context.route(/^https:\/\/[^/]*sentry\.io\//, (route) => {
    envelopes.push(route.request().postData() ?? '');
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  const chunk = page.waitForRequest(/\/build\/vendor~sentry[-.][^/]*js/);

  await page.goto('/');
  await settle(page);
  // a synthetic ErrorEvent reaches the window listener without a real uncaught error
  await page.evaluate(() =>
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('e2e sentry probe') }))
  );
  await chunk;
  await expect.poll(() => envelopes.join('\n')).toContain('e2e sentry probe');
});
