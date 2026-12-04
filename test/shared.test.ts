import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { Spoor, MemoryStorage, DomPageDriver, builtinMeanings, type FileRef } from '../engine/src/index.js';
import { createServer } from '../server/server.js';
import { greenhouseSite } from './site.js';
import { ScriptedUI } from './scripted-ui.js';

test('a workflow learned by one user works for another through the shared repository', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'spoor-'));
  const repoDir = path.join(tmp, 'repo');
  await fs.mkdir(repoDir);
  await fs.writeFile(path.join(repoDir, 'meanings.json'), JSON.stringify(builtinMeanings()));
  const server = createServer({ repoDir, dataDir: path.join(tmp, 'data'), development: true });
  await new Promise<void>((r) => server.listen(0, r));
  const serverUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // The repository is read over HTTP in production; here it is the server's working copy.
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('http://repo.test/')) {
      try {
        return new Response(await fs.readFile(path.join(repoDir, url.slice('http://repo.test/'.length)), 'utf8'));
      } catch {
        return new Response('', { status: 404 });
      }
    }
    return fetch(input, init);
  }) as typeof fetch;

  async function user() {
    const spoor = await Spoor.open({ storage: new MemoryStorage(), fetchImpl, uxDataEnabled: true });
    await spoor.answers.updateSettings({ model: { kind: 'none' }, serverUrl, repositoryUrl: 'http://repo.test' });
    await spoor.syncShared();
    return spoor;
  }
  const loader = async (f: FileRef) => ({ name: f.name }) as unknown as File;

  try {
    // User A applies at Acme; Spoor learns and contributes.
    const a = await user();
    const siteA = greenhouseSite('Acme', { extra: '<label for="pr">Your pronouns</label><input id="pr" name="pronouns">' });
    const uiA = new ScriptedUI({
      askField: (f) => (f.locator.label === 'Your pronouns' ? { newMeaning: { label: 'Pronouns', kind: 'fact' } } : null),
      sensitive: () => false,
      approve: () => {
        if (siteA.current === 'personal') { siteA.type('first_name', 'Ada'); siteA.type('email', 'ada@example.com'); }
      },
    });
    const ra = await a.session(new DomPageDriver(() => siteA.document, loader), uiA, { model: null }).run();
    assert.equal(ra.status, 'submitted');
    const shared = JSON.parse(await fs.readFile(path.join(repoDir, 'workflows.json'), 'utf8'));
    assert.equal(shared.length, 2);
    assert.ok(!JSON.stringify(shared).includes('ada@example.com'), 'never the user\'s information');
    const meanings = JSON.parse(await fs.readFile(path.join(repoDir, 'meanings.json'), 'utf8'));
    assert.ok(meanings.some((m: { label: string }) => m.label === 'Pronouns'), 'new meanings are shared with the workflow');

    // User B, on another device, applies at Globex and needs no understanding at all.
    const b = await user();
    await b.answers.setProfile('first_name', 'Grace');
    await b.answers.setProfile('email', 'grace@example.com');
    const siteB = greenhouseSite('Globex', { extra: '<label for="pr">Your pronouns</label><input id="pr" name="pronouns">' });
    const uiB = new ScriptedUI();
    const rb = await b.session(new DomPageDriver(() => siteB.document, loader), uiB, { model: null }).run();
    assert.equal(rb.status, 'submitted');
    assert.equal(siteB.submissions[0].email, 'grace@example.com');
    assert.ok(!uiB.log.some((l) => l.startsWith('asked what')), 'the shared workflow covered every field');
    if (rb.status === 'submitted') assert.equal(rb.learned.length, 0);

    // B's ratings reached the shared repository as UX data.
    const after = JSON.parse(await fs.readFile(path.join(repoDir, 'workflows.json'), 'utf8'));
    assert.ok(after.every((w: { rating: { success: number } }) => w.rating.success === 1));
  } finally {
    server.close();
  }
});

test('the server refuses unsafe contributions', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'spoor-'));
  const server = createServer({ repoDir: tmp, dataDir: tmp, development: true });
  await new Promise<void>((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/contributions`;
  try {
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ workflows: [{ id: 'x', script: 'steal()' }] }) });
    assert.equal(res.status, 422);
  } finally {
    server.close();
  }
});
