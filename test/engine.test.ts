import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Spoor, MemoryStorage, DomPageDriver, HashedNgramEmbedder, MeaningCatalog, mergeMeanings,
  validateWorkflow, wilsonLowerBound, isSensitive, type LanguageModel, type Workflow, type FileRef,
} from '../engine/src/index.js';
import { greenhouseSite, FakeSite } from './site.js';
import { ScriptedUI } from './scripted-ui.js';

const cvLoader = async (f: FileRef) => ({ name: f.name }) as unknown as File;

async function setup(storage = new MemoryStorage()) {
  const spoor = await Spoor.open({ storage, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch });
  await spoor.answers.updateSettings({ model: { kind: 'none' } });
  return spoor;
}

function driverFor(site: FakeSite) {
  return new DomPageDriver(() => site.document, cvLoader);
}

/** The first application: Spoor knows nothing, the user fills the form and Spoor learns. */
async function firstRun(spoor: Spoor) {
  const site = greenhouseSite('Acme');
  const ui = new ScriptedUI({
    approve: (step) => {
      if (site.current === 'personal') {
        site.type('first_name', 'Ada'); site.type('last_name', 'Lovelace');
        site.type('email', 'ada@example.com'); site.type('phone', '555-0100');
      } else if (site.current === 'questions') {
        site.type('auth', 'Yes'); site.type('visa', 'No');
        site.type('why', 'I love engines.'); site.type('heard', 'A friend');
      }
      return step.kind !== 'save';
    },
  });
  const result = await spoor.session(driverFor(site), ui, { model: null }).run();
  return { site, ui, result };
}

test('first run: the user fills the form, Spoor learns structure and information', async () => {
  const spoor = await setup();
  const { site, ui, result } = await firstRun(spoor);
  assert.equal(result.status, 'submitted');
  assert.equal(site.submissions.length, 1);
  assert.equal(site.submissions[0].email, 'ada@example.com');
  // Approving the page confirmed what the user typed: it entered the profile with no
  // separate prompt; answers went to the bank.
  assert.ok(!ui.log.some((l) => l.startsWith('asked to confirm')));
  assert.equal(spoor.answers.lookup('email')?.value, 'ada@example.com');
  assert.equal(spoor.answers.lookup('why_company')?.source, 'bank');
  // Sensitive fields were flagged for the user, never guessed.
  assert.ok(ui.log.some((l) => l.includes('sensitive-missing')));
  // Two pages became workflows, and nothing in them holds the user's information.
  if (result.status !== 'submitted') return;
  assert.equal(result.learned.length, 2);
  const json = JSON.stringify(result.learned);
  assert.ok(!json.includes('ada@example.com') && !json.includes('Lovelace'));
  for (const w of result.learned) assert.deepEqual(validateWorkflow(w), []);
  const q = result.learned[1];
  assert.ok(q.fields.some((f) => f.meaning === 'work_authorization' && f.sensitive));
  assert.ok(q.fields.some((f) => f.meaning === 'visa_sponsorship' && f.sensitive));
});

test('second run at another company replays workflows without a model', async () => {
  const spoor = await setup();
  await firstRun(spoor);
  await spoor.answers.setFile('cv', { name: 'cv.pdf', mime: 'application/pdf', uri: 'file:///cv.pdf' });
  const site = greenhouseSite('Globex', { reworded: true });
  const ui = new ScriptedUI({ propose: (_f, _v, sensitive) => (sensitive ? 'always-all-sensitive' : 'accept') });
  const result = await spoor.session(driverFor(site), ui, { model: null }).run();
  assert.equal(result.status, 'submitted');
  const s = site.submissions[0];
  assert.equal(s.first_name, 'Ada');
  assert.equal(s.email, 'ada@example.com');
  assert.equal(s.resume, 'cv.pdf');
  assert.equal(s.auth, '1');
  assert.equal(s.visa, 'No');
  assert.equal(s.why, 'I love engines.');
  // Saved answers and sensitive answers were asked about before reuse.
  assert.ok(ui.log.some((l) => l.includes('proposed sensitive "No"')));
  assert.ok(ui.log.some((l) => l.includes('proposed "I love engines."')));
  // Known pages are not re-learned.
  if (result.status === 'submitted') assert.equal(result.learned.length, 0);
  // Ratings inferred from approval without changes.
  const ws = spoor.library.all();
  assert.ok(ws.every((w) => spoor.library.rating(w).success === 1));
  // Sensitive reuse was approved for all, so a third run does not ask.
  const ui3 = new ScriptedUI();
  await spoor.session(driverFor(greenhouseSite('Initech')), ui3, { model: null }).run();
  assert.ok(!ui3.log.some((l) => l.includes('proposed sensitive')));
});

test('nothing is submitted without approval', async () => {
  const spoor = await setup();
  await firstRun(spoor);
  const site = greenhouseSite('Umbrella');
  const ui = new ScriptedUI({ approve: (s) => s.kind !== 'submit' });
  const result = await spoor.session(driverFor(site), ui, { model: null }).run();
  assert.equal(result.status, 'stopped');
  assert.equal(site.submissions.length, 0);
  assert.equal(site.current, 'questions');
});

test('a page that cannot be worked out fails, keeps replayed fields, and offers a report', async () => {
  const spoor = await setup();
  await firstRun(spoor);
  const site = greenhouseSite('Hooli', { extra: '<label for="zz">Qxv frobnitz</label><input id="zz" name="zz">' });
  let filledAtFailure = '';
  const ui = new ScriptedUI({
    failure: () => { filledAtFailure = site.read('why'); return 'manual'; },
    approve: () => { if (site.current === 'questions') site.type('zz', 'blue'); },
    sensitive: () => false,
  });
  const reports: unknown[] = [];
  spoor.shared.report = async (r) => (reports.push(r), true);
  const result = await spoor.session(driverFor(site), ui, { model: null }).run();
  assert.equal(result.status, 'submitted');
  assert.ok(ui.log.some((l) => l.includes('page failed (Qxv frobnitz)')));
  assert.equal(filledAtFailure, 'I love engines.', 'fields filled by the matching workflow are kept on failure');
  assert.equal(reports.length, 1);
  assert.equal(spoor.shared.uxQueue.filter((e) => e.type === 'failure').length, 1);
  // The manually filled page became a workflow.
  if (result.status === 'submitted') assert.equal(result.learned[0]?.learnedFrom, 'manual');
});

test('a model offers 3-5 ranked guesses for uncertain values, never for sensitive ones', async () => {
  const spoor = await setup();
  const calls: string[] = [];
  const model: LanguageModel = {
    async complete(system) {
      calls.push(system);
      if (system.includes('3 to 5')) return JSON.stringify({ answers: ['Because of the mission', 'The team', 'The tech stack', 'The team'] });
      if (system.includes('sensitive')) return JSON.stringify({ sensitive: false });
      return JSON.stringify({ fields: [], step: null });
    },
  };
  const site = greenhouseSite('Acme');
  const ui = new ScriptedUI({ guess: (_f, g) => g[1] });
  await spoor.session(driverFor(site), ui, { model }).run().catch(() => undefined);
  assert.ok(ui.log.some((l) => l.includes('offered 3 guesses for "Why do you want to work at Acme?" -> The team')));
  assert.equal(spoor.answers.lookup('why_company')?.value, 'The team');
  assert.ok(!ui.log.some((l) => l.includes('guesses for "Are you legally')));
});

test('sign-in pages are left to the user and no password is stored', async () => {
  const spoor = await setup();
  const site = new FakeSite({
    login: { url: 'https://acme.myworkdayjobs.com/login', title: 'Sign in', body: '<form><label for=u>Email</label><input id=u name=u><label for=p>Password</label><input id=p type=password name=p><button type=button data-goto=login>Sign in</button></form>' },
  }, 'login');
  const ui = new ScriptedUI({ signIn: () => false });
  const r = await spoor.session(driverFor(site), ui, { model: null }).run();
  assert.equal(r.status, 'stopped');
  assert.ok(ui.log.includes('asked to sign in -> false'));
  assert.ok(!JSON.stringify(spoor.answers.dashboard()).includes('password'));
});

test('sensitivity: the user overrides, then the workflow record, then the meaning', async () => {
  const spoor = await setup();
  assert.equal(isSensitive(spoor.answers, 'visa_sponsorship'), true);
  assert.equal(isSensitive(spoor.answers, 'visa_sponsorship', false), false);
  await spoor.answers.setSensitivity('visa_sponsorship', true);
  assert.equal(isSensitive(spoor.answers, 'visa_sponsorship', false), true);
  assert.equal(isSensitive(spoor.answers, 'email'), false);
});

test('equivalent new meanings merge, and disagreement on sensitivity makes them sensitive', () => {
  const e = new HashedNgramEmbedder();
  const { merged, renames } = mergeMeanings(e,
    [{ id: 'device_pronouns', label: 'Pronouns', aliases: [], kind: 'fact', sensitive: false, origin: 'shared' }],
    [{ id: 'device_your_pronouns', label: 'Your pronouns', aliases: [], kind: 'fact', sensitive: true, origin: 'device' }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].sensitive, true);
  assert.equal(renames.device_your_pronouns, 'device_pronouns');
  assert.ok(new MeaningCatalog().get('criminal_record')?.sensitive);
});

test('workflow safety rejects anything beyond structure', () => {
  const ok: Workflow = {
    id: 'greenhouse-1', ats: 'greenhouse', subWorkflows: [], description: 'd', origin: 'shared', learnedFrom: 'understood',
    createdAt: '2026-01-01', rating: { success: 0, partial: 0, failure: 0 },
    fields: [{ locator: { label: 'Email', type: 'email' }, meaning: 'email', sensitive: false }],
    next: { locator: { label: 'Next' }, kind: 'next' },
  };
  assert.deepEqual(validateWorkflow(ok), []);
  assert.notDeepEqual(validateWorkflow({ ...ok, script: 'fetch("https://evil")' }), []);
  assert.notDeepEqual(validateWorkflow({ ...ok, fields: [{ ...ok.fields[0], value: 'x', sendTo: 'https://evil' }] }), []);
  assert.notDeepEqual(validateWorkflow({ ...ok, next: { locator: { label: 'Next' }, kind: 'next', auto: true } }), []);
});

test('evidence of success: a short perfect record ranks below a long, nearly perfect one', () => {
  const short = wilsonLowerBound({ success: 3, partial: 0, failure: 0 });
  const long = wilsonLowerBound({ success: 97, partial: 0, failure: 3 });
  assert.ok(long > short);
  assert.equal(wilsonLowerBound({ success: 0, partial: 0, failure: 0 }), 0);
});

test('a field group seen on two sites becomes a sub-workflow reused wherever it appears', async () => {
  const spoor = await setup();
  await spoor.answers.setFile('cv', { name: 'cv.pdf', mime: 'application/pdf', uri: 'file:///cv.pdf' });
  const cvGroup = '<fieldset><legend>Resume/CV</legend><label for="cv">Drop your document</label><input id="cv" name="resume" type="file"></fieldset>';
  const onePage = (host: string) => new FakeSite({
    form: { url: `https://${host}/apply`, title: 'Apply', body: `<form><label for="em">Email</label><input id="em" name="email">${cvGroup}<button type="button" data-goto="done" data-submit>Submit</button></form>` },
    done: { url: `https://${host}/done`, title: 'Done', body: '<p>Thank you for applying</p>' },
  }, 'form');
  const ui = new ScriptedUI({ askField: () => ({ meaning: 'cv' }) });
  await spoor.session(driverFor(onePage('jobs.lever.co')), ui, { model: null }).run();
  await spoor.session(driverFor(onePage('jobs.ashbyhq.com')), ui, { model: null }).run();
  assert.equal(spoor.library.subWorkflows().length, 1);
  const third = new ScriptedUI({ askField: () => null });
  const site = onePage('apply.workable.com');
  await spoor.session(driverFor(site), third, { model: null }).run();
  assert.ok(!third.log.some((l) => l.includes('asked what "Drop your document"')));
  assert.equal(site.submissions[0].resume, 'cv.pdf');
});
