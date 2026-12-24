// Inserts the minimal destination tree the demo seed needs (India > Rajasthan > Jaipur),
// so the e2e run does not have to download the GeoNames dump.
// Run with the backend repository as the working directory and the e2e database env set.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const backendDir = process.cwd();
const load = (relative) => import(pathToFileURL(resolve(backendDir, relative)).href);

const { createDatabase } = await load('src/db/connect.js');
const { createDestination, ensureCountryDestination } = await load('src/services/destinations.js');

const { pool, close } = await createDatabase();
try {
  const existing = await pool.query("SELECT 1 FROM destinations WHERE country_code = 'IN' AND lower(name) = 'jaipur'");
  if (!existing.rowCount) {
    const countryId = await ensureCountryDestination(pool, 'IN');
    const region = await createDestination(pool, { kind: 'region', name: 'Rajasthan', countryCode: 'IN', parentId: countryId, population: 68548437 });
    await createDestination(pool, { kind: 'city', name: 'Jaipur', countryCode: 'IN', parentId: region.id, population: 3046163 });
  }
  console.log('E2E destinations ready (India > Rajasthan > Jaipur).');
} finally {
  await close();
}
