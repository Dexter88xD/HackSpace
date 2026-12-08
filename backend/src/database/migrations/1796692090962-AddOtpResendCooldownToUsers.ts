import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOtpResendCooldownToUsers1796692090962 implements MigrationInterface {
  name = 'AddOtpResendCooldownToUsers1796692090962';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "otp_resend_count" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "otp_resend_blocked_until" TIMESTAMP`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "otp_resend_blocked_until"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "otp_resend_count"`,
    );
  }
}
