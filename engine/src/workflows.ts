// The workflow library: case-based reasoning over pages (retrieve, reuse, retain) and
// forgetting workflows that keep doing badly.

import type { Locator, MeaningId, PageField, PageSnapshot, Rating, StepKind, SubWorkflow, Workflow, WorkflowField } from './types.js';
import type { Embedder } from './embeddings.js';
import type { Storage } from './storage.js';
import type { MeaningCatalog } from './meanings.js';
import { similarity } from './embeddings.js';
import { addRatings, wilsonLowerBound, wilsonUpperBound } from './wilson.js';
import { isSafe } from './trust.js';

const LABEL_SAME = 0.8;

const family = (t: Locator['type']) => (['text', 'email', 'tel', 'url', 'number', 'date', 'textarea'].includes(t) ? 'text' : t);

/** A workflow field and a page field are the same field, allowing a reworded label. */
export function sameField(e: Embedder, w: Locator, p: Locator): boolean {
  if (family(w.type) !== family(p.type)) return false;
  if (w.name && p.name && w.name === p.name) return true;
  if (w.id && p.id && w.id === p.id) return true;
  return similarity(e, w.label, p.label) >= LABEL_SAME;
}

export interface Match {
  workflow: Workflow;
  /** page field ref -> what the workflow knows about it */
  fills: Map<string, WorkflowField>;
  stepRef: string;
  stepKind: StepKind;
  evidence: number;
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toLowerCase().replace(/[^a-z0-9_-]/g, '');
}

export function describe(ats: string, fields: WorkflowField[], meanings: MeaningCatalog, next?: { label: string; kind: StepKind }, subs: SubWorkflow[] = []): string {
  const parts = fields.map((f) => `"${f.locator.label}" (${f.locator.type}) takes ${meanings.get(f.meaning)?.label ?? f.meaning}${f.sensitive ? ', sensitive' : ''}`);
  const subText = subs.length ? ` It includes ${subs.map((s) => s.description).join('; ')}.` : '';
  const head = next ? `A page of a ${ats} job application.` : 'A group of fields:';
  const tail = next ? ` Then press "${next.label}" to ${next.kind === 'submit' ? 'submit the application' : next.kind === 'save' ? 'save' : 'go to the next page'}.` : '';
  return `${head} ${parts.join('; ')}.${subText}${tail}`.replace(/\s+/g, ' ').trim();
}

interface LibraryData {
  device: Workflow[];
  shared: Workflow[];
  subWorkflows: SubWorkflow[];
  /** ratings observed on this device for shared workflows */
  localRatings: Record<string, Rating>;
  forgotten: string[];
}

const KEY = 'spoor.workflows';

export class WorkflowLibrary {
  /** Minimum runs before a workflow can be forgotten, and the success rate it must plausibly fall below. */
  static FORGET_MIN_RUNS = 8;
  static FORGET_BELOW = 0.35;

  private constructor(private storage: Storage, private data: LibraryData, private embedder: Embedder, private meanings: MeaningCatalog) {}

  static async load(storage: Storage, embedder: Embedder, meanings: MeaningCatalog): Promise<WorkflowLibrary> {
    const data = (await storage.get<LibraryData>(KEY)) ?? { device: [], shared: [], subWorkflows: [], localRatings: {}, forgotten: [] };
    return new WorkflowLibrary(storage, data, embedder, meanings);
  }

  private save(): Promise<void> {
    return this.storage.set(KEY, this.data);
  }

  all(): Workflow[] {
    const forgotten = new Set(this.data.forgotten);
    return [...this.data.device, ...this.data.shared].filter((w) => !forgotten.has(w.id));
  }

  get(id: string): Workflow | undefined {
    return this.all().find((w) => w.id === id);
  }

  subWorkflow(id: string): SubWorkflow | undefined {
    return this.data.subWorkflows.find((s) => s.id === id);
  }

  subWorkflows(): SubWorkflow[] {
    return [...this.data.subWorkflows];
  }

  /** Replaces the shared part of the library with what the shared repository holds. Unsafe workflows are dropped. */
  async setShared(workflows: Workflow[], subWorkflows: SubWorkflow[]): Promise<void> {
    this.data.shared = workflows.filter(isSafe).map((w) => ({ ...w, origin: 'shared' as const }));
    const deviceSubs = this.data.subWorkflows.filter((s) => s.origin === 'device');
    const known = new Set(deviceSubs.map((s) => s.id));
    this.data.subWorkflows = [...deviceSubs, ...subWorkflows.filter(isSafe).filter((s) => !known.has(s.id)).map((s) => ({ ...s, origin: 'shared' as const }))];
    await this.save();
  }

  rating(w: Workflow): Rating {
    return addRatings(w.rating, this.data.localRatings[w.id] ?? { success: 0, partial: 0, failure: 0 });
  }

  evidence(w: Workflow): number {
    return wilsonLowerBound(this.rating(w));
  }

  /** Every field a workflow knows, including its sub-workflows. */
  fieldsOf(w: Workflow): WorkflowField[] {
    return [...w.fields, ...w.subWorkflows.flatMap((id) => this.subWorkflow(id)?.fields ?? [])];
  }

  private assign(known: WorkflowField[], pageFields: PageField[]): Map<string, WorkflowField> {
    const fills = new Map<string, WorkflowField>();
    const used = new Set<WorkflowField>();
    for (const pf of pageFields) {
      const wf = known.find((k) => !used.has(k) && sameField(this.embedder, k.locator, pf.locator));
      if (wf) {
        fills.set(pf.ref, wf);
        used.add(wf);
      }
    }
    return fills;
  }

  /**
   * Retrieve: the workflows that match the page, ranked by how many of its fields they
   * fill, then evidence of success, then device-learned first.
   */
  retrieve(page: PageSnapshot, ats: string): Match[] {
    const matches: Match[] = [];
    for (const w of this.all()) {
      if (w.ats !== ats) continue;
      const step =
        page.controls.find((c) => similarity(this.embedder, c.label, w.next.locator.label) >= LABEL_SAME && (page.steps.find((s) => s.ref === c.ref)?.kind ?? w.next.kind) === w.next.kind) ??
        page.steps.find((s) => s.kind === w.next.kind);
      if (!step) continue;
      const fields = this.fieldsOf(w);
      const fills = this.assign(fields, page.fields);
      if (fields.length > 0 && fills.size === 0) continue;
      matches.push({ workflow: w, fills, stepRef: step.ref, stepKind: w.next.kind, evidence: this.evidence(w) });
    }
    return matches.sort((a, b) =>
      b.fills.size - a.fills.size ||
      b.evidence - a.evidence ||
      (a.workflow.origin === 'device' ? 0 : 1) - (b.workflow.origin === 'device' ? 0 : 1));
  }

  /** Known sub-workflows reused wherever they appear: covers page fields no workflow covered. */
  matchSubWorkflows(pageFields: PageField[]): Map<string, WorkflowField> {
    const fills = new Map<string, WorkflowField>();
    for (const s of this.data.subWorkflows) {
      const remaining = pageFields.filter((f) => !fills.has(f.ref));
      const m = this.assign(s.fields, remaining);
      if (m.size === s.fields.length) for (const [k, v] of m) fills.set(k, v);
    }
    return fills;
  }

  async rate(workflowId: string, outcome: keyof Rating): Promise<void> {
    const r = (this.data.localRatings[workflowId] ??= { success: 0, partial: 0, failure: 0 });
    r[outcome]++;
    const w = this.get(workflowId);
    if (w) {
      const total = this.rating(w);
      const n = total.success + total.partial + total.failure;
      if (n >= WorkflowLibrary.FORGET_MIN_RUNS && wilsonUpperBound(total) < WorkflowLibrary.FORGET_BELOW) this.data.forgotten.push(w.id);
    }
    await this.save();
  }

  /**
   * Retain: a page Spoor worked out or the user filled becomes a new workflow beside the
   * existing ones. Field groups seen on another page become sub-workflows.
   */
  async retain(input: {
    ats: string;
    fields: (WorkflowField & { group?: string })[];
    next: { label: string; kind: StepKind };
    learnedFrom: 'understood' | 'manual';
  }): Promise<Workflow> {
    const own: WorkflowField[] = [];
    const subs: SubWorkflow[] = [];
    const groups = new Map<string, WorkflowField[]>();
    for (const f of input.fields) {
      if (f.group) (groups.get(f.group) ?? groups.set(f.group, []).get(f.group)!).push({ locator: f.locator, meaning: f.meaning, sensitive: f.sensitive });
      else own.push({ locator: f.locator, meaning: f.meaning, sensitive: f.sensitive });
    }
    for (const [, gfields] of groups) {
      const existing = this.data.subWorkflows.find((s) => s.fields.length === gfields.length && this.assign(s.fields, asPageFields(gfields)).size === gfields.length);
      const seenElsewhere = !existing && this.all().some((w) => this.assign(w.fields, asPageFields(gfields)).size === gfields.length);
      if (existing) subs.push(existing);
      else if (seenElsewhere) {
        const s: SubWorkflow = { id: newId('sub'), fields: gfields, description: describe('', gfields, this.meanings), origin: 'device' };
        this.data.subWorkflows.push(s);
        subs.push(s);
      } else own.push(...gfields);
    }
    const w: Workflow = {
      id: newId(input.ats.replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'wf'),
      ats: input.ats,
      fields: own,
      subWorkflows: subs.map((s) => s.id),
      next: { locator: { label: input.next.label }, kind: input.next.kind },
      description: describe(input.ats, own, this.meanings, input.next, subs),
      origin: 'device',
      learnedFrom: input.learnedFrom,
      createdAt: new Date().toISOString(),
      rating: { success: 0, partial: 0, failure: 0 },
    };
    this.data.device.push(w);
    await this.save();
    return w;
  }

  meaningsUsedBy(w: Workflow): MeaningId[] {
    return [...new Set(this.fieldsOf(w).map((f) => f.meaning))];
  }
}

function asPageFields(fields: WorkflowField[]): PageField[] {
  return fields.map((f, i) => ({ ref: `g${i}`, locator: f.locator, required: false }));
}
