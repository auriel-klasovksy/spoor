// A narrated walk-through on a fake applicant tracking system:
// 1. the first application, where the user fills the form and Spoor learns;
// 2. a second company on the same system, replayed without any model.

import { Spoor, MemoryStorage, DomPageDriver, type FileRef } from '../engine/src/index.js';
import { greenhouseSite } from '../test/site.js';
import { ScriptedUI } from '../test/scripted-ui.js';

const loader = async (f: FileRef) => ({ name: f.name }) as unknown as File;
const spoor = await Spoor.open({ storage: new MemoryStorage(), fetchImpl: (async () => new Response('', { status: 404 })) as typeof fetch });
await spoor.answers.updateSettings({ model: { kind: 'none' } });

console.log('\n== First application: Acme (nothing known yet, no model) ==');
const acme = greenhouseSite('Acme');
const first = await spoor.session(new DomPageDriver(() => acme.document, loader), new ScriptedUI({
  approve: () => {
    if (acme.current === 'personal') {
      console.log('  (the user fills the page on the site)');
      acme.type('first_name', 'Ada'); acme.type('last_name', 'Lovelace'); acme.type('email', 'ada@example.com'); acme.type('phone', '555-0100');
    } else if (acme.current === 'questions') {
      console.log('  (the user answers the questions on the site)');
      acme.type('auth', 'Yes'); acme.type('visa', 'No'); acme.type('why', 'I love engines.'); acme.type('heard', 'A friend');
    }
  },
}, true), { model: null }).run();
console.log(`Result: ${first.status}; workflows learned: ${first.status === 'submitted' ? first.learned.length : 0}`);
if (first.status === 'submitted') for (const w of first.learned) console.log(`  - ${w.description}`);

await spoor.answers.setFile('cv', { name: 'ada-cv.pdf', mime: 'application/pdf', uri: 'file:///ada-cv.pdf' });

console.log('\n== Second application: Globex (same system, reworded labels) ==');
const globex = greenhouseSite('Globex', { reworded: true });
const second = await spoor.session(new DomPageDriver(() => globex.document, loader), new ScriptedUI({}, true), { model: null }).run();
console.log(`Result: ${second.status}; submitted values:`, globex.submissions[0]);

console.log('\nDashboard:', JSON.stringify({ profile: spoor.answers.dashboard().profile, bank: spoor.answers.dashboard().bank }, null, 2));
