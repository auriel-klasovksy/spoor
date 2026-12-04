// Glue for native hosts (Android now, iOS later). The engine runs in its own long-lived
// JavaScript context, so a session survives the site's page loads. The site's web view
// gets a small page agent (a DomPageDriver); the two talk through the native host.

import type { FileRef } from './types.js';
import type { PageDriver } from './page.js';
import type { Storage } from './storage.js';
import type { FillUI } from './ui.js';
import { DomPageDriver } from './page.js';
import { Spoor } from './index.js';

/** What the native host exposes to the engine context. */
export interface NativeBridge {
  storageGet(key: string): string | null;
  storageSet(key: string, value: string): void;
  /** Asynchronous request to the host; the answer arrives through `SpoorHost.resolve`. */
  request(id: number, channel: 'page' | 'ui' | 'settle', method: string, argsJson: string): void;
}

declare const SpoorNative: NativeBridge;

const waiting = new Map<number, (v: unknown) => void>();
let nextId = 1;

function call<T>(channel: 'page' | 'ui' | 'settle', method: string, args: unknown[]): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve) => {
    waiting.set(id, resolve as (v: unknown) => void);
    SpoorNative.request(id, channel, method, JSON.stringify(args));
  });
}

/** Called by the host with the JSON result of a request. */
export function resolve(id: number, json: string): void {
  const r = waiting.get(id);
  waiting.delete(id);
  r?.(json === undefined || json === '' ? undefined : JSON.parse(json));
}

export class BridgeStorage implements Storage {
  async get<T>(key: string): Promise<T | undefined> {
    const v = SpoorNative.storageGet(key);
    return v == null ? undefined : (JSON.parse(v) as T);
  }
  async set<T>(key: string, value: T): Promise<void> {
    SpoorNative.storageSet(key, JSON.stringify(value));
  }
}

export class RemotePageDriver implements PageDriver {
  snapshot = () => call<Awaited<ReturnType<PageDriver['snapshot']>>>('page', 'snapshot', []);
  setValue = (ref: string, value: string | boolean) => call<boolean>('page', 'setValue', [ref, value]);
  setFile = (ref: string, file: FileRef) => call<boolean>('page', 'setFile', [ref, file]);
  readValue = (ref: string) => call<string | boolean | null>('page', 'readValue', [ref]);
  click = (ref: string) => call<void>('page', 'click', [ref]);
}

const UI_METHODS: (keyof FillUI)[] = [
  'askField', 'askStep', 'askSensitivity', 'proposeValue', 'chooseGuess', 'flagField', 'confirmProfile',
  'approvePage', 'onFailure', 'chooseModel', 'offerReport', 'signIn', 'askSubmissionConfirmed', 'askContribute', 'openDashboard',
];

export function bridgeUI(): FillUI {
  const ui: Record<string, (...a: unknown[]) => Promise<unknown>> = {};
  for (const m of UI_METHODS) ui[m] = (...args) => call('ui', m, args);
  return ui as unknown as FillUI;
}

let spoor: Promise<Spoor> | null = null;

/** Opens the engine on the device's storage and syncs shared knowledge in the background. */
export function open(): Promise<Spoor> {
  if (!spoor) {
    spoor = Spoor.open({ storage: new BridgeStorage() });
    spoor.then((s) => s.syncShared()).catch(() => undefined);
  }
  return spoor;
}

/** Fills the form currently open in the site's web view. Resolves with the run result as JSON. */
export async function fill(): Promise<string> {
  const s = await open();
  const result = await s.session(new RemotePageDriver(), bridgeUI(), { settle: () => call('settle', 'settle', []) }).run();
  return JSON.stringify(result.status === 'submitted' ? { status: result.status, learned: result.learned.length } : result);
}

/** Page side: installs the page agent in the site's web view. */
export function installPageAgent(loadFile?: (f: FileRef) => Promise<File | null>): void {
  (globalThis as unknown as { __spoorPage: DomPageDriver }).__spoorPage = new DomPageDriver(() => document, loadFile);
}
/** Dashboard: lets the user attach a file (such as a CV) through the platform's picker. */
export async function attachFile(meaning: string): Promise<boolean> {
  const s = await open();
  const file = await call<FileRef | null>('ui', 'pickFile', [meaning]);
  if (file) await s.answers.setFile(meaning, file);
  return !!file;
}

export { isSensitive } from './trust.js';
