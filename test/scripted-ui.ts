// A scripted user, for tests and the demo. Every call is logged.

import type { FillUI, FieldAnswer, ProposalResponse, FailureInfo, Report } from '../engine/src/ui.js';
import type { Meaning, MeaningId, PageField, StepKind } from '../engine/src/types.js';
import type { ModelSetting } from '../engine/src/answers.js';

export interface Script {
  askField?: (f: PageField, c: Meaning[]) => FieldAnswer;
  askStep?: (controls: { ref: string; label: string }[]) => { ref: string; label: string; kind: StepKind } | null;
  sensitive?: (label: string, suggestion: boolean | null) => boolean;
  propose?: (f: PageField, value: string, sensitive: boolean) => ProposalResponse;
  guess?: (f: PageField, guesses: string[]) => string | null;
  /** Called while the user reviews a page; they may fill fields on the site. Return false to refuse. */
  approve?: (step: { label: string; kind: StepKind }) => boolean | void;
  confirmProfile?: (items: { meaning: MeaningId; value: string }[]) => MeaningId[];
  failure?: (info: FailureInfo) => 'model' | 'manual' | 'stop';
  chooseModel?: () => ModelSetting | null;
  report?: (r: Report) => { send: boolean; note?: string };
  signIn?: () => boolean;
  submissionConfirmed?: () => boolean;
  contribute?: (n: number) => boolean;
}

export class ScriptedUI implements FillUI {
  log: string[] = [];
  constructor(public script: Script = {}, private echo = false) {}

  private say(s: string): void {
    this.log.push(s);
    if (this.echo) console.log('  ' + s);
  }

  async askField(f: PageField, c: Meaning[]) {
    const a = this.script.askField?.(f, c) ?? null;
    this.say(`asked what "${f.locator.label}" is -> ${a ? JSON.stringify(a) : 'no answer'}`);
    return a;
  }
  async askStep(controls: { ref: string; label: string }[]) {
    const s = this.script.askStep?.(controls) ?? null;
    this.say(`asked which control leads on -> ${s?.label ?? 'none'}`);
    return s;
  }
  async askSensitivity(label: string, suggestion: boolean | null) {
    const s = this.script.sensitive?.(label, suggestion) ?? suggestion ?? false;
    this.say(`asked whether "${label}" is sensitive (model suggests ${suggestion}) -> ${s}`);
    return s;
  }
  async proposeValue(f: PageField, value: string, sensitive: boolean) {
    const r = this.script.propose?.(f, value, sensitive) ?? 'accept';
    this.say(`proposed ${sensitive ? 'sensitive ' : ''}"${value}" for "${f.locator.label}" -> ${r}`);
    return r;
  }
  async chooseGuess(f: PageField, guesses: string[]) {
    const g = this.script.guess?.(f, guesses) ?? guesses[0] ?? null;
    this.say(`offered ${guesses.length} guesses for "${f.locator.label}" -> ${g}`);
    return g;
  }
  async flagField(f: PageField, reason: string) {
    this.say(`flagged "${f.locator.label}" for the user (${reason})`);
  }
  async confirmProfile(items: { meaning: MeaningId; label: string; value: string }[]) {
    const ok = this.script.confirmProfile?.(items) ?? items.map((i) => i.meaning);
    this.say(`asked to confirm ${items.map((i) => `${i.label}="${i.value}"`).join(', ')} -> accepted ${ok.length}`);
    return ok;
  }
  async approvePage(step: { label: string; kind: StepKind }) {
    const r = this.script.approve?.(step);
    this.say(`reviewed the page and ${r === false ? 'refused' : 'approved'} "${step.label}" (${step.kind})`);
    return r !== false;
  }
  async onFailure(info: FailureInfo) {
    const c = this.script.failure?.(info) ?? 'stop';
    this.say(`page failed (${info.unresolvedFields.join(', ') || 'no way on'}) -> ${c}`);
    return c;
  }
  async chooseModel() {
    const m = this.script.chooseModel?.() ?? null;
    this.say(`asked to choose a model -> ${m ? m.kind : 'none'}`);
    return m;
  }
  async offerReport(r: Report) {
    const x = this.script.report?.(r) ?? { send: true };
    this.say(`offered a one-tap report for ${r.company} -> ${x.send ? 'sent' : 'declined'}`);
    return x;
  }
  async signIn() {
    const s = this.script.signIn?.() ?? false;
    this.say(`asked to sign in -> ${s}`);
    return s;
  }
  async askSubmissionConfirmed() {
    const s = this.script.submissionConfirmed?.() ?? false;
    this.say(`asked whether the site confirmed -> ${s}`);
    return s;
  }
  async askContribute(n: number) {
    const c = this.script.contribute?.(n) ?? true;
    this.say(`asked to contribute ${n} workflows -> ${c}`);
    return c;
  }
  async openDashboard(meaning: MeaningId) {
    this.say(`opened the dashboard at ${meaning}`);
  }
}
