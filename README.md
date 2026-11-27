# Al-Nibras — Frontend

The student and dashboard interface for **النبراس**, an in-person tutor platform
for secondary-school teachers.

## Deployment

Static build, uploaded to Cloudflare Pages as a zip. Pages serves the files
directly, so page loads never touch the Worker's request budget.

## Talking to the API

All data comes from the backend Worker. The API base URL lives in one config
value so it can be swapped per teacher deployment.

## Current state

Started in Google AI Studio. About 67 of 90 UI steps are done, with data mocked
inside the HTML. Those mocks are being replaced by real API calls.

## Notes

- Cookies are set on `.core.kz.ci` (or the teacher's domain), first-party and
  same-site, so no CORS handling is needed for credentials.
- Session state is read from the JWT cookie locally; the app does not re-check
  auth on every page load.
