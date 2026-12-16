import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Prisma's schema language cannot express a partial unique index, but the
 * "one active transfer per employee" rule must also hold under concurrency.
 * Safe to run repeatedly after `prisma db push` / `db push --force-reset`.
 */
async function main() {
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS transfer_items_one_active_per_employee
       ON transfer_items ("employeeId") WHERE status = 'ACTIVE'`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS transfer_items_employee_status_idx
       ON transfer_items ("employeeId", status)`,
  );
  console.log("Đã tạo partial unique index cho transfer_items.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
