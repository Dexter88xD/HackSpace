import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoveUserRoleToUsers1795600000000 implements MigrationInterface {
  name = 'MoveUserRoleToUsers1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_role_enum" AS ENUM('ROLE_USER', 'ROLE_ADMIN')`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "role" "public"."user_role_enum" NOT NULL DEFAULT 'ROLE_USER'`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "role" = "user_roles"."role_name"::text::"public"."user_role_enum" FROM "user_roles" WHERE "users"."role_id" = "user_roles"."id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "role_id"`);
    await queryRunner.query(`DROP TABLE "user_roles"`);
    await queryRunner.query(`DROP TYPE "public"."user_roles_role_name_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_roles_role_name_enum" AS ENUM('ROLE_USER', 'ROLE_ADMIN')`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_roles" ("id" SERIAL NOT NULL, "role_name" "public"."user_roles_role_name_enum" NOT NULL, CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `INSERT INTO "user_roles" ("role_name") VALUES ('ROLE_USER'), ('ROLE_ADMIN')`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "role_id" integer`);
    await queryRunner.query(
      `UPDATE "users" SET "role_id" = "user_roles"."id" FROM "user_roles" WHERE "user_roles"."role_name"::text = "users"."role"::text`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1" FOREIGN KEY ("role_id") REFERENCES "user_roles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "role"`);
    await queryRunner.query(`DROP TYPE "public"."user_role_enum"`);
  }
}
