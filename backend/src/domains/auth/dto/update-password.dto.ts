import { IsString } from 'class-validator'

export class UpdatePasswordDto {
	@IsString()
	resetToken!: string;

	@I
}