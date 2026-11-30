export type HouseId = 'group-a' | 'group-b' | 'group-c' | 'group-d';
export type HouseCode = 'A' | 'B' | 'C' | 'D';
export type HouseName = 'PATRIOT' | 'EMIZANO' | 'ROZARIO' | 'CATALONIA';

export type GenderCategory = 'Boys' | 'Girls' | 'Mixed';
export type EventCategory = 'Athletics' | 'Team Sports';
export type ScoringCategory = 'individual' | 'relay' | 'team' | 'badminton';
export type EventStatus = 'scheduled' | 'live' | 'completed' | 'canceled';

export type ResultStatus =
  | 'FINISHED'
  | 'DNS'
  | 'DNF'
  | 'DQ'
  | 'WITHDRAWN'
  | 'UNRANKED';

export type WorkflowStatus =
  | 'draft'
  | 'submitted'
  | 'verified'
  | 'published'
  | 'rejected';

export type MedalAward = 'gold' | 'silver' | 'bronze' | 'none';

export type StaffRole = 'admin' | 'organiser' | 'judge';

export interface House {
  id: HouseId;
  code: HouseCode;
  group: string;
  name: HouseName;
  colourName: string;
  brandHex: string;
  accentTextHex: string;
  surfaceTintHex: string;
  logoAsset: string;
  motto?: string | null;
}

export interface Venue {
  id: string;
  name: string;
  alsoKnownAs: string[];
  city: string;
  district: string;
  state: string;
  country: string;
  addressForDirections: string;
  venueStatus: string;
  sourceNote: string;
  facilities: string[];
  accessibilityNotes: string;
}

export interface SportEvent {
  event_id: string;
  event_name: string;
  displayName?: string;
  gender_group: GenderCategory;
  category: EventCategory;
  subcategory: string;
  competitionFormat: string;
  scoring_category: ScoringCategory;
  scored: boolean;
  status: EventStatus;
  date: string;
  venueId: string | null;
  startTime: string | null;
  minParticipants: number | null;
  maxParticipants: number | null;
  teamRosterMin?: number | null;
  teamRosterMax?: number | null;
  maxSubstitutesPerGender?: number | null;
  sourceNote: string | null;
  limitScope?: string | null;
  formatClarificationNeeded?: string | null;
  distanceMetres?: number | null;
  publicationStatus: string;
}

export interface ScheduleDay {
  id: string;
  date: string;
  label: string;
  events: string[];
  venueId: string | null;
  venueStatus: string;
  startTime: string | null;
  endTime: string | null;
}

export interface AthleteEntry {
  id: string;
  displayName: string;
  houseId: HouseId;
  genderCategory: GenderCategory;
  eventIds: string[];
  squadRole?: string;
  eligibilityFlag?: string | null;
  isDemo: boolean;
  approved: boolean;
}

export interface ResultRevisionEntry {
  revision: number;
  action:
    | 'entered'
    | 'submitted'
    | 'verified'
    | 'published'
    | 'rejected'
    | 'corrected'
    | 'unpublished';
  byRole: StaffRole;
  byName: string;
  at: string;
  reason?: string;
  previousPosition?: number | null;
  previousPerformance?: string | null;
  previousMedal?: MedalAward;
  previousResultStatus?: ResultStatus;
}

export interface EventResult {
  result_id: string;
  event_id: string;
  house_id: HouseId;
  participant_id?: string | null;
  competitor_or_team: string;
  position: number | null;
  performance: string;
  result_type: 'time' | 'distance' | 'height' | 'score' | 'rank';
  result_status: ResultStatus;
  workflow_status: WorkflowStatus;
  approved: boolean;
  scoring_eligible: boolean;
  medal_award: MedalAward;
  revision: number;
  approved_at: string | null;
  approved_by?: string | null;
  notes?: string | null;
  rejection_reason?: string | null;
  isDemo: boolean;
  reviewHistory: ResultRevisionEntry[];
}

export type FixtureRound = 'semifinal' | 'third_place' | 'final';

export interface BracketFixture {
  match_id: string;
  sport: 'football' | 'cricket';
  event_id: string;
  round: FixtureRound;
  display_order: number;
  home_source: string;
  away_source: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  venue: string | null;
  status: 'scheduled' | 'live' | 'completed';
  winner_house_id: HouseId | null;
  home_score: string | null;
  away_score: string | null;
  approved: boolean;
  notes?: string | null;
}

export interface ResolvedFixture extends BracketFixture {
  homeHouseId: HouseId | null;
  awayHouseId: HouseId | null;
  homeDisplayName: string;
  awayDisplayName: string;
}

export interface Announcement {
  id: string;
  headline: string;
  body: string;
  category: 'official' | 'schedule' | 'result' | 'ceremony' | 'demo';
  status: 'draft' | 'approved' | 'published' | 'archived';
  isDemo: boolean;
  publishedAt: string | null;
  revision: number;
  authorRole: StaffRole;
}

export interface MediaStory {
  id: string;
  title: string;
  caption: string;
  collection: 'current' | 'archive';
  editionYear: number;
  editionLabel: string;
  category: 'Athletics' | 'Team Sports' | 'Ceremonies' | 'House Spirit' | 'Archive Highlight';
  houseId?: HouseId | null;
  imageUrl: string | null;
  credit?: string | null;
  consentVerified: boolean;
  status: 'draft' | 'published' | 'archived';
  isDemo: boolean;
  publishedAt: string | null;
  uploadedByRole?: StaffRole;
  uploadedAt?: string;
  studentName?: string | null;
  achievementBadge?: string | null;
  eventName?: string | null;
  featuredInSlideshow?: boolean;
}

export interface ArchiveEditionRecord {
  id: string;
  editionName: string;
  year: number;
  championHouse: string;
  runnerUpHouse?: string | null;
  highlights: string;
  verified: boolean;
  isDemo: boolean;
  status: 'draft' | 'published';
}

export interface CommunityMessage {
  id: string;
  authorName: string;
  houseId: HouseId | null;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  moderatedBy?: string | null;
  moderatedAt?: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: StaffRole;
  actorName: string;
  action: string;
  entityType:
    | 'result'
    | 'fixture'
    | 'event'
    | 'entry'
    | 'announcement'
    | 'media'
    | 'archive'
    | 'community'
    | 'settings'
    | 'auth';
  entityId: string;
  summary: string;
  reason?: string;
  previousValue?: unknown;
  newValue?: unknown;
}

export interface EditionSettings {
  eventTitle: string;
  displayTitle: string;
  editionYear: number;
  collegeName: string | null;
  eventTheme: string | null;
  eventMotto: string | null;
  standingsFinalised: boolean;
  showDemoBanner: boolean;
  version: string;
  lastUpdated: string;
  dataFreshnessAt: string;
  timeZone: string;
  developerWebsiteDeadline: string;
  websiteDemonstrationDate: string;
  closingCeremonyDate: string;
  closingCeremonyVenueId: string;
  eventStartAt?: string;
  eventEndAt?: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  changes: string[];
  affectedFiles: string[];
  actionRequired: string;
}

export interface ScoringSchemeConfig {
  version: string;
  status: 'CONFIRMED';
  scoring: Record<ScoringCategory, Record<'1' | '2' | '3' | '4', number>>;
  unscoredStatuses: ResultStatus[];
}

export interface HousePointsBreakdown {
  individual: number;
  badminton: number;
  relay: number;
  team: number;
}

export interface HouseStanding {
  rank: number;
  isJointRank: boolean;
  houseId: HouseId;
  houseName: HouseName;
  group: string;
  colourName: string;
  brandHex: string;
  logoAsset: string;
  totalPoints: number;
  breakdown: HousePointsBreakdown;
  gold: number;
  silver: number;
  bronze: number;
  totalMedals: number;
  scoringResultsCount: number;
}

export interface EventScoreContribution {
  eventId: string;
  eventName: string;
  genderGroup: GenderCategory;
  scoringCategory: ScoringCategory;
  pointsByHouse: Record<HouseId, number>;
  resultCount: number;
}

export interface ComputedStandings {
  championshipTable: HouseStanding[];
  medalTable: HouseStanding[];
  eventBreakdowns: EventScoreContribution[];
  totalApprovedPublishedResults: number;
  calculatedAt: string;
}

export interface AuthSessionUser {
  role: StaffRole;
  displayName: string;
  assignedEventIds?: string[];
}

export interface PublicBootstrapPayload {
  settings: EditionSettings;
  houses: House[];
  venues: Venue[];
  schedule: ScheduleDay[];
  events: SportEvent[];
  fixtures: BracketFixture[];
  entries: AthleteEntry[];
  publishedResults: EventResult[];
  demoResults: EventResult[];
  announcements: Announcement[];
  mediaStories: MediaStory[];
  archiveEditions: ArchiveEditionRecord[];
  communityMessages: CommunityMessage[];
  changelog: ChangelogRelease[];
  scoringConfig: ScoringSchemeConfig;
  standings: ComputedStandings;
}
