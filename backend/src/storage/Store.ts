import type { Application, ConfigurationSnapshot } from '../models';

export interface SnapshotFilter {
  applicationId?: string;
  environment?: string;
}

/**
 * Persistence boundary. The rest of the application depends only on this
 * interface, so a different backend can be introduced without touching routes.
 */
export interface Store {
  init(): Promise<void>;

  addApplication(application: Application): Promise<void>;
  listApplications(): Promise<Application[]>;
  findApplicationById(id: string): Promise<Application | null>;
  findApplicationByName(name: string): Promise<Application | null>;

  addSnapshot(snapshot: ConfigurationSnapshot): Promise<void>;
  listSnapshots(filter?: SnapshotFilter): Promise<ConfigurationSnapshot[]>;
  findSnapshotById(id: string): Promise<ConfigurationSnapshot | null>;
}
