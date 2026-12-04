// The catalog of meanings (owned by answers). Workflows refer to the user's
// information only through these.

import type { Meaning, MeaningId } from './types.js';
import type { Embedder } from './embeddings.js';
import { similarity, tokens } from './embeddings.js';

type Seed = [id: string, label: string, aliases: string[], kind: Meaning['kind'], sensitive?: boolean];

const SEEDS: Seed[] = [
  ['first_name', 'First name', ['given name', 'forename'], 'fact'],
  ['last_name', 'Last name', ['surname', 'family name'], 'fact'],
  ['full_name', 'Full name', ['name', 'legal name', 'your name'], 'fact'],
  ['preferred_name', 'Preferred name', ['nickname', 'preferred first name'], 'fact'],
  ['email', 'Email', ['email address', 'e-mail'], 'fact'],
  ['phone', 'Phone', ['phone number', 'mobile', 'telephone', 'cell phone'], 'fact'],
  ['location', 'Current location', ['city', 'location', 'where are you based', 'current city'], 'fact'],
  ['address', 'Street address', ['address', 'home address'], 'fact'],
  ['postal_code', 'Postal code', ['zip code', 'zip', 'postcode'], 'fact'],
  ['country', 'Country', ['country of residence'], 'fact'],
  ['linkedin', 'LinkedIn profile', ['linkedin url', 'linkedin'], 'fact'],
  ['github', 'GitHub profile', ['github url', 'github'], 'fact'],
  ['website', 'Personal website', ['portfolio', 'website url', 'other website', 'portfolio url'], 'fact'],
  ['current_employer', 'Most recent employer', ['current company', 'current employer', 'most recent company', 'company name'], 'fact'],
  ['current_title', 'Most recent job title', ['current title', 'job title', 'current role', 'position title'], 'fact'],
  ['school', 'School', ['university', 'college', 'school name', 'institution'], 'fact'],
  ['degree', 'Degree', ['highest degree', 'education level', 'degree type'], 'fact'],
  ['discipline', 'Field of study', ['major', 'discipline', 'area of study'], 'fact'],
  ['graduation_year', 'Graduation year', ['year of graduation', 'graduation date'], 'fact'],
  ['years_experience', 'Years of experience', ['how many years of experience', 'total experience'], 'fact'],
  ['cv', 'CV', ['resume', 'curriculum vitae', 'resume cv', 'upload resume', 'attach resume'], 'file'],
  ['cover_letter_file', 'Cover letter file', ['upload cover letter', 'attach cover letter'], 'file'],
  ['cover_letter', 'Cover letter', ['cover letter text', 'additional information', 'message to hiring manager'], 'answer'],
  ['why_company', 'Why do you want to work here', ['why are you interested in this company', 'why this role', 'why are you interested in this position', 'what interests you about'], 'answer'],
  ['how_heard', 'How did you hear about us', ['how did you hear about this job', 'source', 'referral source'], 'answer'],
  ['salary_expectation', 'Salary expectation', ['desired salary', 'expected compensation', 'salary requirements'], 'answer'],
  ['start_date', 'Earliest start date', ['when can you start', 'availability', 'notice period'], 'answer'],
  ['work_authorization', 'Work authorization', ['are you legally authorized to work', 'authorized to work', 'eligible to work', 'right to work'], 'fact', true],
  ['visa_sponsorship', 'Visa sponsorship', ['will you require sponsorship', 'require visa sponsorship', 'sponsorship for employment visa status', 'need sponsorship'], 'fact', true],
  ['gender', 'Gender', ['gender identity', 'sex'], 'fact', true],
  ['race_ethnicity', 'Race or ethnicity', ['race', 'ethnicity', 'hispanic or latino'], 'fact', true],
  ['veteran_status', 'Veteran status', ['protected veteran', 'are you a veteran'], 'fact', true],
  ['disability_status', 'Disability status', ['do you have a disability', 'disability'], 'fact', true],
  ['sexual_orientation', 'Sexual orientation', ['orientation'], 'fact', true],
  ['criminal_record', 'Criminal record', ['have you been convicted', 'criminal conviction', 'felony'], 'fact', true],
  ['age', 'Age or date of birth', ['date of birth', 'birth date', 'are you over 18'], 'fact', true],
];

export function builtinMeanings(): Meaning[] {
  return SEEDS.map(([id, label, aliases, kind, sensitive]) => ({
    id, label, aliases, kind, sensitive: !!sensitive, origin: 'builtin' as const,
  }));
}

export class MeaningCatalog {
  private byId = new Map<MeaningId, Meaning>();

  constructor(meanings: Meaning[] = builtinMeanings()) {
    for (const m of meanings) this.byId.set(m.id, m);
  }

  all(): Meaning[] {
    return [...this.byId.values()];
  }

  get(id: MeaningId): Meaning | undefined {
    return this.byId.get(id);
  }

  put(m: Meaning): void {
    this.byId.set(m.id, m);
  }

  /** Adds meanings from the shared repository. Known ids are kept, but sensitivity only ever grows. */
  addShared(meanings: Meaning[]): void {
    for (const m of meanings) {
      const existing = this.byId.get(m.id);
      if (existing) existing.sensitive = existing.sensitive || m.sensitive;
      else this.byId.set(m.id, { ...m, origin: 'shared' });
    }
  }

  /** A new meaning for a field that matched none, created on this device. */
  createDevice(label: string, kind: Meaning['kind'], sensitive: boolean): Meaning {
    const base = 'device_' + (tokens(label).join('_').slice(0, 40) || 'field');
    let id = base;
    for (let i = 2; this.byId.has(id); i++) id = `${base}_${i}`;
    const m: Meaning = { id, label, aliases: [], kind, sensitive, origin: 'device' };
    this.byId.set(id, m);
    return m;
  }

  /** Best meaning for a label, with its similarity. */
  bestMatch(embedder: Embedder, label: string, filter?: (m: Meaning) => boolean): { meaning: Meaning; score: number } | null {
    let best: { meaning: Meaning; score: number } | null = null;
    for (const m of this.byId.values()) {
      if (filter && !filter(m)) continue;
      for (const name of [m.label, ...m.aliases]) {
        const score = similarity(embedder, label, name);
        if (!best || score > best.score) best = { meaning: m, score };
      }
    }
    return best;
  }

  toJSON(): Meaning[] {
    return this.all();
  }
}

/**
 * Merges equivalent new meanings contributed by different users (used by the project server).
 * Two meanings are equivalent when their kinds agree and their labels are near-identical.
 * If they disagree on sensitivity, the merged meaning is sensitive.
 */
export function mergeMeanings(embedder: Embedder, existing: Meaning[], incoming: Meaning[], threshold = 0.85): { merged: Meaning[]; renames: Record<string, string> } {
  const merged = existing.map((m) => ({ ...m }));
  const renames: Record<string, string> = {};
  for (const m of incoming) {
    const same = merged.find((e) => e.id === m.id) ??
      merged.find((e) => e.kind === m.kind && [e.label, ...e.aliases].some((n) => similarity(embedder, n, m.label) >= threshold));
    if (same) {
      same.sensitive = same.sensitive || m.sensitive;
      if (same.id !== m.id) {
        renames[m.id] = same.id;
        if (!same.aliases.includes(m.label) && same.label !== m.label) same.aliases.push(m.label);
      }
    } else {
      merged.push({ ...m, origin: 'shared' });
    }
  }
  return { merged, renames };
}
