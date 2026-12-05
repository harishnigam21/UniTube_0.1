# UniTube frontend

The frontend uses the Next.js App Router, React, and TypeScript. Install and start it from this directory.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The Express backend runs separately. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_BACKEND_HOST` if the API address differs from the local default.

## Server-rendered feed

Next.js restores the user from its HttpOnly session cookie on each full page render and shares that result with the server-rendered feed. The account profile initializes Redux, while the refresh cookie and server-issued access token stay out of the rendered page.

Sign-in and sign-out pass through the Next.js frontend origin so Next.js can read the session cookie even when Express uses a separate hostname. If you signed in before this change and the cookie exists only on the Express hostname, sign in once again. Set the optional server-only `BACKEND_INTERNAL_URL` if Next.js needs a different network address to reach Express.

There is no browser session bootstrap call. If a protected browser request later needs to renew its access token, the client uses the same-origin auth route and retries the request once.

## Branding

Add these public variables to `frontend/.env.local` or `frontend/.env`.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | Brand name in the header, account pages, and browser title. Defaults to UniTube. |
| `NEXT_PUBLIC_APP_DESCRIPTION` | Page metadata description. |
| `NEXT_PUBLIC_APP_LOGO_URL` | Optional URL or public-directory path, such as `/brand/logo.png`. Leave empty to use the built-in play mark. |
| `NEXT_PUBLIC_APP_ICON_URL` | Optional favicon URL or public-directory path. Defaults to `/favicon.ico`. |
| `NEXT_PUBLIC_BACKEND_HOST` | Base URL of the Express API. |

Restart the development server after changing these values. Rebuild in production because Next.js embeds public variables at build time.

## Production

Set `NEXT_PUBLIC_BACKEND_HOST` before running `npm run build`. Use the HTTPS API URL reachable by visitors' browsers for a public deployment. Set `BACKEND_INTERNAL_URL` on the Next.js server only if it needs a different address for SSR, same-origin auth, or thumbnail requests.

Run `npm start` to serve the production build. Run `npm run typecheck` to check types independently.
