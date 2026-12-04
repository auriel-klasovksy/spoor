// Spoor engine: one form-filling engine shared by every platform.

import type { Storage } from './storage.js';
import type { Embedder } from './embeddings.js';
import type { PageDriver } from './page.js';
import type { FillUI } from './ui.js';
import type { LanguageModel } from './model.js';
import { HashedNgramEmbedder } from './embeddings.js';
import { MeaningCatalog } from './meanings.js';
import { Answers } from './answers.js';
import { WorkflowLibrary } from './workflows.js';
import { SharedKnowledge } from './shared.js';
import { FillSession } from './session.js';

export * from './types.js';
export * from './storage.js';
export * from './embeddings.js';
export * from './meanings.js';
export * from './answers.js';
export * from './trust.js';
export * from './workflows.js';
export * from './page.js';
export * from './model.js';
export * from './understanding.js';
export * from './shared.js';
export * from './session.js';
export * from './wilson.js';
export type * from './ui.js';

export interface SpoorOptions {
  storage: Storage;
  embedder?: Embedder;
  fetchImpl?: typeof fetch;
  /** Send UX data. Off until the legal review (see shared.ts). */
  uxDataEnabled?: boolean;
}

export class Spoor {
  private constructor(
    readonly answers: Answers,
    readonly library: WorkflowLibrary,
    readonly shared: SharedKnowledge,
    readonly embedder: Embedder,
    private fetchImpl?: typeof fetch,
  ) {}

  static async open(opts: SpoorOptions): Promise<Spoor> {
    const embedder = opts.embedder ?? new HashedNgramEmbedder();
    const meanings = new MeaningCatalog();
    const answers = await Answers.load(opts.storage, meanings);
    const library = await WorkflowLibrary.load(opts.storage, embedder, meanings);
    const shared = new SharedKnowledge(answers, opts.fetchImpl, opts.uxDataEnabled);
    return new Spoor(answers, library, shared, embedder, opts.fetchImpl);
  }

  /** Pulls workflows and meanings from the shared repository (or the user's fork). */
  async syncShared(): Promise<void> {
    const repo = await this.shared.fetchRepository();
    this.answers.meanings.addShared(repo.meanings);
    await this.library.setShared(repo.workflows, repo.subWorkflows);
  }

  session(driver: PageDriver, ui: FillUI, opts: { model?: LanguageModel | null; settle?: () => Promise<void> } = {}): FillSession {
    return new FillSession({ driver, ui, answers: this.answers, library: this.library, shared: this.shared, embedder: this.embedder, fetchImpl: this.fetchImpl, ...opts });
  }
}
