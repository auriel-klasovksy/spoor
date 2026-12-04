// Language model access. Any OpenAI-compatible chat endpoint works: the project's relay
// server (stage 1), or the user's own provider (stage 2). Stage 3, a paid subscription,
// is deferred.

import type { ModelSetting } from './answers.js';
import type { Meaning, PageField, StepKind } from './types.js';

export interface LanguageModel {
  complete(system: string, user: string): Promise<string>;
}

export class OpenAICompatibleModel implements LanguageModel {
  constructor(private baseUrl: string, private apiKey: string | undefined, private model: string, private fetchImpl: typeof fetch = fetch) {}

  async complete(system: string, user: string): Promise<string> {
    const res = await this.fetchImpl(this.baseUrl.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    if (!res.ok) throw new Error(`model request failed: ${res.status}`);
    const body = (await res.json()) as { choices: { message: { content: string } }[] };
    return body.choices[0].message.content;
  }
}

/** The model the user's settings select, or null when none is set up. */
export function modelFromSettings(setting: ModelSetting, serverUrl: string, fetchImpl?: typeof fetch): LanguageModel | null {
  if (setting.kind === 'none') return null;
  if (setting.kind === 'project') return new OpenAICompatibleModel(serverUrl.replace(/\/$/, '') + '/model/v1', undefined, 'default', fetchImpl);
  return new OpenAICompatibleModel(setting.baseUrl, setting.apiKey, setting.model, fetchImpl);
}

async function askJson<T>(model: LanguageModel, system: string, user: string): Promise<T | null> {
  try {
    const text = await model.complete(system, user);
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export interface ModelFieldResult {
  ref: string;
  meaning?: string;
  newMeaning?: { label: string; kind: Meaning['kind'] };
  confident: boolean;
}

export interface ModelPageResult {
  fields: ModelFieldResult[];
  step?: { ref: string; kind: StepKind };
}

/**
 * Asks a model what the fields of a page ask for, given every matching workflow's
 * description, which it may combine or reuse as it is. Only structure is sent: labels,
 * options and control texts, never the user's information.
 */
export async function modelUnderstandPage(
  model: LanguageModel,
  page: { title: string; url: string },
  fields: PageField[],
  needStep: boolean,
  controls: { ref: string; label: string }[],
  meanings: Meaning[],
  descriptions: string[],
): Promise<ModelPageResult | null> {
  const system =
    'You map job application form fields to meanings of the applicant\'s information. ' +
    'Answer in JSON: {"fields":[{"ref":string,"meaning":string|null,"newMeaning":{"label":string,"kind":"fact"|"answer"|"file"}|null,"confident":boolean}],' +
    '"step":{"ref":string,"kind":"next"|"save"|"submit"}|null}. Use an existing meaning id when one fits; ' +
    'otherwise propose a new meaning. Set confident=false when unsure. "step" is the control that moves to the next page or submits.';
  const user = JSON.stringify({
    page,
    fields: fields.map((f) => ({ ref: f.ref, label: f.locator.label, name: f.locator.name, type: f.locator.type, options: f.options })),
    controls: needStep ? controls : undefined,
    meanings: meanings.map((m) => ({ id: m.id, label: m.label, kind: m.kind })),
    knownWorkflowsForThisSite: descriptions,
  });
  const r = await askJson<ModelPageResult>(model, system, user);
  if (!r || !Array.isArray(r.fields)) return null;
  return r;
}

/** Three to five ranked, meaningfully different guesses for a field with no single right answer. */
export async function modelGuesses(
  model: LanguageModel,
  question: string,
  options: string[] | undefined,
  context: { job: string; profile: Record<string, string>; pastAnswers: string[] },
): Promise<string[]> {
  const system =
    'You help a job applicant fill an application. Offer 3 to 5 ranked answers to the question, best first, ' +
    'that differ meaningfully from each other. If options are given, answers must be among them. ' +
    'Answer in JSON: {"answers":[string]}.';
  const r = await askJson<{ answers: string[] }>(model, system, JSON.stringify({ question, options, ...context }));
  const answers = (r?.answers ?? []).filter((a) => typeof a === 'string' && a.trim());
  const distinct = [...new Set(answers.map((a) => a.trim()))];
  return distinct.slice(0, 5);
}

export async function modelSuggestSensitivity(model: LanguageModel, label: string): Promise<boolean | null> {
  const system =
    'Decide whether a job application question is sensitive: work authorization, visa sponsorship, demographic or ' +
    'equal-opportunity questions, health, criminal record and similar. Answer in JSON: {"sensitive":boolean}.';
  const r = await askJson<{ sensitive: boolean }>(model, system, JSON.stringify({ question: label }));
  return typeof r?.sensitive === 'boolean' ? r.sensitive : null;
}
