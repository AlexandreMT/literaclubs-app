-- CreateTable
CREATE TABLE "work" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "normalized_title" TEXT NOT NULL,
    "original_language" CHAR(2),
    "default_edition_id" TEXT,
    "review_status" TEXT NOT NULL,
    "source_provider" TEXT NOT NULL,
    "source_external_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_external_ref" (
    "work_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_external_ref_pkey" PRIMARY KEY ("work_id","provider","external_id")
);

-- CreateTable
CREATE TABLE "author" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "source_provider" TEXT NOT NULL,
    "source_external_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "author_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_author" (
    "work_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_author_pkey" PRIMARY KEY ("work_id","author_id")
);

-- CreateTable
CREATE TABLE "edition" (
    "id" TEXT NOT NULL,
    "work_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "isbn10" TEXT,
    "isbn13" TEXT,
    "publisher_name" TEXT,
    "page_count" INTEGER,
    "format" TEXT NOT NULL,
    "language" CHAR(2),
    "published_on" DATE,
    "published_on_precision" TEXT,
    "cover_url" TEXT,
    "review_status" TEXT NOT NULL,
    "source_provider" TEXT NOT NULL,
    "source_external_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "edition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "work_normalized_title_idx" ON "work"("normalized_title");

-- CreateIndex
CREATE UNIQUE INDEX "work_external_ref_provider_external_id_key" ON "work_external_ref"("provider", "external_id");

-- CreateIndex
CREATE INDEX "author_normalized_name_idx" ON "author"("normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "work_author_work_id_position_key" ON "work_author"("work_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "edition_isbn13_key" ON "edition"("isbn13");

-- CreateIndex
CREATE INDEX "edition_work_id_idx" ON "edition"("work_id");

-- CreateIndex
CREATE UNIQUE INDEX "edition_source_provider_source_external_id_key" ON "edition"("source_provider", "source_external_id");

-- AddForeignKey
ALTER TABLE "work_external_ref" ADD CONSTRAINT "work_external_ref_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_author" ADD CONSTRAINT "work_author_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_author" ADD CONSTRAINT "work_author_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "author"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edition" ADD CONSTRAINT "edition_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "work"("id") ON DELETE CASCADE ON UPDATE CASCADE;
