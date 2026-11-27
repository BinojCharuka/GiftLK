import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Safely migrates legacy string columns (`User.role`, `SellerApplication.status`)
 * to the PostgreSQL enum types required by the RBAC Prisma schema without deleting rows.
 */
async function main() {
  console.log("Running safe RBAC pre-migration on Neon PostgreSQL...");

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'SELLER', 'ADMIN');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'PENDING', 'SUSPENDED');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "SellerApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);

  // Check if User.role is still text/varchar before normalizing & casting
  const roleCol = await prisma.$queryRawUnsafe<Array<{ data_type: string; udt_name: string }>>(`
    SELECT data_type, udt_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'role';
  `);

  if (roleCol[0] && roleCol[0].udt_name !== "UserRole") {
    await prisma.$executeRawUnsafe(`
      UPDATE "User"
      SET role = CASE
        WHEN LOWER(role) IN ('buyer', 'customer') THEN 'CUSTOMER'
        WHEN LOWER(role) = 'seller' THEN 'SELLER'
        WHEN LOWER(role) = 'admin' THEN 'ADMIN'
        ELSE 'CUSTOMER'
      END;
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;`);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "User"
      ALTER COLUMN "role" TYPE "UserRole"
      USING ("role"::"UserRole");
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'CUSTOMER'::"UserRole";`);
    console.log("Migrated User.role column to UserRole enum cleanly.");
  }

  // Check if SellerApplication.status is still text/varchar
  const appCol = await prisma.$queryRawUnsafe<Array<{ data_type: string; udt_name: string }>>(`
    SELECT data_type, udt_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'SellerApplication' AND column_name = 'status';
  `);

  if (appCol[0] && appCol[0].udt_name !== "SellerApplicationStatus") {
    await prisma.$executeRawUnsafe(`
      UPDATE "SellerApplication"
      SET status = CASE
        WHEN UPPER(status) = 'APPROVED' THEN 'APPROVED'
        WHEN UPPER(status) IN ('REJECTED', 'FLAGGED') THEN 'REJECTED'
        ELSE 'PENDING'
      END;
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "SellerApplication" ALTER COLUMN "status" DROP DEFAULT;`);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "SellerApplication"
      ALTER COLUMN "status" TYPE "SellerApplicationStatus"
      USING ("status"::"SellerApplicationStatus");
    `);
    await prisma.$executeRawUnsafe(`ALTER TABLE "SellerApplication" ALTER COLUMN "status" SET DEFAULT 'PENDING'::"SellerApplicationStatus";`);
    console.log("Migrated SellerApplication.status column to SellerApplicationStatus enum cleanly.");
  }

  // Enforce at most one PENDING seller application per user at the PostgreSQL level
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "SellerApplication_userId_pending_key"
    ON "SellerApplication" ("userId")
    WHERE "status" = 'PENDING' AND "userId" IS NOT NULL;
  `);
  console.log("Verified partial unique index SellerApplication_userId_pending_key.");

  console.log("RBAC pre-migration complete.");
}

main()
  .catch((err) => {
    console.error("Pre-migration error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
