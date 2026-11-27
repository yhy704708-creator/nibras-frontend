# Al-Nibras — Frontend

The student and dashboard interface for **النبراس**, an in-person tutor platform
for secondary-school teachers.

Imported from a Google AI Studio export (React 19 + Vite + TypeScript + Tailwind 4).
`README.aistudio.md` is the original export readme.

## Deployment

Static build, uploaded to Cloudflare Pages as a zip of `dist/`. Pages serves the
files directly, so page loads never touch the Worker's request budget.

```
npm install
npm run build     # produces dist/ and the deploy bundle
```

## Known issues in the imported baseline

- Data access goes straight from the browser to a Worker that executes raw SQL.
  Replaced by a real API.
- Passwords are stored in plaintext and compared client-side.
- The session is an unsigned cookie holding the student id.
- `public/*.zip` are published with the site; they must not ship.
- The PWA service worker caches aggressively and interferes with iteration.
