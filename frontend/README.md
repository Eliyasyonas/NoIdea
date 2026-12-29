# ARES Frontend

Next.js app for the ARES cloud security platform. It talks to the backend described in
`backend/docs/frontend-api-guide.html`.

> **Detect. Explain. Approve. Verify.** — ARES runs a fixed Checker scan, explains the risk
> with AI (with a deterministic fallback), asks a human to approve one exact firewall change,
> and only claims the fix is verified after a fresh scan reports the port Blocked by firewall.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Backend connection

The browser only calls same-origin `/api/*`. Next.js proxies those requests to `BACKEND_URL`,
which defaults to `http://localhost:8080`. `proxy.ts` strips the browser `Origin` header on
the internal proxy hop so the Spring backend's CORS rules do not reject the forwarded origin.

To target a different backend, create `.env.local` (gitignored):

```bash
BACKEND_URL=http://localhost:8081
```

Restart `npm run dev` after changing it. There is no `NEXT_PUBLIC_API_URL`; the browser never
talks to the backend origin directly.

## The proof flow

1. **Detect** — `POST /api/v1/servers/{serverId}/scans` with the fixed check type
   `network.important-services`. Findings are grouped by service, port and protocol and
   classified by deterministic rules (`lib/risk.ts`).
2. **Explain** — `POST /api/v1/servers/{serverId}/ai/overview` for the exact scan, plus
   `POST /api/v1/servers/{serverId}/ai/chat` for questions grounded in that scan. If AI is
   unavailable, a clearly labelled rule-based summary is shown and the rest of the flow keeps
   working.
3. **Approve** — a fix is only offered when `availableFixTypes` contains `network.block-port`
   and the finding is not already blocked. TCP 443 is never offered a block. The approval
   drawer shows the exact action (for example `Block inbound 22/tcp on <server> using fixed
   Checker Checker-Fix-BlockPort`) and requires an explicit acknowledgement before
   `POST /api/v1/findings/{findingId}/fixes` is sent.
4. **Fix** — `GET /api/v1/fixes/{fixId}` is polled until the Checker reports `completed` or
   `failed`. A completed fix response is never treated as proof.
5. **Verify** — after the fix reports completed, the frontend automatically starts a fresh
   scan. The fix is called "Verified by rescan" only when that new scan reports the matching
   port as Blocked by firewall. Otherwise the before/after panel explains why it is not
   confirmed and offers a retry scan.

A manual "Run another scan" starts a clean flow so stale scan metadata is never shown.

## Authentication and demo mode

- Access is cookie-based: `POST /api/v1/servers` returns a one-time activation `command` and
  sets an HttpOnly cookie bound to that server. The frontend never reads or stores the cookie
  and never persists the activation command (it contains a single-use AWS SSM activation
  credential and is shown once, in memory, with a copy button and expiry countdown).
- Registering a server requires the backend to have AWS Systems Manager activation configured
  (`ares.aws.ssm-activation-role` and AWS credentials).
- If the backend enables demo mode (`ares.demo.enabled=true` with `ares.demo.managed-node-id`),
  the "Connect demo server" button on the connection screen calls `POST /api/v1/demo/server`
  to attach the preconfigured `ares-dummy` demo node without AWS registration.
- If the browser's access cookie becomes invalid (404 on list/scan calls), the app returns to
  the connection screen with an "access expired" notice.

## Structure

- `app/page.tsx` — session/access bootstrap (loading, backend error, connect, workspace).
- `app/layout.tsx`, `app/globals.css` — shell, theme tokens, animation keyframes.
- `components/workspace.tsx` — proof-flow orchestration, polling, shortcuts, state.
- `components/` — `command-bar`, `proof-timeline`, `risk-hero`, `priority-finding`,
  `findings-table`, `ai-review`, `ask-ares`, `fix-approval-drawer`, `verification-panel`,
  `activity-log`, `register-server`, plus `server-core`, `socket-flow`, `ui`, `icons`.
- `lib/api.ts` — typed same-origin API client and error descriptions.
- `lib/risk.ts` — deterministic classification, grouping, headlines, verification compare.
- `lib/proof.ts`, `lib/chat.ts`, `lib/format.ts` — flow phases, chat payload limits, formatting.
- `proxy.ts`, `next.config.ts` — same-origin proxy to `BACKEND_URL`.

## Keyboard shortcuts

- `R` — run a security scan (when idle and the server is online).
- `?` — focus Ask ARES (or open its sheet on small screens).
- `Esc` — close the fix drawer / Ask ARES sheet (drawer is locked while a fix or verification
  is running).

## Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```
