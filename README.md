# Vela

Live site: https://cydpixl.github.io/v/

GitHub Pages hosts the frontend. The authenticated API, private media and WebSocket signaling use a separate backend. Firebase retains existing sign-ins. Calls use WebRTC.

## Build

Run `npm ci`, `npm run check`, then `npm run build:github`. Publish the main branch's `/docs` directory. `.env.github` contains only the public API origin. Private credentials, QA accounts and migration exports are excluded from Git.

Apply `worker/schema.sql` and `worker/features.sql` to D1 before deploying the backend. The backend requires Firebase authentication, D1, R2, the existing UserHub/CallRoom Durable Objects, `API_TICKET_SECRET`, and `GIPHY_KEY`. No credentials belong in the frontend bundle.

## What Vela is (2.0)

A focused calling and messaging app: direct messages and group chats (up to 20), friends, voice/video calls with screen sharing, and watching videos together inside a call. The desktop shell, App Store, movies/music libraries, games, shop and creative tools were removed in 2.0.

- **Messaging:** replies, reactions, inline editing, delete, pin, save, forward, copy link, markdown, emoji and GIF picker, drag-and-drop/paste uploads (10 files, resumable), image grids with a zoomable fullscreen viewer, typing indicators, read receipts, drafts, offline outbox.
- **Search:** Ctrl K palette (people, conversations, messages with filters) and an in-conversation search panel; photos/files and pinned panels.
- **Calls:** grid / spotlight / auto layouts, per-tile fullscreen, pin, picture-in-picture (Document PiP when available), expanded mode, browser fullscreen, resizable stage, floating mini player when you leave the chat, per-user volume, device menus, Ctrl+Shift+M / D.
- **Screen share:** choose screen/window/tab, resolution (Source–480p), 15/30/60 fps, motion vs. sharp text, audio; change source or retune quality while live.
- **App:** light/dark/system themes with accent colors, PWA install, app badge, notifications.

Code layout: `src/app.js` (shell, chats, friends), `src/calls-ui.js`, `src/watch-together.js`, `src/settings.js`, `src/ui/*`, `src/styles/app.css`. A few other modules in `src/` (commands, kind-message, games/catalog, etc.) are kept only because the Worker imports them.

Run `npm run qa:ui` for a screenshot walkthrough of the UI against a mocked API (needs Playwright Chromium).

## Verification and limits

The `scripts/qa-*.mjs` browser checks exercise dedicated QA accounts loaded from ignored `.private/qa.json`; they do not contain credentials. Shared playback tests decode the retained video, synchronize play/pause/seek and late joining. Upload checks compare exact stored bytes and verify authenticated/range access. Call tests use real WebRTC with browser capture fixtures.

This remains an independent app with unfinished Discord parity. Server creation/import, Discord identity/game-account linking and statistics, poll/app commands, and the complete Discord moderation/permissions system are not implemented. Mutual-server views reflect stored Vela memberships, not Discord memberships. TURN relay fallback is not configured. Phone handoff is browser-tested; physical iOS/Android behavior still needs device validation. Third-party movie providers depend on their availability and were not verified title-by-title.

Emoji attribution: [Twemoji](https://github.com/jdecked/twemoji), CC-BY 4.0 graphics; emoji-mart metadata, MIT. See `public/emoji/ATTRIBUTION.txt`.

Clipboard screenshots: focus the message box and press Ctrl+V (Cmd+V on macOS). Images use the existing private attachment uploader, show a removable thumbnail, and wait for Send. Text paste is preserved. Up to ten attachments per message; 512 MB per file. Run `npm run test:clipboard` for clipboard extraction and paste-event checks.
