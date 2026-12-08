# UniTube

UniTube is a full-stack video platform for watching videos and Shorts, publishing from channels, and tracking creator activity.

[Open UniTube](https://unitube.nigamstudio.com) · [Run locally](#run-locally) · [Environment variables](#environment-variables) · [API reference](#api-reference)

## Features

| Area | What you can do |
| --- | --- |
| 🎬 **Watch** | Browse and search videos, swipe through Shorts, and switch HLS playback quality. |
| 💬 **Interact** | Subscribe to channels, like or dislike posts and comments, and join threaded discussions. |
| 🔔 **Notifications** | Receive new-post notifications from subscribed channels and see unread indicators in the sidebar. |
| 📚 **Library** | Save posts to Watch Later or private playlists, revisit Watch History and Liked Videos, and manage your videos and channels. |
| ✍️ **Publish** | Upload to Cloudinary with progress feedback, generate a fallback thumbnail, and edit post and channel details. |
| 📊 **Creator Studio** | Track views, subscribers, and engagement. Filter by post, type, or date range, switch chart types, and expand paginated recent activity. |
| 🔐 **Account** | Sign in with email/password or Google, verify signup details, reset a password, and edit your profile and settings. |

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Redux Toolkit, Tailwind CSS, hls.js |
| API and data | Express, TypeScript, MongoDB, Mongoose |
| Media | Cloudinary for direct uploads, thumbnails, and adaptive HLS playback |
| Verification | Firebase Authentication for SMS and Google, Resend for email OTP |
| Realtime and jobs | Server-sent events for notifications and Studio updates, Redis and BullMQ for optional background video processing |

```text
UniTube/
├── frontend/     Next.js app, same-origin API routes, and UI
├── backend/      Express API, MongoDB models, and media worker
└── LICENSE      MIT license
```

## Run locally

Use **Node.js 24.12+**, npm, and **MongoDB Atlas or a local MongoDB replica set**. Transactions and MongoDB change streams are used for writes and realtime updates.

1. From the repository root, install dependencies.

   ```bash
   npm --prefix backend ci
   npm --prefix frontend ci
   ```

2. Copy [`backend/.env.example`](backend/.env.example) to `backend/.env` and [`frontend/.env.example`](frontend/.env.example) to `frontend/.env.local`. Set your MongoDB URI and two distinct JWT secrets. Add the provider settings for the features you want to run.
3. Start the API and web app in separate terminals from the repository root.

   ```bash
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```

4. Open [the frontend on port 3000](http://localhost:3000). The API defaults to port 5003, with a [database readiness endpoint](http://localhost:5003/health/ready).

## Environment variables

The example files contain the full variable list and safe placeholders.

| Location | Variables | Purpose |
| --- | --- | --- |
| Backend | `DB_STRING`, `ACCESS_TOKEN_KEY`, `REFRESH_TOKEN_KEY` | MongoDB connection and signed sessions |
| Backend | `PORT`, `FRONTEND_HOST`, `PROJECT_NAME` | API listener, CORS allowlist, and the media-folder and queue prefix |
| Backend | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Signed direct uploads and server-side asset verification |
| Backend | `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON` | Firebase Admin credentials and project |
| Backend | `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `EMAIL_OTP_SECRET` | Email OTP delivery and code hashing |
| Backend | `REDIS_URL` | Optional background video processing |
| Frontend | `NEXT_PUBLIC_BACKEND_HOST` | Browser-visible API host, including legacy media URLs |
| Frontend | `BACKEND_INTERNAL_URL`, `FRONTEND_ORIGIN` | Server-to-server API address and public frontend origin for reverse-proxy deployments |
| Frontend | `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase web client configuration |

Keep service account JSON files, API secrets, and OTP secrets in backend configuration. Set frontend `NEXT_PUBLIC_*` values before building the frontend.

### Firebase and email setup

1. Enable **Phone** and **Google** in Firebase Authentication. Configure authorized domains, SMS regions, and billing for real SMS. Use an authorized HTTPS dev or staging host for web phone authentication. The app currently accepts Indian mobile numbers with the `+91` country code. [Firebase phone setup](https://firebase.google.com/docs/auth/web/phone-auth) · [Firebase Google setup](https://firebase.google.com/docs/auth/web/google-signin)
2. Add the Firebase web settings to the frontend and configure Firebase Admin for the same project in the backend. A service account file path is resolved from the backend process's working directory. [Firebase Admin setup](https://firebase.google.com/docs/admin/setup)
3. Set your Resend API key and sender on a verified domain. Generate a separate random `EMAIL_OTP_SECRET` for the backend. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)

Password signup verifies both email and mobile. Google signup uses the verified Google email, then collects missing profile details and verifies mobile. Existing password accounts can link a matching Google account by confirming their UniTube password. Password reset uses SMS when a mobile number is on file and email OTP for older accounts without a number. A successful reset revokes the previous UniTube session.

### Media and background processing

- The API signs uploads, the browser sends files directly to Cloudinary, and the API verifies the resulting assets before saving a post.
- Post media is grouped under `PROJECT_NAME/post upload/<user-id>/<post-type>`. Profile and channel images have their own folders under the same project prefix.
- When `REDIS_URL` is set, start a worker alongside the API. The API and worker use the same Redis, MongoDB, and shared `backend/uploads` folder for local files. Use Redis with the `noeviction` policy for queue workloads.

  ```bash
  npm --prefix backend run worker
  ```

- With Redis unset, video processing runs inline. For queued uploads, the frontend uses `/ws/video-jobs` with a polling fallback.
- Keep `backend/uploads` when migrating older posts that still reference local files. Token-protected HLS delivery is on hold while the project uses Cloudinary's Free plan.

## Production

Build and start each app from the repository root.

```bash
npm --prefix backend run build
npm --prefix frontend run build

# Run these in separate processes.
npm --prefix backend start
npm --prefix frontend start
```

- Set `NODE_ENV=production` for the API and serve the site over HTTPS. The browser uses HttpOnly session cookies. The frontend renews the 15-minute access token using the seven-day refresh session.
- Set `FRONTEND_ORIGIN` on the **Next.js server** to the public frontend origin when a reverse proxy rewrites the upstream address. Set `FRONTEND_HOST` separately on **Express** for its CORS allowlist.
- Preserve streaming responses for `/api/backend/notifications/events` and allow WebSocket upgrades at `/ws/video-jobs` when using the upload worker.
- Apply MongoDB indexes before routing traffic if automatic index creation is disabled. Add ingress rate limits for login, account verification, password reset, and upload signing.

## API reference

These are Express routes. Browser code uses the same-origin Next.js routes under `/api/auth` or `/api/backend`. Protected Express routes accept an `Authorization: Bearer <access-token>` header.

| Area | Method and path | Purpose |
| --- | --- | --- |
| Account | `POST /register`, `POST /login`, `POST /google_login` | Register or sign in |
| Recovery | `POST /email_code`, `POST /forgot_password` | Request an email OTP and submit password reset proof |
| Session | `GET /session`, `GET /refresh`, `POST /logout` | Read, renew, or revoke a session |
| Profile | `PATCH /profile`, `PATCH /profile/picture`, `GET /settings`, `PATCH /settings` | Update personal details, photos, and history preferences |
| Channels | `GET /my_channels`, `GET /channel/:handler`, `GET /validatehandler/:handler` | List owned channels, open a channel, and check its handle |
| Channel management | `POST /create_channel`, `PATCH /update_channel/:id`, `DELETE /delete_channel/:id`, `PATCH /new_subscriber/:id` | Manage channels and toggle subscriptions |
| Posts | `GET /posts`, `GET /post/:id`, `POST /create_post`, `PATCH /post/:id`, `DELETE /post/:id` | Browse, publish, edit, or delete posts |
| Playback | `POST /post/:id/view/start`, `POST /post/:id/view` | Issue playback tickets and count qualifying views |
| Media | `POST /media/sign`, `GET /post-jobs/:id` | Sign direct uploads and check processing status |
| Reactions | `PATCH /like/:id`, `PATCH /dislike/:id`, `PATCH /clike/:id`, `PATCH /cdislike/:id` | Toggle reactions on posts or comments |
| Comments | `GET /comment/:id`, `POST /comment/:id`, `PATCH /comment/:id`, `DELETE /comment/:id` | Read or add comments by post ID, or edit and delete by comment ID |
| Notifications | `GET /notifications`, `GET /notifications/events`, `PATCH /notifications/read` | View, subscribe to, or mark notifications as read |
| Library | `GET /library/:section`, `GET /library/playlists`, `GET /library/options/:postId` | Browse saved posts and playlists |
| Library management | `POST /library/playlists`, `PATCH /library/playlists/:playlistId`, `DELETE /library/playlists/:playlistId` | Create, rename, and delete private playlists |
| Saved posts | `PUT /library/watch-later/:postId`, `PUT /library/playlists/:playlistId/posts/:postId`, `DELETE /library/history`, `DELETE /library/history/:postId` | Save posts or remove history |
| Creator Studio | `GET /creator/dashboard` | Fetch analytics, filtered by channel, post, type, or date range |

## Tests

```bash
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run typecheck
```

## License

UniTube is available under the [MIT License](LICENSE).

## GitHub About website

The [repository About config](.github/repository-about.json) stores the deployment link. To enable syncing, create a fine-grained GitHub token scoped to this repository with **Administration: Read and write** and save it in **Settings → Secrets and variables → Actions** as `REPO_ABOUT_TOKEN`. Future edits to the config on the default branch update the **Website** in the repository's About panel. You can also run **Sync repository About** manually from Actions. [GitHub repository settings API](https://docs.github.com/en/rest/repos/repos#update-a-repository)
