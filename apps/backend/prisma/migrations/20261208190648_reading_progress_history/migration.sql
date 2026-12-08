-- CreateTable
CREATE TABLE "reading_progress_entry" (
    "id" TEXT NOT NULL,
    "reading_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "progress_kind" TEXT NOT NULL,
    "progress_value" INTEGER NOT NULL,
    "total_pages" INTEGER,
    "source" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "local_date" DATE NOT NULL,

    CONSTRAINT "reading_progress_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reading_progress_entry_account_id_local_date_idx" ON "reading_progress_entry"("account_id", "local_date");

-- CreateIndex
CREATE INDEX "reading_progress_entry_reading_id_recorded_at_idx" ON "reading_progress_entry"("reading_id", "recorded_at");

-- AddForeignKey
ALTER TABLE "reading_progress_entry" ADD CONSTRAINT "reading_progress_entry_reading_id_fkey" FOREIGN KEY ("reading_id") REFERENCES "reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill baseline entries for open readings that already have progress
INSERT INTO "reading_progress_entry" (
    "id",
    "reading_id",
    "account_id",
    "progress_kind",
    "progress_value",
    "total_pages",
    "source",
    "recorded_at",
    "local_date"
)
SELECT
    gen_random_uuid()::text,
    r."id",
    li."account_id",
    r."progress_kind",
    r."progress_value",
    r."total_pages",
    'baseline',
    r."status_changed_at",
    (r."status_changed_at" AT TIME ZONE 'America/Sao_Paulo')::date
FROM "reading" r
INNER JOIN "library_item" li ON li."id" = r."library_item_id"
WHERE r."status" IN ('reading', 'paused')
  AND r."progress_kind" IS NOT NULL
  AND r."progress_value" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "reading_progress_entry" e
      WHERE e."reading_id" = r."id"
        AND e."source" = 'baseline'
  );

