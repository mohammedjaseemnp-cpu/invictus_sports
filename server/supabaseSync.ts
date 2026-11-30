import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  buildSupabaseRankingTables,
  SUPABASE_SETUP_SQL,
} from '../src/domain/supabaseRankingMapper';
import type { PersistentDatabase } from './store';

export interface SupabaseTableHealth {
  table: string;
  ready: boolean;
  rowCount: number;
  error: string | null;
}

export interface SupabaseSyncStatus {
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
  tables: SupabaseTableHealth[];
  setupSql: string;
}

let cachedClient: SupabaseClient | null = null;
let lastSyncedAt: string | null = null;
let lastSyncError: string | null = null;
let lastTablesHealth: SupabaseTableHealth[] = [];

export function resolveSupabaseCredentials(): {
  url: string;
  key: string;
  keyType: 'service_role' | 'publishable' | 'none';
  mediaBucket: string;
} {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim();

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const key = serviceRoleKey || publishableKey;
  const keyType: 'service_role' | 'publishable' | 'none' = serviceRoleKey
    ? 'service_role'
    : publishableKey
      ? 'publishable'
      : 'none';

  const mediaBucket =
    (process.env.SUPABASE_MEDIA_BUCKET || 'invictus-media').trim() ||
    'invictus-media';

  return { url, key, keyType, mediaBucket };
}

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const { url, key } = resolveSupabaseCredentials();
  if (!url || !key) return null;

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedClient;
}

/**
 * Checks whether each required table exists in Supabase and returns live status.
 */
export async function checkSupabaseStatus(
  db: PersistentDatabase,
): Promise<SupabaseSyncStatus> {
  const creds = resolveSupabaseCredentials();
  const mapped = buildSupabaseRankingTables({
    houses: db.houses,
    events: db.events,
    entries: db.entries,
    results: db.results,
    scoringConfig: db.scoringConfig,
  });

  if (!creds.url || !creds.key) {
    return {
      configured: false,
      projectUrl: null,
      keyType: 'none',
      mediaBucket: creds.mediaBucket,
      connected: false,
      allTablesReady: false,
      lastSyncedAt: null,
      lastError: 'Supabase credentials are not configured in .env.',
      syncedCounts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
      tables: [],
      setupSql: SUPABASE_SETUP_SQL,
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      configured: false,
      projectUrl: creds.url,
      keyType: creds.keyType,
      mediaBucket: creds.mediaBucket,
      connected: false,
      allTablesReady: false,
      lastSyncedAt,
      lastError: 'Unable to initialize Supabase client.',
      syncedCounts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
      tables: lastTablesHealth,
      setupSql: SUPABASE_SETUP_SQL,
    };
  }

  const tableNames = [
    'invictus_student_entries',
    'invictus_event_rankings',
    'invictus_house_standings',
    'invictus_store',
  ];

  const tables: SupabaseTableHealth[] = [];
  let connected = false;

  for (const table of tableNames) {
    try {
      const { count, error } = await client
        .from(table)
        .select('*', { count: 'exact' })
        .limit(1);

      if (error) {
        connected = true;
        tables.push({
          table,
          ready: false,
          rowCount: 0,
          error:
            error.message ||
            error.details ||
            `Table ${table} needs SQL setup or RLS policy (${error.code ?? 'error'})`,
        });
      } else {
        connected = true;
        tables.push({
          table,
          ready: true,
          rowCount: count ?? 0,
          error: null,
        });
      }
    } catch (err) {
      tables.push({
        table,
        ready: false,
        rowCount: 0,
        error: err instanceof Error ? err.message : 'Network error',
      });
    }
  }

  lastTablesHealth = tables;
  const allTablesReady =
    tables.length === tableNames.length && tables.every((t) => t.ready);

  return {
    configured: true,
    projectUrl: creds.url,
    keyType: creds.keyType,
    mediaBucket: creds.mediaBucket,
    connected,
    allTablesReady,
    lastSyncedAt,
    lastError: lastSyncError,
    syncedCounts: {
      students: mapped.studentRankings.length,
      eventRankings: mapped.eventRankings.length,
      houseStandings: mapped.houseStandings.length,
    },
    tables,
    setupSql: SUPABASE_SETUP_SQL,
  };
}

/**
 * Synchronizes the entire operational database, student details, individual rankings,
 * event results, and house standings to Supabase.
 */
export async function syncDatabaseToSupabase(
  db: PersistentDatabase,
): Promise<{
  ok: boolean;
  syncedAt: string | null;
  error: string | null;
  counts: {
    students: number;
    eventRankings: number;
    houseStandings: number;
  };
}> {
  const client = getSupabaseClient();
  const creds = resolveSupabaseCredentials();
  const nowIso = new Date().toISOString();

  const mapped = buildSupabaseRankingTables({
    houses: db.houses,
    events: db.events,
    entries: db.entries,
    results: db.results,
    scoringConfig: db.scoringConfig,
    nowIso,
  });

  if (!client) {
    return {
      ok: false,
      syncedAt: null,
      error: 'Supabase client is not configured.',
      counts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
    };
  }

  const errors: string[] = [];

  try {
    // 1. Sync full operational store snapshot (omit roleCredentials when using publishable key)
    const sanitizedPayload: Partial<PersistentDatabase> = {
      ...db,
      roleCredentials:
        creds.keyType === 'service_role' ? db.roleCredentials : {},
    };

    const { error: storeErr } = await client.from('invictus_store').upsert(
      {
        id: 'invictus-2.0',
        payload: sanitizedPayload,
        updated_at: nowIso,
      },
      { onConflict: 'id' },
    );
    if (storeErr) {
      errors.push(`invictus_store: ${storeErr.message}`);
    }

    // 2. Sync all student entries & computed student rankings
    if (mapped.studentRankings.length > 0) {
      const { error: studentErr } = await client
        .from('invictus_student_entries')
        .upsert(mapped.studentRankings, { onConflict: 'id' });
      if (studentErr) {
        errors.push(`invictus_student_entries: ${studentErr.message}`);
      } else {
        const activeStudentIds = mapped.studentRankings.map((s) => s.id);
        await client
          .from('invictus_student_entries')
          .delete()
          .not('id', 'in', `(${activeStudentIds.map((id) => `"${id}"`).join(',')})`);
      }
    }

    // 3. Sync all event results & rankings
    if (mapped.eventRankings.length > 0) {
      const { error: resultsErr } = await client
        .from('invictus_event_rankings')
        .upsert(mapped.eventRankings, { onConflict: 'result_id' });
      if (resultsErr) {
        errors.push(`invictus_event_rankings: ${resultsErr.message}`);
      } else {
        const activeResultIds = mapped.eventRankings.map((r) => r.result_id);
        await client
          .from('invictus_event_rankings')
          .delete()
          .not(
            'result_id',
            'in',
            `(${activeResultIds.map((id) => `"${id}"`).join(',')})`,
          );
      }
    }

    // 4. Sync all 4 houses' championship & medal standings
    if (mapped.houseStandings.length > 0) {
      const { error: standingsErr } = await client
        .from('invictus_house_standings')
        .upsert(mapped.houseStandings, { onConflict: 'house_id' });
      if (standingsErr) {
        errors.push(`invictus_house_standings: ${standingsErr.message}`);
      }
    }

    if (errors.length > 0) {
      lastSyncError = errors.join(' | ');
      return {
        ok: false,
        syncedAt: null,
        error: lastSyncError,
        counts: {
          students: mapped.studentRankings.length,
          eventRankings: mapped.eventRankings.length,
          houseStandings: mapped.houseStandings.length,
        },
      };
    }

    lastSyncedAt = nowIso;
    lastSyncError = null;
    return {
      ok: true,
      syncedAt: nowIso,
      error: null,
      counts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
    };
  } catch (err) {
    lastSyncError =
      err instanceof Error ? err.message : 'Unexpected Supabase sync failure.';
    return {
      ok: false,
      syncedAt: null,
      error: lastSyncError,
      counts: {
        students: mapped.studentRankings.length,
        eventRankings: mapped.eventRankings.length,
        houseStandings: mapped.houseStandings.length,
      },
    };
  }
}

/**
 * Hydrates the store from Supabase on startup if `invictus_store` has a saved snapshot,
 * and pushes current student details & rankings so Supabase stays up to date.
 */
export async function hydrateOrSeedSupabase(
  currentDb: PersistentDatabase,
  onHydrated: (remoteDb: Partial<PersistentDatabase>) => void,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const { data, error } = await client
      .from('invictus_store')
      .select('payload, updated_at')
      .eq('id', 'invictus-2.0')
      .maybeSingle();

    if (!error && data && data.payload && typeof data.payload === 'object') {
      onHydrated(data.payload as Partial<PersistentDatabase>);
    }

    await syncDatabaseToSupabase(currentDb);
  } catch {
    // Non-fatal: local store.json remains active if tables are not yet created in Supabase SQL Editor
  }
}

/**
 * Attempts to upload a validated image buffer to Supabase Storage bucket (`invictus-media`).
 * Returns the public URL if successful, or null to fall back to local `/api/uploads/`.
 */
export async function uploadImageToSupabaseStorage(
  filename: string,
  buffer: Buffer,
  mimeType: string,
): Promise<string | null> {
  const client = getSupabaseClient();
  const { mediaBucket } = resolveSupabaseCredentials();
  if (!client) return null;

  try {
    const storagePath = `gallery/${filename}`;
    const { error } = await client.storage
      .from(mediaBucket)
      .upload(storagePath, buffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (error) {
      return null;
    }

    const { data } = client.storage
      .from(mediaBucket)
      .getPublicUrl(storagePath);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
}
