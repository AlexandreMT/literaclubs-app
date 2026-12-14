-- CreateTable
CREATE TABLE "club" (
    "id" TEXT NOT NULL,
    "slug" TEXT,
    "slug_customized" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "cover_media_id" TEXT,
    "club_type" TEXT,
    "primary_language" TEXT,
    "country_code" TEXT,
    "city" TEXT,
    "audience" TEXT,
    "age_range" TEXT NOT NULL DEFAULT 'all',
    "format" TEXT,
    "meeting_cadence" TEXT,
    "time_zone" TEXT,
    "visibility" TEXT,
    "join_policy" TEXT,
    "member_limit" INTEGER,
    "rules" TEXT,
    "access_model" TEXT NOT NULL DEFAULT 'free',
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "furthest_step" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "club_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_genre" (
    "club_id" TEXT NOT NULL,
    "genre_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "club_genre_pkey" PRIMARY KEY ("club_id","genre_id")
);

-- CreateTable
CREATE TABLE "membership" (
    "id" TEXT NOT NULL,
    "club_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "permissions" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_period" (
    "id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "joined_at" TIMESTAMPTZ(3) NOT NULL,
    "left_at" TIMESTAMPTZ(3),
    "exit_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_period_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "club_creator_id_status_idx" ON "club"("creator_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "club_genre_club_id_position_key" ON "club_genre"("club_id", "position");

-- CreateIndex
CREATE INDEX "membership_account_id_idx" ON "membership"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_club_id_account_id_key" ON "membership"("club_id", "account_id");

-- CreateIndex
CREATE INDEX "membership_period_membership_id_idx" ON "membership_period"("membership_id");

-- AddForeignKey
ALTER TABLE "club_genre" ADD CONSTRAINT "club_genre_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_period" ADD CONSTRAINT "membership_period_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE UNIQUE INDEX "club_slug_live" ON "club" ("slug") WHERE "deleted_at" IS NULL AND "slug" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "club_one_open_draft_per_creator" ON "club" ("creator_id") WHERE "status" = 'draft' AND "deleted_at" IS NULL;
