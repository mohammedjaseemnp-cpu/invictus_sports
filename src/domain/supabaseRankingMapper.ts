import { CONFIRMED_SCORING_CONFIG } from './officialSeed';
import { calculateEventPoints, computeStandings } from './scoringEngine';
import type {
  AthleteEntry,
  EventResult,
  GenderCategory,
  House,
  HouseId,
  MedalAward,
  ResultStatus,
  ScoringCategory,
  ScoringSchemeConfig,
  SportEvent,
} from './types';

export interface StudentRankingRecord {
  id: string;
  display_name: string;
  house_id: HouseId;
  house_name: string;
  gender_category: GenderCategory;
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
}

export interface EventRankingRecord {
  result_id: string;
  event_id: string;
  event_name: string;
  gender_group: string;
  scoring_category: ScoringCategory;
  house_id: HouseId;
  house_name: string;
  participant_id: string | null;
  competitor_or_team: string;
  position: number | null;
  performance: string;
  result_type: EventResult['result_type'];
  result_status: ResultStatus;
  medal_award: MedalAward;
  points_awarded: number;
  workflow_status: EventResult['workflow_status'];
  approved: boolean;
  is_demo: boolean;
  updated_at: string;
}

export interface HouseStandingRecord {
  house_id: HouseId;
  house_name: string;
  championship_rank: number;
  medal_rank: number;
  total_points: number;
  individual_points: number;
  badminton_points: number;
  relay_points: number;
  team_points: number;
  gold: number;
  silver: number;
  bronze: number;
  total_medals: number;
  scoring_results_count: number;
  updated_at: string;
}

export interface MappedSupabaseTables {
  studentRankings: StudentRankingRecord[];
  eventRankings: EventRankingRecord[];
  houseStandings: HouseStandingRecord[];
}

export const SUPABASE_SETUP_SQL = `-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard)
-- to enable relational tables for Student Details, Event Rankings, House Standings, and Full Store State.

create table if not exists public.invictus_store (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.invictus_student_entries (
  id text primary key,
  display_name text not null,
  house_id text not null,
  house_name text not null,
  gender_category text not null,
  event_ids jsonb not null default '[]'::jsonb,
  event_names jsonb not null default '[]'::jsonb,
  squad_role text,
  approved boolean not null default false,
  is_demo boolean not null default false,
  student_rank integer not null default 1,
  points_contributed numeric not null default 0,
  medals_gold integer not null default 0,
  medals_silver integer not null default 0,
  medals_bronze integer not null default 0,
  total_medals integer not null default 0,
  best_position integer,
  events_competed_count integer not null default 0,
  results_summary text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.invictus_event_rankings (
  result_id text primary key,
  event_id text not null,
  event_name text not null,
  gender_group text not null,
  scoring_category text not null,
  house_id text not null,
  house_name text not null,
  participant_id text,
  competitor_or_team text not null,
  position integer,
  performance text not null,
  result_type text not null,
  result_status text not null,
  medal_award text not null,
  points_awarded numeric not null default 0,
  workflow_status text not null,
  approved boolean not null default false,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.invictus_house_standings (
  house_id text primary key,
  house_name text not null,
  championship_rank integer not null,
  medal_rank integer not null,
  total_points numeric not null default 0,
  individual_points numeric not null default 0,
  badminton_points numeric not null default 0,
  relay_points numeric not null default 0,
  team_points numeric not null default 0,
  gold integer not null default 0,
  silver integer not null default 0,
  bronze integer not null default 0,
  total_medals integer not null default 0,
  scoring_results_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.invictus_store enable row level security;
alter table public.invictus_student_entries enable row level security;
alter table public.invictus_event_rankings enable row level security;
alter table public.invictus_house_standings enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on table public.invictus_store to anon, authenticated, service_role;
grant all on table public.invictus_student_entries to anon, authenticated, service_role;
grant all on table public.invictus_event_rankings to anon, authenticated, service_role;
grant all on table public.invictus_house_standings to anon, authenticated, service_role;

drop policy if exists "Allow backend sync on invictus_store" on public.invictus_store;
create policy "Allow backend sync on invictus_store"
  on public.invictus_store for all
  to anon, authenticated, service_role
  using (true) with check (true);

drop policy if exists "Allow backend sync on invictus_student_entries" on public.invictus_student_entries;
create policy "Allow backend sync on invictus_student_entries"
  on public.invictus_student_entries for all
  to anon, authenticated, service_role
  using (true) with check (true);

drop policy if exists "Allow backend sync on invictus_event_rankings" on public.invictus_event_rankings;
create policy "Allow backend sync on invictus_event_rankings"
  on public.invictus_event_rankings for all
  to anon, authenticated, service_role
  using (true) with check (true);

drop policy if exists "Allow backend sync on invictus_house_standings" on public.invictus_house_standings;
create policy "Allow backend sync on invictus_house_standings"
  on public.invictus_house_standings for all
  to anon, authenticated, service_role
  using (true) with check (true);

-- Optional: Create public media bucket for current & previous-year sports photos
insert into storage.buckets (id, name, public)
values ('invictus-media', 'invictus-media', true)
on conflict (id) do update set public = true;

drop policy if exists "Allow public read on invictus-media" on storage.objects;
create policy "Allow public read on invictus-media"
  on storage.objects for select
  to anon, authenticated, service_role
  using (bucket_id = 'invictus-media');

drop policy if exists "Allow backend upload on invictus-media" on storage.objects;
create policy "Allow backend upload on invictus-media"
  on storage.objects for insert
  to anon, authenticated, service_role
  with check (bucket_id = 'invictus-media');
`;

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Computes relational Supabase rows for:
 * 1. `invictus_student_entries` (every student's details, medals, points, and rank)
 * 2. `invictus_event_rankings` (every event result, placement, performance, and points)
 * 3. `invictus_house_standings` (all 4 houses' championship & medal table standings)
 */
export function buildSupabaseRankingTables(params: {
  houses: House[];
  events: SportEvent[];
  entries: AthleteEntry[];
  results: EventResult[];
  scoringConfig?: ScoringSchemeConfig;
  includeDemoInPoints?: boolean;
  nowIso?: string;
}): MappedSupabaseTables {
  const {
    houses,
    events,
    entries,
    results,
    scoringConfig = CONFIRMED_SCORING_CONFIG,
    includeDemoInPoints = true,
    nowIso = new Date().toISOString(),
  } = params;

  const houseMap = new Map<HouseId, House>(houses.map((h) => [h.id, h]));
  const eventMap = new Map<string, SportEvent>(
    events.map((e) => [e.event_id, e]),
  );

  // Group results by event to compute exact awarded points (including ties & deduplication)
  const resultsByEvent = new Map<string, EventResult[]>();
  for (const r of results) {
    const bucket = resultsByEvent.get(r.event_id) ?? [];
    bucket.push(r);
    resultsByEvent.set(r.event_id, bucket);
  }

  // Compute points per result_id. For official results we compute with includeDemo: false,
  // and if includeDemoInPoints is true we also compute demo result points among demo results
  // so demo students show accurate preview rankings as well.
  const pointsByResultId = new Map<string, number>();
  for (const [eventId, evResults] of resultsByEvent.entries()) {
    const ev = eventMap.get(eventId);
    if (!ev) continue;

    const officialMap = calculateEventPoints(ev, evResults, scoringConfig, {
      includeDemo: false,
    });
    for (const [resId, pts] of officialMap.entries()) {
      pointsByResultId.set(resId, pts);
    }

    if (includeDemoInPoints) {
      const demoMap = calculateEventPoints(ev, evResults, scoringConfig, {
        includeDemo: true,
      });
      for (const [resId, pts] of demoMap.entries()) {
        if (!pointsByResultId.has(resId)) {
          pointsByResultId.set(resId, pts);
        }
      }
    }
  }

  // 1. Build EventRankingRecord[]
  const eventRankings: EventRankingRecord[] = results.map((r) => {
    const ev = eventMap.get(r.event_id);
    const house = houseMap.get(r.house_id);
    const pts = pointsByResultId.get(r.result_id) ?? 0;

    return {
      result_id: r.result_id,
      event_id: r.event_id,
      event_name: ev ? (ev.displayName ?? ev.event_name) : r.event_id,
      gender_group: ev ? ev.gender_group : 'Open',
      scoring_category: ev ? ev.scoring_category : 'individual',
      house_id: r.house_id,
      house_name: house ? house.name : r.house_id,
      participant_id: r.participant_id ?? null,
      competitor_or_team: r.competitor_or_team,
      position: r.position,
      performance: r.performance,
      result_type: r.result_type,
      result_status: r.result_status,
      medal_award: r.medal_award,
      points_awarded: pts,
      workflow_status: r.workflow_status,
      approved: r.approved,
      is_demo: Boolean(r.isDemo),
      updated_at: nowIso,
    };
  });

  // 2. Build StudentRankingRecord[]
  // Match results to registered entries by participant_id OR normalized (house_id + displayName)
  const unrankedStudents: Omit<StudentRankingRecord, 'student_rank'>[] =
    entries.map((entry) => {
      const house = houseMap.get(entry.houseId);
      const normName = normalizeName(entry.displayName);

      const matchingResults = results.filter((r) => {
        if (r.participant_id && r.participant_id === entry.id) return true;
        return (
          r.house_id === entry.houseId &&
          normalizeName(r.competitor_or_team) === normName
        );
      });

      let pointsContributed = 0;
      let gold = 0;
      let silver = 0;
      let bronze = 0;
      let bestPosition: number | null = null;
      const summaryParts: string[] = [];

      for (const r of matchingResults) {
        const ev = eventMap.get(r.event_id);
        const evTitle = ev ? (ev.displayName ?? ev.event_name) : r.event_id;
        const pts = pointsByResultId.get(r.result_id) ?? 0;
        pointsContributed += pts;

        if (r.workflow_status === 'published' && r.approved) {
          if (r.medal_award === 'gold') gold += 1;
          else if (r.medal_award === 'silver') silver += 1;
          else if (r.medal_award === 'bronze') bronze += 1;
        }

        if (
          r.result_status === 'FINISHED' &&
          r.position !== null &&
          Number.isInteger(r.position)
        ) {
          if (bestPosition === null || r.position < bestPosition) {
            bestPosition = r.position;
          }
        }

        const posLabel =
          r.position !== null ? `#${r.position}` : r.result_status;
        summaryParts.push(`${evTitle}: ${posLabel} (${r.performance})`);
      }

      const eventNames = entry.eventIds.map((eid) => {
        const ev = eventMap.get(eid);
        return ev ? `${ev.displayName ?? ev.event_name} (${ev.gender_group})` : eid;
      });

      return {
        id: entry.id,
        display_name: entry.displayName,
        house_id: entry.houseId,
        house_name: house ? house.name : entry.houseId,
        gender_category: entry.genderCategory,
        event_ids: entry.eventIds,
        event_names: eventNames,
        squad_role: entry.squadRole ?? null,
        approved: entry.approved,
        is_demo: Boolean(entry.isDemo),
        points_contributed: pointsContributed,
        medals_gold: gold,
        medals_silver: silver,
        medals_bronze: bronze,
        total_medals: gold + silver + bronze,
        best_position: bestPosition,
        events_competed_count: matchingResults.length,
        results_summary: summaryParts.join(' · '),
        updated_at: nowIso,
      };
    });

  // Sort students by points_contributed DESC -> gold DESC -> silver DESC -> bronze DESC -> best_position ASC -> display_name ASC
  const sortedStudents = [...unrankedStudents].sort((a, b) => {
    if (b.points_contributed !== a.points_contributed) {
      return b.points_contributed - a.points_contributed;
    }
    if (b.medals_gold !== a.medals_gold) return b.medals_gold - a.medals_gold;
    if (b.medals_silver !== a.medals_silver) {
      return b.medals_silver - a.medals_silver;
    }
    if (b.medals_bronze !== a.medals_bronze) {
      return b.medals_bronze - a.medals_bronze;
    }
    const posA = a.best_position ?? Infinity;
    const posB = b.best_position ?? Infinity;
    if (posA !== posB) return posA - posB;
    return a.display_name.localeCompare(b.display_name);
  });

  const studentRankings: StudentRankingRecord[] = [];
  for (let i = 0; i < sortedStudents.length; i += 1) {
    const curr = sortedStudents[i];
    let rank = i + 1;
    if (i > 0) {
      const prev = studentRankings[i - 1];
      if (
        curr.points_contributed === prev.points_contributed &&
        curr.medals_gold === prev.medals_gold &&
        curr.medals_silver === prev.medals_silver &&
        curr.medals_bronze === prev.medals_bronze &&
        curr.best_position === prev.best_position
      ) {
        rank = prev.student_rank;
      }
    }
    studentRankings.push({
      ...curr,
      student_rank: rank,
    });
  }

  // 3. Build HouseStandingRecord[]
  const officialStandings = computeStandings(
    houses,
    events,
    results,
    scoringConfig,
    { includeDemo: false },
  );
  const medalRankByHouse = new Map<HouseId, number>(
    officialStandings.medalTable.map((m) => [m.houseId, m.rank]),
  );

  const houseStandings: HouseStandingRecord[] =
    officialStandings.championshipTable.map((row) => ({
      house_id: row.houseId,
      house_name: row.houseName,
      championship_rank: row.rank,
      medal_rank: medalRankByHouse.get(row.houseId) ?? row.rank,
      total_points: row.totalPoints,
      individual_points: row.breakdown.individual,
      badminton_points: row.breakdown.badminton,
      relay_points: row.breakdown.relay,
      team_points: row.breakdown.team,
      gold: row.gold,
      silver: row.silver,
      bronze: row.bronze,
      total_medals: row.totalMedals,
      scoring_results_count: row.scoringResultsCount,
      updated_at: nowIso,
    }));

  return {
    studentRankings,
    eventRankings,
    houseStandings,
  };
}
