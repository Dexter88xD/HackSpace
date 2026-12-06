import { IsNotEmpty, IsString, IsEmail, IsOptional } from 'class-validator';

export class OtpVerificationDto {
  @IsEmail()
  email!: string;

  @IsNotEmpty()
  @IsString()
  otp!: string;

  @IsString()
  @IsOptional()
  purpose!: string;
}
