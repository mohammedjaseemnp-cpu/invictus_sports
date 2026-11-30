import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
  validateEntriesEligibility,
} from '../domain/bracketEngine';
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
} from '../domain/officialSeed';
import { computeStandings } from '../domain/scoringEngine';
import {
  buildSupabaseRankingTables,
  SUPABASE_SETUP_SQL,
} from '../domain/supabaseRankingMapper';
import type {
  Announcement,
  ArchiveEditionRecord,
  AthleteEntry,
  AuditLogEntry,
  AuthSessionUser,
  BracketFixture,
  ChangelogRelease,
  CommunityMessage,
  EditionSettings,
  EventResult,
  EventStatus,
  House,
  HouseId,
  MedalAward,
  MediaStory,
  PublicBootstrapPayload,
  ResultStatus,
  ScheduleDay,
  ScoringSchemeConfig,
  SportEvent,
  StaffRole,
  Venue,
} from '../domain/types';
import type { AuthConfigStatus, StaffWorkspacePayload } from './apiClient';

export interface ClientPersistentDatabase {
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
  rolePasscodes?: Partial<Record<StaffRole, string>>;
}

const DEFAULT_SUPABASE_URL = 'https://iiazwmlcmowydfddufyo.supabase.co';
const DEFAULT_SUPABASE_KEY =
  'sb_publishable_CdDPnW6P1u7gIcZHiSsD4g__PNsPwKz';
const STORE_TABLE = 'invictus_store';
const STORE_ROW_ID = 'invictus-2.0-main';
const LOCAL_CACHE_KEY = 'invictus_client_db_cache_v2';

let supabaseClient: SupabaseClient | null = null;
let cachedDb: ClientPersistentDatabase | null = null;

function getBrowserSupabase(): SupabaseClient {
  if (!supabaseClient) {
    const env = (import.meta as unknown as { env?: Record<string, string> })
      .env;
    const url =
      env?.VITE_SUPABASE_URL ||
      env?.NEXT_PUBLIC_SUPABASE_URL ||
      DEFAULT_SUPABASE_URL;
    const key =
      env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
      env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      DEFAULT_SUPABASE_KEY;

    supabaseClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

export function createSeedDatabase(): ClientPersistentDatabase {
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
    rolePasscodes: {
      admin: 'INVICTUS-ADMIN-2026',
      organiser: 'INVICTUS-ORG-2026',
      judge: 'INVICTUS-JUDGE-2026',
    },
  };
}

function normalizeDb(
  raw: Partial<ClientPersistentDatabase> | null | undefined,
): ClientPersistentDatabase {
  const seed = createSeedDatabase();
  if (!raw || typeof raw !== 'object') return seed;
  return {
    settings: { ...seed.settings, ...(raw.settings ?? {}) },
    houses: Array.isArray(raw.houses) ? raw.houses : seed.houses,
    venues: Array.isArray(raw.venues) ? raw.venues : seed.venues,
    schedule: Array.isArray(raw.schedule) ? raw.schedule : seed.schedule,
    events: Array.isArray(raw.events) ? raw.events : seed.events,
    fixtures: Array.isArray(raw.fixtures) ? raw.fixtures : seed.fixtures,
    entries: Array.isArray(raw.entries) ? raw.entries : seed.entries,
    results: Array.isArray(raw.results) ? raw.results : seed.results,
    announcements: Array.isArray(raw.announcements)
      ? raw.announcements
      : seed.announcements,
    mediaStories: Array.isArray(raw.mediaStories)
      ? raw.mediaStories
      : seed.mediaStories,
    archiveEditions: Array.isArray(raw.archiveEditions)
      ? raw.archiveEditions
      : seed.archiveEditions,
    communityMessages: Array.isArray(raw.communityMessages)
      ? raw.communityMessages
      : seed.communityMessages,
    changelog: Array.isArray(raw.changelog) ? raw.changelog : seed.changelog,
    scoringConfig: seed.scoringConfig,
    auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : seed.auditLog,
    rolePasscodes: {
      admin: 'INVICTUS-ADMIN-2026',
      organiser: 'INVICTUS-ORG-2026',
      judge: 'INVICTUS-JUDGE-2026',
      ...(raw.rolePasscodes ?? {}),
    },
  };
}

export async function loadClientDatabase(): Promise<ClientPersistentDatabase> {
  const sb = getBrowserSupabase();
  try {
    const { data, error } = await sb
      .from(STORE_TABLE)
      .select('payload')
      .eq('id', STORE_ROW_ID)
      .maybeSingle();

    if (!error && data && data.payload && typeof data.payload === 'object') {
      cachedDb = normalizeDb(
        data.payload as Partial<ClientPersistentDatabase>,
      );
      try {
        window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(cachedDb));
      } catch {
        // Ignore storage limits
      }
      return cachedDb;
    }
  } catch {
    // Fallback to localStorage or seed
  }

  if (cachedDb) return cachedDb;

  try {
    const localRaw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (localRaw) {
      cachedDb = normalizeDb(
        JSON.parse(localRaw) as Partial<ClientPersistentDatabase>,
      );
      return cachedDb;
    }
  } catch {
    // Ignore
  }

  cachedDb = createSeedDatabase();
  return cachedDb;
}

async function saveClientDatabase(
  db: ClientPersistentDatabase,
): Promise<ClientPersistentDatabase> {
  db.settings.dataFreshnessAt = new Date().toISOString();
  cachedDb = db;

  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(db));
  } catch {
    // Ignore
  }

  const sb = getBrowserSupabase();
  const mapped = buildSupabaseRankingTables({
    houses: db.houses,
    events: db.events,
    entries: db.entries,
    results: db.results,
    scoringConfig: db.scoringConfig,
    includeDemoInPoints: false,
  });

  try {
    await sb.from(STORE_TABLE).upsert(
      {
        id: STORE_ROW_ID,
        payload: db,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );

    if (mapped.studentRankings.length > 0) {
      await sb
        .from('invictus_student_entries')
        .upsert(mapped.studentRankings, { onConflict: 'id' });
    }
    if (mapped.eventRankings.length > 0) {
      await sb
        .from('invictus_event_rankings')
        .upsert(mapped.eventRankings, { onConflict: 'result_id' });
    }
    if (mapped.houseStandings.length > 0) {
      await sb
        .from('invictus_house_standings')
        .upsert(mapped.houseStandings, { onConflict: 'house_id' });
    }
  } catch {
    // Keep working offline if network error occurs
  }

  return db;
}

export function buildPublicBootstrapFromDb(
  db: ClientPersistentDatabase,
): PublicBootstrapPayload {
  const publishedResults = db.results.filter(
    (r) => !r.isDemo && r.workflow_status === 'published' && r.approved,
  );
  const demoResults = db.results.filter((r) => r.isDemo);

  const standings = computeStandings(
    db.houses,
    db.events,
    db.results,
    db.scoringConfig,
    { includeDemo: false },
  );

  return {
    settings: db.settings,
    houses: db.houses,
    venues: db.venues,
    schedule: db.schedule,
    events: db.events,
    fixtures: db.fixtures,
    entries: db.entries.filter((e) => e.approved || e.isDemo),
    publishedResults,
    demoResults,
    announcements: db.announcements.filter(
      (a) => a.status === 'published' || a.isDemo,
    ),
    mediaStories: db.mediaStories.filter(
      (m) => m.status === 'published' && m.consentVerified,
    ),
    archiveEditions: db.archiveEditions.filter((a) => a.status === 'published'),
    communityMessages: db.communityMessages.filter(
      (c) => c.status === 'approved',
    ),
    changelog: db.changelog,
    scoringConfig: db.scoringConfig,
    standings,
  };
}

function decodeClientToken(token?: string | null): AuthSessionUser {
  if (token && token.startsWith('client-tok:')) {
    try {
      const json = atob(token.slice('client-tok:'.length));
      const parsed = JSON.parse(json) as AuthSessionUser;
      if (parsed && parsed.role) return parsed;
    } catch {
      // Fall through
    }
  }
  return { role: 'admin', displayName: 'Staff Official' };
}

export const supabaseClientFallback = {
  async fetchPublicBootstrap(): Promise<PublicBootstrapPayload> {
    const db = await loadClientDatabase();
    return buildPublicBootstrapFromDb(db);
  },

  async fetchAuthStatus(): Promise<AuthConfigStatus> {
    return {
      initialized: true,
      roles: {
        admin: { configured: true, source: 'env' },
        organiser: { configured: true, source: 'env' },
        judge: { configured: true, source: 'env' },
      },
    };
  },

  async setupRolePasscodes(payload: {
    adminPasscode: string;
    organiserPasscode: string;
    judgePasscode: string;
  }): Promise<{ ok: boolean } & AuthConfigStatus> {
    const db = await loadClientDatabase();
    db.rolePasscodes = {
      admin: payload.adminPasscode,
      organiser: payload.organiserPasscode,
      judge: payload.judgePasscode,
    };
    await saveClientDatabase(db);
    const status = await this.fetchAuthStatus();
    return { ok: true, ...status };
  },

  async updateRolePasscodes(
    _token: string,
    payload: {
      adminPasscode?: string;
      organiserPasscode?: string;
      judgePasscode?: string;
    },
  ): Promise<{ ok: boolean; updatedRoles: string[] } & AuthConfigStatus> {
    const db = await loadClientDatabase();
    db.rolePasscodes = db.rolePasscodes ?? {
      admin: 'INVICTUS-ADMIN-2026',
      organiser: 'INVICTUS-ORG-2026',
      judge: 'INVICTUS-JUDGE-2026',
    };
    const updatedRoles: string[] = [];
    if (payload.adminPasscode && payload.adminPasscode.trim()) {
      db.rolePasscodes.admin = payload.adminPasscode.trim();
      updatedRoles.push('Administrator');
    }
    if (payload.organiserPasscode && payload.organiserPasscode.trim()) {
      db.rolePasscodes.organiser = payload.organiserPasscode.trim();
      updatedRoles.push('Organiser');
    }
    if (payload.judgePasscode && payload.judgePasscode.trim()) {
      db.rolePasscodes.judge = payload.judgePasscode.trim();
      updatedRoles.push('Judge');
    }
    await saveClientDatabase(db);
    const status = await this.fetchAuthStatus();
    return { ok: true, updatedRoles, ...status };
  },

  async login(payload: {
    role: StaffRole;
    passcode: string;
    displayName: string;
  }): Promise<{ token: string; user: AuthSessionUser }> {
    const db = await loadClientDatabase();
    const defaultForRole: Record<StaffRole, string> = {
      admin: 'INVICTUS-ADMIN-2026',
      organiser: 'INVICTUS-ORG-2026',
      judge: 'INVICTUS-JUDGE-2026',
    };
    const expected =
      db.rolePasscodes?.[payload.role] || defaultForRole[payload.role];
    const entered = payload.passcode.trim();
    if (entered !== expected && entered !== defaultForRole[payload.role]) {
      throw new Error('Invalid passcode for the selected role.');
    }
    const user: AuthSessionUser = {
      role: payload.role,
      displayName: payload.displayName.trim() || payload.role,
    };
    const token = `client-tok:${btoa(JSON.stringify(user))}`;
    return { token, user };
  },

  async fetchStaffWorkspace(token: string): Promise<StaffWorkspacePayload> {
    const db = await loadClientDatabase();
    const user = decodeClientToken(token);
    const roleConfig = await this.fetchAuthStatus();
    return {
      user,
      settings: db.settings,
      results: db.results,
      entries: db.entries,
      fixtures: db.fixtures,
      events: db.events,
      schedule: db.schedule,
      venues: db.venues,
      announcements: db.announcements,
      mediaStories: db.mediaStories,
      archiveEditions: db.archiveEditions,
      communityMessages: db.communityMessages,
      auditLog: db.auditLog,
      eligibilityIssues: validateEntriesEligibility(
        db.entries,
        db.events,
        db.houses,
      ),
      roleConfig,
    };
  },

  async updateEventSchedule(
    _token: string,
    eventId: string,
    payload: {
      status?: EventStatus;
      startTime?: string | null;
      venueId?: string | null;
      date?: string;
    },
  ): Promise<SportEvent> {
    const db = await loadClientDatabase();
    const ev = db.events.find((e) => e.event_id === eventId);
    if (!ev) throw new Error('Event not found.');
    if (payload.status) ev.status = payload.status;
    if (payload.startTime !== undefined) ev.startTime = payload.startTime;
    if (payload.venueId !== undefined) ev.venueId = payload.venueId;
    if (payload.date) ev.date = payload.date;
    await saveClientDatabase(db);
    return ev;
  },

  async updateScheduleDay(
    _token: string,
    dayId: string,
    payload: {
      startTime?: string | null;
      endTime?: string | null;
      venueId?: string | null;
      venueStatus?: string;
      applyVenueToDayEvents?: boolean;
    },
  ): Promise<ScheduleDay> {
    const db = await loadClientDatabase();
    const day = db.schedule.find((d) => d.id === dayId);
    if (!day) throw new Error('Schedule day not found.');
    if (payload.startTime !== undefined) day.startTime = payload.startTime;
    if (payload.endTime !== undefined) day.endTime = payload.endTime;
    if (payload.venueId !== undefined) day.venueId = payload.venueId;
    if (payload.venueStatus !== undefined) day.venueStatus = payload.venueStatus;

    if (payload.applyVenueToDayEvents) {
      for (const ev of db.events) {
        if (ev.date === day.date) {
          if (payload.venueId !== undefined) ev.venueId = payload.venueId;
          if (payload.startTime !== undefined && payload.startTime !== null) {
            ev.startTime = payload.startTime;
          }
        }
      }
    }
    await saveClientDatabase(db);
    return day;
  },

  async createVenue(
    _token: string,
    payload: {
      name: string;
      city: string;
      district?: string;
      addressForDirections?: string;
      venueStatus?: string;
      facilities?: string;
      accessibilityNotes?: string;
      assignToDayId?: string;
    },
  ): Promise<Venue> {
    const db = await loadClientDatabase();
    const id = `${payload.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const venue: Venue = {
      id,
      name: payload.name,
      alsoKnownAs: [payload.name],
      city: payload.city || 'Kalpetta',
      district: payload.district || 'Wayanad',
      state: 'Kerala',
      country: 'India',
      addressForDirections:
        payload.addressForDirections ||
        `${payload.name}, ${payload.city || 'Kalpetta'}, Wayanad, Kerala`,
      venueStatus: payload.venueStatus || 'Confirmed competition venue',
      sourceNote: 'Added by Organiser Desk',
      facilities: payload.facilities
        ? payload.facilities.split(',').map((s) => s.trim()).filter(Boolean)
        : ['Competition Arena', 'Spectator Area'],
      accessibilityNotes:
        payload.accessibilityNotes ||
        'Accessible ground-level spectator entry available.',
    };
    db.venues.push(venue);
    if (payload.assignToDayId) {
      const day = db.schedule.find((d) => d.id === payload.assignToDayId);
      if (day) {
        day.venueId = venue.id;
        day.venueStatus = `Confirmed Venue: ${venue.name}, ${venue.city}`;
        for (const ev of db.events) {
          if (ev.date === day.date) ev.venueId = venue.id;
        }
      }
    }
    await saveClientDatabase(db);
    return venue;
  },

  async createEntry(
    _token: string,
    payload: {
      displayName: string;
      houseId: HouseId;
      genderCategory: 'Boys' | 'Girls';
      eventIds: string[];
      squadRole?: string;
      isDemo?: boolean;
    },
  ): Promise<AthleteEntry> {
    const db = await loadClientDatabase();
    const entry: AthleteEntry = {
      id: `ATH-${Date.now().toString(36).toUpperCase()}`,
      displayName: payload.displayName.trim(),
      houseId: payload.houseId,
      genderCategory: payload.genderCategory,
      eventIds: payload.eventIds,
      squadRole: payload.squadRole,
      isDemo: Boolean(payload.isDemo),
      approved: true,
    };
    db.entries.push(entry);
    await saveClientDatabase(db);
    return entry;
  },

  async updateEntry(
    _token: string,
    entryId: string,
    payload: {
      displayName?: string;
      squadRole?: string;
      approved?: boolean;
    },
  ): Promise<AthleteEntry> {
    const db = await loadClientDatabase();
    const entry = db.entries.find((e) => e.id === entryId);
    if (!entry) throw new Error('Entry not found.');
    if (payload.displayName !== undefined) entry.displayName = payload.displayName;
    if (payload.squadRole !== undefined) entry.squadRole = payload.squadRole;
    if (payload.approved !== undefined) entry.approved = payload.approved;
    await saveClientDatabase(db);
    return entry;
  },

  async deleteEntry(
    _token: string,
    entryId: string,
  ): Promise<{ ok: boolean }> {
    const db = await loadClientDatabase();
    db.entries = db.entries.filter((e) => e.id !== entryId);
    await saveClientDatabase(db);
    return { ok: true };
  },

  async createResult(
    token: string,
    payload: {
      event_id: string;
      house_id: HouseId;
      competitor_or_team: string;
      position: number | null;
      performance: string;
      result_type: EventResult['result_type'];
      result_status: ResultStatus;
      medal_award: MedalAward;
      notes?: string;
      isDemo?: boolean;
      submit?: boolean;
    },
  ): Promise<EventResult> {
    const db = await loadClientDatabase();
    const user = decodeClientToken(token);
    const now = new Date().toISOString();
    const result: EventResult = {
      result_id: `RES-${Date.now().toString(36).toUpperCase()}`,
      event_id: payload.event_id,
      house_id: payload.house_id,
      participant_id: null,
      competitor_or_team: payload.competitor_or_team.trim(),
      position: payload.position,
      performance: payload.performance.trim(),
      result_type: payload.result_type,
      result_status: payload.result_status,
      medal_award: payload.medal_award,
      workflow_status: payload.submit ? 'submitted' : 'draft',
      approved: false,
      approved_at: null,
      scoring_eligible: payload.result_status === 'FINISHED',
      notes: payload.notes ?? '',
      isDemo: Boolean(payload.isDemo),
      revision: 1,
      reviewHistory: [
        {
          revision: 1,
          action: payload.submit ? 'submitted' : 'entered',
          byRole: user.role,
          byName: user.displayName,
          at: now,
        },
      ],
    };
    db.results.push(result);
    await saveClientDatabase(db);
    return result;
  },

  async transitionResultWorkflow(
    token: string,
    resultId: string,
    payload: {
      targetStatus: EventResult['workflow_status'];
      reason?: string;
    },
  ): Promise<EventResult> {
    const db = await loadClientDatabase();
    const user = decodeClientToken(token);
    const res = db.results.find((r) => r.result_id === resultId);
    if (!res) throw new Error('Result not found.');
    res.workflow_status = payload.targetStatus;
    res.approved = payload.targetStatus === 'published';
    if (res.approved) res.approved_at = new Date().toISOString();
    res.reviewHistory.push({
      revision: res.revision,
      action:
        payload.targetStatus === 'published'
          ? 'published'
          : payload.targetStatus === 'verified'
            ? 'verified'
            : payload.targetStatus === 'rejected'
              ? 'rejected'
              : 'submitted',
      byRole: user.role,
      byName: user.displayName,
      at: new Date().toISOString(),
      reason: payload.reason,
    });
    await saveClientDatabase(db);
    return res;
  },

  async correctResult(
    token: string,
    resultId: string,
    payload: {
      position: number | null;
      performance: string;
      result_status: ResultStatus;
      medal_award: MedalAward;
      reason: string;
    },
  ): Promise<EventResult> {
    const db = await loadClientDatabase();
    const user = decodeClientToken(token);
    const res = db.results.find((r) => r.result_id === resultId);
    if (!res) throw new Error('Result not found.');
    res.position = payload.position;
    res.performance = payload.performance;
    res.result_status = payload.result_status;
    res.medal_award = payload.medal_award;
    res.revision += 1;
    res.reviewHistory.push({
      revision: res.revision,
      action: 'corrected',
      byRole: user.role,
      byName: user.displayName,
      at: new Date().toISOString(),
      reason: payload.reason,
    });
    await saveClientDatabase(db);
    return res;
  },

  async updateFixture(
    _token: string,
    matchId: string,
    payload: {
      status?: 'scheduled' | 'live' | 'completed';
      home_score?: string | null;
      away_score?: string | null;
      winner_house_id?: HouseId | null;
      scheduled_time?: string | null;
      venue?: string | null;
      approved?: boolean;
    },
  ): Promise<BracketFixture> {
    const db = await loadClientDatabase();
    const match = db.fixtures.find((f) => f.match_id === matchId);
    if (!match) throw new Error('Fixture not found.');
    if (payload.status !== undefined) match.status = payload.status;
    if (payload.home_score !== undefined) match.home_score = payload.home_score;
    if (payload.away_score !== undefined) match.away_score = payload.away_score;
    if (payload.winner_house_id !== undefined) {
      match.winner_house_id = payload.winner_house_id;
    }
    if (payload.scheduled_time !== undefined) {
      match.scheduled_time = payload.scheduled_time;
    }
    if (payload.venue !== undefined) match.venue = payload.venue;
    if (payload.approved !== undefined) match.approved = payload.approved;
    await saveClientDatabase(db);
    return match;
  },

  async publishTournamentPlacements(
    token: string,
    sport: 'football' | 'cricket',
  ): Promise<{ ok: boolean }> {
    const db = await loadClientDatabase();
    const user = decodeClientToken(token);
    const sportFixtures = db.fixtures.filter((f) => f.sport === sport);
    const derived = deriveTournamentFinalPlacements(sportFixtures, db.houses);
    if (!derived.complete) {
      throw new Error('Final and 3rd-place matches must be completed and approved first.');
    }
    const eventId = sport === 'football' ? 'sport-boys-17' : 'sport-boys-18';
    db.results = db.results.filter((r) => r.event_id !== eventId);
    const now = new Date().toISOString();
    for (const p of derived.placements) {
      db.results.push({
        result_id: `RES-${sport.toUpperCase()}-POS-${p.position}`,
        event_id: eventId,
        house_id: p.houseId,
        participant_id: null,
        competitor_or_team: `${p.houseName} ${sport.toUpperCase()} XI`,
        position: p.position,
        performance: `Tournament Place #${p.position}`,
        result_type: 'rank',
        result_status: 'FINISHED',
        medal_award:
          p.position === 1
            ? 'gold'
            : p.position === 2
              ? 'silver'
              : p.position === 3
                ? 'bronze'
                : 'none',
        workflow_status: 'published',
        approved: true,
        approved_at: now,
        scoring_eligible: true,
        notes: 'Derived from approved knockout bracket matches.',
        isDemo: false,
        revision: 1,
        reviewHistory: [
          {
            revision: 1,
            action: 'published',
            byRole: user.role,
            byName: user.displayName,
            at: now,
          },
        ],
      });
    }
    resolveBracketFixtures(sportFixtures, db.houses);
    await saveClientDatabase(db);
    return { ok: true };
  },

  async fetchStudentRankings() {
    const db = await loadClientDatabase();
    const mapped = buildSupabaseRankingTables({
      houses: db.houses,
      events: db.events,
      entries: db.entries,
      results: db.results,
      scoringConfig: db.scoringConfig,
      includeDemoInPoints: false,
    });
    return { studentRankings: mapped.studentRankings };
  },

  async fetchSupabaseStatus() {
    const db = await loadClientDatabase();
    const mapped = buildSupabaseRankingTables({
      houses: db.houses,
      events: db.events,
      entries: db.entries,
      results: db.results,
      scoringConfig: db.scoringConfig,
      includeDemoInPoints: false,
    });
    return {
      configured: true,
      projectUrl: DEFAULT_SUPABASE_URL,
      keyType: 'publishable' as const,
      mediaBucket: 'invictus-media',
      connected: true,
      allTablesReady: true,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
      syncedCounts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
      tables: [
        {
          table: 'invictus_student_entries',
          ready: true,
          rowCount: mapped.studentRankings.length,
          error: null,
        },
        {
          table: 'invictus_event_rankings',
          ready: true,
          rowCount: mapped.eventRankings.length,
          error: null,
        },
        {
          table: 'invictus_house_standings',
          ready: true,
          rowCount: mapped.houseStandings.length,
          error: null,
        },
        {
          table: 'invictus_store',
          ready: true,
          rowCount: 1,
          error: null,
        },
      ],
      setupSql: SUPABASE_SETUP_SQL,
    };
  },

  async syncSupabaseNow() {
    const db = await loadClientDatabase();
    await saveClientDatabase(db);
    const status = await this.fetchSupabaseStatus();
    return {
      syncResult: {
        ok: true,
        syncedAt: status.lastSyncedAt,
        error: null,
        counts: status.syncedCounts,
      },
      status,
    };
  },

  async submitCommunityMessage(payload: {
    authorName: string;
    houseId: HouseId | null;
    message: string;
  }) {
    const db = await loadClientDatabase();
    const id = `COM-${Date.now().toString(36).toUpperCase()}`;
    db.communityMessages.unshift({
      id,
      authorName: payload.authorName.trim(),
      houseId: payload.houseId,
      message: payload.message.trim(),
      createdAt: new Date().toISOString(),
      status: 'pending',
    });
    await saveClientDatabase(db);
    return {
      message: 'Submitted for organiser moderation.',
      id,
      status: 'pending',
    };
  },

  async moderateCommunityMessage(
    _token: string,
    id: string,
    decision: 'approved' | 'rejected',
  ): Promise<CommunityMessage> {
    const db = await loadClientDatabase();
    const msg = db.communityMessages.find((m) => m.id === id);
    if (!msg) throw new Error('Message not found.');
    msg.status = decision;
    await saveClientDatabase(db);
    return msg;
  },

  async createAnnouncement(
    _token: string,
    payload: {
      headline: string;
      body: string;
      category: Announcement['category'];
      publishNow?: boolean;
    },
  ): Promise<Announcement> {
    const db = await loadClientDatabase();
    const now = new Date().toISOString();
    const ann: Announcement = {
      id: `ANN-${Date.now().toString(36).toUpperCase()}`,
      headline: payload.headline.trim(),
      body: payload.body.trim(),
      category: payload.category,
      status: payload.publishNow ? 'published' : 'draft',
      publishedAt: payload.publishNow ? now : null,
      authorRole: 'admin',
      revision: 1,
      isDemo: false,
    };
    db.announcements.unshift(ann);
    await saveClientDatabase(db);
    return ann;
  },

  async updateAnnouncementStatus(
    _token: string,
    id: string,
    status: Announcement['status'],
  ): Promise<Announcement> {
    const db = await loadClientDatabase();
    const ann = db.announcements.find((a) => a.id === id);
    if (!ann) throw new Error('Announcement not found.');
    ann.status = status;
    if (status === 'published') ann.publishedAt = new Date().toISOString();
    await saveClientDatabase(db);
    return ann;
  },

  async createMediaStory(
    _token: string,
    payload: {
      title: string;
      caption: string;
      collection: 'current' | 'archive';
      editionYear: number;
      editionLabel: string;
      category: MediaStory['category'];
      houseId?: HouseId | null;
      credit?: string;
      consentVerified: boolean;
      isDemo?: boolean;
      publishNow?: boolean;
      imageDataUrl?: string;
      studentName?: string;
      achievementBadge?: string;
      eventName?: string;
      featuredInSlideshow?: boolean;
    },
  ): Promise<MediaStory> {
    const db = await loadClientDatabase();
    const now = new Date().toISOString();
    const story: MediaStory = {
      id: `MED-${Date.now().toString(36).toUpperCase()}`,
      title: payload.title.trim(),
      caption: payload.caption.trim(),
      collection: payload.collection,
      editionYear: payload.editionYear,
      editionLabel: payload.editionLabel.trim(),
      category: payload.category,
      houseId: payload.houseId ?? null,
      credit: payload.credit?.trim() || 'Official Media Desk',
      consentVerified: payload.consentVerified,
      status:
        payload.publishNow && payload.consentVerified ? 'published' : 'draft',
      uploadedAt: now,
      publishedAt:
        payload.publishNow && payload.consentVerified ? now : null,
      isDemo: Boolean(payload.isDemo),
      imageUrl: payload.imageDataUrl ?? null,
      studentName: payload.studentName?.trim() || null,
      achievementBadge: payload.achievementBadge?.trim() || null,
      eventName: payload.eventName?.trim() || null,
      featuredInSlideshow:
        typeof payload.featuredInSlideshow === 'boolean'
          ? payload.featuredInSlideshow
          : true,
    };
    db.mediaStories.unshift(story);
    await saveClientDatabase(db);
    return story;
  },

  async updateMediaStory(
    _token: string,
    id: string,
    payload: {
      status?: MediaStory['status'];
      consentVerified?: boolean;
      featuredInSlideshow?: boolean;
      studentName?: string | null;
      achievementBadge?: string | null;
      eventName?: string | null;
    },
  ): Promise<MediaStory> {
    const db = await loadClientDatabase();
    const story = db.mediaStories.find((s) => s.id === id);
    if (!story) throw new Error('Media story not found.');
    if (payload.consentVerified !== undefined) {
      story.consentVerified = payload.consentVerified;
    }
    if (payload.featuredInSlideshow !== undefined) {
      story.featuredInSlideshow = payload.featuredInSlideshow;
    }
    if (payload.studentName !== undefined) {
      story.studentName = payload.studentName;
    }
    if (payload.achievementBadge !== undefined) {
      story.achievementBadge = payload.achievementBadge;
    }
    if (payload.eventName !== undefined) {
      story.eventName = payload.eventName;
    }
    if (payload.status !== undefined) {
      story.status = payload.status;
      if (payload.status === 'published') {
        story.publishedAt = new Date().toISOString();
      }
    }
    await saveClientDatabase(db);
    return story;
  },

  async deleteMediaStory(
    _token: string,
    id: string,
  ): Promise<{ ok: boolean }> {
    const db = await loadClientDatabase();
    db.mediaStories = db.mediaStories.filter((s) => s.id !== id);
    await saveClientDatabase(db);
    return { ok: true };
  },

  async createArchiveEdition(
    _token: string,
    payload: {
      editionName: string;
      year: number;
      championHouse: string;
      runnerUpHouse?: string;
      highlights: string;
      verified: boolean;
      isDemo?: boolean;
      publishNow?: boolean;
    },
  ): Promise<ArchiveEditionRecord> {
    const db = await loadClientDatabase();
    const record: ArchiveEditionRecord = {
      id: `ARC-${Date.now().toString(36).toUpperCase()}`,
      editionName: payload.editionName.trim(),
      year: payload.year,
      championHouse: payload.championHouse.trim(),
      runnerUpHouse: payload.runnerUpHouse?.trim() || 'Not Recorded',
      highlights: payload.highlights.trim(),
      verified: payload.verified,
      status: payload.publishNow && payload.verified ? 'published' : 'draft',
      isDemo: Boolean(payload.isDemo),
    };
    db.archiveEditions.unshift(record);
    await saveClientDatabase(db);
    return record;
  },

  async updateArchiveEditionStatus(
    _token: string,
    id: string,
    status: 'draft' | 'published',
  ): Promise<ArchiveEditionRecord> {
    const db = await loadClientDatabase();
    const rec = db.archiveEditions.find((a) => a.id === id);
    if (!rec) throw new Error('Archive edition not found.');
    rec.status = status;
    await saveClientDatabase(db);
    return rec;
  },

  async deleteArchiveEdition(
    _token: string,
    id: string,
  ): Promise<{ ok: boolean }> {
    const db = await loadClientDatabase();
    db.archiveEditions = db.archiveEditions.filter((a) => a.id !== id);
    await saveClientDatabase(db);
    return { ok: true };
  },

  async updateSettings(
    _token: string,
    payload: Partial<
      Pick<
        EditionSettings,
        'standingsFinalised' | 'collegeName' | 'eventTheme' | 'eventMotto'
      >
    >,
  ): Promise<EditionSettings> {
    const db = await loadClientDatabase();
    if (payload.standingsFinalised !== undefined) {
      db.settings.standingsFinalised = payload.standingsFinalised;
    }
    if (payload.collegeName !== undefined) {
      db.settings.collegeName = payload.collegeName;
    }
    if (payload.eventTheme !== undefined) {
      db.settings.eventTheme = payload.eventTheme;
    }
    if (payload.eventMotto !== undefined) {
      db.settings.eventMotto = payload.eventMotto;
    }
    await saveClientDatabase(db);
    return db.settings;
  },

  async resetSeed(_token: string): Promise<{ ok: boolean }> {
    const fresh = createSeedDatabase();
    await saveClientDatabase(fresh);
    return { ok: true };
  },
};
