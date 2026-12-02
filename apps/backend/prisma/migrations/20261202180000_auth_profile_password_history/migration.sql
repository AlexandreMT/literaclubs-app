-- 1. profile, copied from user
CREATE TABLE "profile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profile_pkey" PRIMARY KEY ("id")
);

INSERT INTO "profile" ("id", "name", "avatar_url", "created_at", "updated_at")
SELECT "id", "name", "avatar_url", "created_at", "updated_at" FROM "user";

ALTER TABLE "profile" ADD CONSTRAINT "profile_id_fkey" FOREIGN KEY ("id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. password becomes a history (the current id of each password is the user id)
ALTER TABLE "password" DROP CONSTRAINT "password_id_fkey";

ALTER TABLE "password" ADD COLUMN "user_id" TEXT;

UPDATE "password" SET "user_id" = "id";

ALTER TABLE "password" ALTER COLUMN "user_id" SET NOT NULL;

ALTER TABLE "password" DROP COLUMN "updated_at";

CREATE INDEX "password_user_id_created_at_idx" ON "password"("user_id", "created_at" DESC);

ALTER TABLE "password" ADD CONSTRAINT "password_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. user keeps only the login data
ALTER TABLE "user" DROP COLUMN "name", DROP COLUMN "avatar_url";
