import { forwardRef, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtModule } from '@nestjs/jwt';
import { EmailModule } from '../../shared/email/email.module';
import { EmailService } from '../../shared/email/email.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { UserProfile } from '../users/entities/user-profile.entity';
import { Skill } from '../skills/entities/skill.entity';
import { UserRole } from '../users/entities/user-role.entity';
import { JwtStrategy } from './strategies/jwt.strategy';
import { StringValue } from 'ms';
import { RolesGuard } from './guards/roles.guard';
import { OAuthIdentity } from './entities/oauth-identity.entity';
import { ChatModule } from '../chat/chat.module';

// AuthModule wires together the authentication layer: registers JwtModule to sign 7-day access tokens
// using JWT_SECRET, imports EmailModule for verification/password-related emails, registers the User
// and related entities with TypeORM so their repositories can be injected into AuthService, exposes
// AuthController for authentication endpoints, and provides AuthService for the authentication logic.
@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: {
        expiresIn: process.env.JWT_EXPIRES_IN as StringValue,
      },
    }),
    EmailModule,
    forwardRef(() => ChatModule),
    TypeOrmModule.forFeature([
      User,
      UserProfile,
      Skill,
      UserRole,
      OAuthIdentity,
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, EmailService, JwtStrategy, RolesGuard],
  exports: [RolesGuard, JwtModule],
})
export class AuthModule {}
