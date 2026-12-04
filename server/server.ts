// The project's server. It receives contributions and reports (no account needed),
// aggregates UX data into workflow ratings, and relays model requests without storing
// anything. Accepted contributions are written into a working copy of the public
// shared repository, which the operator publishes to GitHub (see POP-DECISIONS.md).

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HashedNgramEmbedder, mergeMeanings, validateWorkflow, validateSubWorkflow, builtinMeanings,
  WorkflowLibrary, wilsonUpperBound, type Meaning, type Workflow, type SubWorkflow, type UxEvent,
} from '../engine/src/index.js';

export interface ServerConfig {
  /** Working copy of the shared repository. */
  repoDir: string;
  /** Private server data: reports, failure counts, contributions awaiting review. */
  dataDir: string;
  /** While Spoor is in development, every user is an approved contributor. */
  development: boolean;
  modelUpstream?: { baseUrl: string; apiKey: string; model: string };
  fetchImpl?: typeof fetch;
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n');
}

function body(req: http.IncomingMessage, limit = 2_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > limit) reject(new Error('too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export function createServer(cfg: ServerConfig): http.Server {
  const embedder = new HashedNgramEmbedder();
  const repo = (f: string) => path.join(cfg.repoDir, f);
  const data = (f: string) => path.join(cfg.dataDir, f);
  let queue = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.then(fn);
    queue = p.then(() => undefined, () => undefined);
    return p;
  };

  async function contribute(input: { workflows?: unknown[]; subWorkflows?: unknown[]; meanings?: Meaning[] }) {
    const workflows = (input.workflows ?? []) as Workflow[];
    const subs = (input.subWorkflows ?? []) as SubWorkflow[];
    // Workflow safety, whatever the source, before anything is accepted.
    const errors = [...workflows.flatMap(validateWorkflow), ...subs.flatMap(validateSubWorkflow)];
    if (errors.length) return { status: 422, body: { accepted: false, errors } };
    if (!cfg.development) {
      await writeJson(data(`pending/${Date.now()}-${Math.random().toString(36).slice(2)}.json`), input);
      return { status: 202, body: { accepted: false, pendingReview: true } };
    }
    return serial(async () => {
      const meanings = await readJson<Meaning[]>(repo('meanings.json'), builtinMeanings());
      const { merged, renames } = mergeMeanings(embedder, meanings, (input.meanings ?? []).map((m) => ({ ...m, origin: 'shared' as const })));
      const rename = <F extends { meaning: string }>(f: F): F => ({ ...f, meaning: renames[f.meaning] ?? f.meaning });
      const existing = await readJson<Workflow[]>(repo('workflows.json'), []);
      const existingSubs = await readJson<SubWorkflow[]>(repo('sub-workflows.json'), []);
      for (const w of workflows) {
        if (existing.some((e) => e.id === w.id)) continue;
        existing.push({ ...w, fields: w.fields.map(rename), origin: 'shared', rating: { success: 0, partial: 0, failure: 0 } } as Workflow);
      }
      for (const s of subs) if (!existingSubs.some((e) => e.id === s.id)) existingSubs.push({ ...s, fields: s.fields.map(rename), origin: 'shared' });
      await writeJson(repo('meanings.json'), merged);
      await writeJson(repo('workflows.json'), existing);
      await writeJson(repo('sub-workflows.json'), existingSubs);
      return { status: 200, body: { accepted: true, renames } };
    });
  }

  async function ux(events: UxEvent[]) {
    return serial(async () => {
      const workflows = await readJson<Workflow[]>(repo('workflows.json'), []);
      const failures = await readJson<Record<string, number>>(data('failure-counts.json'), {});
      let changed = false;
      for (const e of events) {
        if (e.type === 'failure') {
          const key = `${e.ats} / ${e.company}`;
          failures[key] = (failures[key] ?? 0) + 1;
        } else if (e.type === 'rating') {
          const w = workflows.find((x) => x.id === e.workflowId);
          if (w && e.outcome in w.rating) {
            w.rating[e.outcome]++;
            changed = true;
          }
        }
      }
      // Workflows that keep doing badly are forgotten from the shared repository too.
      const kept = workflows.filter((w) => {
        const n = w.rating.success + w.rating.partial + w.rating.failure;
        return n < WorkflowLibrary.FORGET_MIN_RUNS || wilsonUpperBound(w.rating) >= WorkflowLibrary.FORGET_BELOW;
      });
      if (changed) await writeJson(repo('workflows.json'), kept);
      await writeJson(data('failure-counts.json'), failures);
      return { status: 200, body: { ok: true } };
    });
  }

  async function relay(raw: string) {
    if (!cfg.modelUpstream) return { status: 503, body: { error: 'no upstream model configured' } };
    const req = JSON.parse(raw);
    const res = await (cfg.fetchImpl ?? fetch)(cfg.modelUpstream.baseUrl.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.modelUpstream.apiKey}` },
      body: JSON.stringify({ ...req, model: cfg.modelUpstream.model }),
    });
    return { status: res.status, body: await res.json() };
  }

  return http.createServer(async (req, res) => {
    const send = (status: number, payload: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    try {
      if (req.method !== 'POST') return send(404, { error: 'not found' });
      const raw = await body(req);
      let r: { status: number; body: unknown };
      if (req.url === '/contributions') r = await contribute(JSON.parse(raw));
      else if (req.url === '/reports') {
        await fs.mkdir(cfg.dataDir, { recursive: true });
        await fs.appendFile(data('reports.jsonl'), JSON.stringify({ receivedAt: new Date().toISOString(), ...JSON.parse(raw) }) + '\n');
        r = { status: 200, body: { ok: true } };
      } else if (req.url === '/ux') r = await ux((JSON.parse(raw).events ?? []) as UxEvent[]);
      else if (req.url === '/model/v1/chat/completions') r = await relay(raw);
      else r = { status: 404, body: { error: 'not found' } };
      send(r.status, r.body);
    } catch (e) {
      send(400, { error: String((e as Error).message) });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const env = process.env;
  const server = createServer({
    repoDir: env.SPOOR_REPO_DIR ?? path.join(root, 'shared-repo'),
    dataDir: env.SPOOR_DATA_DIR ?? path.join(root, '.server-data'),
    development: env.SPOOR_DEVELOPMENT !== 'false',
    modelUpstream: env.SPOOR_MODEL_URL ? { baseUrl: env.SPOOR_MODEL_URL, apiKey: env.SPOOR_MODEL_KEY ?? '', model: env.SPOOR_MODEL ?? 'default' } : undefined,
  });
  const port = Number(env.PORT ?? 8787);
  server.listen(port, () => console.log(`Spoor server listening on http://localhost:${port}`));
}
