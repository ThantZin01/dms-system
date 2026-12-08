import { PrismaClient } from '@prisma/client';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { createLocalAccountIssuer } from '@better-auth/core/db';
import 'dotenv/config';

const prisma = new PrismaClient();

async function main() {
  const adminUsername = 'admin';
  const adminEmail = 'admin@dms.local';
  const adminPassword = 'admin';

  // Wipe all data across every table in the system
  await prisma.$transaction([
    prisma.pushSubscription.deleteMany({}),
    prisma.notification.deleteMany({}),
    prisma.waterPurchase.deleteMany({}),
    prisma.waterBottle.deleteMany({}),
    prisma.expense.deleteMany({}),
    prisma.dormitoryFee.deleteMany({}),
    prisma.garbageRecord.deleteMany({}),
    prisma.person.deleteMany({}),
    prisma.session.deleteMany({}),
    prisma.account.deleteMany({}),
    prisma.verification.deleteMany({}),
    prisma.user.deleteMany({}),
  ]);

  // Create the single System Admin user
  const user = await prisma.user.create({
    data: {
      username: adminUsername,
      email: adminEmail,
      name: 'System Admin',
      role: 'ADMIN',
      emailVerified: true,
    },
  });

  const hashedPassword = await hashPassword(adminPassword);

  // Create credential account for Better Auth
  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      issuer: createLocalAccountIssuer('credential'),
      password: hashedPassword,
    },
  });

  const passwordValid = await verifyPassword({
    hash: hashedPassword,
    password: adminPassword,
  });

  const counts = {
    users: await prisma.user.count(),
    accounts: await prisma.account.count(),
    sessions: await prisma.session.count(),
    people: await prisma.person.count(),
    fees: await prisma.dormitoryFee.count(),
    expenses: await prisma.expense.count(),
    garbageRecords: await prisma.garbageRecord.count(),
    waterBottles: await prisma.waterBottle.count(),
    waterPurchases: await prisma.waterPurchase.count(),
    notifications: await prisma.notification.count(),
    pushSubscriptions: await prisma.pushSubscription.count(),
  };

  console.log('✅ All data wiped and single admin account created!');
  console.log('Username:', adminUsername);
  console.log('Password:', adminPassword);
  console.log('Password verified:', passwordValid);
  console.log('Table counts:', JSON.stringify(counts));
}

main()
  .catch((e) => {
    console.error('❌ Reset failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
