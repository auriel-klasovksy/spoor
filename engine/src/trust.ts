// Trust: sensitive fields and workflow safety.

import type { MeaningId, Workflow, SubWorkflow } from './types.js';
import type { Answers } from './answers.js';

/**
 * Whether a field is sensitive. The user's preference for the meaning overrides
 * everything; then the workflow's record for the field; then the meaning's own sensitivity.
 */
export function isSensitive(answers: Answers, meaning: MeaningId, workflowRecord?: boolean): boolean {
  const override = answers.settings.sensitivityOverrides[meaning];
  if (override !== undefined) return override;
  if (workflowRecord !== undefined) return workflowRecord;
  return answers.meanings.get(meaning)?.sensitive ?? true;
}

export function mayReuseSensitive(answers: Answers, meaning: MeaningId): boolean {
  const s = answers.settings.sensitiveReuse;
  return s.all || s.meanings.includes(meaning);
}

// ---- Workflow safety ----
//
// A replay is data the engine interprets: which meaning goes in which located field, and
// which control leads on. It has no way to name a destination, carry a value, run code or
// act on its own; the engine only ever writes into fields of the page's own form and only
// operates the next step after the user approves. Validation makes sure nothing else
// rides along, whatever the workflow's source.

const CONTROL_TYPES = new Set(['text', 'email', 'tel', 'url', 'number', 'date', 'textarea', 'select', 'radio', 'checkbox', 'file']);
const STEP_KINDS = new Set(['next', 'save', 'submit']);
const ID = /^[a-z0-9_]{1,80}$/;
const SAFE_TEXT = /^[^<>]{0,300}$/;

function onlyKeys(o: unknown, keys: string[], where: string, errors: string[]): o is Record<string, unknown> {
  if (!o || typeof o !== 'object' || Array.isArray(o)) {
    errors.push(`${where}: not an object`);
    return false;
  }
  for (const k of Object.keys(o)) if (!keys.includes(k)) errors.push(`${where}: unexpected property "${k}"`);
  return true;
}

function checkFields(fields: unknown, where: string, errors: string[]): void {
  if (!Array.isArray(fields)) return void errors.push(`${where}: fields must be a list`);
  fields.forEach((f, i) => {
    const w = `${where}.fields[${i}]`;
    if (!onlyKeys(f, ['locator', 'meaning', 'sensitive'], w, errors)) return;
    if (typeof f.meaning !== 'string' || !ID.test(f.meaning)) errors.push(`${w}: bad meaning`);
    if (typeof f.sensitive !== 'boolean') errors.push(`${w}: sensitive must be recorded`);
    const l = f.locator;
    if (!onlyKeys(l, ['name', 'id', 'label', 'type'], `${w}.locator`, errors)) return;
    for (const k of ['name', 'id', 'label'] as const) {
      if (l[k] !== undefined && (typeof l[k] !== 'string' || !SAFE_TEXT.test(l[k] as string))) errors.push(`${w}.locator: bad ${k}`);
    }
    if (typeof l.label !== 'string') errors.push(`${w}.locator: label required`);
    if (!CONTROL_TYPES.has(l.type as string)) errors.push(`${w}.locator: bad type`);
  });
}

export function validateWorkflow(w: unknown): string[] {
  const errors: string[] = [];
  if (!onlyKeys(w, ['id', 'ats', 'fields', 'subWorkflows', 'next', 'description', 'origin', 'learnedFrom', 'createdAt', 'rating'], 'workflow', errors)) return errors;
  if (typeof w.id !== 'string' || !/^[a-z0-9_-]{1,80}$/.test(w.id)) errors.push('workflow: bad id');
  if (typeof w.ats !== 'string' || !SAFE_TEXT.test(w.ats)) errors.push('workflow: bad ats');
  checkFields(w.fields, 'workflow', errors);
  if (!Array.isArray(w.subWorkflows) || w.subWorkflows.some((s) => typeof s !== 'string' || !/^[a-z0-9_-]{1,80}$/.test(s))) errors.push('workflow: bad subWorkflows');
  if (onlyKeys(w.next, ['locator', 'kind'], 'workflow.next', errors)) {
    const next = w.next as Record<string, unknown>;
    if (!STEP_KINDS.has(next.kind as string)) errors.push('workflow.next: bad kind');
    if (onlyKeys(next.locator, ['label'], 'workflow.next.locator', errors)) {
      const label = (next.locator as Record<string, unknown>).label;
      if (typeof label !== 'string' || !SAFE_TEXT.test(label)) errors.push('workflow.next.locator: bad label');
    }
  }
  if (typeof w.description !== 'string' || w.description.length > 2000) errors.push('workflow: bad description');
  if (!['device', 'shared'].includes(w.origin as string)) errors.push('workflow: bad origin');
  if (!['understood', 'manual', 'composed'].includes(w.learnedFrom as string)) errors.push('workflow: bad learnedFrom');
  if (onlyKeys(w.rating, ['success', 'partial', 'failure'], 'workflow.rating', errors)) {
    for (const v of Object.values(w.rating as object)) if (typeof v !== 'number' || v < 0) errors.push('workflow.rating: bad count');
  }
  return errors;
}

export function validateSubWorkflow(s: unknown): string[] {
  const errors: string[] = [];
  if (!onlyKeys(s, ['id', 'fields', 'description', 'origin'], 'subWorkflow', errors)) return errors;
  if (typeof s.id !== 'string' || !/^[a-z0-9_-]{1,80}$/.test(s.id)) errors.push('subWorkflow: bad id');
  checkFields(s.fields, 'subWorkflow', errors);
  if (typeof s.description !== 'string' || s.description.length > 2000) errors.push('subWorkflow: bad description');
  return errors;
}

export function isSafe(w: Workflow | SubWorkflow): boolean {
  return ('next' in w ? validateWorkflow(w) : validateSubWorkflow(w)).length === 0;
}
