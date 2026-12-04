// A fill session: one application, page by page, following the case-based reasoning
// cycle, with the user's approval before every page is left.

import type { FileRef, MeaningId, PageField, PageSnapshot, PageStep, StepKind, Workflow, WorkflowField } from './types.js';
import type { PageDriver } from './page.js';
import type { Answers } from './answers.js';
import type { Embedder } from './embeddings.js';
import type { LanguageModel } from './model.js';
import type { FillUI, FailureInfo } from './ui.js';
import type { WorkflowLibrary, Match } from './workflows.js';
import type { SharedKnowledge } from './shared.js';
import { atsFor, looksConfirmed } from './page.js';
import { isSensitive, mayReuseSensitive } from './trust.js';
import { similarity } from './embeddings.js';
import { modelFromSettings, modelGuesses } from './model.js';
import { understand, kindFor, newMeaningFor, DEVICE_BEST_EFFORT } from './understanding.js';

/** What Spoor knows about a field on the current page, and where that knowledge came from. */
interface Known {
  field: PageField;
  meaning: MeaningId;
  sensitive: boolean;
  source: 'replay' | 'sub-workflow' | 'understood' | 'manual';
  filled?: string | boolean;
}

interface PendingWorkflow {
  ats: string;
  fields: (WorkflowField & { group?: string })[];
  next: { label: string; kind: StepKind };
  learnedFrom: 'understood' | 'manual';
}

export type RunResult =
  | { status: 'submitted'; learned: Workflow[] }
  | { status: 'stopped'; reason: 'user' | 'not-confirmed' };

export interface SessionDeps {
  driver: PageDriver;
  answers: Answers;
  library: WorkflowLibrary;
  shared: SharedKnowledge;
  embedder: Embedder;
  ui: FillUI;
  /** Overrides the model chosen in settings (tests, hosts with their own transport). */
  model?: LanguageModel | null;
  fetchImpl?: typeof fetch;
  /** Waits until the page has settled after navigation. */
  settle?: () => Promise<void>;
}

const OPTION_SAME = 0.6;

export class FillSession {
  private pending: PendingWorkflow[] = [];
  private modelOverride: LanguageModel | null | undefined;

  constructor(private d: SessionDeps) {
    this.modelOverride = d.model;
  }

  private get model(): LanguageModel | null {
    return this.modelOverride !== undefined ? this.modelOverride : modelFromSettings(this.d.answers.settings.model, this.d.answers.settings.serverUrl, this.d.fetchImpl);
  }

  async run(): Promise<RunResult> {
    let submitted = false;
    for (let guard = 0; guard < 100; guard++) {
      await this.d.settle?.();
      const page = await this.d.driver.snapshot();

      if (submitted) {
        const confirmed = looksConfirmed(page.text) || (await this.d.ui.askSubmissionConfirmed());
        if (confirmed) return { status: 'submitted', learned: await this.retain() };
        if (!page.hasForm) return { status: 'stopped', reason: 'not-confirmed' };
        submitted = false; // the site sent us back to a form, e.g. with errors
      }

      if (page.hasPassword) {
        if (!(await this.d.ui.signIn())) return { status: 'stopped', reason: 'user' };
        continue;
      }

      const outcome = await this.handlePage(page);
      if (outcome === 'stop') return { status: 'stopped', reason: 'user' };
      if (outcome === 'submit') submitted = true;
    }
    return { status: 'stopped', reason: 'user' };
  }

  /** Fills one page, waits for approval, and leaves it. */
  private async handlePage(page: PageSnapshot): Promise<StepKind | 'stop'> {
    const { library, ui } = this.d;
    const ats = atsFor(page.host);
    const known = new Map<string, Known>();

    // Retrieve + Reuse.
    const matches = library.retrieve(page, ats);
    let replayed: Match | null = null;
    for (const m of matches) {
      if (await this.replay(m, page, known)) {
        replayed = m;
        break;
      }
      await library.rate(m.workflow.id, 'failure');
      await this.d.shared.ux({ type: 'rating', workflowId: m.workflow.id, outcome: 'failure' });
      known.clear();
    }

    // Sub-workflows are reused wherever they appear.
    let uncovered = page.fields.filter((f) => !known.has(f.ref));
    for (const [ref, wf] of library.matchSubWorkflows(uncovered)) {
      known.set(ref, { field: page.fields.find((f) => f.ref === ref)!, meaning: wf.meaning, sensitive: isSensitive(this.d.answers, wf.meaning, wf.sensitive), source: 'sub-workflow' });
    }
    uncovered = page.fields.filter((f) => !known.has(f.ref));

    // Revise.
    let step: PageStep | null = replayed ? { ref: replayed.stepRef, label: page.controls.find((c) => c.ref === replayed!.stepRef)?.label ?? replayed.workflow.next.locator.label, kind: replayed.stepKind } : null;
    let revised = false;
    let manual = false;
    if (uncovered.length || !step) {
      revised = true;
      const descriptions = matches.map((m) => m.workflow.description);
      let r = await understand({ page, fields: uncovered, needStep: !step, descriptions, embedder: this.d.embedder, answers: this.d.answers, model: this.model, ui });
      let reported = false;
      while (!r.ok) {
        // Failure: stop here, keep what the matching workflow filled, fill nothing else.
        const info: FailureInfo = {
          url: page.url, company: companyOf(page), ats,
          unresolvedFields: r.unresolved.map((f) => f.locator.label),
          stepFound: !!(step ?? r.step), hasModel: !!this.model,
        };
        const choice = await ui.onFailure(info);
        if (!reported) {
          reported = true;
          await this.d.shared.ux({ type: 'failure', ats, company: info.company });
          const rep = await ui.offerReport(info);
          if (rep.send) await this.d.shared.report({ ...info, note: rep.note });
        }
        if (choice === 'stop') return 'stop';
        if (choice === 'manual') {
          manual = true;
          for (const [ref, u] of r.fields) known.set(ref, { field: page.fields.find((f) => f.ref === ref)!, meaning: u.meaning, sensitive: isSensitive(this.d.answers, u.meaning), source: 'manual' });
          step = step ?? r.step ?? (await ui.askStep(page.controls));
          if (!step) return 'stop';
          break;
        }
        if (!this.model) {
          const setting = await ui.chooseModel();
          if (setting) await this.d.answers.updateSettings({ model: setting });
          if (!this.model) continue;
        }
        const again = await understand({ page, fields: r.unresolved, needStep: !(step ?? r.step), descriptions, embedder: this.d.embedder, answers: this.d.answers, model: this.model, ui, modelOnly: true });
        for (const [k, v] of again.fields) r.fields.set(k, v);
        r = { fields: r.fields, step: r.step ?? again.step, unresolved: again.unresolved, ok: again.unresolved.length === 0 && !!(step ?? r.step ?? again.step) };
      }
      if (!manual) {
        step = step ?? r.step;
        for (const [ref, u] of r.fields) {
          const field = page.fields.find((f) => f.ref === ref)!;
          const k: Known = { field, meaning: u.meaning, sensitive: isSensitive(this.d.answers, u.meaning), source: 'understood' };
          known.set(ref, k);
        }
      }
    }

    // Fill what was not filled by the replay (sub-workflows and understood fields).
    if (!manual) {
      for (const k of known.values()) if (k.source !== 'replay') await this.fill(k, page);
    }

    // Approval, on the site itself.
    if (!(await ui.approvePage({ label: step!.label, kind: step!.kind }))) return 'stop';

    // Learn from what is on the page now.
    if (manual) await this.identifyManual(page, known);
    const corrected = await this.learn(known);
    if (replayed) {
      const replayCorrected = [...replayed.fills.keys()].some((ref) => corrected.has(ref));
      const outcome = replayCorrected ? 'partial' : 'success';
      await library.rate(replayed.workflow.id, outcome);
      await this.d.shared.ux({ type: 'rating', workflowId: replayed.workflow.id, outcome });
    }
    if (revised || manual) {
      this.pending.push({
        ats,
        fields: [...known.values()].map((k) => ({ locator: k.field.locator, meaning: k.meaning, sensitive: k.sensitive, group: k.field.group })),
        next: { label: step!.label, kind: step!.kind },
        learnedFrom: manual ? 'manual' : 'understood',
      });
    }

    await this.d.driver.click(step!.ref);
    return step!.kind;
  }

  /** Replays a workflow. False if the replay cannot complete the page. */
  private async replay(m: Match, page: PageSnapshot, known: Map<string, Known>): Promise<boolean> {
    for (const [ref, wf] of m.fills) {
      const k: Known = { field: page.fields.find((f) => f.ref === ref)!, meaning: wf.meaning, sensitive: isSensitive(this.d.answers, wf.meaning, wf.sensitive), source: 'replay' };
      known.set(ref, k);
      if ((await this.fill(k, page)) === 'broken') return false;
    }
    return true;
  }

  /**
   * Fills one field from the user's information. Sensitive fields come only from what the
   * user provided and are never guessed.
   */
  private async fill(k: Known, page: PageSnapshot): Promise<'filled' | 'left' | 'broken'> {
    const { answers, ui, driver } = this.d;
    const meaning = answers.meanings.get(k.meaning);
    const saved = answers.lookup(k.meaning);

    if (!saved) {
      if (k.sensitive) return ui.flagField(k.field, 'sensitive-missing').then(() => 'left');
      if (meaning?.kind === 'answer' && this.model) {
        const guesses = await modelGuesses(this.model, k.field.locator.label, k.field.options, {
          job: `${page.title} ${page.url}`,
          profile: answers.nonSensitiveProfile((id) => isSensitive(answers, id)),
          pastAnswers: [],
        });
        if (guesses.length) {
          const choice = await ui.chooseGuess(k.field, guesses);
          if (choice) {
            await answers.addAnswer(k.meaning, choice);
            return this.write(k, choice);
          }
        }
      }
      await ui.flagField(k.field, 'missing');
      return 'left';
    }

    if (saved.source === 'file') {
      const ok = await driver.setFile(k.field.ref, saved.value as FileRef);
      if (ok) k.filled = (saved.value as FileRef).name;
      return ok ? 'filled' : 'left';
    }

    const value = saved.value as string;
    const mustAsk = k.sensitive ? !mayReuseSensitive(answers, k.meaning) : saved.source === 'bank' && answers.settings.reuseAnswers === 'ask';
    if (mustAsk) {
      const r = await ui.proposeValue(k.field, value, k.sensitive);
      if (r === 'always') {
        if (k.sensitive) await answers.approveSensitiveReuse(k.meaning);
        else await answers.updateSettings({ reuseAnswers: 'always' });
      } else if (r === 'always-all-sensitive' && k.sensitive) await answers.approveSensitiveReuse('all');
      else if (r === 'correct') {
        await ui.openDashboard(k.meaning);
        return 'left';
      } else if (r !== 'accept') return 'left';
    }
    return this.write(k, value);
  }

  private async write(k: Known, value: string): Promise<'filled' | 'left' | 'broken'> {
    let v: string | boolean = value;
    const { type } = k.field.locator;
    if (type === 'select' || type === 'radio') {
      const option = bestOption(this.d.embedder, value, k.field.options ?? []);
      if (!option) {
        await this.d.ui.flagField(k.field, 'unsure-option');
        return 'left';
      }
      v = option;
    } else if (type === 'checkbox') v = /^(yes|true|1|y|on)$/i.test(value);
    const ok = await this.d.driver.setValue(k.field.ref, v);
    if (ok) k.filled = v;
    return ok ? 'filled' : 'broken';
  }

  /** Best-effort identification of fields the user filled by hand. */
  private async identifyManual(page: PageSnapshot, known: Map<string, Known>): Promise<void> {
    for (const f of page.fields) {
      if (known.has(f.ref)) continue;
      const v = await this.d.driver.readValue(f.ref);
      if (v === null || v === false) continue;
      const best = this.d.answers.meanings.bestMatch(this.d.embedder, f.locator.label, (m) => (f.locator.type === 'file') === (m.kind === 'file'));
      const meaning = best && best.score >= DEVICE_BEST_EFFORT ? best.meaning.id : await newMeaningFor(this.d.answers, this.model, this.d.ui, f.locator.label, kindFor(f));
      known.set(f.ref, { field: f, meaning, sensitive: isSensitive(this.d.answers, meaning), source: 'manual' });
    }
  }

  /**
   * Reads the approved page: new information is confirmed before entering the profile,
   * answers to recurring questions go to the answer bank. Returns refs the user corrected.
   */
  private async learn(known: Map<string, Known>): Promise<Set<string>> {
    const { answers, driver, ui } = this.d;
    const corrected = new Set<string>();
    const toConfirm: { meaning: MeaningId; label: string; value: string }[] = [];
    for (const k of known.values()) {
      const v = await driver.readValue(k.field.ref);
      if (k.filled !== undefined && v !== k.filled) corrected.add(k.field.ref);
      if (v === null || typeof v === 'boolean') continue;
      const meaning = answers.meanings.get(k.meaning);
      if (!meaning || meaning.kind === 'file') continue;
      const saved = answers.lookup(k.meaning);
      if (meaning.kind === 'answer') {
        if (saved?.value !== v) await answers.addAnswer(k.meaning, v);
      } else if (saved?.value !== v && !toConfirm.some((t) => t.meaning === k.meaning)) {
        toConfirm.push({ meaning: k.meaning, label: meaning.label, value: v });
      }
    }
    if (toConfirm.length) {
      const accepted = new Set(await ui.confirmProfile(toConfirm));
      for (const t of toConfirm) if (accepted.has(t.meaning)) await answers.setProfile(t.meaning, t.value);
    }
    return corrected;
  }

  /** Retain, after a successful run; then offer the new workflows to shared knowledge. */
  private async retain(): Promise<Workflow[]> {
    const learned: Workflow[] = [];
    for (const p of this.pending) learned.push(await this.d.library.retain(p));
    this.pending = [];
    if (learned.length && (await this.d.ui.askContribute(learned.length))) {
      const subIds = new Set(learned.flatMap((w) => w.subWorkflows));
      const subs = this.d.library.subWorkflows().filter((s) => subIds.has(s.id));
      const meaningIds = new Set(learned.flatMap((w) => this.d.library.meaningsUsedBy(w)));
      const meanings = this.d.answers.meanings.all().filter((m) => meaningIds.has(m.id) && m.origin === 'device');
      await this.d.shared.contribute(learned, subs, meanings);
    }
    return learned;
  }
}

function bestOption(e: Embedder, value: string, options: string[]): string | null {
  const exact = options.find((o) => o.toLowerCase() === value.toLowerCase());
  if (exact) return exact;
  let best: string | null = null;
  let score = OPTION_SAME;
  for (const o of options) {
    const s = similarity(e, value, o);
    if (s >= score) {
      best = o;
      score = s;
    }
  }
  return best;
}

export function companyOf(page: PageSnapshot): string {
  const fromTitle = page.title.split(/[-|–@]| at /i).map((s) => s.trim()).filter(Boolean);
  return fromTitle.length > 1 ? fromTitle[fromTitle.length - 1] : page.title || page.host;
}


