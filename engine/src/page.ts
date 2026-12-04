// Access to the page being filled. The engine only talks to a PageDriver; the DOM
// driver below runs inside the host's web view (and under a DOM shim in tests).

import type { ControlType, FileRef, PageField, PageSnapshot, PageStep, StepKind } from './types.js';

export interface PageDriver {
  snapshot(): Promise<PageSnapshot>;
  setValue(ref: string, value: string | boolean): Promise<boolean>;
  setFile(ref: string, file: FileRef): Promise<boolean>;
  readValue(ref: string): Promise<string | boolean | null>;
  /** Operates a step control. The engine calls this only after the user's approval. */
  click(ref: string): Promise<void>;
}

const KNOWN_ATS: [RegExp, string][] = [
  [/(^|\.)greenhouse\.io$/, 'greenhouse'],
  [/(^|\.)lever\.co$/, 'lever'],
  [/(^|\.)ashbyhq\.com$/, 'ashby'],
  [/(^|\.)workable\.com$/, 'workable'],
  [/(^|\.)smartrecruiters\.com$/, 'smartrecruiters'],
  [/(^|\.)myworkdayjobs\.com$/, 'workday'],
  [/(^|\.)bamboohr\.com$/, 'bamboohr'],
  [/(^|\.)recruitee\.com$/, 'recruitee'],
  [/(^|\.)teamtailor\.com$/, 'teamtailor'],
  [/(^|\.)personio\.(de|com)$/, 'personio'],
  [/(^|\.)breezy\.hr$/, 'breezy'],
  [/(^|\.)jobvite\.com$/, 'jobvite'],
  [/(^|\.)icims\.com$/, 'icims'],
];

/** The applicant tracking system a page belongs to; unknown systems are grouped by host. */
export function atsFor(host: string): string {
  for (const [re, name] of KNOWN_ATS) if (re.test(host)) return name;
  return host.replace(/^www\./, '');
}

export function classifyStep(label: string): StepKind | null {
  const t = label.toLowerCase().trim();
  if (/\b(submit|apply|send application|finish|complete application)\b/.test(t)) return 'submit';
  if (/\bsave\b/.test(t)) return 'save';
  if (/\b(next|continue|proceed)\b/.test(t)) return 'next';
  return null;
}

const CONFIRMATION = /\b(thank you for (applying|your application)|application (has been )?(received|submitted)|we('| ha)ve received your application|successfully (submitted|applied))\b/i;

export function looksConfirmed(text: string): boolean {
  return CONFIRMATION.test(text);
}

type El = HTMLElement;

function clean(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim().replace(/\s*\*$/, '');
}

export class DomPageDriver implements PageDriver {
  private refs = new Map<string, El[]>();
  private filesSet = new Map<string, FileRef>();

  /**
   * @param getDocument the current document (it changes as the site navigates)
   * @param loadFile turns a FileRef into a File the page can take; without it the
   *   driver cannot attach files and reports failure.
   */
  constructor(private getDocument: () => Document, private loadFile?: (f: FileRef) => Promise<File | null>) {}

  async snapshot(): Promise<PageSnapshot> {
    const doc = this.getDocument();
    this.refs.clear();
    this.filesSet.clear();
    const loc = doc.location ?? (doc.defaultView as Window | null)?.location;
    const url = (doc as Document & { URL?: string }).URL || loc?.href || '';
    let host = '';
    try { host = new URL(url).host; } catch { /* about:blank */ }

    const forms = [...doc.querySelectorAll('form')] as El[];
    const countInputs = (e: El) => e.querySelectorAll('input,select,textarea').length;
    const form = forms.sort((a, b) => countInputs(b) - countInputs(a))[0] ?? (countInputs(doc.body as El) ? (doc.body as El) : null);

    const fields: PageField[] = [];
    const controls: { ref: string; label: string }[] = [];
    const steps: PageStep[] = [];
    let hasPassword = false;

    if (form) {
      const radios = new Map<string, El[]>();
      let i = 0;
      for (const el of [...form.querySelectorAll('input,select,textarea')] as El[]) {
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute('type') ?? (tag === 'input' ? 'text' : tag)).toLowerCase();
        if (type === 'password') { hasPassword = true; continue; }
        if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
        const name = el.getAttribute('name') ?? undefined;
        if (type === 'radio') {
          const key = name ?? `radio${i}`;
          if (!radios.has(key)) radios.set(key, []);
          radios.get(key)!.push(el);
          continue;
        }
        const ref = `f${i++}`;
        this.refs.set(ref, [el]);
        const control: ControlType = tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea'
          : (['email', 'tel', 'url', 'number', 'date', 'checkbox', 'file'].includes(type) ? type : 'text') as ControlType;
        fields.push({
          ref,
          locator: { name, id: el.getAttribute('id') ?? undefined, label: this.labelFor(doc, el), type: control },
          options: tag === 'select' ? [...el.querySelectorAll('option')].map((o) => clean(o.textContent)).filter(Boolean) : undefined,
          required: el.hasAttribute('required') || el.getAttribute('aria-required') === 'true',
          group: this.groupFor(el),
        });
      }
      for (const [name, els] of radios) {
        const ref = `f${i++}`;
        this.refs.set(ref, els);
        const fieldset = els[0].closest('fieldset');
        const legend = fieldset?.querySelector('legend');
        const groupLabel = clean(legend?.textContent) || clean(els[0].closest('[role=radiogroup]')?.getAttribute('aria-label')) || name;
        fields.push({
          ref,
          locator: { name, label: groupLabel, type: 'radio' },
          options: els.map((e) => this.labelFor(doc, e)),
          required: els.some((e) => e.hasAttribute('required')),
          group: this.groupFor(fieldset?.parentElement as El ?? els[0]),
        });
      }
      let c = 0;
      for (const el of [...form.querySelectorAll('button,input[type=submit],input[type=button],a[role=button]')] as El[]) {
        const label = clean(el.tagName === 'INPUT' ? el.getAttribute('value') : el.textContent) || clean(el.getAttribute('aria-label'));
        const ref = `c${c++}`;
        this.refs.set(ref, [el]);
        controls.push({ ref, label });
        const kind = classifyStep(label);
        if (kind) steps.push({ ref, label, kind });
      }
    }
    // A page with no fields has nothing to submit: "Apply" on a job posting leads to the form.
    if (fields.length === 0) {
      for (const s of steps) if (s.kind === 'submit' && !/\b(submit|send|complete|finish)\b/i.test(s.label)) s.kind = 'next';
    }

    return {
      url, host,
      title: clean(doc.title),
      text: clean(doc.body?.textContent).slice(0, 4000),
      hasForm: !!form && (fields.length > 0 || hasPassword),
      hasPassword, fields, steps, controls,
    };
  }

  private labelFor(doc: Document, el: El): string {
    const id = el.getAttribute('id');
    if (id) {
      const l = doc.querySelector(`label[for="${id}"]`);
      if (l) return clean(l.textContent);
    }
    const wrapping = el.closest('label');
    if (wrapping) return clean(wrapping.textContent);
    const aria = el.getAttribute('aria-label');
    if (aria) return clean(aria);
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const l = doc.getElementById(by);
      if (l) return clean(l.textContent);
    }
    const ph = el.getAttribute('placeholder');
    if (ph) return clean(ph);
    return clean(el.getAttribute('name') ?? '');
  }

  private groupFor(el: El): string | undefined {
    const section = el.closest('fieldset,section,[data-section]');
    if (!section) return undefined;
    const heading = section.querySelector('legend,h1,h2,h3,h4');
    return clean(heading?.textContent) || section.getAttribute('data-section') || undefined;
  }

  private fire(el: El, type: string): void {
    const doc = el.ownerDocument;
    const Ev = (doc.defaultView as (Window & typeof globalThis) | null)?.Event;
    el.dispatchEvent(Ev ? new Ev(type, { bubbles: true }) : (() => { const e = doc.createEvent('Event'); e.initEvent(type, true, true); return e; })());
  }

  async setValue(ref: string, value: string | boolean): Promise<boolean> {
    const els = this.refs.get(ref);
    if (!els) return false;
    const first = els[0] as HTMLInputElement;
    const type = (first.getAttribute('type') ?? '').toLowerCase();
    if (type === 'radio') {
      const doc = first.ownerDocument;
      const target = els.find((e) => this.labelFor(doc, e) === value) as HTMLInputElement | undefined;
      if (!target) return false;
      for (const e of els) (e as HTMLInputElement).checked = e === target;
      this.fire(target, 'click');
      this.fire(target, 'change');
      return true;
    }
    if (type === 'checkbox') {
      first.checked = value === true || value === 'true' || value === 'yes';
      this.fire(first, 'change');
      return true;
    }
    if (first.tagName === 'SELECT') {
      const sel = first as unknown as HTMLSelectElement;
      const opt = [...sel.querySelectorAll('option')].find((o) => clean(o.textContent) === value || o.getAttribute('value') === value);
      if (!opt) return false;
      try { sel.value = opt.getAttribute('value') ?? clean(opt.textContent); } catch { /* DOM shims without a value setter */ }
      for (const o of sel.querySelectorAll('option')) (o as HTMLOptionElement).selected = o === opt;
      this.fire(sel as unknown as El, 'change');
      return true;
    }
    first.value = String(value);
    this.fire(first, 'input');
    this.fire(first, 'change');
    return true;
  }

  async setFile(ref: string, file: FileRef): Promise<boolean> {
    const el = this.refs.get(ref)?.[0] as HTMLInputElement | undefined;
    if (!el || !this.loadFile) return false;
    const f = await this.loadFile(file);
    if (!f) return false;
    const DT = (el.ownerDocument.defaultView as (Window & typeof globalThis) | null)?.DataTransfer;
    if (DT) {
      const dt = new DT();
      dt.items.add(f);
      el.files = dt.files;
    } else {
      el.setAttribute('data-spoor-file', file.name);
    }
    this.filesSet.set(ref, file);
    this.fire(el, 'change');
    return true;
  }

  async readValue(ref: string): Promise<string | boolean | null> {
    const els = this.refs.get(ref);
    if (!els) return null;
    const first = els[0] as HTMLInputElement;
    const type = (first.getAttribute('type') ?? '').toLowerCase();
    if (type === 'radio') {
      const checked = els.find((e) => (e as HTMLInputElement).checked);
      return checked ? this.labelFor(first.ownerDocument, checked) : null;
    }
    if (type === 'checkbox') return first.checked;
    if (type === 'file') return this.filesSet.get(ref)?.name ?? first.files?.[0]?.name ?? first.getAttribute('data-spoor-file') ?? null;
    if (first.tagName === 'SELECT') {
      const sel = first as unknown as HTMLSelectElement;
      const opt = [...sel.querySelectorAll('option')].find((o) => (o as HTMLOptionElement).selected) ?? null;
      const text = clean(opt?.textContent);
      return text && opt?.getAttribute('value') !== '' ? text : null;
    }
    const v = first.value;
    return v === '' || v === undefined ? null : v;
  }

  async click(ref: string): Promise<void> {
    const el = this.refs.get(ref)?.[0];
    if (el) el.click();
  }
}
