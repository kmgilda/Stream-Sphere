# StreamSphere Full Stack Clone

StreamSphere now includes all three upgrades:

- Cookie-based authentication with signup, login, logout, and persistent user data
- Real file uploads for local videos and thumbnails using multipart form data
- Direct watch routes at `/watch/:id` so videos can be opened and refreshed by URL

## Run

```bash
cd /home/kshiteej/youtube-clone-web-app
npm start
```

Open `http://localhost:3000` in your browser.

## Demo account

- Handle: `@kshiteej`
- Password: `demo1234`

## Main features

- Search and category filtering
- Personalized subscriptions and likes per signed-in user
- Comment posting for authenticated users
- Local video publishing to `uploads/videos`
- Optional thumbnail uploads to `uploads/thumbnails`
- Embedded YouTube publishing mode
- Route-aware watch modal that syncs with `/watch/:id`

## Important files

- `server.js`: backend API, auth, sessions, multipart upload handling, and route serving
- `script.js`: frontend state, auth flows, upload handling, and watch-route syncing
- `styles.css`: responsive UI styling for auth, uploads, and watch mode
- `data/db.json`: persisted users, channels, videos, comments, and playlists

## API endpoints

- `GET /api/bootstrap`
- `GET /api/auth/session`
- `POST /api/auth/login`
- `POST /api/auth/signup`
- `POST /api/auth/logout`
- `GET /api/videos`
- `GET /api/videos/:id`
- `POST /api/videos/:id/view`
- `POST /api/videos/:id/like`
- `POST /api/videos/:id/comments`
- `POST /api/channels/:id/subscribe`
- `POST /api/videos/upload`
