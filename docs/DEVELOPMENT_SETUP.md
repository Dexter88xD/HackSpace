# HackSpace Development Setup

This guide covers local development with Docker Compose, PostgreSQL, the development seed data and the repository's Makefile commands. Coding conventions and review rules live in [Development Guidelines](./DEVELOPMENT_GUIDELINES.md).

## 1. Prerequisites

- Docker Engine with the Docker Compose v2 plugin (`docker compose`).
- GNU Make.
- Git and access to the HackSpace repository.

Application dependencies are installed inside the Docker containers. A local Node.js or Python installation is not required for the documented Makefile workflow.

## 2. Configure the environment

HackSpace uses **one local environment file**, `.env` at the repository root, and one committed template, `.env.example`. From the repository root:

```bash
cp .env.example .env
```

Configure `POSTGRES_PASSWORD`, `JWT_SECRET`, `RESET_TOKEN_SECRET`, `MINIO_ROOT_PASSWORD`, and a separate `MINIO_SECRET_KEY` in the root `.env`. `RESET_TOKEN_SECRET` is required for password resets and must differ from `JWT_SECRET`; generate both secrets with `openssl rand -hex 32`. Generate the application storage secret with `openssl rand -hex 32`; `MINIO_ACCESS_KEY` defaults to `hackspace-backend` in the template and must differ from `MINIO_ROOT_USER`. Add `MAIL_USER` and `MAIL_PASS` there when testing email verification, and fill in the relevant OAuth credentials if needed. The frontend sends requests through the same-origin `/api` path. Set `FRONTEND_URL` to the browser-facing application origin for backend OAuth redirects; the example uses `https://localhost:8443`.

**Do not create** `backend/.env` or `frontend/.env` for the Compose workflow. If you already have those files, first copy any still-needed values into the root `.env`, then delete the redundant local files. Remove the tracked `backend/.env.example` and `frontend/.env.example` templates as part of this consolidation PR after transferring all required example variables into the root `.env.example`.

The Makefile provides `--env-file .env` to Docker Compose. Compose uses it to resolve `${...}` expressions in `docker-compose.yml`. The backend receives only the explicitly listed application settings; MinIO root credentials are supplied only to the storage server and provisioning service. The frontend does not receive the root `.env`; its API client uses the same-origin `/api` path. Never put a secret in a `VITE_` variable: Vite can expose these values in client-side code.

These instructions cover the **Docker Compose workflow**. Starting NestJS or Vite directly outside Docker may require loading the root `.env` into that process separately.

The seed runner only runs in a development environment. To use it, configure the root `.env` with:

```dotenv
NODE_ENV=development
SEED_DEV_DATA=true
SEED_EXPECTED_DB=transcendence
SEED_ADMIN_PASSWORD=<development-password-of-at-least-12-characters>
SEED_USER_PASSWORD=<development-password-of-at-least-12-characters>
```

`SEED_EXPECTED_DB` must exactly match `POSTGRES_DB`; the seed runner also checks the database host and rejects names that look like staging or production databases. Use development-only credentials. **Never commit the local `.env` or any secrets.**

## 3. Start HackSpace

```bash
make up
make ps
```

`make up` builds and starts the currently configured Docker Compose stack. The local application endpoints in the checked-in Compose configuration are:

| Service    | Local address           |
| ---------- | ----------------------- |
| Application (Caddy) | `https://localhost:8443` |
| HTTP redirect (Caddy) | `http://localhost:8080` |
| Frontend (direct)   | `http://localhost:5173` |
| Backend (direct)    | `http://localhost:3000` |
| PostgreSQL | `localhost:5432`        |
| Adminer    | `http://localhost:8081` |

The Caddy endpoint is the normal browser entry point. Its locally generated certificate may require accepting a browser warning. The direct frontend and backend addresses are for development diagnostics. Other enabled services and ports are defined in `docker-compose.yml`.

Compose binds the direct backend port to loopback and routes Caddy through a private bridge. Nest trusts the configured Caddy address on that bridge to resolve the caller's IP for public API rate limits. If the default subnet overlaps an existing network, set `CADDY_BACKEND_PROXY_SUBNET`, `CADDY_BACKEND_PROXY_IP`, and `BACKEND_PROXY_IP` together in `.env`. For a standalone backend, leave `TRUSTED_PROXY_IP` unset to use the socket address, or set it to the exact address of the trusted reverse proxy.

### Private MinIO storage

`make storage` starts PostgreSQL, MinIO, and `minio-init`. Provisioning uses the pinned MinIO image and administrator credentials to create private application buckets and attach the restricted backend policy. The backend starts only after provisioning exits successfully. Repeating provisioning preserves existing objects.

Use `https://minio.localhost:8443` for the S3 API and `https://console.minio.localhost:8443` for administrative console access. Ports 9000/9001 are not exposed directly. The backend uses `http://minio:9000` on the Docker network with `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY`. Do not reuse root credentials for the application. Avatar images load through the app's own authenticated endpoint; direct signed URL downloads require trusting Caddy's CA for the MinIO hostname.

To rotate the application secret, update `MINIO_SECRET_KEY` in the ignored root `.env`, then run:

```bash
docker compose up -d minio
docker compose run --rm minio-init
docker compose up -d --force-recreate backend
```

Provisioning updates the existing account secret and policy; existing signed URLs using the old secret will stop working. To change the access-key identity, provision the new one, restart the backend, then remove the old identity through the administrator console. Never print or commit credentials. Root credentials are separate: rotate them by updating `.env`, recreating `minio`, rerunning provisioning, and recreating the backend.

If provisioning fails, inspect `docker compose logs minio-init`, correct the credentials, and rerun `docker compose run --rm minio-init` before starting the backend. If a bucket is missing or the application is denied access, the backend intentionally fails startup instead of using root credentials. Do not remove volumes to recover from a credential or provisioning error. Bucket definitions in the provisioning script/policy must be updated together with `FileBucket` when adding buckets.

Dollar signs in dotenv secrets must be quoted with single quotes to prevent Compose interpolation. Do not use `docker compose config` without `--quiet` when sharing diagnostics: expanded configuration can contain credentials.

### Chat/WebSocket diagnostics

Team and private chat, plus online presence, use the Caddy HTTPS origin for Socket.IO. The frontend connects to the `/chat` namespace and the Caddy configuration proxies the underlying Socket.IO transport path `/socket.io/*` to the backend.

When diagnosing chat connectivity:

1. Open the application through `https://localhost:8443`, not only the direct Vite URL, when testing the normal development setup.
2. Accept/trust the local Caddy certificate in the browser if prompted.
3. Confirm that the browser Network panel shows a Socket.IO/WebSocket connection under `/socket.io/`.
4. Check the browser console for `connect_error` messages.
5. Check backend logs for connection, authentication or gateway errors.
6. Confirm that the authenticated browser has an `accessToken` cookie; the Socket.IO client uses `withCredentials: true`.

A successful namespace connection does not by itself authorize a chat room. The client must successfully emit `join-chat` for the room, after which `send-message` and `new-message` operate on `chat:<chatRoomId>`. The user must be a current team member for a team room or an existing member of a private room.

For container status and logs:

```bash
make ps
make logs
```

`make logs` follows all container logs; use `Ctrl+C` to stop following them.

## 4. Apply migrations and seed development data

Run migrations **before** the seed script:

```bash
make migration
make seed
```

The seed currently creates, on an empty migrated database:

- Seven verified development accounts: `dev_admin`, `dev_user` and `dev_user_1` through `dev_user_5`.
- A profile for each account.
- 100 catalogue skills and five skill assignments for each numbered development user (25 assignments in total).
- 200 sample hackathons, their settings and scheduled phases (1,000 phases in total).

The administrator account uses `SEED_ADMIN_PASSWORD`; the other accounts use `SEED_USER_PASSWORD`. The seed transaction runs users, skills and hackathons in order. Reruns are designed to fill missing seeded records rather than replace existing data, but conflicting accounts or roles cause the transaction to fail.

To access the PostgreSQL command-line client through Docker:

```bash
make db
```

## 5. Common development commands

Run Makefile targets from the **repository root**.

| Command                    | Behaviour                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `make help`                | Show the available targets                                                                                                                |
| `make up`                  | Build and start the configured Compose stack                                                                                              |
| `make down`                | Stop and remove Compose containers without deliberately removing the database volume                                                      |
| `make start` / `make stop` | Start or stop existing containers                                                                                                         |
| `make re`                  | Bring the stack down, then rebuild and restart it                                                                                         |
| `make ps`                  | Show container status                                                                                                                     |
| `make logs`                | Follow Compose logs                                                                                                                       |
| `make storage`             | Start PostgreSQL and provision private MinIO storage                                                                                      |
| `make backend`             | Start the backend and its configured Compose dependencies                                                                                 |
| `make frontend`            | Start the frontend and PostgreSQL                                                                                                         |
| `make db`                  | Open a PostgreSQL command-line session                                                                                                    |
| `make migration`           | Apply TypeORM migrations                                                                                                                  |
| `make migration-generate name=<Name>` | Generate a migration from the differences between entities and the database (run `make migration` first) |
| `make seed`                | Run the development seed script                                                                                                           |
| `make db-reset`            | **Destructive:** stop the active Compose stack and remove only its `db_data` PostgreSQL volume (selected using project and volume labels) |
| `make clean-volumes`       | **Destructive:** stop the stack and delete **all** its volumes: PostgreSQL data, MinIO files and Caddy certificates |
| `make lint`                | Check backend and frontend with ESLint                                                                                                    |
| `make lint-fix`            | Apply supported ESLint fixes to both applications                                                                                         |
| `make typecheck`           | Check backend and frontend application TypeScript                                                                                         |
| `make build`               | Run the NestJS and Vite application builds                                                                                                |
| `make build-images`        | Build Docker images, **not** application bundles                                                                                          |
| `make test`                | Run the backend Jest test suite                                                                                                           |

The scripts invoked by `make lint`, `make lint-fix`, `make typecheck`, `make build` and `make test` use `docker compose exec`, so the corresponding containers **must already be running**. `make build-images` does not require them to be running.

The frontend and backend expose the same `typecheck` script name, but use different TypeScript configurations. The backend application check excludes `*.spec.ts`; Jest runs test files separately. Refer to the guidelines for quality-gate expectations.

### Lifecycle smoke testing (local development only)

Use a disposable hackathon with a valid five-phase schedule and separate organizer, judge and participant accounts. Create it through the UI. Move phase boundaries through the organizer's edit form when possible; for accelerated local QA, use `make db` and inspect `hackathon_phases` for the fixture ID. If adjusting dates directly, use one transaction, keep all phase durations positive, preserve contiguous boundaries, and update the parent hackathon start/end when the outer boundaries change. Never modify a shared or production schedule for QA. Direct SQL bypasses application validation.

1. Verify Upcoming and Launch, then advance to Registration and register participants. Create a team and exercise join requests and member controls.
2. Advance to In Progress and confirm registration and team creation close automatically. Upload supported files (for example `.txt` and `.csv`), check configured file limits, download and compare file contents, submit, reopen and submit again. Check that finalized submissions prevent membership changes.
3. Advance to Evaluation; verify judge access to finalized submissions, score every criterion, and check the organizer's preview. Advance to Finished and verify that authenticated users see published rankings. After the final phase ends, all timeline steps should be complete and results should remain visible.
4. Check mobile and desktop layouts and verify that role-restricted controls are absent. Allow for polling delays when observing automatic transitions in foreground tabs. Use browser developer tools for network-failure checks if needed.

The frontend accepts `.pdf`, `.docx`, `.pptx`, `.txt`, `.csv`, `.jpg`, `.jpeg` and `.png` in the submission file picker. Use real files of the selected type. A submission record is keyed by `team_id`, not a separate submission ID. Submission file metadata is stored in `files` with bucket `submission`.

## 6. Reset the development database

**Destructive operation:** this deletes local development PostgreSQL data. The reset target now selects the `db_data` volume using **both** the active Docker Compose project name and the `com.docker.compose.volume=db_data` label. It prints the selected project and volume before deletion. Do not run against valuable, shared, staging or production data. This target has not yet been exercised against your local Docker installation; verify it on your machine before relying on it for the team reset.

```bash
make db-reset
make up
make migration
make seed
```

Resetting is appropriate only when the team has agreed that existing local data can be discarded, such as after coordinated development migration changes.

To wipe everything instead, use `make clean-volumes`. It also deletes uploaded MinIO files and Caddy's local certificates, so the browser shows the `https://localhost:8443` certificate warning again on the next start. Run the same `make up`, `make migration` and `make seed` steps afterwards.

## 7. Troubleshooting

- **`service ... is not running`** when executing a quality command: run `make up`, then retry the command.
- **Seed refuses to run:** check `NODE_ENV=development`, `SEED_DEV_DATA=true`, `POSTGRES_DB`, `SEED_EXPECTED_DB`, `POSTGRES_HOST` and the seed passwords in the root `.env`.
- **Missing tables or roles during seeding:** run `make migration` first.
- **`migration-generate` reports no changes:** the entities already match the database; apply pending migrations with `make migration` and check that your entity change was saved.
- **Port already allocated:** identify the conflicting local service before changing Compose port mappings; coordinate changes so other developers know the required values.
- **Changed dependencies not visible inside a container:** rebuild/recreate the affected service so the container installs the updated package manifest.

For repository conventions, permissions and review requirements, see [Development Guidelines](./DEVELOPMENT_GUIDELINES.md). For current HTTP routes, see [Routes](./ROUTES.md).
