import 'dotenv/config';
import { ensureOwnerFromEnv } from '../server/db/bootstrap';

async function main() {
  const res = await ensureOwnerFromEnv();
  if (res.seeded) {
    console.log(`Seeded OWNER account: ${res.ownerUsername}`);
  } else {
    console.log(
      'No OWNER seeded (either an OWNER already exists or OWNER_USERNAME/OWNER_EMAIL/OWNER_PASSWORD are not set).'
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
