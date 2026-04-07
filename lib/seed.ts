/**
 * Seeds the sources table with tier-1 and tier-2 sources.
 * Run once: npm run db:seed
 */

import { getDb } from './db';
import { sources } from './schema';
import { TIER1_SOURCES, TIER2_SOURCES } from './constants';

async function seed() {
  const db = getDb();
  const allSources = [...TIER1_SOURCES, ...TIER2_SOURCES];

  console.log(`Seeding ${allSources.length} sources...`);

  for (const source of allSources) {
    await db
      .insert(sources)
      .values(source)
      .onConflictDoNothing();
  }

  console.log('Done.');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
