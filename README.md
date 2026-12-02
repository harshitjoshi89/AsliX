# AsliX — full-stack Vercel application

A Next.js App Router + React application for explainable message and URL analysis. This replaces the earlier HTML-only prototype. It includes real server routes, six application views, user-controlled persistence and optional authenticated cloud integrations.

## Start locally

Install Node.js 22 or later. In this folder:

```sh
npm install
npm run check
npm run dev
```

Open http://localhost:3000. For a production build: `npm run build`, then `npm start`.

The base application works without any environment variables. After the first successful install, commit the generated package-lock.json. Dependency installation and Next.js compilation could not be executed in the creation environment because access to the npm registry was blocked. See VALIDATION.md for exact coverage.

## Included features

| Section             | Features                                                                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard           | Actual scan counts, concern distribution chart, recent analyses, sample scenarios                                                             |
| Analyzer            | SMS/email/WhatsApp source, automatic or selected claimed brand, hostname parsing, CDA evidence, weighted risk signals, uncertainty and advice |
| Reports             | Link-by-link inspection, positive and negative evidence, rule contributions, JSON download, print/PDF                                         |
| Batch scan          | Up to 25 messages, TXT import, per-row errors, CSV export, individual reports                                                                 |
| History             | Search messages/brands/hosts, filter concern, view reports, delete individual/all results, CSV export                                         |
| Learning center     | Four lessons with interactive quizzes and corrective feedback                                                                                 |
| Settings            | Dark mode, optional saved history, integration status, optional email sign-up/sign-in/sign-out                                                |
| Backend             | Validated single and batch scan routes, request-size limits, same-origin browser checks, status route                                         |
| Optional cloud      | Supabase authentication, Postgres scan storage, per-user row-level security                                                                   |
| Optional reputation | Authenticated VirusTotal existing-report lookups with database-backed daily quotas                                                            |

## Deploy on Vercel

1. Create a GitHub repository and upload this folder's contents **with package.json at the root**. Do not upload .env.local or node_modules.
2. In [Vercel](https://vercel.com/new), import that repository.
3. Select **Next.js**. Keep the default build command (`npm run build`) and output settings. Use Node.js 22 or later supported by your Vercel project.
4. Deploy. The basic application needs no environment variables.
5. Add optional integrations below, then redeploy. NEXT_PUBLIC values are embedded during the build.

The included vercel.json selects the Next.js framework. This archive is source code, not a prebuilt bundle. Vercel installs dependencies and builds it. [Official Next.js deployment guide](https://vercel.com/docs/frameworks/full-stack/nextjs).

## Optional accounts and cloud history

1. Create a Supabase project and enable email/password authentication.
2. Run `supabase/schema.sql` once in its SQL Editor. It creates scans, RLS policies, and a reputation quota function. Policies intentionally allow only SELECT/INSERT/DELETE on a user's own scans.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel. Use the public anon/publishable client key, never a service-role key.
4. Set the project's Site URL and allowed redirect URLs to your deployed site in Supabase Auth settings. Configure email confirmation to suit your project and use Supabase's email delivery configuration.
5. Redeploy, create an account in Settings, confirm your email if required, and sign in.
6. Enable **Save future scan history** in Settings. Cloud persistence is opt-in. Guest records are not uploaded or merged automatically.

Accounts are optional; without these values the UI explicitly shows guest mode. Sign-in includes a forgot-password flow; recovery links return to Settings, where the user sets a new password. Allow your exact `/settings` URL in Supabase Auth redirect settings. Email delivery, database setup and live authentication require your project and have not been verified here. Saving resets to off when switching between guest and account identities; enable it again for the chosen workspace.

## Optional external reputation

1. Complete Supabase setup above (external lookups require a verified session).
2. Add `VIRUSTOTAL_API_KEY` as a **server-only** Vercel variable and redeploy.
3. In Analyzer, explicitly enable the reputation checkbox for each scan as desired.

The app fetches existing reports from a fixed VirusTotal API host. It never visits submitted websites or submits URLs for a new scan. Up to three URL paths per request are sent to VirusTotal; URLs containing userinfo, query strings or fragments are skipped to reduce secret exposure. The authenticated account receives three external requests/day through an atomic database function. Provider-wide rate limits and outages are reported, not mistaken for a clean result. Provider detections are shown separately from the CDA score. Review the provider's API terms and configure Vercel firewall limits before opening a public high-traffic deployment.

## Data handling

- Single and batch analysis send message text to your application's server. They do not send it to an LLM or a third-party service.
- History defaults to memory only. Reloading loses unsaved scans.
- Opted-in guest history is stored on the current browser; opted-in account history is stored in Supabase. Turning saving off does not erase prior records; use History → Clear history.
- The app does not log message content. Hosting providers can retain request metadata according to their settings.
- Password handling is delegated to Supabase Auth. No passwords or server keys are written to the database by this app.
- Auth tokens are managed by the official Supabase client. Do not embed the app in untrusted pages; frame protection is enabled.

## What the engine actually does

Brand extraction uses a small registry. Hostname comparison uses exact names and dot boundaries. Rules detect brand/domain mismatches, requests for sensitive information, urgency, reward/payment combinations, software requests, URL userinfo, encoded international hosts, raw IP hosts, shorteners and HTTP. Scores are capped sums of rule weights, **not probabilities or verified scam classifications**. Every message remains unverified even if no rules fire.

This is a functioning full-stack application with a rule-based analysis baseline. It does not yet contain a trained ML model, OCR, live page crawling, sender authentication or calibrated accuracy claims. English rules can miss other languages and complex negation. Domain references are limited and can be stale; a mismatch may be a genuine unlisted partner.

## Research next stage

Build a licensed labelled dataset with message, claimed brand, link relationship, action and outcome annotations. Deduplicate before splitting. Compare a text-only classifier with CDA features on held-out data using precision/recall/F1, false-positive rate and calibration. Add the trained model behind `/api/analyze` after evaluation; do not convert heuristic scores to fake confidence percentages.

## Source layout

```text
app/                  Next.js routes, styles and API handlers
components/           Persistent application shell, reports, SVG icons
lib/analyzer.mjs      Pure CDA engine
lib/api.mjs           Request validation and bounded body reader
lib/reputation.mjs    Fixed-host external report client
lib/catalog.mjs       Brand references, sample inputs, lessons
lib/export.mjs        JSON/CSV helpers with spreadsheet formula protection
supabase/schema.sql  User-isolated storage and lookup quota
tests/                Dependency-free engine/API/privacy tests
```

No paid service is required for the base application. Vercel and optional service billing/limits depend on your accounts.
