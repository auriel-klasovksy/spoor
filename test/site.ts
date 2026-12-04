// A fake multi-page applicant tracking system, on a DOM shim, for tests and the demo.

import { parseHTML } from 'linkedom';

export interface SitePage {
  url: string;
  title: string;
  body: string;
}

export class FakeSite {
  document!: Document;
  current = '';
  submissions: Record<string, string>[] = [];
  private values: Record<string, string> = {};

  constructor(private pages: Record<string, SitePage>, start: string) {
    this.load(start);
  }

  load(key: string): void {
    const p = this.pages[key];
    const { document } = parseHTML(`<!doctype html><html><head><title>${p.title}</title></head><body>${p.body}</body></html>`);
    Object.defineProperty(document, 'URL', { value: p.url, configurable: true });
    this.document = document as unknown as Document;
    this.current = key;
    for (const el of document.querySelectorAll('[data-goto]')) {
      el.addEventListener('click', () => {
        this.collect();
        const target = el.getAttribute('data-goto')!;
        if (el.hasAttribute('data-submit')) this.submissions.push({ ...this.values });
        this.load(target);
      });
    }
  }

  private collect(): void {
    for (const el of this.document.querySelectorAll('input,select,textarea') as unknown as HTMLInputElement[]) {
      const name = el.getAttribute('name');
      if (!name) continue;
      const type = el.getAttribute('type');
      if (type === 'radio') { if (el.checked) this.values[name] = el.value; continue; }
      if (type === 'checkbox') { this.values[name] = String(el.checked); continue; }
      if (type === 'file') { this.values[name] = el.getAttribute('data-spoor-file') ?? ''; continue; }
      if (el.tagName === 'SELECT') {
        const opt = [...el.querySelectorAll('option')].find((o) => (o as HTMLOptionElement).selected);
        this.values[name] = opt?.textContent?.trim() ?? '';
        continue;
      }
      this.values[name] = el.value ?? '';
    }
  }

  /** The user typing into the page. */
  type(name: string, value: string): void {
    const el = this.document.querySelector(`[name="${name}"]`) as HTMLInputElement | null;
    if (!el) throw new Error(`no field ${name}`);
    if (el.tagName === 'SELECT') {
      for (const o of el.querySelectorAll('option')) (o as HTMLOptionElement).selected = o.textContent?.trim() === value;
      return;
    }
    if (el.getAttribute('type') === 'radio') {
      for (const r of this.document.querySelectorAll(`[name="${name}"]`) as unknown as HTMLInputElement[]) r.checked = r.closest('label')?.textContent?.trim() === value;
      return;
    }
    el.value = value;
  }

  read(name: string): string {
    return (this.document.querySelector(`[name="${name}"]`) as HTMLInputElement | null)?.value ?? '';
  }
}

const personal = (company: string, reworded: boolean) => `
<form>
  <h2>Apply to ${company}</h2>
  <label for="fn">${reworded ? 'Given name' : 'First Name'} *</label><input id="fn" name="first_name" required>
  <label for="ln">Last Name *</label><input id="ln" name="last_name" required>
  <label for="em">${reworded ? 'E-mail address' : 'Email'} *</label><input id="em" name="email" type="email" required>
  <label for="ph">Phone</label><input id="ph" name="phone" type="tel">
  ${reworded ? '' : '<label for="li">LinkedIn Profile</label><input id="li" name="linkedin" type="url">'}
  <fieldset><legend>Resume/CV</legend>
    <label for="cv">Attach resume</label><input id="cv" name="resume" type="file">
  </fieldset>
  <button type="button" data-goto="questions">Next</button>
</form>`;

const questions = (company: string, extra = '') => `
<form>
  <fieldset><legend>Are you legally authorized to work in the country of this job?</legend>
    <label><input type="radio" name="auth" value="1">Yes</label>
    <label><input type="radio" name="auth" value="0">No</label>
  </fieldset>
  <label for="visa">Will you now or in the future require sponsorship for employment visa status?</label>
  <select id="visa" name="visa"><option value="">Select...</option><option value="y">Yes</option><option value="n">No</option></select>
  <label for="why">Why do you want to work at ${company}?</label><textarea id="why" name="why"></textarea>
  <label for="heard">How did you hear about this job?</label><input id="heard" name="heard">
  ${extra}
  <button type="button" data-goto="review" data-submit>Submit application</button>
</form>`;

export function greenhouseSite(company: string, opts: { reworded?: boolean; extra?: string } = {}): FakeSite {
  const slug = company.toLowerCase().replace(/\s+/g, '');
  return new FakeSite({
    personal: { url: `https://boards.greenhouse.io/${slug}/jobs/123`, title: `Job Application for Engineer at ${company}`, body: personal(company, !!opts.reworded) },
    questions: { url: `https://boards.greenhouse.io/${slug}/jobs/123#questions`, title: `Job Application for Engineer at ${company}`, body: questions(company, opts.extra) },
    review: { url: `https://boards.greenhouse.io/${slug}/jobs/123/confirmation`, title: `${company}`, body: '<h1>Thank you for applying!</h1><p>Your application has been submitted.</p>' },
  }, 'personal');
}
