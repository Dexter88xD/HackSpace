import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPasswordResetOtpLimits1796256000001 implements MigrationInterface {
  name = 'AddPasswordResetOtpLimits1796256000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD "reset_otp_attempts" integer NOT NULL DEFAULT 0,
      ADD "reset_otp_requested_at" TIMESTAMP
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "reset_otp_requested_at",
      DROP COLUMN "reset_otp_attempts"
    `);
  }
}
