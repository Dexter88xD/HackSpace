import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateApiKeys1796256000000 implements MigrationInterface {
  name = 'CreateApiKeys1796256000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "api_keys" (
        "id" uuid PRIMARY KEY,
        "user_id" integer NOT NULL,
        "secret_digest" bytea NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "revoked_at" timestamptz,
        CONSTRAINT "FK_api_keys_user"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_api_keys_digest_length"
          CHECK (octet_length("secret_digest") = 32)
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_api_keys_user_id" ON "api_keys" ("user_id")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_api_keys_active_user"
      ON "api_keys" ("user_id") WHERE "revoked_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "api_keys"');
  }
}
