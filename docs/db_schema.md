# HackSpace database schema

The PostgreSQL schema is managed by TypeORM migrations in
`backend/src/database/migrations/`. The diagram below describes the intended
**freshly migrated schema** after the naming-standardisation changes.

- TypeScript entity properties use `camelCase`; physical PostgreSQL tables and
  columns use `snake_case` (for example, `User.fullName` maps to `users.full_name`).
- `user_skills` is the **shared skills catalogue**, not a direct user-to-skill table;
  the many-to-many junction is `user_profile_skills`.
- The `hackathon_settings.hackathon_id` foreign key stays on the settings table;
  the owning side of that one-to-one relationship has **not** moved.

## Entity relationship diagram

```mermaid
erDiagram
  user_roles ||--o{ users : "role_id"
  users ||--o| user_profiles : "user_id"
  files o|--o| user_profiles : "avatar_file_id"
  users ||--o{ oauth_identities : "user_id"
  users ||--o{ api_keys : "user_id"
  users ||--o{ friendships : "requester_id"
  users ||--o{ friendships : "addressee_id"
  users ||--o{ hackathon_users : "user_id"
  hackathons ||--o{ hackathon_users : "hackathon_id"
  hackathons ||--o{ hackathon_phases : "hackathon_id"
  hackathons ||--o| hackathon_settings : "hackathon_id"
  hackathons ||--o{ teams : "hackathon_id"
  hackathon_users ||--o| team_members : "hackathon_user_id"
  teams ||--o{ team_members : "team_id"
  teams ||--o{ team_join_requests : "team_id"
  hackathon_users ||--o{ team_join_requests : "hackathon_user_id"
  teams ||--o| team_submissions : "team_id"
  hackathons o|--o{ files : "hackathon_id"
  teams o|--o{ files : "team_id"
  users ||--o{ chat_members : "user_id"
  chat_rooms ||--o{ chat_members : "chat_room_id"
  chat_rooms ||--o{ messages : "chat_room_id"
  users o|--o{ messages : "sender_id"
  teams ||--o| chat_rooms : "team_id"
  hackathons ||--o{ chat_rooms : "hackathon_id"
  hackathons ||--o{ scoring_criteria : "hackathon_id"
  hackathon_users ||--o{ scores : "judge_id"
  teams ||--o{ scores : "team_id"
  scoring_criteria ||--o{ scores : "criterion_id"
  user_profiles ||--o{ user_profile_skills : "profile_id"
  user_skills ||--o{ user_profile_skills : "skill_id"

  user_roles {
    int id PK
    enum role_name
  }
  users {
    int id PK
    varchar username UK
    varchar full_name
    varchar email UK
    boolean email_verified
    varchar password_hash
    varchar otp_hash
    timestamp otp_expires_at
    int otp_resend_count
    timestamp otp_resend_blocked_until
    int otp_attempts
    int token_version
    timestamp deleted_at
    timestamp created_at
    timestamp updated_at
    int role_id FK
  }
  user_profiles {
    int id PK
    text bio
    uuid avatar_file_id FK,UK
    varchar organization_name
    varchar major
    timestamp created_at
    timestamp updated_at
    int user_id FK,UK
  }
  oauth_identities {
    int id PK
    enum provider
    varchar provider_user_id
    timestamp created_at
    int user_id FK
  }
  api_keys {
    uuid id PK
    int user_id FK
    bytea secret_digest
    timestamptz created_at
    timestamptz revoked_at
  }
  friendships {
    int id PK
    int requester_id FK
    int addressee_id FK
    varchar status
    timestamptz accepted_at
    timestamp created_at
    timestamp updated_at
  }
  hackathons {
    int id PK
    varchar title
    text description
    varchar organization_name
    timestamp start_at
    timestamp end_at
    timestamp created_at
    timestamp updated_at
  }
  hackathon_phases {
    int id PK
    enum phase_name
    text description
    timestamp start_at
    timestamp end_at
    int hackathon_id FK
  }
  hackathon_settings {
    int id PK
    int min_team_members
    int max_team_members
    int files_limit
    int file_max_size
    int hackathon_id FK,UK
  }
  hackathon_users {
    int id PK
    enum hack_role_name
    int user_id FK
    int hackathon_id FK
  }
  teams {
    int id PK
    varchar name
    text description
    timestamp created_at
    int hackathon_id FK
  }
  team_members {
    int id PK
    timestamp joined_at
    int team_id FK
    int hackathon_user_id FK,UK
  }
  chat_rooms {
    int id PK
    varchar title
    enum chat_room_type
    int hackathon_id FK
    int team_id FK,UK
  }
  chat_members {
    int id PK
    timestamp last_read_at
    int user_id FK
    int chat_room_id FK
  }
  messages {
    int id PK
    varchar content
    timestamp sent_at
    int chat_room_id FK
    int sender_id FK
  }
  scoring_criteria {
    int id PK
    varchar title
    text description
    timestamp created_at
    timestamp updated_at
    int hackathon_id FK
  }
  scores {
    int id PK
    int score
    text comment
    timestamp created_at
    timestamp updated_at
    int judge_id FK
    int team_id FK
    int criterion_id FK
  }
  user_skills {
    int id PK
    varchar name
    varchar normalized_name UK
  }
  user_profile_skills {
    int profile_id PK,FK
    int skill_id PK,FK
  }
  team_join_requests {
    int id PK
    timestamp created_at
    int team_id FK
    int hackathon_user_id FK
  }
  team_submissions {
    int team_id PK,FK
    int hackathon_id FK
    timestamptz submitted_at
  }
  files {
    uuid id PK
    text name
    enum bucket
    text stored_name
    enum file_type
    timestamp created_at
    int hackathon_id FK
    int team_id FK
  }
  pending_file_deletions {
    uuid id PK
    varchar bucket
    text stored_name
    int attempts
    text last_error
    timestamp last_attempt_at
    timestamp created_at
  }
```

## Constraints and important rules

| Table                 | Relevant constraint                                                | Purpose                                               |
| --------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| `users`               | Unique `username` and `email`                                      | Prevent duplicate accounts                            |
| `user_profiles`       | Unique `user_id` and unique nullable `avatar_file_id`              | At most one profile per user and one avatar file per profile |
| `oauth_identities`    | Unique (`provider`, `provider_user_id`)                            | One external identity per provider and provider user  |
| `api_keys`            | Partial unique `user_id` where `revoked_at IS NULL`; 32-byte digest | At most one active API key per user                   |
| `friendships`         | Unique unordered pair; `requester_id <> addressee_id`; status check | Prevent self-friendships and duplicate directional rows |
| `hackathons`          | `start_at < end_at`                                                | Enforce valid overall dates                           |
| `hackathon_phases`    | `start_at < end_at`                                                | Enforce valid phase dates                             |
| `hackathon_settings`  | Unique `hackathon_id`; file limits >= 1; valid min/max team size   | One settings row per hackathon, with valid limits     |
| `hackathon_users`     | Unique (`user_id`, `hackathon_id`)                                 | One registration per user per hackathon               |
| `teams`               | Unique (`hackathon_id`, `name`)                                    | No duplicate team names within a hackathon            |
| `team_members`        | Unique `hackathon_user_id`                                         | A registration may belong to at most one team         |
| `team_join_requests`  | Unique (`team_id`, `hackathon_user_id`)                            | At most one pending join request per user and team    |
| `team_submissions`    | Primary key `team_id`; composite FK (`team_id`, `hackathon_id`)    | One submission record per team scoped to its hackathon |
| `files`               | UUID PK; `bucket` and `file_type` enums; `ON DELETE SET NULL` FKs  | Metadata and MinIO key tracking for avatars and submissions |
| `chat_rooms`          | Unique nullable `team_id`; `chat_room_type` enum                   | At most one linked chat room per team; supports `private`, `team` and `global` room types |
| `chat_members`        | Unique (`user_id`, `chat_room_id`)                                 | A user has at most one membership in a room            |
| `messages`            | `content` varchar(4000); nullable sender                           | Persisted room messages; sender deletion keeps the message |
| `scoring_criteria`    | Unique (`hackathon_id`, `title`)                                   | Prevent duplicate criterion titles within a hackathon |
| `scores`              | Unique (`judge_id`, `team_id`, `criterion_id`); `0 <= score <= 10` | One integer score per judge/team/criterion            |
| `user_skills`         | Unique `normalized_name`                                           | Case/whitespace-normalised catalogue uniqueness       |
| `user_profile_skills` | Composite primary key (`profile_id`, `skill_id`)                   | No duplicate profile-skill association                |
| `pending_file_deletions` | Unique (`bucket`, `stored_name`)                                | Durable outbox for idempotent MinIO object cleanup    |

Hackathon settings defaults are `min_team_members = 1`, `max_team_members = 5`,
`files_limit = 1`, and `file_max_size = 10485760` (10 MiB, stored in **bytes**).
Both file limits must be positive; existing files are retained when settings
limits are reduced, while subsequent uploads and replacements use the new limits.
The minimum team size is enforced when submitting a project, not when creating a team.
A maximum reduction is rejected when an existing team already exceeds it.

Some constraints above are enforced by the database; additional domain rules
(such as only participants joining teams, team capacity, administrator overrides
and active registration windows) are enforced in NestJS services.

Team rooms are created in the same transaction as their team and initial member.
Current team members are mirrored into the room's `chat_members`; removing a
team member removes that chat membership. Private rooms are created or reused
for accepted friends, and ending a friendship removes both memberships without
deleting the room's message history. `messages.sender_id` uses `ON DELETE SET
NULL`; deleting a chat room cascades to its memberships and messages. The
`global` room type and `hackathon_id` relation exist in the schema but are not
currently exposed as chat features.

Migration `1796800000000-CreatePendingFileDeletions.ts` creates
`pending_file_deletions`. Submission file, hackathon, and profile avatar
deletions/replacements insert `(bucket, stored_name)` into
`pending_file_deletions` and remove the `files` row within the same database
transaction, then delete the MinIO object after commit. Failed MinIO deletions
retain their row with `attempts`, `last_error`, and `last_attempt_at` for
periodic idempotent retries by `FileCleanupService`.

## Jury and scoring

Migration `1795310793374-CreateJuryScoring.ts` creates `scoring_criteria` and `scores`. Judges reuse `hackathon_users` with `hack_role_name = JURY`; no separate judge table is introduced. `scores.judge_id` references the membership ID, not `users.id`.

- `scoring_criteria.title` is `varchar(100)` and non-null; `description` is nullable text. `scores.score` is a non-null integer; `comment` is nullable text. Both tables have non-null creation and update timestamps defaulting to `now()`.
- All four new foreign keys are non-null and use `ON DELETE CASCADE`: deleting a hackathon removes its criteria, and deleting a judge membership, team or criterion removes associated scores.
- The service enforces the judge role, same-hackathon relationships, finalised submission eligibility, phase restrictions and comment length; these are not additional database check constraints.
- Score writes use a transaction and upsert on the unique judge/team/criterion key, with shared hackathon and team locks and consistent criterion ordering. Rankings and evaluation completion are computed on demand, not stored in a separate table.

- Criteria can be created, edited or deleted before the scheduled `IN_PROGRESS` start, including pre-launch. Judge memberships can be assigned or removed before the scheduled `EVALUATION` start. Missing required phases reject management operations. These service-level restrictions apply to organisers and platform administrators alike.
- Judge removal deletes only the specified `JURY` membership in the hackathon; the platform account and other hackathon memberships remain intact. Criterion deletion is scoped to the specified hackathon. Existing foreign-key cascades remove dependent scores; normal management closes before scoring begins.
- Criterion updates preserve omitted fields, allow a null description, and enforce trimmed non-empty titles and the existing per-hackathon unique constraint. No new tables, columns or migrations are required for these management operations.
- Rankings include finalised teams only. Average all criterion scores for each complete judge evaluation, then average complete evaluations equally. Round the team average to two decimal places before sorting descending, with team ID ascending as the tie-breaker. Equal rounded averages share competition ranks (`1, 1, 3`). Teams without complete evaluations have null average and rank and sort last by ID.

## Naming and migration verification

The development team agreed to reset local databases when the physical FK and
skills-column names are standardised. The affected legacy physical columns are:

| Table              | Previous         | Target            |
| ------------------ | ---------------- | ----------------- |
| `users`            | `roleId`         | `role_id`         |
| `user_profiles`    | `userId`         | `user_id`         |
| `oauth_identities` | `userId`         | `user_id`         |
| `user_skills`      | `normalizedName` | `normalized_name` |

For a new or deliberately reset **local development** database, apply the
current migrations and seed data in that order. Do not modify applied migration
history on shared or production databases.

```bash
make migration
make seed
```

After migration, verify TypeORM's metadata against PostgreSQL without applying
unreviewed schema changes:

```bash
# Within the backend container, using the configured local database:
npm run typeorm -- schema:log -d src/database/data-source.ts
```

The actual migrations remain the authoritative source of physical constraints,
column types and delete behaviour.
