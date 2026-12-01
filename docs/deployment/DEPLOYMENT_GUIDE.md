# Local Setup & Production Deployment

## Local Setup
1. Provision a PostgreSQL instance (or use AI Studio Cloud SQL) and configure `.env` based on `.env.example`.
2. Configure `firebase-applet-config.json` for your Firebase Auth project (Google Sign-In enabled).
3. Run `npm install`.
4. Push schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts`.
5. Run automated tests: `npm test`.
6. Start dev server: `npm run dev` (serves on `http://localhost:3000`).

## Production Deployment (Docker & Nginx)
- Build image with `infrastructure/docker/Dockerfile` and run via `docker-compose.yml` with `infrastructure/nginx/nginx.conf` configured for WebSocket upgrade headers (`Upgrade` and `Connection: upgrade`) on `/socket.io/`.
- Set `ADMIN_BOOTSTRAP_EMAIL` to your administrator Google email so the first sign-in automatically receives `SUPER_ADMIN`.
