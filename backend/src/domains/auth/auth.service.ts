import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  InternalServerErrorException,
  UnauthorizedException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { RegisterDto } from './dto/register.dto';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'crypto';
import { EmailService } from '../../shared/email/email.service';
import { OtpVerificationDto } from './dto/otp-verification.dto';
import { LoginDto } from './dto/login.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { DataSource, IsNull, QueryFailedError, Repository } from 'typeorm';
import { RoleName, UserRole } from '../users/entities/user-role.entity';
import { OAuthIdentity, OAuthProvider } from './entities/oauth-identity.entity';
import { randomBytes } from 'crypto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { ChatGateway } from '../chat/chat.gateway';
import type { OAuthProfile } from './interfaces/oauth-profile.interface';

const MAX_RESET_ATTEMPTS = 5;
const RESET_COOLDOWN_MS = 3 * 60 * 1000;
const RESET_OTP_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserRole)
    private readonly roleRepository: Repository<UserRole>,
    @InjectRepository(OAuthIdentity)
    private readonly oauthIdentityRepository: Repository<OAuthIdentity>,
    @Inject(forwardRef(() => ChatGateway))
    private readonly chatGateway: ChatGateway,
  ) {}

  private readonly logger = new Logger(AuthService.name);
  // Validates the registration data, normalizes the email and username, checks for existing email/username,
  // hashes the password and verification OTP, creates and saves the user, then sends the OTP by email.
  async register(registerDto: RegisterDto) {
    if (registerDto.password !== registerDto.confirmPassword)
      throw new BadRequestException('Passwords do not match');
    const normalizedEmail = registerDto.email.trim().toLowerCase();
    const normalizedUsername = registerDto.username.trim().toLowerCase();
    const existingUser = await this.userRepository.findOne({
      where: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });
    if (existingUser) {
      if (existingUser.email === normalizedEmail)
        throw new ConflictException('Email is already registered');
      throw new ConflictException('Username is already taken');
    }
    if (Buffer.byteLength(registerDto.password) > 72) {
      throw new BadRequestException('Password is too long. Please shorten it');
    }
    const passwordHash = await bcrypt.hash(registerDto.password, 12);
    const otp = randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 12);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const defaultRole = await this.roleRepository.findOne({
      where: { roleName: RoleName.ROLE_USER },
    });
    if (!defaultRole) {
      throw new InternalServerErrorException('Unexpected server error');
    }
    const user = this.userRepository.create({
      fullName: registerDto.fullName,
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash: passwordHash,
      otpHash: otpHash,
      otpExpiresAt: otpExpiresAt,
      role: defaultRole,
    });
    try {
      await this.userRepository.save(user);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as { code?: string };
        if (driverError.code === '23505') {
          throw new ConflictException('Email or username already exists');
        }
      }
      throw error;
    }
    await this.emailService.sendVerificationMail(normalizedEmail, otp);
    return {
      message: 'Verification code sent to your email',
    };
  }

  // Normalizes the email, finds and validates the user's verification request and OTP,
  // marks the email as verified, clears the OTP data, and saves the updated user.
  async verify(otpVerificationDto: OtpVerificationDto) {
    const normalizedEmail = otpVerificationDto.email.trim().toLowerCase();

    const result = await this.userRepository.manager.transaction(
      async (manager) => {
        const user = await manager.findOne(User, {
          where: { email: normalizedEmail },
          lock: { mode: 'pessimistic_write' },
        });

        if (!user) {
          throw new UnauthorizedException('Invalid verification request');
        }

        if (user.emailVerified) {
          throw new ConflictException('Email is already verified');
        }

        if (!user.otpHash) {
          throw new BadRequestException('No verification code available');
        }

        if (!user.otpExpiresAt || user.otpExpiresAt < new Date()) {
          throw new BadRequestException('Verification code has expired');
        }

        const isOtpValid = await bcrypt.compare(
          otpVerificationDto.otp,
          user.otpHash,
        );

        if (!isOtpValid) {
          user.otpAttempts++;

          if (user.otpAttempts >= 5) {
            user.otpHash = null;
            user.otpExpiresAt = null;
          }

          await manager.save(user);

          return {
            success: false,
            maxAttemptsReached: user.otpAttempts >= 5,
          };
        }

        user.emailVerified = true;
        user.otpHash = null;
        user.otpExpiresAt = null;
        user.otpAttempts = 0;
        user.otpResendCount = 0;
        user.otpResendBlockedUntil = null;

        await manager.save(user);

        return { success: true };
      },
    );

    if (!result.success) {
      if (result.maxAttemptsReached) {
        throw new BadRequestException(
          'Too many incorrect attempts. Please request a new OTP.',
        );
      }

      throw new BadRequestException('Invalid OTP');
    }

    return { message: 'Email verified' };
  }

  // Normalizes the identifier (Email or Username), finds the user and verifies the password,
  // checks that the email is verified, generates a JWT access token
  // for the authenticated user, and returns the token.
  async signin(loginDto: LoginDto) {
    if (Buffer.byteLength(loginDto.password) > 72) {
      throw new BadRequestException('Password is too long. Please shorten it');
    }
    const normalizedIdentifier = loginDto.identifier.trim().toLowerCase();
    const user = await this.userRepository.findOne({
      where: [
        { email: normalizedIdentifier, deletedAt: IsNull() },
        { username: normalizedIdentifier, deletedAt: IsNull() },
      ],
    });
    if (
      !user ||
      !(await bcrypt.compare(loginDto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException({
        message: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS',
      });
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException({
        message: 'Please verify your email first',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }
    const accessToken = this.jwtService.sign({
      tokenVersion: user.tokenVersion,
      sub: user.id,
    });
    return {
      accessToken,
    };
  }

  // Normalizes the email, validates the user and verification status, generates a new OTP,
  // updates the OTP data, saves the user, and sends the new OTP by email.

  async resendOtp(email: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const otp: string | null = await this.userRepository.manager.transaction(
      async (manager) => {
        const user = await manager.findOne(User, {
          where: { email: normalizedEmail },
          lock: { mode: 'pessimistic_write' },
        });
        if (!user)
          throw new UnauthorizedException('Invalid verification request');

        if (user.emailVerified)
          throw new ConflictException('Email is already verified');

        if (user.otpResendBlockedUntil) {
          if (user.otpResendBlockedUntil > new Date()) {
            throw new HttpException(
              'Too many OTP resend requests. Please try again later.',
              HttpStatus.TOO_MANY_REQUESTS,
            );
          }
          user.otpResendCount = 0;
          user.otpResendBlockedUntil = null;
          await manager.save(user);
        }

        if (user.otpResendCount >= 5) {
          user.otpResendBlockedUntil = new Date(Date.now() + 10 * 60 * 1000);
          await manager.save(user);
          return null;
        }

        const otp = randomInt(100000, 1000000).toString();
        const otpHash = await bcrypt.hash(otp, 12);

        user.otpHash = otpHash;
        user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
        user.otpAttempts = 0;
        user.otpResendCount++;
        await manager.save(user);
        return otp;
      },
    );

    if (!otp) {
      throw new HttpException(
        'Too many OTP resend requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      await this.emailService.sendVerificationMail(normalizedEmail, otp);
    } catch {
      await this.userRepository.manager.transaction(async (manager) => {
        const user = await manager.findOne(User, {
          where: { email: normalizedEmail },
          lock: { mode: 'pessimistic_write' },
        });

        if (user && user.otpHash && (await bcrypt.compare(otp, user.otpHash))) {
          user.otpHash = null;
          user.otpExpiresAt = null;
          if (user.otpResendCount > 0) {
            user.otpResendCount--;
          }

          await manager.save(user);
        }
      });

      throw new InternalServerErrorException(
        'Unable to send verification email. Please try again.',
      );
    }

    return {
      message: 'Verification code sent to your email',
    };
  }

  // Retrieves the authenticated user by ID, rejects the request if the user no longer exists,
  // and returns only the user information that is safe and necessary for the frontend.
  async getMe(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role.roleName,
      email: user.email,
      emailVerified: user.emailVerified,
    };
  }

  getOAuthAuthorizationUrl(providerName: string) {
    const provider = this.getProvider(providerName);
    const state = randomBytes(32).toString('hex');
    const url = new URL(provider.authorizationUrl);
    url.searchParams.set('client_id', provider.clientId);
    url.searchParams.set('redirect_uri', provider.callbackUrl);
    url.searchParams.set('scope', provider.scope);
    if (provider.responseType) {
      url.searchParams.set('response_type', provider.responseType);
    }
    url.searchParams.set('state', state);
    return { url: url.toString(), state };
  }

  async authenticateWithOAuth(providerName: string, code: string) {
    const provider = this.getProvider(providerName);
    const profile = await provider.fetchProfile(code);
    if (!profile.email || !profile.emailVerified) {
      throw new UnauthorizedException(
        'The OAuth provider did not return a verified email address',
      );
    }
    const normalizedEmail = profile.email.toLowerCase();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const userRepository = manager.getRepository(User);
        const identityRepository = manager.getRepository(OAuthIdentity);
        const roleRepository = manager.getRepository(UserRole);
        const identity = await identityRepository.findOne({
          where: {
            provider: provider.provider,
            providerUserId: profile.providerUserId,
          },
          relations: { user: true },
        });
        let user: User | null | undefined = identity?.user;

        if (!user) {
          user = await userRepository.findOne({
            where: { email: normalizedEmail },
          });
          if (!user) {
            const defaultRole = await roleRepository.findOne({
              where: { roleName: RoleName.ROLE_USER },
            });
            if (!defaultRole) {
              throw new InternalServerErrorException('Unexpected server error');
            }
            const username = await this.getAvailableUsername(
              profile.username || normalizedEmail.split('@')[0],
              userRepository,
            );
            user = userRepository.create({
              username,
              fullName: profile.fullName || username,
              email: normalizedEmail,
              emailVerified: true,
              passwordHash: await bcrypt.hash(
                randomBytes(32).toString('hex'),
                12,
              ),
              role: defaultRole,
            });
            user = await userRepository.save(user);
          } else if (!user.emailVerified) {
            // The password was never proven to belong to the inbox owner, so replace it.
            user.emailVerified = true;
            user.passwordHash = await bcrypt.hash(
              randomBytes(32).toString('hex'),
              12,
            );
            user.otpHash = null;
            user.otpExpiresAt = null;
            user = await userRepository.save(user);
          }

          const newIdentity = identityRepository.create({
            provider: provider.provider,
            providerUserId: profile.providerUserId,
            user,
          });
          await identityRepository.save(newIdentity);
        }

        // Throwing here also rolls back any change made above.
        if (user.deletedAt)
          throw new UnauthorizedException('This account has been deleted');

        return this.jwtService.sign({
          sub: user.id,
          tokenVersion: user.tokenVersion,
        });
      });
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const identity = await this.oauthIdentityRepository.findOne({
          where: {
            provider: provider.provider,
            providerUserId: profile.providerUserId,
          },
          relations: { user: true },
        });
        if (identity?.user) {
          return this.jwtService.sign({
            sub: identity.user.id,
            tokenVersion: identity.user.tokenVersion,
          });
        }
      }
      throw error;
    }
  }

  private getProvider(providerName: string) {
    const provider = providerName.toLowerCase() as OAuthProvider;
    const configs: Record<
      OAuthProvider,
      {
        provider: OAuthProvider;
        clientId: string;
        clientSecret: string;
        authorizationUrl: string;
        tokenUrl: string;
        callbackUrl: string;
        scope: string;
        responseType?: string;
        fetchProfile: (code: string) => Promise<OAuthProfile>;
      }
    > = {
      [OAuthProvider.GOOGLE]: this.googleProvider(),
      [OAuthProvider.INTRA42]: this.intraProvider(),
    };
    const selected = configs[provider];
    if (
      !selected?.clientId ||
      !selected.clientSecret ||
      !selected.callbackUrl
    ) {
      throw new ServiceUnavailableException('OAuth provider is not configured');
    }
    return selected;
  }

  private googleProvider() {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
    const callbackUrl =
      process.env.GOOGLE_CALLBACK_URL ||
      'https://localhost/api/auth/oauth/google/callback';
    return {
      provider: OAuthProvider.GOOGLE,
      clientId,
      clientSecret,
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      callbackUrl,
      scope: 'openid email profile',
      responseType: 'code',
      fetchProfile: (code: string) =>
        this.fetchGoogleProfile(code, clientId, clientSecret, callbackUrl),
    };
  }

  private intraProvider() {
    const clientId = process.env.INTRA42_CLIENT_ID || '';
    const clientSecret = process.env.INTRA42_CLIENT_SECRET || '';
    const callbackUrl =
      process.env.INTRA42_CALLBACK_URL ||
      'https://localhost/api/auth/oauth/42/callback';
    return {
      provider: OAuthProvider.INTRA42,
      clientId,
      clientSecret,
      authorizationUrl: 'https://api.intra.42.fr/oauth/authorize',
      tokenUrl: 'https://api.intra.42.fr/oauth/token',
      callbackUrl,
      scope: 'public',
      responseType: 'code',
      fetchProfile: (code: string) =>
        this.fetchIntraProfile(code, clientId, clientSecret, callbackUrl),
    };
  }

  private async fetchGoogleProfile(
    code: string,
    clientId: string,
    clientSecret: string,
    redirectUri: string,
  ): Promise<OAuthProfile> {
    const token = await this.exchangeCode(
      'https://oauth2.googleapis.com/token',
      {
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      },
      'Google',
    );
    const user = await this.fetchJson<{
      sub: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
    }>(
      'https://openidconnect.googleapis.com/v1/userinfo',
      { Authorization: 'Bearer ' + token },
      'Google',
    );
    return {
      providerUserId: user.sub,
      username: user.email?.split('@')[0] || user.sub,
      fullName: user.name || user.given_name || user.email || user.sub,
      email: user.email || null,
      emailVerified: user.email_verified === true,
    };
  }

  private async fetchIntraProfile(
    code: string,
    clientId: string,
    clientSecret: string,
    redirectUri: string,
  ): Promise<OAuthProfile> {
    const token = await this.exchangeCode(
      'https://api.intra.42.fr/oauth/token',
      {
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      },
      '42 Intra',
    );
    const user = await this.fetchJson<{
      id: number;
      login: string;
      email: string;
      displayname?: string;
      first_name?: string;
      last_name?: string;
    }>(
      'https://api.intra.42.fr/v2/me',
      {
        Authorization: 'Bearer ' + token,
      },
      '42 Intra',
    );
    return {
      providerUserId: String(user.id),
      username: user.login,
      fullName:
        user.displayname ||
        `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
        user.login,
      email: user.email,
      emailVerified: true,
    };
  }

  private async exchangeCode(
    url: string,
    body: Record<string, string>,
    provider: string,
  ): Promise<string> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(body).toString(),
    });
    if (!response.ok)
      throw new UnauthorizedException(`${provider} OAuth failed`);
    const data = (await response.json()) as { access_token?: string };
    if (!data.access_token)
      throw new UnauthorizedException(`${provider} OAuth failed`);
    return data.access_token;
  }

  private async fetchJson<T>(
    url: string,
    headers: Record<string, string>,
    provider: string,
  ): Promise<T> {
    const response = await fetch(url, { headers });
    if (!response.ok)
      throw new UnauthorizedException(`${provider} OAuth failed`);
    return (await response.json()) as T;
  }

  private async getAvailableUsername(
    value: string,
    userRepository = this.userRepository,
  ) {
    const base =
      value
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .slice(0, 24) || 'user';
    let username = base;
    let suffix = 1;
    while (await userRepository.findOne({ where: { username } })) {
      username = `${base.slice(0, 24 - String(suffix).length - 1)}_${suffix}`;
      suffix += 1;
    }
    return username;
  }

  private getResetSecret(): string {
    const secret = process.env.RESET_TOKEN_SECRET;

    if (!secret || secret === process.env.JWT_SECRET)
      throw new InternalServerErrorException(
        'Password reset is not configured',
      );

    return secret;
  }

  async verifyResetOtp({ email, otp }: OtpVerificationDto) {
    const secret = this.getResetSecret();

    const resetToken = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(User);

      const user = await repository.findOne({
        where: {
          email: email.trim().toLowerCase(),
          emailVerified: true,
          deletedAt: IsNull(),
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (
        !user ||
        !user.otpHash ||
        !user.otpExpiresAt ||
        user.otpExpiresAt <= new Date() ||
        user.otpAttempts >= MAX_RESET_ATTEMPTS
      ) {
        return null;
      }

      if (!(await bcrypt.compare(otp, user.otpHash))) {
        user.otpAttempts++;

        if (user.otpAttempts >= MAX_RESET_ATTEMPTS) {
          user.otpHash = null;
          user.otpExpiresAt = null;
        }

        await repository.save(user);
        return null;
      }

      user.otpHash = null;
      user.otpExpiresAt = null;
      user.otpAttempts = 0;

      await repository.save(user);

      return this.jwtService.sign(
        { sub: user.id, pwd: user.passwordHash.slice(-10) },
        { secret, expiresIn: '10m' },
      );
    });

    if (!resetToken) throw new BadRequestException('Invalid or expired code');

    return { resetToken, message: 'Code verified' };
  }

  async forgotPassword({ email }: ResendVerificationDto) {
    const response = {
      message: 'If an account with that email exists, a code has been sent',
    };

    const normalizedEmail = email.trim().toLowerCase();

    const otp = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(User);

      const user = await repository.findOne({
        where: {
          email: normalizedEmail,
          emailVerified: true,
          deletedAt: IsNull(),
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) return null;

      if (
        user.otpResendBlockedUntil &&
        user.otpResendBlockedUntil > new Date()
      ) {
        return null;
      }

      const code = randomInt(100000, 1000000).toString();

      user.otpHash = await bcrypt.hash(code, 12);
      user.otpExpiresAt = new Date(Date.now() + RESET_OTP_TTL_MS);
      user.otpResendBlockedUntil = new Date(Date.now() + RESET_COOLDOWN_MS);
      user.otpAttempts = 0;

      await repository.save(user);

      return code;
    });

    if (otp) {
      try {
        await this.emailService.sendVerificationMail(
          normalizedEmail,
          otp,
          'reset-password',
        );
      } catch {
        this.logger.error('Failed to send password reset email');
      }
    }

    return response;
  }

  async updatePassword(updatePasswordDto: UpdatePasswordDto) {
    if (updatePasswordDto.password !== updatePasswordDto.confirmPassword)
      throw new BadRequestException('Passwords do not match');

    let payload: { sub: number; pwd: string };
    try {
      payload = this.jwtService.verify(updatePasswordDto.resetToken, {
        secret: this.getResetSecret(),
      });
    } catch {
      throw new BadRequestException('Invalid or expired token');
    }
    const user = await this.userRepository.findOne({
      where: {
        id: payload.sub,
        emailVerified: true,
        deletedAt: IsNull(),
      },
    });

    if (!user || payload.pwd !== user.passwordHash.slice(-10)) {
      throw new BadRequestException('Invalid or expired token');
    }

    if (Buffer.byteLength(updatePasswordDto.password) > 72) {
      throw new BadRequestException('Password is too long. Please shorten it');
    }

    const result = await this.userRepository.update(
      {
        id: user.id,
        passwordHash: user.passwordHash,
        emailVerified: true,
        deletedAt: IsNull(),
      },
      {
        passwordHash: await bcrypt.hash(updatePasswordDto.password, 12),
        otpHash: null,
        otpExpiresAt: null,
        tokenVersion: user.tokenVersion + 1,
      },
    );

    if (result.affected !== 1) {
      throw new BadRequestException('Invalid or expired token');
    }

    this.chatGateway.disconnectUser(user.id);

    return {
      message: 'Password updated successfully',
    };
  }
}
