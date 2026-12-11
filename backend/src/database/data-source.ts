import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { User } from '../domains/users/entities/user.entity';
import { UserRole } from '../domains/users/entities/user-role.entity';
import { UserProfile } from '../domains/users/entities/user-profile.entity';
import { Skill } from '../domains/skills/entities/skill.entity';
import { Hackathon } from '../domains/hackathons/entities/hackathon.entity';
import { OAuthIdentity } from '../domains/auth/entities/oauth-identity.entity';
import { ApiKey } from '../domains/auth/api-keys/api-key.entity';
import { HackathonPhase } from '../domains/hackathons/entities/hackathon-phase.entity';
import { HackathonSettings } from '../domains/hackathons/entities/hackathon-settings.entity';
import { HackathonUser } from '../domains/hackathons/entities/hackathon-user.entity';
import { TeamSubmission } from '../domains/teams/entities/team-submission.entity';
import { Team } from '../domains/teams/entities/team.entity';
import { TeamMember } from '../domains/teams/entities/team-member.entity';
import { TeamJoinRequest } from '../domains/teams/entities/team-join-request.entity';
import { StoredFile } from '../shared/files/entities/stored-file.entity';
import { PendingFileDeletion } from '../shared/files/entities/pending-file-deletion.entity';
import { ChatMember } from '../domains/chat/entities/chat-member.entity';
import { Message } from '../domains/chat/entities/message.entity';
import { ChatRoom } from '../domains/chat/entities/chat-room.entity';
import { Friendship } from '../domains/friendships/entities/friendship.entity';
import { Score } from '../domains/jury/entities/score.entity';
import { ScoringCriterion } from '../domains/jury/entities/scoring-criterion.entity';

loadEnv({ path: '../.env', quiet: true });

export default new DataSource({
  type: 'postgres',
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT),
  username: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,

  entities: [
    User,
    UserRole,
    UserProfile,
    Skill,
    OAuthIdentity,
    ApiKey,
    Hackathon,
    HackathonPhase,
    HackathonSettings,
    HackathonUser,
    Team,
    TeamSubmission,
    TeamMember,
    TeamJoinRequest,
    StoredFile,
    PendingFileDeletion,
    ChatRoom,
    ChatMember,
    Message,
    Friendship,
    Score,
    ScoringCriterion,
  ],

  migrations: [__dirname + '/migrations/*{.ts,.js}'],
});
