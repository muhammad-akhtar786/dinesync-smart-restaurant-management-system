import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796027065265 implements MigrationInterface {
  name = 'InitialSchema1796027065265';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."admin_audit_logs_action_enum" AS ENUM('EMAIL_VERIFIED', 'PASSWORD_RESET', 'VERIFICATION_FAILED', 'RESET_FAILED', 'VERIFICATION_SENT', 'RESET_TOKEN_SENT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."admin_audit_logs_status_enum" AS ENUM('SUCCESS', 'FAILED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid, "action" "public"."admin_audit_logs_action_enum" NOT NULL, "ipAddress" character varying, "userAgent" text, "metadata" text, "status" "public"."admin_audit_logs_status_enum" NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_83a1bd6ecb101e04b4f8d9991b" ON "admin_audit_logs" ("userId", "createdAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_email_verification_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "email" character varying NOT NULL, "token" character varying NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP NOT NULL, "isUsed" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_567ebcf7b9ca8007eaf9000994d" UNIQUE ("email"), CONSTRAINT "PK_af7e09fb17203017d179970228b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_password_reset_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "email" character varying NOT NULL, "token" character varying(500) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP NOT NULL, "isUsed" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_b92f0e843ef240ef6bbb2c42a70" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "permissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code" character varying(100) NOT NULL, "resource" character varying(50) NOT NULL, "action" character varying(50) NOT NULL, "description" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_8dad765629e83229da6feda1c1d" UNIQUE ("code"), CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "role_permissions" ("role_id" uuid NOT NULL, "permission_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_25d24010f53bb80b78e412c9656" PRIMARY KEY ("role_id", "permission_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "description" text, "is_system" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_f6d54f95c31b73fb1bdd8e91d0c" UNIQUE ("code"), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_credentials" ("user_id" uuid NOT NULL, "password_hash" character varying(255) NOT NULL, "password_updated_at" TIMESTAMP, "failed_login_count" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_dd0918407944553611bb3eb3ddc" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."users_status_enum" AS ENUM('ACTIVE', 'SUSPENDED', 'DELETED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying NOT NULL, "full_name" character varying(255) NOT NULL, "avatar_url" character varying, "role_id" uuid, "status" "public"."users_status_enum" NOT NULL DEFAULT 'ACTIVE', "last_login_at" TIMESTAMP, "isEmailVerified" boolean NOT NULL DEFAULT false, "emailVerifiedAt" TIMESTAMP, "restaurantId" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "token_hash" character varying(255) NOT NULL, "family_id" uuid NOT NULL, "issued_at" TIMESTAMP NOT NULL, "expires_at" TIMESTAMP NOT NULL, "revoked_at" TIMESTAMP, "replaced_by_token_id" uuid, "user_agent" character varying(500), "ip_address" character varying(45), "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "email_verification_token" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "customerId" character varying NOT NULL, "email" character varying NOT NULL, "token" character varying NOT NULL, "tableToken" character varying(1000), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP NOT NULL, "isUsed" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_ca19611f1b732d02e657e5ddacb" UNIQUE ("email"), CONSTRAINT "PK_8a4ba9e58712768183e862529f6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying NOT NULL, "password" character varying, "role" character varying NOT NULL DEFAULT 'customer', "firstName" character varying, "lastName" character varying, "dateOfBirth" character varying, "phoneNumber" character varying, "profilePicture" bytea, "googleId" character varying, "isGoogleLogin" boolean NOT NULL DEFAULT false, "googleProfilePicUrl" character varying, "isEmailVerified" boolean NOT NULL DEFAULT false, "emailVerifiedAt" TIMESTAMP, CONSTRAINT "UQ_fdb2f3ad8115da4c7718109a6eb" UNIQUE ("email"), CONSTRAINT "PK_a7a13f4cacb744524e44dfdad32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "password_reset_token" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "customerId" character varying NOT NULL, "email" character varying NOT NULL, "token" character varying(500) NOT NULL, "tableToken" character varying(1000), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP NOT NULL, "isUsed" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_838af121380dfe3a6330e04f5bb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."menu_category_status_enum" AS ENUM('active', 'inactive')`,
    );
    await queryRunner.query(
      `CREATE TABLE "menu_category" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "restaurantId" uuid NOT NULL, "name" character varying(50) NOT NULL, "description" text, "displayOrder" integer NOT NULL DEFAULT '0', "status" "public"."menu_category_status_enum" NOT NULL DEFAULT 'active', "isDeleted" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_246dfbfa0f3b0a4e953f7490544" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4f1d952339a20edaa4164e4bf7" ON "menu_category" ("restaurantId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "menu_item_photos" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "menuItemId" uuid NOT NULL, "data" bytea NOT NULL, "mimeType" character varying NOT NULL, "isPrimary" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_20a22e64ec6a768f240d3466291" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_199d27e0252b0da879c3a0a05d" ON "menu_item_photos" ("menuItemId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "modifier_option" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "groupId" uuid NOT NULL, "name" character varying NOT NULL, "priceAdjustment" numeric(12,2) NOT NULL DEFAULT '0', "status" character varying NOT NULL DEFAULT 'active', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_a973756efc5f49296945f6acfa5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3488a2f88390b23a0968bd1ed0" ON "modifier_option" ("groupId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."modifier_group_selectiontype_enum" AS ENUM('single', 'multiple')`,
    );
    await queryRunner.query(
      `CREATE TABLE "modifier_group" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "restaurantId" uuid NOT NULL, "name" character varying NOT NULL, "selectionType" "public"."modifier_group_selectiontype_enum" NOT NULL, "isRequired" boolean NOT NULL DEFAULT false, "minSelections" integer NOT NULL DEFAULT '0', "maxSelections" integer NOT NULL DEFAULT '0', "displayOrder" integer NOT NULL DEFAULT '0', "status" character varying NOT NULL DEFAULT 'active', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_bda4dae1e8b5e69941a9c26b363" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2fe77e8d92fe42020bca283d65" ON "modifier_group" ("restaurantId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."menu_items_status_enum" AS ENUM('available', 'unavailable', 'sold_out')`,
    );
    await queryRunner.query(
      `CREATE TABLE "menu_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "restaurantId" uuid NOT NULL, "categoryId" uuid NOT NULL, "name" character varying(80) NOT NULL, "price" numeric(12,2) NOT NULL, "description" text, "prepTimeMinutes" integer NOT NULL DEFAULT '0', "status" "public"."menu_items_status_enum" NOT NULL, "isChefRecommended" boolean NOT NULL DEFAULT false, "isDeleted" boolean NOT NULL DEFAULT false, "popularityScore" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_57e6188f929e5dc6919168620c8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bbb70a226b40338a01226b6b17" ON "menu_items" ("restaurantId", "categoryId", "isDeleted", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cd23cc296733ebae2a31f2e570" ON "menu_items" ("restaurantId", "isDeleted", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_69bf08c96d8fada9f36f101216" ON "menu_items" ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d56e5ccc298e8bf721f75a7eb9" ON "menu_items" ("categoryId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a8ff5699334d3ca7b07421af0a" ON "menu_items" ("restaurantId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "menu_item_modifier_group" ("menuItemId" uuid NOT NULL, "groupId" uuid NOT NULL, CONSTRAINT "PK_6900a312505f2d07085180420c6" PRIMARY KEY ("menuItemId", "groupId"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "table" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "restaurantId" uuid NOT NULL, "table_number" character varying(50) NOT NULL, "capacity" integer NOT NULL, "location" character varying(100), "description" text, "status" character varying(20) NOT NULL DEFAULT 'active', "qrToken" character varying(500), "qrTokenCreatedAt" TIMESTAMP, "waiter_id" uuid, "occupancyStatus" character varying(20) NOT NULL DEFAULT 'available', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_fdda8322566772d85c4eef2d7c7" UNIQUE ("restaurantId", "table_number"), CONSTRAINT "PK_28914b55c485fc2d7a101b1b2a4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_status_enum" AS ENUM('pending_acceptance', 'accepted', 'rejected', 'received', 'preparing', 'ready', 'served', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" SERIAL NOT NULL, "orderId" character varying(50) NOT NULL, "restaurantId" uuid, "maxPrepTimeMinutes" integer NOT NULL DEFAULT '0', "table_id" uuid, "customer_id" uuid, "tableNumber" character varying(100) NOT NULL, "guestName" character varying(100), "items" json NOT NULL, "specialRequests" text, "subtotal" numeric(10,2) NOT NULL, "tax" numeric(10,2) NOT NULL, "total" numeric(10,2) NOT NULL, "discountPercentage" numeric(10,2) NOT NULL DEFAULT '0', "discountAmount" numeric(10,2) NOT NULL DEFAULT '0', "finalTotal" numeric(10,2), "paymentMethod" character varying(50), "status" "public"."orders_status_enum" NOT NULL DEFAULT 'pending_acceptance', "isPaid" boolean NOT NULL DEFAULT false, "billRequestedAt" TIMESTAMP, "paidAt" TIMESTAMP, "waiter_id" uuid, "acceptedAt" TIMESTAMP, "sentToKitchenAt" TIMESTAMP, "rejectedAt" TIMESTAMP, "rejectionReason" text, "servedAt" TIMESTAMP, "lastItemAddedAt" TIMESTAMP, "kitchenReceivedAt" TIMESTAMP, "kitchenPreparingAt" TIMESTAMP, "kitchenReadyAt" TIMESTAMP, "version" integer NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "isDeleted" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_41ba27842ac1a2c24817ca59eaa" UNIQUE ("orderId"), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "restaurantId" uuid NOT NULL, "customerId" uuid NOT NULL, "menuItemId" uuid NOT NULL, "orderId" uuid, "rating" integer NOT NULL, "comment" text, "isDeleted" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6d99bdfa69280ede313699fab9" ON "reviews" ("customerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_43e87b1994c27d4d08b2901b1c" ON "reviews" ("menuItemId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_92ad8cd051c76d10e284bbc328" ON "reviews" ("restaurantId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "menu_item_modifier_groups" ("menuItemId" uuid NOT NULL, "groupId" uuid NOT NULL, CONSTRAINT "PK_055f71de33ee3bd95c38e17f238" PRIMARY KEY ("menuItemId", "groupId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_708bd8764fe5cd84232652fbe4" ON "menu_item_modifier_groups" ("menuItemId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_db8259f75b930d79923a7b7e15" ON "menu_item_modifier_groups" ("groupId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_178199805b901ccd220ab7740ec" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_17022daf3f885f7d35423e9971e" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_credentials" ADD CONSTRAINT "FK_dd0918407944553611bb3eb3ddc" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_2df65cc5ccbeba13c4e1748ff85" FOREIGN KEY ("replaced_by_token_id") REFERENCES "refresh_tokens"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_photos" ADD CONSTRAINT "FK_199d27e0252b0da879c3a0a05d0" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "modifier_option" ADD CONSTRAINT "FK_3488a2f88390b23a0968bd1ed00" FOREIGN KEY ("groupId") REFERENCES "modifier_group"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_items" ADD CONSTRAINT "FK_d56e5ccc298e8bf721f75a7eb96" FOREIGN KEY ("categoryId") REFERENCES "menu_category"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_group" ADD CONSTRAINT "FK_117d435e5fb004891d37eaf3164" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_group" ADD CONSTRAINT "FK_87fa51f2c206ffd16e676428ace" FOREIGN KEY ("groupId") REFERENCES "modifier_group"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "table" ADD CONSTRAINT "FK_534553487a423a60987b14fe6cd" FOREIGN KEY ("waiter_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_3d36410e89a795172fa6e0dd968" FOREIGN KEY ("table_id") REFERENCES "table"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_772d0ce0473ac2ccfa26060dbe9" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_1aeeb86b9610f47f8a28e2be1db" FOREIGN KEY ("waiter_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_6d99bdfa69280ede313699fab92" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_43e87b1994c27d4d08b2901b1c6" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "FK_708bd8764fe5cd84232652fbe42" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "FK_db8259f75b930d79923a7b7e15e" FOREIGN KEY ("groupId") REFERENCES "modifier_group"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_groups" DROP CONSTRAINT "FK_db8259f75b930d79923a7b7e15e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_groups" DROP CONSTRAINT "FK_708bd8764fe5cd84232652fbe42"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "FK_43e87b1994c27d4d08b2901b1c6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reviews" DROP CONSTRAINT "FK_6d99bdfa69280ede313699fab92"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_1aeeb86b9610f47f8a28e2be1db"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_772d0ce0473ac2ccfa26060dbe9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_3d36410e89a795172fa6e0dd968"`,
    );
    await queryRunner.query(
      `ALTER TABLE "table" DROP CONSTRAINT "FK_534553487a423a60987b14fe6cd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_group" DROP CONSTRAINT "FK_87fa51f2c206ffd16e676428ace"`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_modifier_group" DROP CONSTRAINT "FK_117d435e5fb004891d37eaf3164"`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_items" DROP CONSTRAINT "FK_d56e5ccc298e8bf721f75a7eb96"`,
    );
    await queryRunner.query(
      `ALTER TABLE "modifier_option" DROP CONSTRAINT "FK_3488a2f88390b23a0968bd1ed00"`,
    );
    await queryRunner.query(
      `ALTER TABLE "menu_item_photos" DROP CONSTRAINT "FK_199d27e0252b0da879c3a0a05d0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_2df65cc5ccbeba13c4e1748ff85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_credentials" DROP CONSTRAINT "FK_dd0918407944553611bb3eb3ddc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "FK_17022daf3f885f7d35423e9971e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "FK_178199805b901ccd220ab7740ec"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_db8259f75b930d79923a7b7e15"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_708bd8764fe5cd84232652fbe4"`,
    );
    await queryRunner.query(`DROP TABLE "menu_item_modifier_groups"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_92ad8cd051c76d10e284bbc328"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_43e87b1994c27d4d08b2901b1c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6d99bdfa69280ede313699fab9"`,
    );
    await queryRunner.query(`DROP TABLE "reviews"`);
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP TYPE "public"."orders_status_enum"`);
    await queryRunner.query(`DROP TABLE "table"`);
    await queryRunner.query(`DROP TABLE "menu_item_modifier_group"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a8ff5699334d3ca7b07421af0a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d56e5ccc298e8bf721f75a7eb9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_69bf08c96d8fada9f36f101216"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_cd23cc296733ebae2a31f2e570"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bbb70a226b40338a01226b6b17"`,
    );
    await queryRunner.query(`DROP TABLE "menu_items"`);
    await queryRunner.query(`DROP TYPE "public"."menu_items_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2fe77e8d92fe42020bca283d65"`,
    );
    await queryRunner.query(`DROP TABLE "modifier_group"`);
    await queryRunner.query(
      `DROP TYPE "public"."modifier_group_selectiontype_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3488a2f88390b23a0968bd1ed0"`,
    );
    await queryRunner.query(`DROP TABLE "modifier_option"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_199d27e0252b0da879c3a0a05d"`,
    );
    await queryRunner.query(`DROP TABLE "menu_item_photos"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_4f1d952339a20edaa4164e4bf7"`,
    );
    await queryRunner.query(`DROP TABLE "menu_category"`);
    await queryRunner.query(`DROP TYPE "public"."menu_category_status_enum"`);
    await queryRunner.query(`DROP TABLE "password_reset_token"`);
    await queryRunner.query(`DROP TABLE "customer"`);
    await queryRunner.query(`DROP TABLE "email_verification_token"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."users_status_enum"`);
    await queryRunner.query(`DROP TABLE "user_credentials"`);
    await queryRunner.query(`DROP TABLE "roles"`);
    await queryRunner.query(`DROP TABLE "role_permissions"`);
    await queryRunner.query(`DROP TABLE "permissions"`);
    await queryRunner.query(`DROP TABLE "admin_password_reset_tokens"`);
    await queryRunner.query(`DROP TABLE "admin_email_verification_tokens"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_83a1bd6ecb101e04b4f8d9991b"`,
    );
    await queryRunner.query(`DROP TABLE "admin_audit_logs"`);
    await queryRunner.query(
      `DROP TYPE "public"."admin_audit_logs_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."admin_audit_logs_action_enum"`,
    );
  }
}
