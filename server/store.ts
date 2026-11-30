import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIRMED_SCORING_CONFIG,
  DEMO_ENTRIES,
  DEMO_RESULTS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_ARCHIVE_EDITIONS,
  INITIAL_COMMUNITY_MESSAGES,
  INITIAL_MEDIA_STORIES,
  INITIAL_SETTINGS,
  OFFICIAL_CHANGELOG,
  OFFICIAL_EVENTS,
  OFFICIAL_FIXTURES,
  OFFICIAL_HOUSES,
  OFFICIAL_SCHEDULE,
  OFFICIAL_VENUES,
} from '../src/domain/officialSeed';
import type {
  Announcement,
  ArchiveEditionRecord,
  AthleteEntry,
  AuditLogEntry,
  BracketFixture,
  ChangelogRelease,
  CommunityMessage,
  EditionSettings,
  EventResult,
  House,
  MediaStory,
  ScheduleDay,
  ScoringSchemeConfig,
  SportEvent,
  StaffRole,
  Venue,
} from '../src/domain/types';
import { hashPasscode, type RoleCredentialMap } from './auth';
import {
  hydrateOrSeedSupabase,
  syncDatabaseToSupabase,
} from './supabaseSync';

export const DEFAULT_ROLE_PASSCODES: Record<StaffRole, string> = {
  admin: 'INVICTUS-ADMIN-2026',
  organiser: 'INVICTUS-ORG-2026',
  judge: 'INVICTUS-JUDGE-2026',
};

export interface PersistentDatabase {
  settings: EditionSettings;
  houses: House[];
  venues: Venue[];
  schedule: ScheduleDay[];
  events: SportEvent[];
  fixtures: BracketFixture[];
  entries: AthleteEntry[];
  results: EventResult[];
  announcements: Announcement[];
  mediaStories: MediaStory[];
  archiveEditions: ArchiveEditionRecord[];
  communityMessages: CommunityMessage[];
  changelog: ChangelogRelease[];
  scoringConfig: ScoringSchemeConfig;
  auditLog: AuditLogEntry[];
  roleCredentials: RoleCredentialMap;
  rolePasscodes?: Partial<Record<StaffRole, string>>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

export function ensureUploadsDir(): void {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function resolveSafeUploadPath(filename: string): string | null {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function createDefaultRoleCredentials(): RoleCredentialMap {
  return {
    admin: hashPasscode(DEFAULT_ROLE_PASSCODES.admin),
    organiser: hashPasscode(DEFAULT_ROLE_PASSCODES.organiser),
    judge: hashPasscode(DEFAULT_ROLE_PASSCODES.judge),
  };
}

function cloneSeed(): PersistentDatabase {
  return {
    settings: structuredClone(INITIAL_SETTINGS),
    houses: structuredClone(OFFICIAL_HOUSES),
    venues: structuredClone(OFFICIAL_VENUES),
    schedule: structuredClone(OFFICIAL_SCHEDULE),
    events: structuredClone(OFFICIAL_EVENTS),
    fixtures: structuredClone(OFFICIAL_FIXTURES),
    entries: structuredClone(DEMO_ENTRIES),
    results: structuredClone(DEMO_RESULTS),
    announcements: structuredClone(INITIAL_ANNOUNCEMENTS),
    mediaStories: structuredClone(INITIAL_MEDIA_STORIES),
    archiveEditions: structuredClone(INITIAL_ARCHIVE_EDITIONS),
    communityMessages: structuredClone(INITIAL_COMMUNITY_MESSAGES),
    changelog: structuredClone(OFFICIAL_CHANGELOG),
    scoringConfig: structuredClone(CONFIRMED_SCORING_CONFIG),
    auditLog: [
      {
        id: 'AUD-SEED-001',
        timestamp: '2026-11-28T09:00:00+05:30',
        actorRole: 'admin',
        actorName: 'System Bootstrap',
        action: 'SEED_OFFICIAL_KIT',
        entityType: 'settings',
        entityId: 'invictus-2.0',
        summary:
          'Initialized Invictus 2.0 store from Official Resource Kit v1.0.0 and Confirmed Points Scheme v2.0.',
      },
    ],
    roleCredentials: createDefaultRoleCredentials(),
    rolePasscodes: { ...DEFAULT_ROLE_PASSCODES },
  };
}

class DataStore {
  private db: PersistentDatabase;

  constructor() {
    this.db = this.load();
    void hydrateOrSeedSupabase(this.db, (remote) => {
      this.mergeRemoteSnapshot(remote);
    });
  }

  private mergeRemoteSnapshot(remote: Partial<PersistentDatabase>): void {
    const defaults = cloneSeed();
    const hasCustomPasscodes = Boolean(
      this.db.rolePasscodes?.admin || remote.rolePasscodes?.admin,
    );
    const preservedCredentials = hasCustomPasscodes
      ? {
          ...defaults.roleCredentials,
          ...(remote.roleCredentials ?? {}),
          ...this.db.roleCredentials,
        }
      : defaults.roleCredentials;
    const preservedPasscodes = hasCustomPasscodes
      ? {
          ...DEFAULT_ROLE_PASSCODES,
          ...(remote.rolePasscodes ?? {}),
          ...(this.db.rolePasscodes ?? {}),
        }
      : { ...DEFAULT_ROLE_PASSCODES };
    this.db = {
      ...defaults,
      ...this.db,
      ...remote,
      settings: {
        ...defaults.settings,
        ...this.db.settings,
        ...(remote.settings ?? {}),
      },
      archiveEditions:
        remote.archiveEditions ??
        this.db.archiveEditions ??
        defaults.archiveEditions,
      roleCredentials: preservedCredentials,
      rolePasscodes: preservedPasscodes,
      auditLog: remote.auditLog ?? this.db.auditLog ?? defaults.auditLog,
    };
    this.save(this.db);
  }

  private load(): PersistentDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      ensureUploadsDir();
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistentDatabase>;
        const defaults = cloneSeed();
        const hasPasscodes = Boolean(parsed.rolePasscodes?.admin);
        const loaded: PersistentDatabase = {
          ...defaults,
          ...parsed,
          settings: {
            ...defaults.settings,
            ...(parsed.settings ?? {}),
          },
          archiveEditions: parsed.archiveEditions ?? defaults.archiveEditions,
          roleCredentials: hasPasscodes
            ? { ...defaults.roleCredentials, ...(parsed.roleCredentials ?? {}) }
            : defaults.roleCredentials,
          rolePasscodes: hasPasscodes
            ? { ...DEFAULT_ROLE_PASSCODES, ...(parsed.rolePasscodes ?? {}) }
            : { ...DEFAULT_ROLE_PASSCODES },
          auditLog: parsed.auditLog ?? defaults.auditLog,
        };
        if (!hasPasscodes) {
          this.saveLocalOnly(loaded);
        }
        return loaded;
      }
    } catch (err) {
      console.error('Failed to read store.json; initializing fresh seed:', err);
    }
    const fresh = cloneSeed();
    this.saveLocalOnly(fresh);
    return fresh;
  }

  private saveLocalOnly(nextDb: PersistentDatabase): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextDb, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  }

  private save(nextDb: PersistentDatabase): void {
    this.saveLocalOnly(nextDb);
    void syncDatabaseToSupabase(nextDb);
  }

  public getState(): PersistentDatabase {
    return this.db;
  }

  public mutate(updater: (db: PersistentDatabase) => void): PersistentDatabase {
    updater(this.db);
    this.db.settings.dataFreshnessAt = new Date().toISOString();
    this.save(this.db);
    return this.db;
  }

  public appendAudit(entry: {
    actorRole: StaffRole;
    actorName: string;
    action: string;
    entityType: AuditLogEntry['entityType'];
    entityId: string;
    summary: string;
    reason?: string;
    previousValue?: unknown;
    newValue?: unknown;
  }): AuditLogEntry {
    const record: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.db.auditLog.unshift(record);
    if (this.db.auditLog.length > 500) {
      this.db.auditLog = this.db.auditLog.slice(0, 500);
    }
    this.save(this.db);
    return record;
  }

  public resetKeepCredentials(actorName: string): PersistentDatabase {
    const preservedCredentials = structuredClone(this.db.roleCredentials);
    this.db = cloneSeed();
    this.db.roleCredentials = preservedCredentials;
    this.appendAudit({
      actorRole: 'admin',
      actorName,
      action: 'RESET_TO_OFFICIAL_SEED',
      entityType: 'settings',
      entityId: 'invictus-2.0',
      summary: 'Reset event operational records to pristine Official Resource Kit seed.',
    });
    return this.db;
  }
}

export const store = new DataStore();

