# Ministry of Mines Forms

Online forms of the Ministry of Mines (registrations, applications and others), with an admin area to build forms,
follow the responses and export them to Excel. Amharic and English.

- **Public page:** `/f/<id>`, a 5-character ID for each form (for example `/f/k7m2x`) — no account, works on phones, answers kept
  on the phone until sent.
- **Admin:** `/login` → Responses, Forms, Users (roles and permissions), Audit Log.

## Parts

| Folder | What |
| --- | --- |
| `backend/` | API: Node 20, Express 5, Sequelize, PostgreSQL |
| `frontend/` | Web app: Next.js 16, React 19, next-auth, next-intl (en/am) |
| `docker-compose.yml` | Database + API + web app |

## Deploy and update (Docker)

On the server, in the project folder:

```bash
./deploy.sh
```

It gets the latest code from GitHub, backs up, builds, restarts and checks the site. The first run makes `.env` with new random
secrets. To publish a change: push it to GitHub, then run `./deploy.sh` on the server.

- The web app listens on `127.0.0.1:FRONTEND_PORT` (3002 on the server); nginx (HTTPS) forwards to it. The API and the database have no
  port on the host.
- On first start the backend creates the tables, the roles and permissions, the first admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`)
  and the volunteer form. Each seed runs only once. Sign in and change the admin password.
- Data is kept in the volumes `mf_pgdata` (database), `mf_storage` (uploaded documents) and `mf_uploads` (profile photos).
  **Never run `docker compose down -v`**: it deletes them.
- `./backup.sh` saves the database and the uploaded files to `backups/` (kept 14 days). They hold personal data: keep them private, and
  keep a copy on another machine.

## Run without Docker (development)

Needs Node 20 and PostgreSQL.

```bash
# backend
cd backend
cp .env.example .env               # set DB_*, JWT_SECRET, ADMIN_*
npx sequelize-cli db:create        # or create the database yourself
npm install
npm run migrate && npm run seed
npm run dev                        # http://localhost:4000/api/health

# frontend (second terminal)
cd frontend
cp .env.example .env.local         # set NEXTAUTH_SECRET
npm install
npm run dev                        # http://localhost:3000
```

Tests: `cd backend && npm test`.

## How it works

- **Forms** have versions: draft → published → retired. Editing makes a new draft; publishing replaces the live version.
  Each response keeps the version it was filled with.
- **Links:** each new form gets its own 5-character ID, without look-alike characters (0/o, 1/i/l). It never changes. The volunteer form's
  old address, `/register/volunteer-professionals`, redirects to its short link.
- **No home page:** the bare address shows "page not found". People need a form's link or QR code; staff sign in at `/login`.
- **Opening and closing:** opens/closes dates (Ethiopia time) on the form page, plus "Close form now". Before opening, the link says when
  the form opens. A closed, switched-off or unpublished form answers "page not found" (404).
- **One response per phone** (the form setting "One response per…"). Phone numbers are stored as +251…; `0911…` and
  `+251911…` count as the same.
- **Files:** each file question sets PDF and/or pictures (JPG/PNG), the number of files and the size (volunteer form: 5 MB).
  Files are checked by their content, not their name. Files uploaded but never sent are deleted after 6 hours.
- **Spam protection:** rate limits per IP, a hidden honeypot field and a minimum fill time (`MIN_FILL_SECONDS`). No CAPTCHA.
- **Roles:** `central_admin` (everything), `response_officer` (see forms, see and export responses),
  `viewer` (see only). Change them in Users → Roles / Permissions.
- **Audit log:** admin changes, Excel exports and document downloads.

## Before going live

- Check the Amharic texts of each form (Forms → the form → Questions / Settings).
- Check the dates of the volunteer form: opens 24 Dec 2026 08:30, closes 30 Dec 2026 17:30 (Ethiopia time).
- Set `FRONTEND_URL` to the real address and use long random values for `JWT_SECRET`, `NEXTAUTH_SECRET` and `DB_PASSWORD`.
- Set the `EMAIL_*` values if "forgot password" emails are wanted.
