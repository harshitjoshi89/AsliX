# Validation and deployment checklist

## Automated coverage

During creation: **44 tests passed**, covering the analysis engine, actual single/batch/status route handlers, history helpers and mocked reputation integration. **17 JavaScript/JSX modules passed parser validation.** These checks are not a successful Next.js production build or a browser test.

Run `npm test` with Node.js 22+. Tests use Node's built-in runner and do not require npm packages. They cover hostname boundaries, embedded credentials, brand extraction, false-positive prevention for simple advice, multi-link consistency, encoded domains, score caps, batch partial errors, request type and body limits, cross-origin handling, CSV formula protection and reputation privacy/failure modes. Mocked reputation tests do not establish live API availability.

## Checks still requiring an installed environment

- `npm install` and `npm run build`: blocked here by DNS/network access to registry.npmjs.org. No successful Next.js build is claimed.
- Browser interaction/layout checks at desktop and mobile sizes: not performed without an installed app server.
- Live Supabase registration, email confirmation, sign-in and RLS isolation: require your Supabase project.
- Live VirusTotal response and provider quotas: require your server API key and authenticated account.

## Acceptance checks after deployment

1. Open each of the six navigation sections, then refresh the URL. No route should return a missing page.
2. Scan the account impersonation example. Inspect the actual host and weighted signals. Scan the matching-domain example: it must remain unverified, not “safe”.
3. Change to a blank input; the analyze button must disable. Submit the sample batch; inspect a report and export the CSV.
4. Search/filter History; delete one item and then cancel a clear-all dialog. Confirm no data was deleted on cancellation.
5. Export JSON and use Print / PDF. Links in reports must remain non-clickable text.
6. Toggle dark mode and reload. With history saving disabled, new unsaved records disappear on reload. With saving enabled, records remain in that browser.
7. With Supabase configured, create two test accounts. Verify one user cannot query or delete another user's rows. Guest history must not be automatically uploaded.
8. Enable external lookup as an authenticated user. Confirm URLs with query tokens are skipped. Exceed the three daily requests; the backend should reject further external lookup requests while standard analysis remains usable.
9. Verify mobile navigation, keyboard focus, error announcements, destructive confirmation and all form labels.

These are application acceptance checks, not phishing-detection accuracy evidence.
