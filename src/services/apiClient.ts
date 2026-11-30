import type {
  Announcement,
  ArchiveEditionRecord,
  AthleteEntry,
  AuditLogEntry,
  AuthSessionUser,
  BracketFixture,
  CommunityMessage,
  EditionSettings,
  EventResult,
  EventStatus,
  HouseId,
  MedalAward,
  MediaStory,
  PublicBootstrapPayload,
  ResultStatus,
  ScheduleDay,
  SportEvent,
  StaffRole,
  Venue,
} from '../domain/types';
import type { EligibilityIssue } from '../domain/bracketEngine';
import {
  isGoogleMapsQuotaExceeded,
  type VenueMapLocation,
} from '../domain/venueMapUtils';
import { supabaseClientFallback } from './supabaseClientFallback';

export interface AuthConfigStatus {
  initialized: boolean;
  roles: Record<
    StaffRole,
    { configured: boolean; source: 'env' | 'claimed' | 'unconfigured' }
  >;
}

export interface StaffWorkspacePayload {
  user: AuthSessionUser;
  settings: EditionSettings;
  results: EventResult[];
  entries: AthleteEntry[];
  fixtures: BracketFixture[];
  events: SportEvent[];
  schedule: ScheduleDay[];
  venues: Venue[];
  announcements: Announcement[];
  mediaStories: MediaStory[];
  archiveEditions: ArchiveEditionRecord[];
  communityMessages: CommunityMessage[];
  auditLog: AuditLogEntry[];
  eligibilityIssues: EligibilityIssue[];
  roleConfig: AuthConfigStatus;
}

class ApiStatusError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function shouldFallbackToSupabase(err: unknown): boolean {
  if (err instanceof ApiStatusError) {
    return err.status === 404 || err.status === 405 || err.status >= 502;
  }
  return err instanceof TypeError;
}

async function withFallback<T>(
  primary: () => Promise<T>,
  fallback: () => Promise<T>,
): Promise<T> {
  try {
    return await primary();
  } catch (err) {
    if (shouldFallbackToSupabase(err)) {
      return await fallback();
    }
    throw err;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  if (res.ok && contentType.includes('text/html')) {
    // Static SPA host returned index.html instead of JSON for /api/*
    throw new ApiStatusError('Static host returned HTML for API route', 404);
  }

  const data = await res.json().catch(() => ({}));
  if (isGoogleMapsQuotaExceeded(res.status, data) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  if (!res.ok) {
    const errMsg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiStatusError(errMsg, res.status);
  }
  return data as T;
}

export const apiClient = {
  fetchPublicBootstrap(): Promise<PublicBootstrapPayload> {
    return withFallback(
      () => apiRequest<PublicBootstrapPayload>('/api/public/bootstrap'),
      () => supabaseClientFallback.fetchPublicBootstrap(),
    );
  },

  fetchMapsClientConfig(): Promise<{ configured: boolean; apiKey: string }> {
    return withFallback(
      () =>
        apiRequest<{ configured: boolean; apiKey: string }>(
          '/api/venues/map-client-config',
        ),
      async () => ({ configured: false, apiKey: '' }),
    );
  },

  fetchVenueMapLocation(
    venueId: string,
  ): Promise<{ mapLocation: VenueMapLocation }> {
    return withFallback(
      () =>
        apiRequest<{ mapLocation: VenueMapLocation }>(
          `/api/venues/${encodeURIComponent(venueId)}/map-location`,
        ),
      async () => ({
        mapLocation: {
          venueId,
          placeId: 'fallback-kalpetta-stadium',
          displayName: 'M. K. Jinachandran Memorial District Stadium',
          formattedAddress:
            'Ring Road, Munderi–Maravayal area, Kalpetta, Wayanad, Kerala 673121, India',
          location: { lat: 11.6184, lng: 76.0844 },
          googleMapsUri: 'https://maps.google.com/?q=11.6184,76.0844',
          directionsUri: 'https://maps.google.com/?q=11.6184,76.0844',
          fetchedAt: new Date().toISOString(),
        },
      }),
    );
  },

  submitCommunityMessage(payload: {
    authorName: string;
    houseId: HouseId | null;
    message: string;
  }): Promise<{ message: string; id: string; status: string }> {
    return withFallback(
      () =>
        apiRequest('/api/community', {
          method: 'POST',
          body: payload,
        }),
      () => supabaseClientFallback.submitCommunityMessage(payload),
    );
  },

  fetchAuthStatus(): Promise<AuthConfigStatus> {
    return withFallback(
      () => apiRequest<AuthConfigStatus>('/api/auth/status'),
      () => supabaseClientFallback.fetchAuthStatus(),
    );
  },

  setupRolePasscodes(payload: {
    adminPasscode: string;
    organiserPasscode: string;
    judgePasscode: string;
  }): Promise<{ ok: boolean } & AuthConfigStatus> {
    return withFallback(
      () =>
        apiRequest('/api/auth/setup', {
          method: 'POST',
          body: payload,
        }),
      () => supabaseClientFallback.setupRolePasscodes(payload),
    );
  },

  updateRolePasscodes(
    token: string,
    payload: {
      adminPasscode?: string;
      organiserPasscode?: string;
      judgePasscode?: string;
    },
  ): Promise<{ ok: boolean; updatedRoles: string[] } & AuthConfigStatus> {
    return withFallback(
      () =>
        apiRequest('/api/auth/passcodes', {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateRolePasscodes(token, payload),
    );
  },

  login(payload: {
    role: StaffRole;
    passcode: string;
    displayName: string;
  }): Promise<{ token: string; user: AuthSessionUser }> {
    return withFallback(
      () =>
        apiRequest('/api/auth/login', {
          method: 'POST',
          body: payload,
        }),
      () => supabaseClientFallback.login(payload),
    );
  },

  fetchStaffWorkspace(token: string): Promise<StaffWorkspacePayload> {
    return withFallback(
      () => apiRequest<StaffWorkspacePayload>('/api/staff/workspace', { token }),
      () => supabaseClientFallback.fetchStaffWorkspace(token),
    );
  },

  createResult(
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
    return withFallback(
      () =>
        apiRequest('/api/results', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createResult(token, payload),
    );
  },

  transitionResultWorkflow(
    token: string,
    resultId: string,
    payload: {
      targetStatus: EventResult['workflow_status'];
      reason?: string;
    },
  ): Promise<EventResult> {
    return withFallback(
      () =>
        apiRequest(`/api/results/${encodeURIComponent(resultId)}/workflow`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () =>
        supabaseClientFallback.transitionResultWorkflow(token, resultId, payload),
    );
  },

  correctResult(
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
    return withFallback(
      () =>
        apiRequest(`/api/results/${encodeURIComponent(resultId)}/correct`, {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.correctResult(token, resultId, payload),
    );
  },

  updateFixture(
    token: string,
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
    return withFallback(
      () =>
        apiRequest(`/api/fixtures/${encodeURIComponent(matchId)}`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateFixture(token, matchId, payload),
    );
  },

  publishTournamentPlacements(
    token: string,
    sport: 'football' | 'cricket',
  ): Promise<{ ok: boolean }> {
    return withFallback(
      () =>
        apiRequest(`/api/fixtures/${sport}/publish-placements`, {
          method: 'POST',
          token,
        }),
      () => supabaseClientFallback.publishTournamentPlacements(token, sport),
    );
  },

  updateEventSchedule(
    token: string,
    eventId: string,
    payload: {
      status?: EventStatus;
      startTime?: string | null;
      venueId?: string | null;
      date?: string;
    },
  ): Promise<SportEvent> {
    return withFallback(
      () =>
        apiRequest(`/api/events/${encodeURIComponent(eventId)}`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateEventSchedule(token, eventId, payload),
    );
  },

  updateScheduleDay(
    token: string,
    dayId: string,
    payload: {
      startTime?: string | null;
      endTime?: string | null;
      venueId?: string | null;
      venueStatus?: string;
      applyVenueToDayEvents?: boolean;
    },
  ): Promise<ScheduleDay> {
    return withFallback(
      () =>
        apiRequest(`/api/schedule-days/${encodeURIComponent(dayId)}`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateScheduleDay(token, dayId, payload),
    );
  },

  createVenue(
    token: string,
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
    return withFallback(
      () =>
        apiRequest('/api/venues', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createVenue(token, payload),
    );
  },

  createEntry(
    token: string,
    payload: {
      displayName: string;
      houseId: HouseId;
      genderCategory: 'Boys' | 'Girls';
      eventIds: string[];
      squadRole?: string;
      isDemo?: boolean;
    },
  ): Promise<AthleteEntry> {
    return withFallback(
      () =>
        apiRequest('/api/entries', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createEntry(token, payload),
    );
  },

  updateEntry(
    token: string,
    entryId: string,
    payload: {
      displayName?: string;
      squadRole?: string;
      approved?: boolean;
    },
  ): Promise<AthleteEntry> {
    return withFallback(
      () =>
        apiRequest(`/api/entries/${encodeURIComponent(entryId)}`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateEntry(token, entryId, payload),
    );
  },

  deleteEntry(token: string, entryId: string): Promise<{ ok: boolean }> {
    return withFallback(
      () =>
        apiRequest(`/api/entries/${encodeURIComponent(entryId)}`, {
          method: 'DELETE',
          token,
        }),
      () => supabaseClientFallback.deleteEntry(token, entryId),
    );
  },

  fetchStudentRankings(): Promise<{
    studentRankings: Array<{
      id: string;
      display_name: string;
      house_id: HouseId;
      house_name: string;
      gender_category: 'Boys' | 'Girls' | 'Mixed';
      event_ids: string[];
      event_names: string[];
      squad_role: string | null;
      approved: boolean;
      is_demo: boolean;
      student_rank: number;
      points_contributed: number;
      medals_gold: number;
      medals_silver: number;
      medals_bronze: number;
      total_medals: number;
      best_position: number | null;
      events_competed_count: number;
      results_summary: string;
      updated_at: string;
    }>;
  }> {
    return withFallback(
      () => apiRequest('/api/students/rankings'),
      () => supabaseClientFallback.fetchStudentRankings(),
    );
  },

  fetchSupabaseStatus(token: string): Promise<{
    configured: boolean;
    projectUrl: string | null;
    keyType: 'service_role' | 'publishable' | 'none';
    mediaBucket: string;
    connected: boolean;
    allTablesReady: boolean;
    lastSyncedAt: string | null;
    lastError: string | null;
    syncedCounts: {
      students: number;
      eventRankings: number;
      houseStandings: number;
    };
    tables: Array<{
      table: string;
      ready: boolean;
      rowCount: number;
      error: string | null;
    }>;
    setupSql: string;
  }> {
    return withFallback(
      () => apiRequest('/api/supabase/status', { token }),
      () => supabaseClientFallback.fetchSupabaseStatus(),
    );
  },

  syncSupabaseNow(token: string): Promise<{
    syncResult: {
      ok: boolean;
      syncedAt: string | null;
      error: string | null;
      counts: {
        students: number;
        eventRankings: number;
        houseStandings: number;
      };
    };
    status: {
      configured: boolean;
      projectUrl: string | null;
      keyType: 'service_role' | 'publishable' | 'none';
      mediaBucket: string;
      connected: boolean;
      allTablesReady: boolean;
      lastSyncedAt: string | null;
      lastError: string | null;
      syncedCounts: {
        students: number;
        eventRankings: number;
        houseStandings: number;
      };
      tables: Array<{
        table: string;
        ready: boolean;
        rowCount: number;
        error: string | null;
      }>;
      setupSql: string;
    };
  }> {
    return withFallback(
      () =>
        apiRequest('/api/supabase/sync', {
          method: 'POST',
          token,
        }),
      () => supabaseClientFallback.syncSupabaseNow(),
    );
  },

  createAnnouncement(
    token: string,
    payload: {
      headline: string;
      body: string;
      category: Announcement['category'];
      publishNow?: boolean;
    },
  ): Promise<Announcement> {
    return withFallback(
      () =>
        apiRequest('/api/announcements', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createAnnouncement(token, payload),
    );
  },

  updateAnnouncementStatus(
    token: string,
    id: string,
    status: Announcement['status'],
  ): Promise<Announcement> {
    return withFallback(
      () =>
        apiRequest(`/api/announcements/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          token,
          body: { status },
        }),
      () => supabaseClientFallback.updateAnnouncementStatus(token, id, status),
    );
  },

  moderateCommunityMessage(
    token: string,
    id: string,
    decision: 'approved' | 'rejected',
  ): Promise<CommunityMessage> {
    return withFallback(
      () =>
        apiRequest(`/api/community/${encodeURIComponent(id)}/moderate`, {
          method: 'PATCH',
          token,
          body: { decision },
        }),
      () =>
        supabaseClientFallback.moderateCommunityMessage(token, id, decision),
    );
  },

  createMediaStory(
    token: string,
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
    return withFallback(
      () =>
        apiRequest('/api/media', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createMediaStory(token, payload),
    );
  },

  updateMediaStory(
    token: string,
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
    return withFallback(
      () =>
        apiRequest(`/api/media/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateMediaStory(token, id, payload),
    );
  },

  deleteMediaStory(token: string, id: string): Promise<{ ok: boolean }> {
    return withFallback(
      () =>
        apiRequest(`/api/media/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token,
        }),
      () => supabaseClientFallback.deleteMediaStory(token, id),
    );
  },

  createArchiveEdition(
    token: string,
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
    return withFallback(
      () =>
        apiRequest('/api/archive-editions', {
          method: 'POST',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.createArchiveEdition(token, payload),
    );
  },

  updateArchiveEditionStatus(
    token: string,
    id: string,
    status: 'draft' | 'published',
  ): Promise<ArchiveEditionRecord> {
    return withFallback(
      () =>
        apiRequest(`/api/archive-editions/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          token,
          body: { status },
        }),
      () => supabaseClientFallback.updateArchiveEditionStatus(token, id, status),
    );
  },

  deleteArchiveEdition(token: string, id: string): Promise<{ ok: boolean }> {
    return withFallback(
      () =>
        apiRequest(`/api/archive-editions/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          token,
        }),
      () => supabaseClientFallback.deleteArchiveEdition(token, id),
    );
  },

  updateSettings(
    token: string,
    payload: Partial<
      Pick<
        EditionSettings,
        'standingsFinalised' | 'collegeName' | 'eventTheme' | 'eventMotto'
      >
    >,
  ): Promise<EditionSettings> {
    return withFallback(
      () =>
        apiRequest('/api/settings', {
          method: 'PATCH',
          token,
          body: payload,
        }),
      () => supabaseClientFallback.updateSettings(token, payload),
    );
  },

  resetSeed(token: string): Promise<{ ok: boolean }> {
    return withFallback(
      () =>
        apiRequest('/api/admin/reset-seed', {
          method: 'POST',
          token,
        }),
      () => supabaseClientFallback.resetSeed(token),
    );
  },
};
