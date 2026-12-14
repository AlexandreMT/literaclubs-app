-- CreateTable
CREATE TABLE "genre" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "parent_genre_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "genre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "genre_translation" (
    "genre_id" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "genre_translation_pkey" PRIMARY KEY ("genre_id","locale")
);

-- CreateIndex
CREATE UNIQUE INDEX "genre_key_key" ON "genre"("key");

-- CreateIndex
CREATE INDEX "genre_parent_genre_id_idx" ON "genre"("parent_genre_id");

-- CreateIndex
CREATE INDEX "genre_translation_locale_normalized_name_idx" ON "genre_translation"("locale", "normalized_name");

-- AddForeignKey
ALTER TABLE "genre" ADD CONSTRAINT "genre_parent_genre_id_fkey" FOREIGN KEY ("parent_genre_id") REFERENCES "genre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genre_translation" ADD CONSTRAINT "genre_translation_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
