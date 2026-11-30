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

  const data = await res.json().catch(() => ({}));
  if (isGoogleMapsQuotaExceeded(res.status, data) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  if (!res.ok) {
    const errMsg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const apiClient = {
  fetchPublicBootstrap(): Promise<PublicBootstrapPayload> {
    return apiRequest<PublicBootstrapPayload>('/api/public/bootstrap');
  },

  fetchMapsClientConfig(): Promise<{ configured: boolean; apiKey: string }> {
    return apiRequest<{ configured: boolean; apiKey: string }>(
      '/api/venues/map-client-config',
    );
  },

  fetchVenueMapLocation(
    venueId: string,
  ): Promise<{ mapLocation: VenueMapLocation }> {
    return apiRequest<{ mapLocation: VenueMapLocation }>(
      `/api/venues/${encodeURIComponent(venueId)}/map-location`,
    );
  },

  submitCommunityMessage(payload: {
    authorName: string;
    houseId: HouseId | null;
    message: string;
  }): Promise<{ message: string; id: string; status: string }> {
    return apiRequest('/api/community', {
      method: 'POST',
      body: payload,
    });
  },

  fetchAuthStatus(): Promise<AuthConfigStatus> {
    return apiRequest<AuthConfigStatus>('/api/auth/status');
  },

  setupRolePasscodes(payload: {
    adminPasscode: string;
    organiserPasscode: string;
    judgePasscode: string;
  }): Promise<{ ok: boolean } & AuthConfigStatus> {
    return apiRequest('/api/auth/setup', {
      method: 'POST',
      body: payload,
    });
  },

  login(payload: {
    role: StaffRole;
    passcode: string;
    displayName: string;
  }): Promise<{ token: string; user: AuthSessionUser }> {
    return apiRequest('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
  },

  fetchStaffWorkspace(token: string): Promise<StaffWorkspacePayload> {
    return apiRequest<StaffWorkspacePayload>('/api/staff/workspace', { token });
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
    return apiRequest('/api/results', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  transitionResultWorkflow(
    token: string,
    resultId: string,
    payload: {
      targetStatus: EventResult['workflow_status'];
      reason?: string;
    },
  ): Promise<EventResult> {
    return apiRequest(`/api/results/${encodeURIComponent(resultId)}/workflow`, {
      method: 'PATCH',
      token,
      body: payload,
    });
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
    return apiRequest(`/api/results/${encodeURIComponent(resultId)}/correct`, {
      method: 'POST',
      token,
      body: payload,
    });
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
    return apiRequest(`/api/fixtures/${encodeURIComponent(matchId)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  publishTournamentPlacements(
    token: string,
    sport: 'football' | 'cricket',
  ): Promise<{ ok: boolean }> {
    return apiRequest(`/api/fixtures/${sport}/publish-placements`, {
      method: 'POST',
      token,
    });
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
    return apiRequest(`/api/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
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
    return apiRequest(`/api/schedule-days/${encodeURIComponent(dayId)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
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
    return apiRequest('/api/venues', {
      method: 'POST',
      token,
      body: payload,
    });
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
    return apiRequest('/api/entries', {
      method: 'POST',
      token,
      body: payload,
    });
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
    return apiRequest(`/api/entries/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  deleteEntry(token: string, entryId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/entries/${encodeURIComponent(entryId)}`, {
      method: 'DELETE',
      token,
    });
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
    return apiRequest('/api/students/rankings');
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
    return apiRequest('/api/supabase/status', { token });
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
    return apiRequest('/api/supabase/sync', {
      method: 'POST',
      token,
    });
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
    return apiRequest('/api/announcements', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateAnnouncementStatus(
    token: string,
    id: string,
    status: Announcement['status'],
  ): Promise<Announcement> {
    return apiRequest(`/api/announcements/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    });
  },

  moderateCommunityMessage(
    token: string,
    id: string,
    decision: 'approved' | 'rejected',
  ): Promise<CommunityMessage> {
    return apiRequest(`/api/community/${encodeURIComponent(id)}/moderate`, {
      method: 'PATCH',
      token,
      body: { decision },
    });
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
    },
  ): Promise<MediaStory> {
    return apiRequest('/api/media', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateMediaStory(
    token: string,
    id: string,
    payload: {
      status?: MediaStory['status'];
      consentVerified?: boolean;
    },
  ): Promise<MediaStory> {
    return apiRequest(`/api/media/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  deleteMediaStory(token: string, id: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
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
    return apiRequest('/api/archive-editions', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateArchiveEditionStatus(
    token: string,
    id: string,
    status: 'draft' | 'published',
  ): Promise<ArchiveEditionRecord> {
    return apiRequest(`/api/archive-editions/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    });
  },

  deleteArchiveEdition(token: string, id: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/archive-editions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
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
    return apiRequest('/api/settings', {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  resetSeed(token: string): Promise<{ ok: boolean }> {
    return apiRequest('/api/admin/reset-seed', {
      method: 'POST',
      token,
    });
  },
};
