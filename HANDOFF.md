# النبراس — frontend handoff

Student and dashboard interface for an in-person Arabic tutor platform.
React 19 + Vite + TypeScript + Tailwind 4, built as a static site and served by
Cloudflare Pages.

## Run and build

```
npm install
npm run dev        # local dev server
npm run build      # writes dist/ and nibras-frontend.zip (the Pages upload bundle)
npm run lint       # tsc --noEmit
```

`npm run build` copies the compiled `index.html` into `404.html`, `200.html`,
`_redirects` and the route folders (`admin`, `login`, `register`, `account`,
`onboarding`) so a hard refresh on any route never 404s. The zip at the project
root is the artifact that gets uploaded to Cloudflare Pages.

## Backend

All data goes through one Cloudflare Worker:

```
https://nibras-backend.alnibraas04.workers.dev
```

Configured in `src/services/db.ts` (`API_BASE`). Sign-in returns a signed token
that is kept in `localStorage` under `nibras_auth_token` and sent as
`Authorization: Bearer <token>`; `src/utils/sessionCookie.ts` handles the session
and `src/services/storage.ts` handles uploads through the Worker.

There is no direct database access from the browser. Do not reintroduce raw SQL
calls or a second data endpoint.

## Rules for changes

1. Do not change the visual design or remove any working feature.
2. Do not touch the backend from here. If a change needs a new or edited
   endpoint, write it in `BACKEND-REQUESTS.md` at the root of this project, one
   request per block, with four lines: the path, the method, what is sent, and
   what must come back. The backend side implements it and replies in the same
   file.
3. Keep the app static. No server-side code, no build-time secrets. `server.ts`
   is a leftover from the original Google AI Studio export and is not used in
   production.
4. After changes, run `npm run build` and confirm it completes with no errors.
