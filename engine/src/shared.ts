// Shared knowledge: reading the public repository (or a fork), contributing workflows,
// reporting failures, and UX data. No account is involved anywhere.

import type { Meaning, SubWorkflow, Workflow } from './types.js';
import type { Answers } from './answers.js';
import type { Report } from './ui.js';

export interface RepositoryContents {
  meanings: Meaning[];
  workflows: Workflow[];
  subWorkflows: SubWorkflow[];
}

export type UxEvent =
  | { type: 'failure'; ats: string; company: string }
  | { type: 'rating'; workflowId: string; outcome: 'success' | 'partial' | 'failure' };

/**
 * UX data collection waits for a legal review (deferred in shared-knowledge). Until it is
 * switched on here, UX events stay on the device. The user's opt-out applies on top.
 */
export const UX_DATA_COLLECTION_ENABLED = false;

export class SharedKnowledge {
  readonly uxQueue: UxEvent[] = [];

  constructor(private answers: Answers, private fetchImpl: typeof fetch = (...a) => fetch(...a), private uxEnabled = UX_DATA_COLLECTION_ENABLED) {}

  private get repo(): string {
    return this.answers.settings.repositoryUrl.replace(/\/$/, '');
  }

  private get server(): string {
    return this.answers.settings.serverUrl.replace(/\/$/, '');
  }

  async fetchRepository(): Promise<RepositoryContents> {
    const get = async <T>(file: string, fallback: T): Promise<T> => {
      try {
        const res = await this.fetchImpl(`${this.repo}/${file}`);
        return res.ok ? ((await res.json()) as T) : fallback;
      } catch {
        return fallback;
      }
    };
    const [meanings, workflows, subWorkflows] = await Promise.all([
      get<Meaning[]>('meanings.json', []),
      get<Workflow[]>('workflows.json', []),
      get<SubWorkflow[]>('sub-workflows.json', []),
    ]);
    return { meanings, workflows, subWorkflows };
  }

  private async post(path: string, body: unknown): Promise<boolean> {
    try {
      const res = await this.fetchImpl(`${this.server}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Workflows and the meanings they refer to; never the user's information. */
  contribute(workflows: Workflow[], subWorkflows: SubWorkflow[], meanings: Meaning[]): Promise<boolean> {
    return this.post('/contributions', { workflows, subWorkflows, meanings });
  }

  report(report: Report): Promise<boolean> {
    return this.post('/reports', report);
  }

  /** Records a UX event; sent only when collection is enabled and the user has not opted out. */
  async ux(event: UxEvent): Promise<void> {
    if (this.answers.settings.uxDataOptOut) return;
    this.uxQueue.push(event);
    if (!this.uxEnabled) return;
    const events = this.uxQueue.splice(0);
    if (!(await this.post('/ux', { events }))) this.uxQueue.unshift(...events);
  }
}
