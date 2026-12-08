-- CreateTable
CREATE TABLE "library_item" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "work_id" TEXT NOT NULL,
    "shelf" TEXT,
    "preferred_edition_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "library_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading" (
    "id" TEXT NOT NULL,
    "library_item_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "edition_id" TEXT,
    "total_pages" INTEGER,
    "started_on" DATE,
    "started_on_precision" TEXT,
    "finished_on" DATE,
    "finished_on_precision" TEXT,
    "progress_kind" TEXT,
    "progress_value" INTEGER,
    "rating" INTEGER,
    "rating_visibility" TEXT NOT NULL DEFAULT 'private',
    "notes" TEXT,
    "club_id" TEXT,
    "club_reading_id" TEXT,
    "status_changed_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "library_item_id" TEXT NOT NULL,
    "reading_id" TEXT,
    "text" TEXT NOT NULL,
    "page" INTEGER NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "library_item_account_id_idx" ON "library_item"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_item_account_id_work_id_key" ON "library_item"("account_id", "work_id");

-- CreateIndex
CREATE INDEX "reading_library_item_id_idx" ON "reading"("library_item_id");

-- CreateIndex
CREATE INDEX "reading_club_reading_id_status_idx" ON "reading"("club_reading_id", "status");

-- CreateIndex
CREATE INDEX "reading_finished_on_idx" ON "reading"("finished_on");

-- CreateIndex
CREATE INDEX "quote_library_item_id_deleted_at_idx" ON "quote"("library_item_id", "deleted_at");

-- AddForeignKey
ALTER TABLE "reading" ADD CONSTRAINT "reading_library_item_id_fkey" FOREIGN KEY ("library_item_id") REFERENCES "library_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote" ADD CONSTRAINT "quote_library_item_id_fkey" FOREIGN KEY ("library_item_id") REFERENCES "library_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote" ADD CONSTRAINT "quote_reading_id_fkey" FOREIGN KEY ("reading_id") REFERENCES "reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE UNIQUE INDEX "reading_one_open_per_item" ON "reading" ("library_item_id") WHERE "status" IN ('reading', 'paused');
