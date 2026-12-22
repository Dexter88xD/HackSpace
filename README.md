_This project has been created as part of the 42 curriculum by aait-our, sel-maaq, aedarkao, sohamdan._

# HackSpace

## Description

**HackSpace** is a multi-user web platform for organizing, discovering, and participating in hackathons, built as the 42 **ft_transcendence** team project. Organizers can create and configure hackathons with phased schedules, submission rules, and judging criteria; participants can form teams, collaborate via live team chat, upload and submit deliverables, and view published rankings; and platform administrators can manage users and permissions across the application.

### Key Features

- **Authentication & Security:** Email/password registration with OTP email verification, password reset via signed tokens, HTTP-only JWT cookie sessions with token-version revocation, plus Google OAuth 2.0 and 42 Intra OAuth 2.0 login.
- **User Profiles, Skills & Avatars:** Editable profiles, shared skills catalogue management, public user profiles, user search, and JPG/PNG avatar upload/deletion (with circular initial fallback when no avatar is set).
- **Hackathon Lifecycle & Explorer:** Create, edit, and delete hackathons with five consecutive phases (`LAUNCH`, `REGISTRATION`, `IN_PROGRESS`, `EVALUATION`, `FINISHED`), configurable team size and submission limits, and an explorer with keyword search, date-range/phase filters, sorting, and pagination.
- **Teams & Submissions:** Team creation, join requests (send, accept, reject, cancel), member management, and team project submissions stored in private MinIO buckets with client/server file-type and magic-byte validation, upload progress tracking, inline previews, downloads, and durable idempotent deletion.
- **Jury & Rankings:** Organizer/admin judge assignment, criterion management, scoring finalized submissions during `EVALUATION`, management ranking previews, and published competition rankings once evaluation completes.
- **Social, Chat & Presence:** Friend requests and accepted-friend lists, live online/offline presence indicators, persisted team and private chat histories over HTTP, and real-time messaging over Socket.IO (`/chat`).
- **Public API & Administration:** Secured `X-API-Key` public hackathon API (5 endpoints under `/api/public/v1/hackathons`) with rate limiting and Swagger/OpenAPI docs at `/api/docs`; plus an Admin panel for searching, editing, role-managing, and soft-deleting users.
- **Compliance & Accessibility:** Accessible Privacy Policy (`/privacy`) and Terms of Service (`/terms`) pages linked from the footer and authentication forms, responsive layouts across desktop and mobile, and verified compatibility across Google Chrome, Mozilla Firefox, and Microsoft Edge.

---

## Instructions

### Prerequisites

- **Docker Engine** and **Docker Compose v2** (`docker compose`)
- **GNU Make**
- **Git**
- A supported modern browser: **Google Chrome 111+**, **Mozilla Firefox 128+**, or **Microsoft Edge 111+** (see [Browser Support](docs/BROWSER_SUPPORT.md))

Host ports `8080`, `8443` (and loopback `127.0.0.1:8444` for Adminer) must be free. All Node.js dependencies and runtime tools are installed inside the Docker containers; no host Node.js installation is required to run the stack.

### 1. Configure the environment

Create a single local `.env` file in the repository root from the template:

```bash
cp .env.example .env
```

Edit `.env` and set the required values:

- **Database:** `POSTGRES_PASSWORD` (matches `POSTGRES_USER` and `POSTGRES_DB`, defaulted to `transcendence`), and `ADMINER_DOMAIN` (defaults to `adminer.localhost`).
- **JWT & Password Reset:** `JWT_SECRET` and a distinct `RESET_TOKEN_SECRET` (generate with `openssl rand -hex 32`).
- **MinIO Storage:** `MINIO_ROOT_USER` (min 3 characters), `MINIO_ROOT_PASSWORD` (min 8 characters), and a distinct `MINIO_SECRET_KEY` (generate with `openssl rand -hex 32`; `MINIO_ACCESS_KEY` defaults to `hackspace-backend`).
- **Initial Admin Bootstrap:** `ADMIN_EMAIL` and `ADMIN_PASSWORD` (used by `make admin` / `make`).
- **Email (needed for new sign-ups):** `MAIL_USER` and `MAIL_PASS` must be a Gmail address and its app password; the backend sends OTP verification codes through Gmail. Without them, new accounts cannot be verified (the admin and seed accounts still work).
- **Optional OAuth:** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and `INTRA42_CLIENT_ID` / `INTRA42_CLIENT_SECRET` when testing OAuth 2.0 login.
- **Optional Rate Limits:** `PUBLIC_API_RATE_LIMIT_UNAUTHENTICATED`, `PUBLIC_API_RATE_LIMIT_AUTHENTICATED`, `UNAUTHENTICATED_RATE_LIMIT`, and `PUBLIC_API_RATE_LIMIT_WINDOW_SECONDS` can be edited in `.env` (defaults: `20`, `60`, `20`, and `60` s).
- **Optional Development Seed:** Set `SEED_DEV_DATA=true` and `SEED_USER_PASSWORD` before running `make seed`.

> **Note:** In `.env`, wrap any secret containing `$` in single quotes (or escape as `$$`) so Docker Compose does not treat it as a variable expansion. Keep `.env` out of Git; any `VITE_*` variable is exposed to the browser and must never contain secrets.

### 2. Start the application

Run the stack with a single command (builds images, starts `db`, `minio`, `minio-init`, `backend`, `frontend`, `adminer`, and `caddy`, waits for healthchecks, and creates the initial admin account):

```bash
make
```

> The backend container runs `npm run migration:run` automatically on startup ([backend/Dockerfile](backend/Dockerfile)). If you add new migrations later or run against an already-running backend, apply them with `make migration`.

### 3. Access the application

- **Web Application (HTTPS via Caddy):** `https://localhost:8443` (`http://localhost:8080` redirects to HTTPS)
- **Swagger / OpenAPI Docs:** `https://localhost:8443/api/docs`
- **MinIO Console (HTTPS via Caddy):** `https://console.minio.localhost:8443` (sign in with `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`)
- **Adminer (DB UI via Caddy HTTPS, loopback only):** `https://adminer.localhost:8444`

Because Caddy uses an internal local CA (`tls internal`) on ports `8443` and `8444` (non-privileged ports suitable for 42 cluster machines), accept the browser certificate warning on first visit or trust the local root CA (`docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt /tmp/hackspace-caddy-root.crt`). If your machine does not resolve `console.minio.localhost` or `adminer.localhost`, add `127.0.0.1 console.minio.localhost adminer.localhost` to `/etc/hosts`.

### 4. Seed development data (optional)

With `SEED_DEV_DATA=true` and `SEED_USER_PASSWORD` configured in `.env`:

```bash
make seed
```

### Development commands

| Command | Action |
| --- | --- |
| `make` | Build and start all services (`make up`), then create the initial admin (`make admin`) |
| `make up` / `make down` | Build and start the Compose stack, or stop and remove containers |
| `make start` / `make stop` / `make re` | Start, stop, or rebuild and restart containers |
| `make ps` / `make logs` | Inspect container status or follow logs (supports `service=<name>`) |
| `make db` | Open an interactive `psql` shell inside the `db` container |
| `make migration` | Run pending TypeORM database migrations |
| `make migration-generate name=<Name>` | Generate a new TypeORM migration from entity changes |
| `make seed` | Populate development sample data (`SEED_DEV_DATA=true`) |
| `make admin` | Create the initial administrator from `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| `make lint` / `make lint-fix` | Run ESLint on backend and frontend (or auto-fix supported issues) |
| `make typecheck` | Run TypeScript typechecking in backend and frontend |
| `make build` | Compile backend (NestJS) and frontend (Vite) |
| `make clean-volumes` | **Destructive:** stop stack and delete `db_data`, `minio_data`, and `caddy_data` volumes |
| `make help` | Print all available Makefile targets |

---

## Current Team Information

| 42 Login | Name | Assigned Role(s) | Responsibilities |
| --- | --- | --- | --- |
| `aedarkao` | Amine Edarkaoui | **Technical Lead / Architect (TL)** & Developer | Technical architecture oversight, private MinIO storage & durable deletion, skills catalogue, profile avatars, project submissions, secured Public API, rate limiting, and loopback-only HTTPS for Adminer |
| `sohamdan` | Soulaiman Hamdan | **Project Manager (PM) / Scrum Master (SM)** & Developer | Sprint & delivery coordination, frontend foundation, global RBAC & HTTP-only JWT cookies, hackathon lifecycle, participant & team management, judging & rankings, development CI setup, and schema/seed hardening |
| `aait-our` | Aymen Ait Ouraies | **Product Owner (PO)** & Developer | Product backlog & requirements alignment, backend TypeORM setup, standard auth & OTP/session security, Hackathon Explorer & registration, Caddy HTTPS setup, and real-time WebSocket chat & presence |
| `sel-maaq` | Saad El Maaqili | Developer | Initial Docker Compose infrastructure, Google & 42 Intra OAuth 2.0, teams & join requests, hackathon deletion, Admin user management, legal pages, cross-browser verification, and UI/layout polish |

### Resubmission Context

HackSpace was originally developed by a team of five contributors.
Following the recoding evaluation and the decision communicated by
the 1337 Pedagogical Team, the project is being resubmitted by the
four current team members without changes to the original implementation.

Contributions made by the former team member, `hqannouc`, remain
in the codebase and are documented separately as retained legacy code.
These contributions are not claimed as work performed by the current team.

---

## Project Management

- **Workflow & Task Distribution:** Feature work was distributed across Jira sprints into focused domain branches (`feat/*`, `fix/*`, `infra/*`) mapped to user stories and merged into `main` via pull requests.
- **Code Review & Quality Gates:** Pull requests were reviewed by teammates and validated using GitHub Actions during development. With the Docker Compose stack running (`make up`), local validation is available through `make lint`, `make typecheck`, and `make build`.
- **Tools & Communication:**
  - **Jira** for sprint planning, backlog prioritization, and task tracking.
  - **GitHub Pull Requests** for peer code reviews and inline feedback; GitHub Actions was used for automated validation during development.
  - **Discord, WhatsApp & in-person cluster syncs** for sprint meetings, daily coordination, pair debugging, and architectural decisions.

---

## Technical Stack

| Layer | Technologies | Justification |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn / Base UI | Component-based SPA architecture with strict typing, fast HMR builds, accessible UI primitives, and utility-first responsive styling |
| **Frontend Data & Forms** | Axios, TanStack Query, React Hook Form, Zod, `magic-bytes.js`, `fflate` | Declarative server-state caching, schema-driven client validation matching backend DTOs, and client-side file signature/archive inspection |
| **Backend** | NestJS 11, TypeScript, Passport, JWT, `class-validator`, `@nestjs/schedule` | Modular domain-driven architecture, DI container, declarative guards/pipes, OpenAPI integration, and scheduled cleanup jobs |
| **Real-Time** | Socket.IO (`@nestjs/platform-socket.io`, `socket.io-client`) | Namespace isolation (`/chat`), cookie-authenticated handshakes, room broadcasting, and connection/disconnection presence tracking |
| **Database & ORM** | PostgreSQL 15, TypeORM 0.3 | Strong relational integrity, foreign-key cascades, pessimistic row locking for concurrent team/submission/avatar writes, and explicit versioned migrations |
| **Object Storage** | MinIO (Chainguard digest-pinned) via `@aws-sdk/client-s3` (`nestjs-s3`) | Private S3-compatible object storage isolated from the browser, accessed only by the backend using least-privilege bucket policies |
| **Proxy & Tooling** | Caddy 2, Docker Compose, GNU Make, ESLint | HTTPS reverse proxy (`:8443`, plus loopback `127.0.0.1:8444` for Adminer) eliminating CORS/mixed-content issues and keeping internal DB/storage ports off the host |

---

## Database Schema

PostgreSQL 15 manages all relational state through versioned TypeORM migrations in `backend/src/database/migrations/` (with `synchronize: false`). Key tables and relationships include:

- **Identity & Auth:** `user_roles` (1-to-many) -> `users` (`id`, `username`, `full_name`, `email`, `password_hash`, `email_verified`, `otp_hash`, `otp_expires_at`, `otp_resend_count`, `otp_resend_blocked_until`, `otp_attempts`, `token_version`, `deleted_at`, `role_id`), `oauth_identities` (`provider`, `provider_user_id`, `user_id`), and `api_keys` (`uuid id`, `user_id`, `secret_digest`, `created_at`, `revoked_at`).
- **Profiles & Skills:** `user_profiles` (`user_id` unique FK, `bio`, `avatar_file_id` unique nullable FK, `organization_name`, `major`), `user_skills` (`name`, `normalized_name` unique), and `user_profile_skills` (composite PK `profile_id`, `skill_id`).
- **Hackathons & Lifecycle:** `hackathons` (`id`, `title`, `description`, `organization_name`, `start_at`, `end_at`), `hackathon_phases` (`phase_name`, `start_at`, `end_at`, unique `(hackathon_id, phase_name)`), `hackathon_settings` (`min_team_members`, `max_team_members`, `files_limit`, `file_max_size`, unique `hackathon_id`), and `hackathon_users` (`hack_role_name`: `ORGANIZER` | `PARTICIPANT` | `JURY`, unique `(user_id, hackathon_id)`).
- **Teams & Submissions:** `teams` (unique `(hackathon_id, name)`), `team_members` (unique `hackathon_user_id`), `team_join_requests` (unique `(team_id, hackathon_user_id)`), and `team_submissions` (`team_id`, `hackathon_id`, `submitted_at`).
- **Files & Cleanup Outbox:** `files` (`uuid id`, `name`, `bucket` enum, `stored_name`, `file_type` enum, nullable `hackathon_id` and `team_id` with `ON DELETE SET NULL`) and `pending_file_deletions` (`uuid id`, `bucket`, `stored_name` unique pair, `attempts`, `last_error`, `last_attempt_at`, `created_at`).
- **Jury & Scoring:** `scoring_criteria` (unique `(hackathon_id, title)`) and `scores` (`score` 0–10, `comment`, unique `(judge_id, team_id, criterion_id)`).
- **Social & Chat:** `friendships` (`requester_id`, `addressee_id`, `status`), `chat_rooms` (`chat_room_type`: `private` | `team` | `global`, unique nullable `team_id`), `chat_members` (unique `(user_id, chat_room_id)`), and `messages` (`content`, `sent_at`, `chat_room_id`, nullable `sender_id`).

See [Database Schema Notes](docs/db_schema.md) for the full ERD diagram, constraint table, and migration details.

---

## Features List

The following table documents the features present in the submitted
implementation and their original contributors. Contributions attributed
to `hqannouc` are retained legacy code from the original submission.

| Feature | Description | Original Contributor(s) |
| --- | --- | --- |
| Infrastructure, HTTPS Proxy & Tooling | Docker Compose services, Caddy HTTPS reverse proxy (`:8443`), `Makefile`, loopback-only HTTPS Adminer (`:8444`), local quality checks, evaluation deployment, favicon | `sel-maaq`, `aait-our`, `sohamdan`, `hqannouc` (legacy), `aedarkao` |
| Standard Auth, RBAC, OTP & Password Reset | Sign-up, bcrypt hashing, email OTP verification + cooldown/attempt limits, global RBAC & HTTP-only JWT cookies, token-version invalidation, forgot/reset password | `aait-our`, `sohamdan`, `hqannouc` (legacy) |
| OAuth 2.0 Authentication | Google and 42 Intra OAuth sign-in, account linking, and auth form UI | `sel-maaq` |
| Profiles, Skills & Public Profiles | Profile CRUD, shared skills catalogue & profile-skill assignment, public user profile view, user search | `hqannouc` (legacy), `aedarkao` |
| Profile Avatars & Private File Storage | MinIO least-privilege provisioning, S3 file manager, JPG/PNG avatar upload/streaming/removal with initial fallback, durable `pending_file_deletions` cleanup | `aedarkao` |
| Hackathon Management & Lifecycle | Create/edit/delete hackathons, 5-phase schedule validation, team/file limit settings, phase-specific views, landing & authenticated home pages | `sohamdan`, `sel-maaq`, `hqannouc` (legacy) |
| Hackathon Explorer | Multi-criteria search (title/description/organization), UTC date range, active phase & upcoming filters, sorting, and pagination | `aait-our`, `sohamdan`, `hqannouc` (legacy) |
| Participants, Teams & Join Requests | Hackathon registration/unregistration, participant and team directory, organizer/admin participant and team management, team creation/edit/deletion, join requests, leave/kick member rules with row locking | `sel-maaq`, `aait-our`, `sohamdan` |
| Project Submissions | Multi-type validated file upload (PDF/DOCX/PPTX/TXT/CSV/JPG/PNG) with progress bar, inline preview, download, submit/unsubmit locking | `aedarkao` |
| Jury, Scoring & Rankings | Judge assignment, criteria CRUD before deadlines, finalized submission evaluation, management preview & published competition rankings | `sohamdan` |
| Real-Time Chat & Online Presence | Team chat rooms and private friend chat over HTTP + Socket.IO (`/chat`) with live message delivery and `user-online`/`user-offline` presence | `aait-our` |
| Friends System | Send/accept/reject/cancel friend requests, unfriend (with chat socket eviction), online status snapshot | `hqannouc` (legacy), `aait-our` |
| Public API, Rate Limiting & Swagger Docs | API key generation/revocation, `X-API-Key` guard, authenticated & unauthenticated rate limits, Swagger UI (`/api/docs`), 5 `/api/public/v1/hackathons` endpoints | `aedarkao` |
| Admin Panel, Legal Pages & Cross-Browser | User search/edit, role promotion/demotion (last-admin protection), soft delete with team/friend/chat cleanup, Privacy Policy & Terms of Service, Chrome/Firefox/Edge support | `sel-maaq` |

---

## Modules

The modules listed below describe the complete implementation retained
from the original submission, including previously contributed legacy code.
Their implementation status does not imply that every contribution
was made by a member of the current submission team.

### Selected Modules & Point Calculation

| Category | Module | Type | Points | Status |
| --- | --- | --- | --- | --- |
| Web | Use a framework for both the frontend and backend (React + NestJS) | Major | 2 | Implemented |
| Web | Implement real-time features using WebSockets (Socket.IO chat & presence) | Major | 2 | Implemented |
| Web | Allow users to interact with other users (chat, profiles, friends) | Major | 2 | Implemented |
| Web | Public API to interact with the database (API key, rate limiting, docs, 5 endpoints) | Major | 2 | Implemented |
| User Management | Standard user management and authentication (profile, avatar/default, friends, online status) | Major | 2 | Implemented |
| User Management | Advanced permissions system (CRUD users, role management, role-based views/actions) | Major | 2 | Implemented |
| User Management | An organization system (create/edit/delete, add/remove members, scoped actions) | Major | 2 | Implemented |
| Web | Use an ORM for the database (TypeORM) | Minor | 1 | Implemented |
| User Management | Remote authentication with OAuth 2.0 (Google & 42 Intra) | Minor | 1 | Implemented |
| Web | File upload and management system (multi-type validation, storage, preview, progress, delete) | Minor | 1 | Implemented |
| Web | Advanced search functionality with filters, sorting, and pagination | Minor | 1 | Implemented |
| Accessibility & i18n | Support for additional browsers (Chrome + Firefox + Edge) | Minor | 1 | Implemented |
| **Total** | **7 Major (14 pts) + 5 Minor (5 pts)** | — | **19 pts** | **14 mandatory + 5 bonus (max cap)** |

### Module Details & Justifications

1. **Web — Frontend & Backend Frameworks (Major, 2 pts)** — *All original contributors*
   - **Justification:** React (SPA with TypeScript, Vite, React Router, TanStack Query) and NestJS (modular TypeScript API with DI, guards, pipes) cleanly separate UI state from domain enforcement.
   - **Implementation:** `frontend/src/` implements typed pages, forms, and API clients; `backend/src/domains/` organizes auth, users, skills, hackathons, teams, jury, chat, friendships, and admin into NestJS modules.

2. **Web — Real-Time Features using WebSockets (Major, 2 pts)** — *`aait-our`*
   - **Justification:** Live team collaboration, private messaging, and online friend indicators require low-latency bidirectional updates without polling.
   - **Implementation:** `ChatGateway` (`backend/src/domains/chat/chat.gateway.ts`) serves the `/chat` Socket.IO namespace behind Caddy (`/socket.io/*`), authenticates via HTTP-only `accessToken` cookies, verifies room membership on `join-chat` and `send-message`, broadcasts `new-message`, evicts sockets on unfriend/leave/user-delete, and tracks process-local online presence via `PresenceService` (`user-online` / `user-offline`).

3. **Web — Allow Users to Interact with Other Users (Major, 2 pts)** — *`aait-our`, `hqannouc` (legacy)*
   - **Justification:** Hackathons are social and team-driven; participants need to discover peers, connect as friends, and message teammates or friends.
   - **Implementation:** Public user profiles (`/users/:id`), friend requests/friend list management (`backend/src/domains/friendships/`), and persisted + live private and team chats (`backend/src/domains/chat/`).

4. **Web — Public API (Major, 2 pts)** — *`aedarkao`*
   - **Justification:** Enables external integrations and automation scripts to manage hackathons programmatically with strong auth and abuse protection.
   - **Implementation:** `ApiKeysService` / `PublicApiGuard` (`backend/src/domains/auth/api-keys/`) issue hashed `X-API-Key` credentials (`POST/GET/DELETE /api/users/me/api-keys`), enforce configurable rate limits from `.env` (defaulting to `20` unauthenticated/IP and `60` authenticated/account per 60 s window via `@nestjs/throttler`), expose Swagger docs at `/api/docs`, and provide 5 hackathon endpoints:
     - `GET /api/public/v1/hackathons`
     - `GET /api/public/v1/hackathons/:id`
     - `POST /api/public/v1/hackathons`
     - `PUT /api/public/v1/hackathons/:id`
     - `DELETE /api/public/v1/hackathons/:id`

5. **User Management — Standard User Management & Authentication (Major, 2 pts)** — *`hqannouc` (legacy), `aedarkao`, `aait-our`, `sohamdan`*
   - **Justification:** Core identity and social visibility across the platform.
   - **Implementation:** Users register/sign in with email/username + password (`aait-our`, HTTP-only cookies `sohamdan`, password reset `hqannouc` (legacy)), verify via OTP, edit profile info (`bio`, `organizationName`, `major`, `skills`), upload/delete JPG/PNG avatars with initial-letter circular default when unset (`aedarkao`), add/remove friends (`hqannouc` (legacy)), and see live online/offline status (`aait-our`).

6. **User Management — Advanced Permissions System (Major, 2 pts)** — *`sohamdan`, `sel-maaq`*
   - **Justification:** Different actors (platform admins, hackathon organizers, jury members, team leaders, participants) require strictly scoped capabilities on both frontend routes and backend endpoints.
   - **Implementation:** Platform roles (`ROLE_USER`, `ROLE_ADMIN`) enforced by `JwtAuthGuard` + `RolesGuard` (`sohamdan`) with an Admin panel (`/admin/users`, `/admin/users/:id/edit`) supporting user search, edit, role promotion/demotion (preventing removal/deletion of the last admin), and soft deletion (`deletedAt`) with cascading cleanup of teams, join requests, friendships, and chat seats (`sel-maaq`). Hackathon-level roles (`ORGANIZER`, `PARTICIPANT`, `JURY`) govern hackathon editing, judging, and team leadership. Guests (unauthenticated visitors) can view only the landing, sign-in/sign-up, OTP verification, password-recovery, legal and 404 pages; all other routes are behind `ProtectedRoute`.

7. **User Management — Organization System (Major, 2 pts)** — *`sohamdan`, `sel-maaq`, `aait-our`*
   - **Justification:** HackSpace is built around scoped multi-member organizations — **Hackathons** (events with organizers, participants, and judges) and **Teams** (collaborative squads inside each hackathon) — where users join, leave, and perform role-scoped actions.
   - **Implementation (validated primarily by Hackathons, reinforced by Teams):**
     - **Hackathons (primary validator):** Users can create, edit, and delete hackathons (`HackathonsService`); add and remove users via participant registration/unregistration, organizer/admin participant removal, and organizer-managed judge assignment/removal (`hackathon_users`); and view hackathons and their restricted participant/team directory to perform scoped create/read/update actions within them (configuring settings/phases, forming teams, submitting deliverables, managing scoring criteria, and submitting jury evaluations).
     - **Teams (secondary validator):** Within a hackathon, participants, organizers, and admins can manage teams (`TeamsService`): create, edit, and delete teams; add and remove members via join-request acceptance, leader/organizer/admin member removal, and leave; and view teams to perform scoped actions (team chat, project file upload/submission/unsubmission).

8. **Web — Use an ORM for the Database (Minor, 1 pt)** — *`aait-our`, `hqannouc` (legacy), `sohamdan`, `aedarkao`, `sel-maaq`*
   - **Justification:** TypeORM maps TypeScript entities directly to PostgreSQL tables with explicit migrations (`synchronize: false`) and transactional `EntityManager` support.
   - **Implementation:** Entities across `backend/src/domains/*/entities/` and `backend/src/shared/files/entities/`, configured in `backend/src/database/data-source.ts` with 30+ versioned migrations.

9. **User Management — Remote Authentication with OAuth 2.0 (Minor, 1 pt)** — *`sel-maaq`*
   - **Justification:** Reduces friction for 42 students and general users by allowing one-click sign-in via Google and 42 Intra.
   - **Implementation:** `AuthController` / `AuthService` handle `/api/auth/oauth/google` and `/api/auth/oauth/42` callbacks, linking external `provider_user_id` records in `oauth_identities` and issuing the standard HTTP-only JWT cookie.

10. **Web — File Upload and Management System (Minor, 1 pt)** — *`aedarkao`*
    - **Justification:** Teams must upload project deliverables and users must upload avatars safely without exposing storage credentials or serving unvalidated files.
    - **Implementation:** `S3FileManager` (`backend/src/shared/files/`) validates extensions, MIME types, file sizes (`MAX_FILE_UPLOAD_BYTES`), and contents (magic-bytes signatures for PDF/JPG/PNG, ZIP entries for DOCX/PPTX, UTF-8/CSV structure checks on both client and server), stores files in private MinIO buckets (`avatar`, `submission`), streams authorized downloads and inline previews (`JPG`/`PNG`/`PDF`), tracks upload progress on the frontend (`file-upload.tsx` / `ProfileHeader.tsx`), and guarantees durable, idempotent deletion via `pending_file_deletions` + `FileCleanupService`.

11. **Web — Advanced Search with Filters, Sorting & Pagination (Minor, 1 pt)** — *`aait-our`, `sohamdan`, `hqannouc` (legacy)*
    - **Justification:** Users browsing many hackathons need fast server-side filtering and deterministic pagination.
    - **Implementation:** `HackathonsService.findAll` + `HackathonExplorer.tsx` support keyword search (`title`, `description`, `organizationName`), UTC `startDate`/`endDate` range filtering, active `phase` filtering, `upcomingOnly` toggle, sorting (`startAt`, `title`, `createdAt` in `asc`/`desc`), and paginated results (`page`, `limit`).

12. **Accessibility & Internationalization — Additional Browsers Support (Minor, 1 pt)** — *`sel-maaq`*
    - **Justification:** Ensures consistent layout and functionality across major desktop browsers beyond Chrome.
    - **Implementation:** Tested end-to-end across **Google Chrome**, **Mozilla Firefox**, and **Microsoft Edge** at desktop (`1366px`) and mobile (`390px`) viewports; browser targets and minor native control differences are documented in [Browser Support](docs/BROWSER_SUPPORT.md).

---

## Current Team Contributions

- **`aedarkao` (Amine Edarkaoui — Technical Lead / Architect & Developer):**
  - Implemented the shared Skills catalogue (`Skill` entity, seeding, catalogue management, and profile-skill assignments).
  - Designed and built the private MinIO `S3FileManager` (least-privilege bucket provisioning, magic-byte & archive content validation), profile avatar upload/streaming/removal, and team project submissions (upload progress indicator, inline preview, download, submit/unsubmit locks).
  - Built the Public Hackathon API (`/api/public/v1/hackathons`), `X-API-Key` generation/revocation, authenticated & unauthenticated rate limiting, Swagger/OpenAPI setup, and durable idempotent MinIO object deletion (`pending_file_deletions` + `FileCleanupService`).
  - Configured Caddy to serve Adminer over HTTPS on the loopback interface and updated the Makefile to handle the Adminer Compose profile.
  - *Challenge overcome:* Guaranteeing deleted submission files, hackathons, and avatars become immediately inaccessible on database commit while retaining durable, idempotent retry records if MinIO is temporarily unavailable.

- **`sohamdan` (Soulaiman Hamdan — Project Manager / Scrum Master & Developer):**
  - Initialized the React + Vite frontend, implemented global RBAC (`ROLE_USER`/`ROLE_ADMIN`) and HTTP-only JWT cookie authentication, and established the frontend validation baseline and GitHub Actions PR validation workflow used during development.
  - Built hackathon creation/management, details view, lifecycle phase scheduling and settings validation (`minTeamMembers`, `maxTeamMembers`, `filesLimit`, `fileMaxSize`), phase-specific views, public landing page, and authenticated home dashboard.
  - Added the hackathon participant and team directory and enabled organizers and admins to remove participants and manage teams from it.
  - Implemented the Jury & Scoring system (judge assignment, scoring criteria deadlines, submission scoring, management ranking preview, and competition rankings), plus entity/API naming standardization, initial admin bootstrap, and schema/dependency hardening.
  - *Challenge overcome:* Enforcing consecutive non-overlapping phase boundaries and safe concurrent judge evaluations (shared `pessimistic_read` locks on the hackathon and team with atomic criterion-ordered upserts in one transaction to reduce deadlock risk), with tied averages sharing the same competition rank.

- **`aait-our` (Aymen Ait Ouraies — Product Owner & Developer):**
  - Initialized the NestJS + TypeORM PostgreSQL backend, implemented standard email/username authentication with OTP verification, and established the backend lint baseline.
  - Built the Hackathon Explorer (search, filters, sorting, pagination), hackathon registration/unregistration, initial Caddy HTTPS reverse proxy configuration, and `make clean-volumes`.
  - Implemented team chat and private friend chat WebSockets (`/chat`) with live presence tracking (`user-online` / `user-offline`), plus auth/chat security hardening (OTP cooldowns/attempt limits, token-version invalidation on password reset, and chat room/type synchronization).
  - *Challenge overcome:* Synchronizing HTTP-persisted chat history with live Socket.IO room state and immediately revoking open socket access when friendships end, users leave teams, or passwords are reset.

- **`sel-maaq` (Saad El Maaqili — Developer):**
  - Established the initial Docker Compose infrastructure, configured HTTPS serving on port `8443`, streamlined `.env` configuration, and added `make migration-generate`.
  - Implemented Google & 42 Intra OAuth 2.0 authentication (including login/register form redesign and security fix for unverified-account OAuth linking).
  - Built team creation, membership, join-request workflows, hackathon deletion, the Admin user administration panel (user search, dedicated edit page, role promotion/demotion, soft delete with team/friend/chat cleanup), Privacy Policy & Terms of Service pages, favicon, layout polish, and Chrome/Firefox/Edge browser verification.
  - *Challenge overcome:* Ensuring admin user soft-deletion and hackathon deletion cleanly free team slots, chat memberships, and related records without breaking active sessions or foreign-key constraints.

## Retained Legacy Code

The following contributions were originally implemented by
`hqannouc` (Hatim Qannouch), a former member of the project team:

- Initial identity and user database migrations and entity relationships.
- User profile creation, editing, and public profile views.
- Friendship system and associated frontend workflows.
- Forgot Password and Reset Password flows.
- Contributions to hackathon filtering and role-based management views.
- Routing and empty-state fixes.
- Evaluation deployment configuration.

These contributions are retained as legacy code for the resubmission,
preserving the original implementation and its authorship.

The current team does not claim authorship of these contributions.
During the evaluation, team members will focus on explaining their
own implementations and their integration with the existing codebase,
rather than the implementation details of the retained legacy code.

---

## Resources

### Technical References

- [NestJS Documentation](https://docs.nestjs.com/) — modules, guards, validation pipes, scheduling, WebSockets, Swagger
- [React Documentation](https://react.dev/) & [TanStack Query](https://tanstack.com/query/latest) — component patterns and server-state caching
- [TypeORM Documentation](https://typeorm.io/) & [PostgreSQL 15 Documentation](https://www.postgresql.org/docs/15/) — entities, migrations, transactions, pessimistic locking
- [Socket.IO Documentation](https://socket.io/docs/v4/) — namespaces, rooms, cookie auth handshakes, acknowledgements
- [MinIO Documentation](https://min.io/docs/minio/linux/index.html) & [AWS SDK for JavaScript v3 (`@aws-sdk/client-s3`)](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/) — S3-compatible private bucket operations
- [Caddy Documentation](https://caddyserver.com/docs/) — local HTTPS (`tls internal`) and reverse proxy configuration
- [Tailwind CSS Documentation](https://tailwindcss.com/docs) & [Docker Compose Documentation](https://docs.docker.com/compose/)

### AI-Tool Usage

We used AI assistants (ChatGPT, Claude, GitHub Copilot, and Antigravity) as a support tool, mainly to:

- **Learn and look things up:** NestJS guards, TypeORM migrations, Socket.IO, MinIO policies, and library options.
- **Debug:** explaining error messages and edge cases while we fixed bugs, mostly in the chat/WebSocket, file-storage and authentication parts.
- **Write and review documentation:** structuring this README and the `docs/` files, and checking them against the code.

Every change was written or adapted by an original project contributor, reviewed by another member in a pull request, and tested on the running stack. Each current team member is responsible for explaining their own contributions. Original contributions from the former team member are documented separately and are not attributed to the current team.

---

## Additional Project Documentation

- [Database Schema Notes](docs/db_schema.md) — ERD diagram, constraints, and migration notes
- [Browser Support](docs/BROWSER_SUPPORT.md) — cross-browser compatibility matrix and verification notes

### Known Limitations

- Emails (verification codes) are sent through Gmail only.
- Online presence is kept in backend memory: it resets when the backend restarts and is not shared across several backend instances.
- Only chat messages and presence are pushed over WebSockets; friend lists and team pages refresh by polling every 4 seconds.

### Security & Deployment Scope

The included Docker Compose setup is configured for **local development** using Caddy's internal HTTPS CA (`tls internal`) and development-oriented defaults. Production deployment requires a publicly trusted TLS certificate, hardened cookie/CORS origins, external secret management, and production database/object-storage backups.
