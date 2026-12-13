-- Credential login for dashboard users
ALTER TABLE "users" ADD COLUMN "password_hash" TEXT;
