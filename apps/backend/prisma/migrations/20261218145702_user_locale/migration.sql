-- AlterTable: preserve existing accounts in pt-BR, then default new accounts to en
ALTER TABLE "user" ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'pt-BR';
ALTER TABLE "user" ALTER COLUMN "locale" SET DEFAULT 'en';
