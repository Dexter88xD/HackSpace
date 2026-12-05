import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { User } from '../users/entities/user.entity';
import { AuthModule } from '../auth/auth.module';
import { ChatModule } from '../chat/chat.module';
import { ApiKeysModule } from '../auth/api-keys/api-keys.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    AuthModule,
    ChatModule,
    ApiKeysModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
