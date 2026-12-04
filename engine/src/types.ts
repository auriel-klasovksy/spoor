// Shared types of the Spoor engine.

export type MeaningId = string;

/**
 * A meaning by which a piece of the user's information is known (owned by answers).
 * `kind` separates profile facts (one confirmed value) from recurring questions whose
 * answers go to the answer bank and may vary between applications.
 */
export interface Meaning {
  id: MeaningId;
  label: string;
  aliases: string[];
  sensitive: boolean;
  kind: 'fact' | 'answer' | 'file';
  /** Where the meaning came from: shipped catalog, shared repository, or created on this device. */
  origin: 'builtin' | 'shared' | 'device';
}

export type ControlType =
  | 'text' | 'email' | 'tel' | 'url' | 'number' | 'date' | 'textarea'
  | 'select' | 'radio' | 'checkbox' | 'file';

/** How a field is found on a page. Never contains a value. */
export interface Locator {
  name?: string;
  id?: string;
  label: string;
  type: ControlType;
}

/** A field as found on a live page. */
export interface PageField {
  ref: string;
  locator: Locator;
  options?: string[];
  required: boolean;
  group?: string;
}

export type StepKind = 'next' | 'save' | 'submit';

/** A control that leaves the page or changes something on the site. */
export interface PageStep {
  ref: string;
  label: string;
  kind: StepKind;
}

export interface PageSnapshot {
  url: string;
  host: string;
  title: string;
  text: string;
  hasForm: boolean;
  hasPassword: boolean;
  fields: PageField[];
  /** Controls the device recognised as the way on (next, save, submit). */
  steps: PageStep[];
  /** Every clickable control of the form, for a model to look at when the device found no step. */
  controls: { ref: string; label: string }[];
}

export interface WorkflowField {
  locator: Locator;
  meaning: MeaningId;
  sensitive: boolean;
}

export interface Rating {
  success: number;
  partial: number;
  failure: number;
}

/**
 * Spoor's knowledge of how to fill one page. The replay is data interpreted by the
 * engine (fields + next step); the description is plain language for a model.
 */
export interface Workflow {
  id: string;
  ats: string;
  fields: WorkflowField[];
  subWorkflows: string[];
  next: { locator: { label: string }; kind: StepKind };
  description: string;
  origin: 'device' | 'shared';
  learnedFrom: 'understood' | 'manual' | 'composed';
  createdAt: string;
  rating: Rating;
}

/** A reusable group of fields, such as uploading a CV. Has no next step of its own. */
export interface SubWorkflow {
  id: string;
  fields: WorkflowField[];
  description: string;
  origin: 'device' | 'shared';
}

export interface FileRef {
  name: string;
  mime: string;
  /** Host-specific handle (content URI on Android, path in Node). */
  uri: string;
}

export type Value = string | boolean | FileRef;
