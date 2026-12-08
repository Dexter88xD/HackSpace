import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOtpAttemptsToUsers1796694276871 implements MigrationInterface {
    name = 'AddOtpAttemptsToUsers1796694276871'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "otp_attempts" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "otp_attempts"`);
    }

}
