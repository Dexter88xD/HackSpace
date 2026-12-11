import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePendingFileDeletions1796800000000 implements MigrationInterface {
  name = 'CreatePendingFileDeletions1796800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "pending_file_deletions" (
        "id" uuid NOT NULL,
        "bucket" character varying(63) NOT NULL,
        "stored_name" text NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "last_error" text,
        "last_attempt_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pending_file_deletions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_pending_file_deletions_bucket_stored_name" UNIQUE ("bucket", "stored_name")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "pending_file_deletions"');
  }
}
