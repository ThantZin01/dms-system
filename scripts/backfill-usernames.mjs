import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

const prisma = new PrismaClient();

async function main() {
  const usersWithoutUsername = await prisma.user.findMany({
    where: { username: null },
    orderBy: { createdAt: 'asc' },
  });

  if (usersWithoutUsername.length === 0) {
    console.log('✅ All existing users already have a username.');
    return;
  }

  const existingUsers = await prisma.user.findMany({
    where: { username: { not: null } },
    select: { username: true },
  });
  const taken = new Set(existingUsers.map((u) => u.username.toLowerCase()));

  for (const user of usersWithoutUsername) {
    const base = (user.email ? user.email.split('@')[0] : user.name || 'user')
      .trim()
      .toLowerCase();
    let candidate = base || 'user';
    let suffix = 1;
    while (taken.has(candidate)) {
      candidate = `${base}${suffix}`;
      suffix += 1;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { username: candidate },
    });
    taken.add(candidate);
    console.log(`✅ Backfilled user ${user.email} -> username: ${candidate}`);
  }
}

main()
  .catch((e) => {
    console.error('❌ Backfill failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
