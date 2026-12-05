# HackSpace routes and endpoints

This document maps the **current frontend pages** and **backend HTTP endpoints** used during local development. React Router controls frontend navigation; NestJS controllers define backend API routes. They are not interchangeable.

- Application (Caddy): `https://localhost:8443` (`http://localhost:8080` redirects to it)
- Frontend (direct Vite): `http://localhost:5173`
- Backend (direct NestJS): `http://localhost:3000`

## Frontend pages

The following paths are defined in `frontend/src/App.tsx`.

| Path                   | Page                 | Access        | Purpose                                                                         |
| ---------------------- | -------------------- | ------------- | ------------------------------------------------------------------------------- |
| `/`                    | Landing / Home       | Public        | Public landing for guests; personalised home for authenticated users; session loading/error states |
| `/hackathon-explorer`  | Hackathon Explorer   | Authenticated | Discover, search and filter hackathons                                          |
| `/hackathons` | My Hackathons | Authenticated | Participating, Judging and Organising tabs with counts; admin-only All Hackathons tab; URL-based category and pagination |
| `/hackathons/new`      | Create Hackathon     | Authenticated | Create a hackathon with team and file settings; not restricted to `ROLE_ADMIN`                              |
| `/hackathons/:id` | Hackathon Details | Authenticated | Show lifecycle timeline, phase-specific actions, submissions, jury and rankings; edit controls use `canEdit` |
| `/hackathons/:id/edit` | Edit Hackathon       | Authenticated | Edit hackathon details and settings; organiser or platform administrator only |
| `/hackathons/:id/team` | Hackathon Team       | Authenticated | Manage team membership and submissions with phase-dependent controls                               |
| `/profile`             | User Profile         | Authenticated | View and manage the user's profile and skills                                   |
| `/login`               | Login                | Public        | Password sign-in and OAuth initiation                                           |
| `/register`            | Register             | Public        | Account registration                                                            |
| `/verify-otp`          | OTP Verification     | Public        | Email verification                                                              |
| `/admin/users`         | User Administration  | `ROLE_ADMIN`  | Search and list users, edit username and full name, grant or remove the administrator role and delete users; link shown to admins only |

Frontend `ProtectedRoute` verifies authentication using `GET /api/auth/me`; access controls in the UI do **not** replace backend permission checks.

### Hackathon lifecycle views

The details page (`/hackathons/:id`) uses the saved schedule and current-phase endpoint. Phase start times are inclusive and end times are exclusive. The timeline displays completed steps, the active step and future steps; it is vertical on small screens and horizontal from the `md` breakpoint. Before launch it displays Upcoming, and after the event ends it retains the completed timeline and results.

| State | Details page behavior |
| --- | --- |
| Upcoming | Show schedule and upcoming information; no registration actions |
| `LAUNCH` | Show the registration start time; registration is not open |
| `REGISTRATION` | Show the deadline and participant registration/unregistration controls, subject to membership and management permissions |
| `IN_PROGRESS` | Show submission deadline; registered participants with a team see the submission card; teamless participants receive an information message |
| `EVALUATION` | Show evaluation deadline; assigned judges evaluate finalized submissions; organizers and administrators see provisional rankings |
| `FINISHED` / after event | Show final results to authenticated users once evaluation ends |

Judge and criteria management remain subject to their respective scheduled cutoffs, including before launch. The My Team link requires verified participant membership. The team page retains the submission card for members to view files and status outside the submission window; the backend's `blocked` response governs mutation availability. Rankings use cards on mobile and a table from `md`; only the preview includes evaluation counts and status.

The details and current-phase queries refresh every 10 seconds on the details page. The team page refreshes current phase and team-related queries every 4 seconds; the shared `useCurrentTime` hook updates local time every 10 seconds. Preview rankings refresh every 10 seconds; published rankings do not have interval polling. Query failures and pending states must not be treated as permission to mutate. Polling is not a real-time guarantee, and backend checks remain authoritative.

## Backend HTTP endpoints

Paths below are listed relative to the backend `/api` prefix. Through the normal local entry point, prepend `/api` to serve them from `https://localhost:8443/api`. **Authenticated** means the endpoint requires a valid authenticated session via `JwtAuthGuard`. Additional permissions can be checked in services.

### Authentication

| Method | Path                          | Access         | Purpose                                           |
| ------ | ----------------------------- | -------------- | ------------------------------------------------- |
| `GET`  | `/`                           | Public         | Application greeting                              |
| `POST` | `/auth/register`              | Public         | Register account and initiate verification        |
| `POST` | `/auth/verify`                | Public         | Verify an email using an OTP                      |
| `POST` | `/auth/resend-code`           | Public         | Request another verification code                 |
| `POST` | `/auth/signin`                | Public         | Sign in and set the HttpOnly `accessToken` cookie |
| `POST` | `/auth/logout`                | Public         | Clear the HttpOnly `accessToken` cookie           |
| `GET`  | `/auth/me`                    | Authenticated  | Return current authenticated user details         |
| `GET`  | `/auth/oauth/google`          | Public         | Begin Google OAuth                                |
| `GET`  | `/auth/oauth/google/callback` | OAuth callback | Finish Google OAuth and redirect                  |
| `GET`  | `/auth/oauth/42`              | Public         | Begin 42 Intra OAuth                              |
| `GET`  | `/auth/oauth/42/callback`     | OAuth callback | Finish 42 Intra OAuth and redirect                |

### Hackathons

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/hackathons` | Authenticated | List, filter and sort hackathons; supports `upcomingOnly=true` for events whose start time is strictly in the future |
| `GET` | `/hackathons/mine` | Authenticated | List the current user's hackathons; requires `role=PARTICIPANT`, `JURY` or `ORGANIZER`;  returns 400 if omitted. |
| `GET` | `/hackathons/:id` | Authenticated | Retrieve details, settings, and the `canEdit` flag |
| `GET` | `/hackathons/:id/current-phase` | Authenticated | Get the current hackathon phase |
| `POST` | `/hackathons` | Authenticated | Create a hackathon with default/custom settings; creator becomes `ORGANIZER` |
| `PATCH` | `/hackathons/:id` | `ORGANIZER` or `ROLE_ADMIN` | Edit details/settings; `409` if proposed maximum is below an existing team size |
| `POST` | `/hackathons/:id/register` | Authenticated; phase and membership checks | Register to participate |
| `DELETE` | `/hackathons/:id/unregister` | Authenticated participant; active registration | Unregister from a hackathon |
| `GET` | `/hackathons/:id/membership` | Authenticated | Get the current user's hackathon membership |

Hackathon settings use camelCase in JSON: `minTeamMembers`, `maxTeamMembers`,
`filesLimit`, and `fileMaxSize` (bytes). Defaults are 1, 5, 1, and 10485760
respectively; the frontend presents file sizes in MiB. File limits must be at
least 1, and `minTeamMembers` cannot exceed `maxTeamMembers`. Settings updates
can be partial. New maximum team sizes cannot be below an existing team's
membership count; the minimum team size is checked at submission time.

**Platform and hackathon roles are distinct.** Any authenticated `ROLE_USER` or `ROLE_ADMIN` may create a hackathon. A user may edit a hackathon if they are an `ORGANIZER` for it, or if their platform role is `ROLE_ADMIN`. The edit rule is enforced by `HackathonsService.canEditHackathon()`. Lack of valid authentication normally produces `401`; a denied update produces `403`.

### API keys and public hackathons

Sign in to HackSpace before using the key management endpoints in Swagger at `/api/docs`. Each account can have one active key. Copy the full `apiKey` from the issue response and store it securely. Listing keys returns metadata, and issuing a replacement requires revoking the active key first.

| Method | Path | Credential | Result |
| --- | --- | --- | --- |
| `GET` | `/users/me/api-keys` | Session cookie | List your active key metadata (`200`) |
| `POST` | `/users/me/api-keys` | Session cookie | Issue your key and return the credential once (`201`) |
| `DELETE` | `/users/me/api-keys/:id` | Session cookie | Revoke an owned key (`204`) |
| `GET` | `/public/v1/hackathons` | `X-API-Key` | List hackathons (`200`) |
| `GET` | `/public/v1/hackathons/:id` | `X-API-Key` | Read a hackathon (`200`) |
| `POST` | `/public/v1/hackathons` | `X-API-Key` | Create a hackathon and assign the key owner as organizer (`201`) |
| `PUT` | `/public/v1/hackathons/:id` | `X-API-Key` | Replace editable fields as organizer or platform admin (`200`) |
| `DELETE` | `/public/v1/hackathons/:id` | `X-API-Key` | Delete a hackathon as organizer or platform admin (`204`) |

Send the full key in `X-API-Key` over HTTPS. In Swagger, use **Authorize** to set the `publicApiKey` credential. Missing, invalid, and revoked keys return `401`. A valid key without permission to edit the hackathon returns `403`. The key owner’s current account permissions apply to each request.

The public hackathon routes share a rolling 60-second rate limit. Requests without a valid key use 20 requests per client IP. Requests with a valid key use 60 requests per account across addresses and key rotations. A request over its limit returns `429` with `Retry-After` in seconds. Counters are held in the Nest process and reset on restart. Key management uses the app session and has a separate route group.

### Teams

| Method   | Path                                | Access                               | Purpose                                      |
| -------- | ----------------------------------- | ------------------------------------ | -------------------------------------------- |
| `POST`   | `/hackathons/:hackathonId/teams`    | Authenticated registered participant | Create a team and join as its first member   |
| `GET`    | `/hackathons/:hackathonId/teams`    | Authenticated                        | List teams and their member counts           |
| `GET`    | `/hackathons/:hackathonId/teams/me` | Authenticated                        | Get the user's team in the hackathon, if any |
| `GET`    | `/teams/:id`                        | Authenticated                        | Get a team with its members                  |
| `PATCH` | `/teams/:id` | Leader or organizer | Edit during registration or in progress |
| `DELETE` | `/teams/:id` | Leader or organizer | Delete during registration |
| `POST` | `/teams/:id/join-requests` | Registered participant | Request to join during registration |
| `GET` | `/hackathons/:hackathonId/join-requests/me` | Authenticated | Read own join requests |
| `GET` | `/teams/:id/join-requests` | Team leader | Read incoming requests |
| `POST` | `/join-requests/:id/accept` | Team leader | Accept during registration |
| `POST` | `/join-requests/:id/reject` | Team leader | Reject a pending request |
| `DELETE` | `/join-requests/:id` | Request owner | Cancel a pending request |
| `DELETE` | `/teams/:id/members/:userId` | Team leader | Remove another member, subject to membership restrictions |
| `DELETE` | `/teams/:id/leave`                  | Authenticated team member            | Leave a team                                 |

Team operations also enforce applicable constraints on membership, team capacity and hackathon state within `TeamsService`. Creation, requesting to join and acceptance require active registration. Leaving and removing members require registration or in progress and no finalized submission; the last member may leave only during registration. Rejecting and canceling pending requests remain available subject to ownership/leader checks. The participant-facing team page exposes edit/delete to leaders; backend organizer permissions remain independent.

### Team submissions

All routes require authentication. Team members can read submission state, preview files, and download them in any phase. The GET routes also allow judges assigned to the same hackathon to access finalised submissions during active `EVALUATION`. `:teamId` is the team ID, and `:fileId` is the UUID of a file in that team's submission.

| Method   | Path                                          | Success | Purpose                                                                |
| -------- | --------------------------------------------- | ------- | ---------------------------------------------------------------------- |
| `GET`    | `/teams/:teamId/submission`                   | `200`   | Read submission status, files, limits, and blocked actions             |
| `POST`   | `/teams/:teamId/submission/files`             | `201`   | Upload one file in the multipart `file` field                          |
| `GET`    | `/teams/:teamId/submission/files/:fileId`     | `200`   | Stream a file as an `application/octet-stream` attachment              |
| `GET`    | `/teams/:teamId/submission/files/:fileId/url` | `200`   | Return a presigned storage URL as a raw string                         |
| `DELETE` | `/teams/:teamId/submission/files/:fileId`     | `200`   | Remove a file from the draft                                           |
| `POST`   | `/teams/:teamId/submission/submit`            | `201`   | Submit the draft and record its submission time                        |
| `POST`   | `/teams/:teamId/submission/unsubmit`          | `201`   | Reopen the draft and clear its submission time while keeping the files |

The signed URL expires after `FILE_URL_EXPIRATION_SECONDS` (one hour by default). The URL response sets `Cache-Control: private, no-store`. The submission card and jury viewer use this URL for JPG, PNG, and PDF previews. They fetch TXT and CSV contents through the attachment endpoint and display the text or a table. The CSV preview displays up to 100 rows and 50 columns. DOCX and PPTX are available as downloads in the UI. The browser needs access to `MINIO_PUBLIC_ENDPOINT` for signed previews. The example Compose configuration uses `http://localhost:9000`.

Upload, delete, submit, and unsubmit require team membership, the `IN_PROGRESS` phase, and a team size within the hackathon's configured range. Submit requires at least one file and locks uploads and deletions until the team unsubmits. Uploads respect the configured file count and the lower of the hackathon's per-file size limit and `MAX_FILE_UPLOAD_BYTES`.

Uploads accept PDF, DOCX, PPTX, TXT, CSV, JPG/JPEG, and PNG. The browser and server check the extension, declared MIME type, and file contents. JPG, PNG, and PDF are checked by file signature. DOCX and PPTX are checked for the expected Office ZIP entries. TXT and CSV must be valid UTF-8 without zero bytes, and CSV must pass parsing. The submission card uploads multiple selections one at a time and shows progress for each file. The UI shows **Saving** once the request body has been sent and the server response is pending.

Reading submission state and completing a mutation return the current submission state. It includes `isSubmitted`, `submittedAt` (ISO timestamp or `null`), `files` (each with `id`, `name`, and `fileType`), `filesLimit`, and `fileMaxSize` in bytes. The `blocked` object gives a reason for each unavailable action (`upload`, `delete`, `submit`, or `unsubmit`), or `null` if the action is allowed.

Common errors include `400` for invalid route parameters or a missing or invalid upload, `401` for missing or invalid authentication, `403` for unauthorised access, `404` for a missing team or submission file, `409` for a blocked action, and `413` for an oversized upload.

### Jury, scoring and rankings

All routes require authentication. Management permissions mean hackathon `ORGANIZER` or platform `ROLE_ADMIN`.

| Method | Path                                               | Access                                                               | Purpose                                                                         |
| ------ | -------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `POST` | `/hackathons/:hackathonId/judges`                  | Management; before evaluation starts                                 | Assign an existing user as `JURY` (`201`)                                       |
| `DELETE` | `/hackathons/:hackathonId/judges/:judgeId` | Management; before evaluation starts | Remove the specified JURY membership (`204`) |
| `GET`  | `/hackathons/:hackathonId/judges`                  | Authenticated                                                        | List judges (`200`)                                                             |
| `POST` | `/hackathons/:hackathonId/criteria`                | Management; before `IN_PROGRESS` starts                        | Create a scoring criterion (`201`)                                              |
| `PATCH` | `/hackathons/:hackathonId/criteria/:criterionId` | Management; before `IN_PROGRESS` starts | Partially update a scoring criterion (`200`) |
| `DELETE` | `/hackathons/:hackathonId/criteria/:criterionId` | Management; before `IN_PROGRESS` starts | Delete a scoring criterion (`204`) |
| `GET`  | `/hackathons/:hackathonId/criteria`                | Authenticated                                                        | List criteria (`200`)                                                           |
| `GET`  | `/hackathons/:hackathonId/jury/teams`              | Assigned judge; active `EVALUATION`                                  | List finalised submissions and personal evaluation progress (`200`)             |
| `PUT`  | `/hackathons/:hackathonId/teams/:teamId/scores`    | Assigned judge; active `EVALUATION`                                  | Insert or update personal criterion scores (`200`)                              |
| `GET`  | `/hackathons/:hackathonId/teams/:teamId/scores/me` | Assigned judge; finalised submission                                 | Read personal scores, including unscored criteria (`200`); no phase restriction |
| `GET`  | `/hackathons/:hackathonId/rankings`                | Management before evaluation ends; any authenticated user afterwards | Read calculated rankings (`200`)                                                |

- Criteria creation, editing and deletion are allowed before the scheduled `IN_PROGRESS` start, including before launch. Judge assignment and removal are allowed before the scheduled `EVALUATION` start. Both cutoffs are exclusive and apply to administrators too; a missing required phase returns `400`.
- Assigning a user who already has any hackathon membership returns `409`. Criterion titles are trimmed, non-empty, at most 100 characters before trimming, and unique within the hackathon. PATCH requires at least one field; omitted fields are preserved, a null title is invalid, and a null description clears it.
- Judge removal uses `judgeId` (the `hackathon_users.id` membership ID, not `users.id`) and only deletes a JURY membership in the specified hackathon. The account and other memberships remain intact; the removed judge may register as a participant if registration is open. Criterion editing and deletion are likewise scoped to the specified hackathon.
- Evaluation uses the interval `startAt <= now < endAt`. Scores are integers from 0 to 10; partial updates are accepted, duplicate or foreign criterion IDs are rejected, and only finalised teams can be scored. Omitted comments preserve previous feedback; explicit null or whitespace-only comments clear it. Comments have a maximum length of 1,000 characters.
- A judge's evaluation is complete only when at least one criterion exists and all criteria are scored. Rankings average the criterion scores of each complete evaluation, then average those judge averages equally. Partial evaluations are excluded. Round each team average to two decimal places before sorting by rounded average descending, then team ID ascending. Equal rounded averages share competition ranks (for example, `1, 1, 3`); the team ID only determines ordering within ties. Finalised teams without complete evaluations have null rank and average and appear last, ordered by ID.
- `400` indicates invalid input, a disallowed phase or an ineligible submission; `401` missing authentication; `403` insufficient permissions; `404` missing hackathon, team, target user, judge membership or criterion as applicable; `409` duplicate membership or criterion title.
- The hackathon details UI provides management controls before their respective cutoffs, judge evaluation during evaluation, management ranking previews during evaluation, and published rankings after evaluation ends. The jury viewer uses the team submission GET endpoints for submission state, file previews, and downloads.

### Chat

| Method | Path                               | Access               | Purpose                          |
| ------ | ---------------------------------- | -------------------- | -------------------------------- |
| `POST` | `/chat-rooms/private/:friendId`    | Authenticated accepted friend | Create or reuse a private chat and return `{ chatRoomId }` |
| `GET`  | `/chat-rooms/:chatRoomId/messages` | Authenticated member | Load persisted chat history |

Private-chat creation rejects self-chat with `400` and non-friends with `403`. It reuses an existing private room for the pair; otherwise it creates a room and both memberships transactionally. Team rooms are created alongside a team, and team membership changes also update chat membership. Removing a friend removes both users' memberships and evicts their sockets from the room; existing messages are retained.

The chat history endpoint returns messages in ascending `sentAt` order. Each message contains only the fields needed by the frontend:

```json
{
  "id": 1,
  "content": "Hello",
  "sentAt": "2026-11-16T12:00:00.000Z",
  "sender": {
    "id": 7,
    "username": "example"
  }
}
```

The `sender` is `null` if the account that sent the message has since been deleted. Authentication alone is not sufficient: the authenticated user must be a member of the requested chat room. A non-member receives `403`.

### Administration

All endpoints use `RolesGuard` with `@Roles(ROLE_ADMIN)`; other users receive `403`.

| Method  | Path                    | Access       | Purpose                                                                                       |
| ------- | ----------------------- | ------------ | --------------------------------------------------------------------------------------------- |
| `GET`   | `/admin/users`          | `ROLE_ADMIN` | Paginated users (`page`, `limit` up to 100, optional `search` up to 100 characters, case-insensitive match on username, full name or email); returns `{ data, total, page, limit }` |
| `PATCH` | `/admin/users/:id`      | `ROLE_ADMIN` | Edit `{ username?, fullName? }` (trimmed; username lowercased); empty, blank, `null` or unknown fields return `400`; `404` for unknown or deleted users; `409` when the username is taken |
| `PATCH` | `/admin/users/:id/role` | `ROLE_ADMIN` | Set `{ role: "ROLE_USER" \| "ROLE_ADMIN" }`; `409` when it would demote the last administrator |
| `DELETE` | `/admin/users/:id`      | `ROLE_ADMIN` | Soft-delete a user (`204`): sets `deleted_at`, blocks sign-in, OAuth and sessions, disconnects open sockets and rejects new ones; `409` for the last administrator |

## Socket.IO chat protocol

Socket.IO uses the `/chat` namespace for team and private chats and presence. Through the normal local Caddy entry point, the Socket.IO transport is proxied at `/socket.io/*`; the browser connects to the HTTPS application origin with credentials so the `accessToken` cookie is available during the handshake. The frontend connects only while authenticated and requests the WebSocket transport.

### Connection authentication

The gateway verifies the `accessToken` cookie during the Socket.IO handshake. If the cookie is missing or invalid, the connection is rejected. A connected socket still must join an individual room before it can receive messages. The server verifies membership both when joining and sending.

### Client-to-server events

| Event          | Payload                                   | Acknowledgement                                           | Purpose                                        |
| -------------- | ----------------------------------------- | --------------------------------------------------------- | ---------------------------------------------- |
| `join-chat`    | `{ chatRoomId: number }`                  | `{ success: boolean, error?: string }`                    | Verify membership and join `chat:<chatRoomId>` |
| `send-message` | `{ chatRoomId: number, content: string }` | `{ success: boolean, message?: Message, error?: string }` | Trim, validate, persist and broadcast a message |
| `leave-chat`   | `{ chatRoomId: number }`                  | None                                                      | Leave `chat:<chatRoomId>`                      |

Message content must be a string of 1–4,000 characters and cannot be blank after trimming. The server stores the trimmed content. The frontend applies a five-second timeout to acknowledgement-based events; timeout errors are separate from a server response with `success: false` and must be handled separately.

### Server-to-client events

| Event         | Payload   | Recipients                     | Purpose                          |
| ------------- | --------- | ------------------------------ | -------------------------------- |
| `new-message` | Saved message plus `chatRoomId` | Members of `chat:<chatRoomId>` | Deliver a persisted live message |
| `user-online` | `{ userId: number }` | Other connected sockets in `/chat` | Notify that the user's first socket connected |
| `user-offline` | `{ userId: number }` | Other connected sockets in `/chat` | Notify that the user's last socket disconnected |

The HTTP history message shape is:

```ts
type Message = {
  id: number;
  content: string;
  sentAt: string;
  sender: {
    id: number;
    username: string;
  } | null;
};
```

The live `new-message` payload also includes `chatRoomId`. The backend obtains sender identity from the verified JWT rather than trusting a user ID supplied by the browser, and loads sender `id` and `username` before emitting the message.

Presence tracks multiple simultaneous sockets per user and emits online/offline only on the first connection and final disconnection. Its state is in-memory and process-local; it is not persisted or coordinated across backend instances. Friend and friend-request HTTP responses include an `isOnline` snapshot, and the Friends page also consumes the live presence events.

### Profiles and skills

| Method   | Path                          | Access                                         | Purpose                                                      |
| -------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| `GET`    | `/users/me/profile`           | Authenticated                                  | Read own profile                                             |
| `POST`   | `/users/me/profile`           | Authenticated                                  | Create own profile                                           |
| `PATCH`  | `/users/me/profile`           | Authenticated                                  | Update own profile                                           |
| `GET`    | `/users/me/profile/avatar`    | Authenticated                                  | Stream the current user's avatar inline (`200`)              |
| `POST`   | `/users/me/profile/avatar`    | Authenticated                                  | Upload or replace the avatar and return a signed URL (`201`) |
| `DELETE` | `/users/me/profile/avatar`    | Authenticated                                  | Remove the avatar if present (`204`)                         |
| `GET`    | `/users/:id/public`           | Authenticated                                  | Read approved public profile fields, including an avatar URL |
| `GET`    | `/users/:id/public/avatar`    | Authenticated                                  | Stream the user's avatar for authenticated profile/search displays |
| `GET`    | `/users/search?q=...`         | Authenticated                                  | Search up to 10 users by username; results include avatar URLs |
| `GET`    | `/skills`                     | Authenticated                                  | List skills                                                  |
| `GET`    | `/skills/by-name`             | Authenticated                                  | Look up a skill by name                                      |
| `POST`   | `/skills`                     | Authenticated; profile ownership if applicable | Find/create skill and optionally associate it with a profile |
| `POST`   | `/skills/batch`               | Authenticated; profile ownership if applicable | Add multiple skills                                          |
| `GET`    | `/skills/profiles/:profileId` | Authenticated                                  | List a profile's skills                                      |
| `DELETE` | `/skills/profiles/:profileId` | Profile owner or `ROLE_ADMIN`                  | Remove profile-skill associations                            |
| `GET`    | `/skills/:id`                 | Authenticated                                  | Get a skill by ID                                            |
| `PATCH`  | `/skills/:id`                 | `ROLE_ADMIN`                                   | Update catalogue skill metadata                              |
| `DELETE` | `/skills/:id`                 | `ROLE_ADMIN`                                   | Delete a catalogue skill                                     |

These skill-specific permissions are enforced in `SkillsService`, including the administrative override for editing another user's profile-skill associations.

Avatar uploads take one JPG/JPEG or PNG in the multipart `file` field. The browser and server check the extension, declared MIME type, and image signature. A missing or invalid image returns `400`. An upload above `MAX_FILE_UPLOAD_BYTES` returns `413`. On success, the body is the raw presigned URL string, valid for `FILE_URL_EXPIRATION_SECONDS` (one hour by default). The profile page shows upload progress and displays the current avatar through the authenticated GET endpoint. That endpoint returns `404` when the profile or avatar is missing. Profile responses include the nullable `avatarFileId` and `avatarUrl` fields.

## Frontend-to-API mapping

| Frontend page                        | Main backend endpoints                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `/hackathon-explorer`                | `GET /hackathons`, `GET /hackathons/:id`                                                          |
| `/hackathons` | `GET /hackathons/mine?role=...`, `GET /hackathons` (admin All category) |                             |
| `/hackathons/new`                    | `POST /hackathons`                                                                                |
| `/hackathons/:id`                    | `GET /hackathons/:id`, `GET /hackathons/:id/current-phase`, membership, registration, own team, submission, jury, criteria, evaluation and ranking endpoints |
| `/hackathons` | `GET /hackathons/mine?role=...`, `GET /hackathons` (admin All category) |                        |
| `/hackathons/:id/team`               | Team membership and `/teams/:teamId/submission` endpoints                                         |
| `/profile`                           | `/users/me/profile`, `/users/me/profile/avatar`, and `/skills` endpoints                          |
| `/friends`                           | `/users/search`, `/users/:id/public`, `/users/:id/public/avatar`, and friendship endpoints       |
| `/users/:id`                          | `/users/:id/public`, `/users/:id/public/avatar`, and friendship endpoints                       |
| `/login`, `/register`, `/verify-otp` | `/auth` endpoints                                                                                 |
| `/admin/users`                       | `GET /admin/users`, `PATCH /admin/users/:id`, `PATCH /admin/users/:id/role`, `DELETE /admin/users/:id` |

## Local development tools

| URL                               | Purpose                          |
| --------------------------------- | -------------------------------- |
| `https://localhost:8443/api/docs` | Swagger UI                       |
| `http://localhost:5173`           | Frontend application             |
| `http://localhost:8081`           | Adminer, when enabled in Compose |

For local setup and environment variables, see [Development Setup](./DEVELOPMENT_SETUP.md). For coding standards and permissions, see [Development Guidelines](./DEVELOPMENT_GUIDELINES.md).

**API contract:** HackSpace application request and response fields now use `camelCase`, while PostgreSQL columns remain `snake_case`. See [API Contracts](./api_contracts.yml) for current payload schemas. Application endpoints use the `/api` prefix; the interactive Swagger UI is hosted at `/api/docs`.
