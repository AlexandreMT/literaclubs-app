-- CreateTable
CREATE TABLE "club_reading" (
    "id" TEXT NOT NULL,
    "club_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "work_id" TEXT NOT NULL,
    "edition_id" TEXT,
    "total_pages" INTEGER,
    "starts_on" DATE NOT NULL,
    "concluded_at" TIMESTAMPTZ(3),
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "club_reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_reading_stage" (
    "id" TEXT NOT NULL,
    "club_reading_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "page_from" INTEGER NOT NULL,
    "page_to" INTEGER NOT NULL,
    "chapter_from" INTEGER,
    "chapter_to" INTEGER,
    "discussion_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "club_reading_stage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_reading_material" (
    "id" TEXT NOT NULL,
    "club_reading_id" TEXT NOT NULL,
    "stage_id" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "url" TEXT,
    "media_id" TEXT,
    "added_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "club_reading_material_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "club_reading_club_id_idx" ON "club_reading"("club_id");

-- CreateIndex
CREATE UNIQUE INDEX "club_reading_stage_club_reading_id_position_key" ON "club_reading_stage"("club_reading_id", "position");

-- CreateIndex
CREATE INDEX "club_reading_material_club_reading_id_idx" ON "club_reading_material"("club_reading_id");

-- AddForeignKey
ALTER TABLE "club_reading" ADD CONSTRAINT "club_reading_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "club"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_reading_stage" ADD CONSTRAINT "club_reading_stage_club_reading_id_fkey" FOREIGN KEY ("club_reading_id") REFERENCES "club_reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_reading_material" ADD CONSTRAINT "club_reading_material_club_reading_id_fkey" FOREIGN KEY ("club_reading_id") REFERENCES "club_reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_reading_material" ADD CONSTRAINT "club_reading_material_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "club_reading_stage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A club has one live reading per slug; removed readings free it.
CREATE UNIQUE INDEX "club_reading_slug_live" ON "club_reading" ("club_id", "slug") WHERE "deleted_at" IS NULL;
