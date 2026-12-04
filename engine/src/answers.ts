// The user's information, kept on the device: profile, files and the answer bank.
// Also the settings the dashboard manages.

import type { FileRef, Meaning, MeaningId } from './types.js';
import type { Storage } from './storage.js';
import { MeaningCatalog } from './meanings.js';

export type ModelSetting =
  | { kind: 'none' }
  | { kind: 'project' }
  | { kind: 'custom'; baseUrl: string; apiKey: string; model: string };

export interface Settings {
  /** Reuse of saved answers: ask first (default) or always accept. */
  reuseAnswers: 'ask' | 'always';
  /** Reuse of saved sensitive answers: asked by default; approved per meaning or all at once. */
  sensitiveReuse: { all: boolean; meanings: MeaningId[] };
  /** The user's final say on what is sensitive, per meaning. */
  sensitivityOverrides: Record<MeaningId, boolean>;
  /** Opt-out toggle for UX data. */
  uxDataOptOut: boolean;
  model: ModelSetting;
  /** Shared repository to read workflows from; may be a fork. */
  repositoryUrl: string;
  /** The project's server for contributions and reports. */
  serverUrl: string;
}

export interface AnswerEntry {
  value: string;
  savedAt: string;
}

export interface SavedValue {
  value: string | FileRef;
  source: 'profile' | 'bank' | 'file';
}

interface AnswersData {
  profile: Record<MeaningId, string>;
  files: Record<MeaningId, FileRef>;
  bank: Record<MeaningId, AnswerEntry[]>;
  deviceMeanings: Meaning[];
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  reuseAnswers: 'ask',
  sensitiveReuse: { all: false, meanings: [] },
  sensitivityOverrides: {},
  uxDataOptOut: false,
  model: { kind: 'project' },
  repositoryUrl: 'https://raw.githubusercontent.com/spoor-project/spoor-workflows/main',
  serverUrl: 'https://spoor-project.invalid',
};

const KEY = 'spoor.answers';

export class Answers {
  private constructor(private storage: Storage, private data: AnswersData, readonly meanings: MeaningCatalog) {}

  static async load(storage: Storage, meanings = new MeaningCatalog()): Promise<Answers> {
    const data = (await storage.get<AnswersData>(KEY)) ?? {
      profile: {}, files: {}, bank: {}, deviceMeanings: [], settings: structuredClone(DEFAULT_SETTINGS),
    };
    data.settings = { ...structuredClone(DEFAULT_SETTINGS), ...data.settings };
    for (const m of data.deviceMeanings) if (!meanings.get(m.id)) meanings.put(m);
    return new Answers(storage, data, meanings);
  }

  private async save(): Promise<void> {
    this.data.deviceMeanings = this.meanings.all().filter((m) => m.origin === 'device');
    await this.storage.set(KEY, this.data);
  }

  get settings(): Settings {
    return this.data.settings;
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    Object.assign(this.data.settings, patch);
    await this.save();
  }

  /** Saved value for a meaning: profile fact, attached file, or most recent answer-bank entry. */
  lookup(meaning: MeaningId): SavedValue | null {
    if (meaning in this.data.files) return { value: this.data.files[meaning], source: 'file' };
    if (meaning in this.data.profile) return { value: this.data.profile[meaning], source: 'profile' };
    const entries = this.data.bank[meaning];
    if (entries?.length) return { value: entries[entries.length - 1].value, source: 'bank' };
    return null;
  }

  /** Non-sensitive profile, given to a model as context for writing answers. */
  nonSensitiveProfile(isSensitive: (m: MeaningId) => boolean): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [id, v] of Object.entries(this.data.profile)) {
      if (!isSensitive(id)) out[this.meanings.get(id)?.label ?? id] = v;
    }
    return out;
  }

  /** Profile entry; callers must have the user's confirmation for new information. */
  async setProfile(meaning: MeaningId, value: string): Promise<void> {
    this.data.profile[meaning] = value;
    await this.save();
  }

  async setFile(meaning: MeaningId, file: FileRef): Promise<void> {
    this.data.files[meaning] = file;
    await this.save();
  }

  /** Answers to recurring questions enter the bank without confirmation. */
  async addAnswer(meaning: MeaningId, value: string): Promise<void> {
    const entries = (this.data.bank[meaning] ??= []);
    const i = entries.findIndex((e) => e.value === value);
    if (i >= 0) entries.splice(i, 1);
    entries.push({ value, savedAt: new Date().toISOString() });
    await this.save();
  }

  // ---- Dashboard: everything the user manages ----

  dashboard() {
    return {
      profile: { ...this.data.profile },
      files: { ...this.data.files },
      bank: structuredClone(this.data.bank),
      meanings: this.meanings.all(),
      settings: structuredClone(this.data.settings),
    };
  }

  async removeProfile(meaning: MeaningId): Promise<void> {
    delete this.data.profile[meaning];
    delete this.data.files[meaning];
    await this.save();
  }

  async editAnswer(meaning: MeaningId, index: number, value: string | null): Promise<void> {
    const entries = this.data.bank[meaning];
    if (!entries?.[index]) return;
    if (value === null) entries.splice(index, 1);
    else entries[index] = { value, savedAt: new Date().toISOString() };
    await this.save();
  }

  async setSensitivity(meaning: MeaningId, sensitive: boolean): Promise<void> {
    this.data.settings.sensitivityOverrides[meaning] = sensitive;
    await this.save();
  }

  async approveSensitiveReuse(meaning: MeaningId | 'all'): Promise<void> {
    if (meaning === 'all') this.data.settings.sensitiveReuse.all = true;
    else if (!this.data.settings.sensitiveReuse.meanings.includes(meaning)) this.data.settings.sensitiveReuse.meanings.push(meaning);
    await this.save();
  }

  async createMeaning(label: string, kind: Meaning['kind'], sensitive: boolean): Promise<Meaning> {
    const m = this.meanings.createDevice(label, kind, sensitive);
    await this.save();
    return m;
  }
}
