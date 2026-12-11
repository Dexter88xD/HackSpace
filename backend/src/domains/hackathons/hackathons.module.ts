import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Hackathon } from './entities/hackathon.entity';
import { HackathonsService } from './hackathons.service';
import { HackathonPhase } from './entities/hackathon-phase.entity';
import { HackathonSettings } from './entities/hackathon-settings.entity';
import {
  HackathonsController,
  PublicHackathonsController,
} from './hackathons.controller';
import { AuthModule } from '../auth/auth.module';
import { ApiKeysModule } from '../auth/api-keys/api-keys.module';
import { User } from '../users/entities/user.entity';
import { HackathonUser } from './entities/hackathon-user.entity';
import { FilesModule } from '../../shared/files/files.module';
import { ChatModule } from '../chat/chat.module';
import { ChatMember } from '../chat/entities/chat-member.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Hackathon,
      HackathonPhase,
      HackathonSettings,
      HackathonUser,
      User,
      ChatMember,
    ]),
    AuthModule,
    FilesModule,
    ApiKeysModule,
    ChatModule,
  ],
  controllers: [HackathonsController, PublicHackathonsController],
  providers: [HackathonsService],
  exports: [HackathonsService],
})
export class HackathonsModule {}
