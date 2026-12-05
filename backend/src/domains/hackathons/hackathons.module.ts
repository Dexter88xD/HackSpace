import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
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
import { publicApiThrottleOptionsFromConfig } from '../auth/api-keys/public-api.guard';
import { User } from '../users/entities/user.entity';
import { HackathonUser } from './entities/hackathon-user.entity';
import { FilesModule } from '../../shared/files/files.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Hackathon,
      HackathonPhase,
      HackathonSettings,
      HackathonUser,
      User,
    ]),
    AuthModule,
    FilesModule,
    ApiKeysModule,
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: publicApiThrottleOptionsFromConfig,
    }),
  ],
  controllers: [HackathonsController, PublicHackathonsController],
  providers: [HackathonsService],
  exports: [HackathonsService],
})
export class HackathonsModule {}
