import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Logger } from 'pino';
import type { Application, ConfigurationSnapshot } from '../models';
import type { SnapshotFilter, Store } from './Store';

/** Append-only JSON Lines storage: one JSON object per line, one file per entity. */
export class JsonlFileStore implements Store {
  private readonly applicationsFile: string;
  private readonly snapshotsFile: string;

  private applications: Application[] = [];
  private snapshots: ConfigurationSnapshot[] = [];
  private applicationById = new Map<string, Application>();
  private applicationByName = new Map<string, Application>();
  private snapshotById = new Map<string, ConfigurationSnapshot>();
  private writeChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly dataDir: string,
    private readonly logger?: Logger,
  ) {
    this.applicationsFile = path.join(dataDir, 'applications.jsonl');
    this.snapshotsFile = path.join(dataDir, 'configurations.jsonl');
  }

  async init(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });

    this.applications = await this.readLines<Application>(this.applicationsFile);
    this.snapshots = await this.readLines<ConfigurationSnapshot>(this.snapshotsFile);

    this.applicationById = new Map(this.applications.map((app) => [app.id, app]));
    this.applicationByName = new Map(
      this.applications.map((app) => [app.name.trim().toLowerCase(), app]),
    );
    this.snapshotById = new Map(this.snapshots.map((snapshot) => [snapshot.id, snapshot]));

    this.logger?.info(
      { applications: this.applications.length, snapshots: this.snapshots.length, dataDir: this.dataDir },
      'local store initialized',
    );
  }

  private async readLines<T>(file: string): Promise<T[]> {
    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }

    const records: T[] = [];
    content.split(/\r?\n/).forEach((line, index) => {
      const text = line.trim();
      if (!text) return;
      try {
        records.push(JSON.parse(text) as T);
      } catch {
        this.logger?.warn({ file, line: index + 1 }, 'skipping malformed JSONL record');
      }
    });
    return records;
  }

  /** Serializes writes so concurrent requests cannot interleave file appends. */
  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.writeChain.then(operation, operation);
    this.writeChain = next.catch(() => undefined);
    return next;
  }

  addApplication(application: Application): Promise<void> {
    return this.enqueue(async () => {
      await appendFile(this.applicationsFile, `${JSON.stringify(application)}\n`, 'utf8');
      this.applications.push(application);
      this.applicationById.set(application.id, application);
      this.applicationByName.set(application.name.trim().toLowerCase(), application);
    });
  }

  async listApplications(): Promise<Application[]> {
    return [...this.applications];
  }

  async findApplicationById(id: string): Promise<Application | null> {
    return this.applicationById.get(id) ?? null;
  }

  async findApplicationByName(name: string): Promise<Application | null> {
    return this.applicationByName.get(name.trim().toLowerCase()) ?? null;
  }

  addSnapshot(snapshot: ConfigurationSnapshot): Promise<void> {
    return this.enqueue(async () => {
      await appendFile(this.snapshotsFile, `${JSON.stringify(snapshot)}\n`, 'utf8');
      this.snapshots.push(snapshot);
      this.snapshotById.set(snapshot.id, snapshot);
    });
  }

  async listSnapshots(filter: SnapshotFilter = {}): Promise<ConfigurationSnapshot[]> {
    return this.snapshots.filter(
      (snapshot) =>
        (!filter.applicationId || snapshot.applicationId === filter.applicationId) &&
        (!filter.environment || snapshot.environment === filter.environment),
    );
  }

  async findSnapshotById(id: string): Promise<ConfigurationSnapshot | null> {
    return this.snapshotById.get(id) ?? null;
  }
}
