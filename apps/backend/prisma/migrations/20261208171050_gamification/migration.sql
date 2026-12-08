-- CreateTable
CREATE TABLE "reading_goal" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "target_books" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reading_goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_settings" (
    "account_id" TEXT NOT NULL,
    "goals_enabled" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "goal_settings_pkey" PRIMARY KEY ("account_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reading_goal_account_id_year_key" ON "reading_goal"("account_id", "year");
