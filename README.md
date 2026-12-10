# UniTube

## Description

UniTube is a full-stack video platform where viewers can discover videos and Shorts, follow channels, and build private playlists. Creators can publish videos, manage their channels, and track views, subscribers, and engagement in Creator Studio.

[Explore UniTube](https://unitube.nigamstudio.com)

## Features

- **Watch and discover.** Browse or search for videos, swipe through Shorts, and switch playback quality when available.
- **Follow and discuss.** Subscribe to channels, get notified when they publish, and join threaded conversations.
- **Build a personal library.** Save videos to Watch Later or private playlists and revisit watch history and liked videos.
- **Publish and track performance.** Upload videos with progress feedback, manage posts and channels, and filter Creator Studio analytics by post or date range.

## Tech Stack

| Technology | How UniTube uses it |
| --- | --- |
| Next.js, React, TypeScript, Tailwind CSS, Redux Toolkit | Next.js and React render the feed and power the watch, library, and Creator Studio pages. Tailwind CSS styles the interface, and Redux Toolkit manages shared client state. TypeScript is used across the frontend and backend. |
| Node.js, Express, MongoDB, Mongoose | Express handles account, content, and analytics requests. MongoDB stores accounts, channels, posts, and viewer activity through Mongoose models. |
| Cloudinary, HLS, hls.js | The browser uploads media directly to Cloudinary using signatures issued by the backend. Cloudinary handles media delivery, and hls.js plays adaptive streams in supported browsers. |
| Firebase Authentication, Resend, JWT | Firebase provides Google sign-in and SMS verification. Resend delivers email verification codes, and UniTube uses signed tokens and HttpOnly cookies for sessions. |
| MongoDB change streams, Server-Sent Events | The backend watches for database changes and streams updates to open pages for notifications and Creator Studio. |
| Redis, BullMQ, WebSockets | When the optional worker is enabled, BullMQ queues video processing in Redis and WebSockets relay job status to the browser. |

## License

[MIT License](LICENSE)
