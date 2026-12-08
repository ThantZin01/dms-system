import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';
import 'dotenv/config'; 

const prisma = new PrismaClient();

async function main() {
  const adminUsername = 'admin';
  const adminEmail = 'admin@dms.local';
  const adminPassword = 'adminpassword123';
  
  // Wipe existing ones
  await prisma.account.deleteMany({ where: {} });
  await prisma.user.deleteMany({ where: {} });

  // Create admin user
  const user = await prisma.user.create({
    data: {
      username: adminUsername,
      email: adminEmail,
      name: 'System Admin',
      role: 'ADMIN',
      emailVerified: true
    }
  });

  const hashedPassword = await hashPassword(adminPassword);

  // Create account
  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hashedPassword
    }
  });

  console.log("✅ Admin user created securely!");
  console.log("Username:", adminUsername);
  console.log("Password:", adminPassword);
}

main()
  .catch(e => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
