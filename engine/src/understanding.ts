// Field understanding: works out what fields no workflow covers ask for, and the way to
// the next page. The device first (on-device embeddings), then a model if one is
// available, then the user.

import type { MeaningId, PageField, PageSnapshot, PageStep } from './types.js';
import type { Embedder } from './embeddings.js';
import type { Answers } from './answers.js';
import type { LanguageModel } from './model.js';
import type { FillUI } from './ui.js';
import { modelSuggestSensitivity, modelUnderstandPage } from './model.js';

/** Similarity at which the device trusts its identification of a field. */
export const DEVICE_CONFIDENT = 0.62;
/** Lower bar used only to guess what a field the user filled by hand was. */
export const DEVICE_BEST_EFFORT = 0.45;

export interface Understood {
  meaning: MeaningId;
  by: 'device' | 'model' | 'user';
}

export interface UnderstandResult {
  fields: Map<string, Understood>;
  step: PageStep | null;
  unresolved: PageField[];
  ok: boolean;
}

export function deviceStep(page: PageSnapshot): PageStep | null {
  return page.steps.find((s) => s.kind === 'submit') ?? page.steps.find((s) => s.kind === 'next') ?? page.steps.find((s) => s.kind === 'save') ?? null;
}

export function kindFor(field: PageField): 'fact' | 'answer' | 'file' {
  return field.locator.type === 'file' ? 'file' : field.locator.type === 'textarea' ? 'answer' : 'fact';
}

export async function newMeaningFor(answers: Answers, model: LanguageModel | null, ui: FillUI, label: string, kind: 'fact' | 'answer' | 'file'): Promise<MeaningId> {
  const suggestion = model ? await modelSuggestSensitivity(model, label) : null;
  const sensitive = await ui.askSensitivity(label, suggestion);
  return (await answers.createMeaning(label, kind, sensitive)).id;
}

export async function understand(opts: {
  page: PageSnapshot;
  fields: PageField[];
  needStep: boolean;
  descriptions: string[];
  embedder: Embedder;
  answers: Answers;
  model: LanguageModel | null;
  ui: FillUI;
  /** Skip the device and the user: a model tries again after a failure. */
  modelOnly?: boolean;
}): Promise<UnderstandResult> {
  const { page, embedder, answers, model, ui } = opts;
  const result = new Map<string, Understood>();
  let step: PageStep | null = null;

  // 1. Device.
  if (!opts.modelOnly) {
    for (const f of opts.fields) {
      const best = answers.meanings.bestMatch(embedder, f.locator.label, (m) => f.locator.type === 'file' ? m.kind === 'file' : m.kind !== 'file');
      if (best && best.score >= DEVICE_CONFIDENT) result.set(f.ref, { meaning: best.meaning.id, by: 'device' });
    }
    if (opts.needStep) step = deviceStep(page);
  }

  // 2. Model, given every matching workflow's description.
  let pending = opts.fields.filter((f) => !result.has(f.ref));
  if (model && (pending.length || (opts.needStep && !step))) {
    const r = await modelUnderstandPage(model, { title: page.title, url: page.url }, pending, opts.needStep && !step, page.controls, answers.meanings.all(), opts.descriptions);
    for (const fr of r?.fields ?? []) {
      const f = pending.find((p) => p.ref === fr.ref);
      if (!f || !fr.confident) continue;
      if (fr.meaning && answers.meanings.get(fr.meaning)) result.set(f.ref, { meaning: fr.meaning, by: 'model' });
      else if (fr.newMeaning?.label) result.set(f.ref, { meaning: await newMeaningFor(answers, model, ui, fr.newMeaning.label, fr.newMeaning.kind ?? kindFor(f)), by: 'model' });
    }
    if (opts.needStep && !step && r?.step) {
      const c = page.controls.find((c) => c.ref === r.step!.ref);
      if (c) step = { ref: c.ref, label: c.label, kind: r.step.kind };
    }
  }

  // 3. The user says what a field is. (The way on is never asked here: not finding it fails the page.)
  pending = opts.fields.filter((f) => !result.has(f.ref));
  if (!opts.modelOnly) {
    for (const f of pending) {
      const candidates = answers.meanings.all()
        .map((m) => ({ m, s: Math.max(...[m.label, ...m.aliases].map((n) => embedder.embed(n)).map((v) => dot(v, embedder.embed(f.locator.label)))) }))
        .sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.m);
      const a = await ui.askField(f, candidates);
      if (!a) continue;
      if ('meaning' in a) result.set(f.ref, { meaning: a.meaning, by: 'user' });
      else result.set(f.ref, { meaning: await newMeaningFor(answers, model, ui, a.newMeaning.label, a.newMeaning.kind), by: 'user' });
    }
  }

  const unresolved = opts.fields.filter((f) => !result.has(f.ref));
  return { fields: result, step, unresolved, ok: unresolved.length === 0 && (!opts.needStep || !!step) };
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
