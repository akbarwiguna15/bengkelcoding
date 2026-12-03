-- AlterTable: users
ALTER TABLE "users" ADD COLUMN "username" TEXT;
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- AlterTable: kelas
ALTER TABLE "kelas" ADD COLUMN "slug" TEXT;
CREATE UNIQUE INDEX "kelas_slug_key" ON "kelas"("slug");
ALTER TABLE "kelas" ADD COLUMN "last_student_num" INTEGER NOT NULL DEFAULT 0;
