-- AlterTable
ALTER TABLE "media_asset" ADD COLUMN     "access" TEXT NOT NULL DEFAULT 'public',
ALTER COLUMN "width" DROP NOT NULL,
ALTER COLUMN "height" DROP NOT NULL;
