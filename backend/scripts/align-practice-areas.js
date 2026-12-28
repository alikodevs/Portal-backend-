/**
 * One-time content update: renames the website's practice areas and stages to
 * match the attorney app (for example "Immigration" -> "Immigration Law",
 * "Consult, Forms prep, ..." -> "Intake, Forms, ...").
 *
 * Only values still equal to the original launch copy are changed, so anything
 * the team edited in the dashboard is kept. The result is saved as a DRAFT:
 * open Website -> Practice areas in the admin, check it and press Publish.
 *
 *   npm run content:align-practices            (writes the draft)
 *   npm run content:align-practices -- --dry   (shows what would change)
 */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PlatformContentEntry from '../src/models/PlatformContentEntry.js';
import sequelize from '../src/config/database.js';
import { alignPracticeAreasList } from '../src/services/platformContentService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config();

async function main() {
  const dry = process.argv.includes('--dry');
  const row = await PlatformContentEntry.findByPk('practiceAreas');
  if (!row) {
    console.log('No saved practice areas yet: the site already uses the new defaults.');
    return;
  }

  const { next, changes } = alignPracticeAreasList(row.draft ?? row.published ?? []);
  if (!changes.length) {
    console.log('Nothing to change: names and stages already match, or were edited by the team.');
    return;
  }
  console.log(changes.join('\n'));
  if (dry) {
    console.log('\nDry run: nothing saved.');
    return;
  }
  await row.update({ draft: next });
  console.log('\nSaved as a draft. Publish it from the admin: Website -> Practice areas -> Publish.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
