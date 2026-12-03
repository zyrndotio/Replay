# Replay

Replay is a personal memory journal built with Next.js, Kinde, and Convex.

## Local development

1. Install dependencies with `bun install`.
2. Copy `.env.example` to `.env.local` and fill in the values from your Kinde and Convex projects. On Windows PowerShell, run `Copy-Item .env.example .env.local`.
3. Configure the Kinde callback and redirect URLs for your local site, and keep `convex/auth.config.ts`'s Kinde issuer and application ID aligned with your Kinde application. The application ID is the Kinde client ID used to validate the ID token with Convex.
4. Run `bunx convex dev` to connect to your Convex development deployment and sync the schema and functions.
5. Run `bun run dev` and open [http://localhost:3000](http://localhost:3000).

`.env.local` contains credentials and deployment-specific values; it is ignored by Git and must never be committed. Use your own Kinde and Convex projects rather than sharing credentials.

## Features

- Kinde sign-in and sign-up with an authenticated journal dashboard.
- Owner- and space-membership-scoped Convex queries and mutations for memories, favorites, and photos.
- Photo uploads to Convex Storage, with deletion of stored files when a memory or photo is removed.
- Timeline title/category search and exact-date filters, a photo gallery, and favorites.
- Dashboard "On this day" flashbacks with a rotating memory spotlight when no anniversary matches.
- Full-screen photo lightbox with touch swipes, keyboard navigation, zoom, and captions.
- User-created categories, live memory likes, and one-level threaded comments.
- Shared family/team spaces with six-character invites and a five-member limit.
- Account profile, scrapbook decorations, font vibes, cozy color accents, and light/dark/system appearance settings.
- Optional in-app PIN/passkey session lock, plus Kinde account security settings.
- Revocable read-only share links, mobile share targets, and downloadable Polaroid cards.
- Family-friendly text checks and an in-browser NSFWJS photo scan before uploads.
- Responsive navigation, Cmd/Ctrl+K search, desktop N-to-create shortcut, and a warm, scrapbook-inspired visual style.

### Content safety boundary

Text moderation uses a profanity dictionary plus explicit-content term checks. Photo scanning runs locally in the browser with NSFWJS before upload; selected files are not sent to a moderation provider. Both checks are heuristic and can miss or misclassify content, so they are not a substitute for human review or a guarantee of safety.

### In-app lock boundary

The Replay PIN/passkey lock is a browser-session privacy screen. It helps keep the journal out of view when someone steps away, but it does not encrypt Convex records or prevent an already signed-in account/member from querying authorized data. Do not treat it as protection against a compromised browser, account, or API client. Account MFA and login passkeys are managed by Kinde. Public share URLs are bearer links; anyone who has an active link can view that memory until the owner revokes it.
