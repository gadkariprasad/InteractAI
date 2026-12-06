import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/env.js';

/**
 * Where the Demo Mode JSON store lives.
 *
 * - Locally: a JSON file (backend/.demo-data/store.json).
 * - On Netlify: Netlify Blobs, so data and sessions survive cold starts and are shared between
 *   concurrent function instances. (A function's /tmp is private to one instance and ephemeral.)
 *   If Blobs is unavailable for any reason we log once and fall back to the file store.
 */
export interface DemoPersistence {
  /** true when several server instances read/write the same copy (so caches must be refreshed). */
  readonly shared: boolean;
  load(): Promise<string | null>;
  save(json: string): Promise<void>;
}

class FileBackend {
  constructor(private readonly filePath: string) {}

  async load(): Promise<string | null> {
    try {
      return await fs.readFile(this.filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  async save(json: string): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    await fs.writeFile(tmp, json, 'utf-8');
    await fs.rename(tmp, this.filePath);
  }
}

const BLOB_STORE_NAME = 'interactai-demo';
const BLOB_KEY = 'store.json';

async function openBlobStore() {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
}

class AutoPersistence implements DemoPersistence {
  private blobsDisabled = false;

  constructor(
    private readonly file: FileBackend,
    private readonly preferBlobs: boolean,
  ) {}

  get shared(): boolean {
    return this.preferBlobs && !this.blobsDisabled;
  }

  private disableBlobs(err: unknown): void {
    if (this.blobsDisabled) return;
    this.blobsDisabled = true;
    console.warn(
      `[Demo store] Netlify Blobs unavailable (${err instanceof Error ? err.message : String(err)}). ` +
        'Falling back to temporary local storage; data may reset between requests. Configure Supabase for persistence.',
    );
  }

  async load(): Promise<string | null> {
    if (this.shared) {
      try {
        const store = await openBlobStore();
        return (await store.get(BLOB_KEY, { type: 'text' })) ?? null;
      } catch (err) {
        this.disableBlobs(err);
      }
    }
    return this.file.load();
  }

  async save(json: string): Promise<void> {
    if (this.shared) {
      try {
        const store = await openBlobStore();
        await store.set(BLOB_KEY, json);
        return;
      } catch (err) {
        this.disableBlobs(err);
      }
    }
    await this.file.save(json);
  }
}

export function createDemoPersistence(baseDir: string): DemoPersistence {
  const isNetlifyRuntime = process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
  return new AutoPersistence(
    new FileBackend(path.join(baseDir, 'store.json')),
    isNetlifyRuntime && config.nodeEnv !== 'test',
  );
}
