import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { hash as argon2Hash } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { getDb } from '../server/db/client';
import { sessions, users } from '../server/db/schema';

async function main() {
  const db = await getDb();
  const [owner] = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(eq(users.role, 'OWNER'))
    .limit(1);

  if (!owner) {
    console.error('No OWNER account exists in the database.');
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  const newPassword = await rl.question(
    `Enter new password for OWNER "${owner.username}" (min 10 chars): `
  );
  rl.close();

  if (!newPassword || newPassword.length < 10 || newPassword.length > 128) {
    console.error('Password must be between 10 and 128 characters.');
    process.exit(1);
  }

  const passwordHash = await argon2Hash(newPassword, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await db
    .update(users)
    .set({
      passwordHash,
      failedLoginCount: 0,
      lockedUntil: null,
      mustChangePassword: false,
      updatedAt: new Date(),
    })
    .where(eq(users.id, owner.id));

  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.userId, owner.id));

  console.log(`Password updated and all sessions revoked for OWNER "${owner.username}".`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Owner reset failed:', err);
    process.exit(1);
  });
