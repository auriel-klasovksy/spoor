// What the engine needs from the host's user interface. The page itself is reviewed on
// the site; these are the few moments Spoor must ask or tell the user something.

import type { ModelSetting } from './answers.js';
import type { Meaning, MeaningId, PageField, StepKind } from './types.js';

export type FieldAnswer = { meaning: MeaningId } | { newMeaning: { label: string; kind: Meaning['kind'] } } | null;

export type ProposalResponse =
  | 'accept'
  | 'reject'
  /** reject and fix the saved information in the dashboard */
  | 'correct'
  /** accept, and from now on accept saved answers (non-sensitive) or this sensitive information */
  | 'always'
  /** sensitive only: accept, and from now on reuse all sensitive information */
  | 'always-all-sensitive';

export interface FailureInfo {
  url: string;
  company: string;
  ats: string;
  unresolvedFields: string[];
  stepFound: boolean;
  hasModel: boolean;
}

export interface Report extends FailureInfo {
  note?: string;
}

export interface FillUI {
  /** Spoor could not work out a field: the user says what it is, or null. */
  askField(field: PageField, candidates: Meaning[]): Promise<FieldAnswer>;
  /** Spoor could not find the way on; the user points at the control, or null. */
  askStep(controls: { ref: string; label: string }[]): Promise<{ ref: string; label: string; kind: StepKind } | null>;
  /** A field with no known meaning: the user decides whether it is sensitive. */
  askSensitivity(label: string, modelSuggestion: boolean | null): Promise<boolean>;
  /** Asks before reusing a saved answer. */
  proposeValue(field: PageField, value: string, sensitive: boolean): Promise<ProposalResponse>;
  /** Ranked guesses for a field with no single right answer; the chosen one, or null. */
  chooseGuess(field: PageField, guesses: string[]): Promise<string | null>;
  /** A field the user must fill on the page themselves. */
  flagField(field: PageField, reason: 'missing' | 'sensitive-missing' | 'unsure-option'): Promise<void>;
  /** New information, to confirm before it enters the profile. Returns the accepted meanings. */
  confirmProfile(items: { meaning: MeaningId; label: string; value: string }[]): Promise<MeaningId[]>;
  /** The user reviews the page on the site and approves leaving it. False stops the run. */
  approvePage(step: { label: string; kind: StepKind }): Promise<boolean>;
  /** A page failed. */
  onFailure(info: FailureInfo): Promise<'model' | 'manual' | 'stop'>;
  /** No model is set up: the user may choose one now. */
  chooseModel(): Promise<ModelSetting | null>;
  /** One-tap report, details already filled in; the user may add a note. */
  offerReport(report: Report): Promise<{ send: boolean; note?: string }>;
  /** The page needs a sign-in, which the user does themselves. False stops the run. */
  signIn(): Promise<boolean>;
  /** Spoor could not tell whether the site confirmed the submission. */
  askSubmissionConfirmed(): Promise<boolean>;
  /** Whether to contribute the workflows learned in this run. */
  askContribute(count: number): Promise<boolean>;
  /** Opens the dashboard at a piece of information, after a bad proposal. */
  openDashboard(meaning: MeaningId): Promise<void>;
}
