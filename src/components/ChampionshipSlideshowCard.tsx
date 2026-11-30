import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Camera,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { getHouseThemePalette } from '../domain/houseThemeEngine';
import { formatPoints } from '../domain/scoringEngine';
import {
  buildChampionshipSlideshowDeck,
  type SlideshowFilterMode,
} from '../domain/slideshowEngine';
import type { HouseId, PublicBootstrapPayload } from '../domain/types';
import { HouseCrest } from './HouseCrest';

interface ChampionshipSlideshowCardProps {
  data: PublicBootstrapPayload;
  countdownPrimary: string;
  countdownDetail: string;
  freshnessFormatted: string;
  activeThemeHouseId?: HouseId | null;
  onSelectHouse?: (houseId: HouseId) => void;
  onNavigateStandings?: () => void;
}

const SLIDE_INTERVAL_MS = 5500;

export function ChampionshipSlideshowCard({
  data,
  countdownPrimary,
  countdownDetail,
  freshnessFormatted,
  activeThemeHouseId,
  onSelectHouse,
  onNavigateStandings,
}: ChampionshipSlideshowCardProps) {
  const [filterMode, setFilterMode] = useState<SlideshowFilterMode>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  const activeHouseTheme = activeThemeHouseId
    ? getHouseThemePalette(activeThemeHouseId)
    : null;

  const deck = useMemo(
    () =>
      buildChampionshipSlideshowDeck(
        {
          houses: data.houses,
          standings: data.standings,
          events: data.events,
          entries: data.entries,
          publishedResults: data.publishedResults,
          mediaStories: data.mediaStories,
        },
        filterMode,
      ),
    [
      data.houses,
      data.standings,
      data.events,
      data.entries,
      data.publishedResults,
      data.mediaStories,
      filterMode,
    ],
  );

  const safeIndex = deck.length > 0 ? currentIndex % deck.length : 0;
  const activeSlide = deck[safeIndex];

  useEffect(() => {
    setCurrentIndex(0);
  }, [filterMode]);

  useEffect(() => {
    if (!isPlaying || deck.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % deck.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, deck.length]);

  const handlePrev = () => {
    if (deck.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + deck.length) % deck.length);
  };

  const handleNext = () => {
    if (deck.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % deck.length);
  };

  const uploadedPhotosCount = data.mediaStories.filter(
    (m) =>
      m.status === 'published' &&
      m.consentVerified &&
      m.featuredInSlideshow !== false,
  ).length;

  return (
    <div
      data-testid="championship-slideshow-card"
      className="lg:col-span-5 flex flex-col justify-between border rounded-xl p-5 sm:p-6 transition-colors duration-500 shadow-xs"
      style={{
        backgroundColor: activeHouseTheme
          ? activeHouseTheme.cardTintHex
          : '#F8F7F4',
        borderColor: activeHouseTheme
          ? activeHouseTheme.borderHex
          : '#d6d3cd',
      }}
    >
      <div className="space-y-4">
        {/* Top Championship Status Header */}
        <div className="flex items-baseline justify-between gap-4 border-b border-stone-200 pb-3.5">
          <div>
            <p className="text-xs text-stone-500 font-medium">
              Championship Status · Live Slideshow
            </p>
            <p className="font-display text-2xl font-bold text-[#141413] mt-0.5">
              {countdownPrimary}
            </p>
            <p className="text-xs text-stone-600 mt-0.5">{countdownDetail}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-stone-500">Approved Results</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#141413]">
              {data.standings.totalApprovedPublishedResults}
            </p>
          </div>
        </div>

        {/* Slideshow Filter Tabs + Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Championship slideshow views"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E5E0D8] border border-stone-300 rounded-lg"
          >
            {(
              [
                { id: 'all', label: `All (${deck.length})` },
                { id: 'leaderboard', label: 'Points Table' },
                { id: 'teams', label: 'Team-Wise (4)' },
                {
                  id: 'achievements',
                  label: `Winners & Photos (${uploadedPhotosCount})`,
                },
              ] as const
            ).map((tab) => {
              const isSelected = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#141413] text-white shadow-2xs'
                      : 'text-[#141413] hover:bg-white/80'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {deck.length > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
                title={isPlaying ? 'Pause auto-slide' : 'Auto-slide every 5.5s'}
                className="p-1.5 rounded-md border border-stone-400 bg-white text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous slide"
                className="p-1.5 rounded-md border border-stone-400 bg-white text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next slide"
                className="p-1.5 rounded-md border border-stone-400 bg-white text-[#141413] hover:bg-[#141413] hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Active Slide Viewport */}
        {activeSlide?.kind === 'leaderboard' && (
          <div
            data-testid="slide-leaderboard"
            className="space-y-2.5 transition-all duration-300"
          >
            <div className="flex items-center justify-between text-xs text-stone-600">
              <span className="font-semibold text-[#141413]">
                Overall House Championship (Points)
              </span>
              <span className="font-mono">
                {data.settings.standingsFinalised
                  ? 'Official Final'
                  : 'Provisional'}
              </span>
            </div>

            {activeSlide.championshipTable.map((row) => {
              const house = data.houses.find((h) => h.id === row.houseId)!;
              const isSelectedHouse = activeThemeHouseId === house.id;
              return (
                <button
                  key={row.houseId}
                  type="button"
                  onClick={() => onSelectHouse?.(house.id)}
                  className="w-full text-left flex items-center justify-between py-2.5 px-3 bg-white border rounded-lg transition-all hover:shadow-xs cursor-pointer"
                  style={{
                    borderColor: isSelectedHouse
                      ? getHouseThemePalette(house.id).primaryHex
                      : 'rgba(214, 211, 205, 0.95)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-bold text-stone-600 w-5">
                      {row.isJointRank ? `=${row.rank}` : `#${row.rank}`}
                    </span>
                    <HouseCrest house={house} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#141413] truncate">
                        {row.houseName}
                      </p>
                      <p className="text-xs text-stone-500">
                        {row.group} · {row.colourName}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums text-base font-bold text-[#141413]">
                      {formatPoints(row.totalPoints)}{' '}
                      <span className="text-xs font-normal text-stone-500">
                        pts
                      </span>
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-stone-500">
                      G {row.gold} · S {row.silver} · B {row.bronze}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {activeSlide?.kind === 'house-spotlight' && (
          <div
            data-testid={`slide-house-${activeSlide.house.id}`}
            className="rounded-xl border bg-white overflow-hidden transition-all duration-300"
            style={{
              borderColor: getHouseThemePalette(activeSlide.house.id).borderHex,
            }}
          >
            {/* House Banner Header */}
            <div
              className="p-4 flex items-center justify-between gap-3"
              style={{
                backgroundColor: getHouseThemePalette(activeSlide.house.id)
                  .primaryHex,
                color: getHouseThemePalette(activeSlide.house.id).accentTextHex,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <HouseCrest house={activeSlide.house} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-[10px] font-mono uppercase font-bold rounded bg-black/25 text-white">
                      {activeSlide.standing.isJointRank
                        ? `Rank =${activeSlide.standing.rank}`
                        : `Rank #${activeSlide.standing.rank}`}
                    </span>
                    <span className="text-xs opacity-90 font-mono">
                      {activeSlide.house.group} · {activeSlide.house.colourName}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-bold tracking-tight truncate mt-0.5">
                    {activeSlide.house.name}
                  </h3>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="font-mono tabular-nums text-2xl font-bold leading-none">
                  {formatPoints(activeSlide.standing.totalPoints)}
                </p>
                <p className="text-[11px] font-mono uppercase opacity-85 mt-0.5">
                  Total Points
                </p>
              </div>
            </div>

            {/* Category Breakdown & Medal Tally */}
            <div className="p-4 space-y-3.5">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[#F8F7F4] border border-stone-200">
                  <p className="text-[10px] font-mono uppercase text-stone-500">
                    Individual
                  </p>
                  <p className="font-mono font-bold text-sm text-[#141413] mt-0.5">
                    {formatPoints(activeSlide.standing.breakdown.individual)}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-[#F8F7F4] border border-stone-200">
                  <p className="text-[10px] font-mono uppercase text-stone-500">
                    Badminton
                  </p>
                  <p className="font-mono font-bold text-sm text-[#141413] mt-0.5">
                    {formatPoints(activeSlide.standing.breakdown.badminton)}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-[#F8F7F4] border border-stone-200">
                  <p className="text-[10px] font-mono uppercase text-stone-500">
                    Relays
                  </p>
                  <p className="font-mono font-bold text-sm text-[#141413] mt-0.5">
                    {formatPoints(activeSlide.standing.breakdown.relay)}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-[#F8F7F4] border border-stone-200">
                  <p className="text-[10px] font-mono uppercase text-stone-500">
                    Team Sports
                  </p>
                  <p className="font-mono font-bold text-sm text-[#141413] mt-0.5">
                    {formatPoints(activeSlide.standing.breakdown.team)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <span className="font-mono font-semibold text-[#141413]">
                  Medals: {activeSlide.standing.gold} Gold ·{' '}
                  {activeSlide.standing.silver} Silver ·{' '}
                  {activeSlide.standing.bronze} Bronze
                </span>
                <span className="text-stone-600 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {activeSlide.registeredStudentsCount} Athletes ·{' '}
                  {activeSlide.eventsEnteredCount} Events
                </span>
              </div>

              {/* Latest Admin-Uploaded House Achievement Photo if present */}
              {activeSlide.latestHousePhoto &&
                activeSlide.latestHousePhoto.imageUrl && (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#F8F7F4] border border-stone-200">
                    <img
                      src={activeSlide.latestHousePhoto.imageUrl}
                      alt={activeSlide.latestHousePhoto.title}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-md object-cover shrink-0 border border-stone-300"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-mono uppercase font-bold text-amber-800 truncate">
                        {activeSlide.latestHousePhoto.achievementBadge ||
                          'House Achievement Photo'}
                      </p>
                      <p className="text-xs font-bold text-[#141413] truncate">
                        {activeSlide.latestHousePhoto.studentName ||
                          activeSlide.latestHousePhoto.title}
                      </p>
                      <p className="text-[11px] text-stone-600 truncate">
                        {activeSlide.latestHousePhoto.eventName ||
                          activeSlide.latestHousePhoto.caption}
                      </p>
                    </div>
                  </div>
                )}

              {/* Prize Winners or Registered Squad */}
              <div className="p-3 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-1.5">
                <p className="text-[11px] font-mono uppercase font-bold text-stone-600 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-700" />
                  {activeSlide.prizeWinners.length > 0
                    ? 'Verified Prize Winners & Scorers'
                    : 'Registered House Squad Roster'}
                </p>
                {activeSlide.prizeWinners.length > 0 ? (
                  <ul className="space-y-1 text-xs">
                    {activeSlide.prizeWinners.map((w, idx) => (
                      <li
                        key={`${w.studentOrTeamName}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-[#141413] truncate">
                          {w.position ? `#${w.position} ` : ''}
                          {w.studentOrTeamName}
                        </span>
                        <span className="text-stone-600 font-mono text-[11px] truncate">
                          {w.eventName} ({w.performance})
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : activeSlide.featuredSquadMembers.length > 0 ? (
                  <p className="text-xs text-stone-700">
                    {activeSlide.featuredSquadMembers.join(' · ')}
                  </p>
                ) : (
                  <p className="text-xs text-stone-500">
                    Official prize winners appear here as event results are
                    published.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectHouse?.(activeSlide.house.id)}
                  className="w-full py-2 px-3 text-xs font-bold rounded-md text-white transition-colors cursor-pointer"
                  style={{
                    backgroundColor: getHouseThemePalette(activeSlide.house.id)
                      .primaryHex,
                  }}
                >
                  Open {activeSlide.house.name} Profile & Activate Theme
                </button>
              </div>
            </div>
          </div>
        )}

        {activeSlide?.kind === 'achievement-photo' && (
          <div
            data-testid={`slide-achievement-${activeSlide.story.id}`}
            className="rounded-xl border border-stone-300 bg-white overflow-hidden transition-all duration-300"
          >
            {/* Visual Photo / Achievement Spotlight Frame */}
            <div className="relative aspect-[16/9] w-full bg-[#141413] overflow-hidden flex items-center justify-center">
              {activeSlide.story.imageUrl ? (
                <img
                  src={activeSlide.story.imageUrl}
                  alt={activeSlide.story.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full p-5 flex flex-col justify-between text-white"
                  style={{
                    background: activeSlide.house
                      ? `linear-gradient(135deg, ${
                          getHouseThemePalette(activeSlide.house.id).primaryHex
                        } 0%, #141413 100%)`
                      : 'linear-gradient(135deg, #1B2A4A 0%, #141413 100%)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono uppercase font-bold bg-white/15 text-white">
                      <Award className="w-3.5 h-3.5 text-amber-300" />
                      {activeSlide.badgeDisplay}
                    </span>
                    {activeSlide.house && (
                      <HouseCrest house={activeSlide.house} size="sm" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-mono uppercase text-amber-300">
                      {activeSlide.eventDisplay}
                    </p>
                    <p className="font-display text-2xl font-bold leading-tight">
                      {activeSlide.studentDisplay}
                    </p>
                  </div>
                </div>
              )}

              {/* Top Overlay Badges when photo exists */}
              {activeSlide.story.imageUrl && (
                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono uppercase font-bold bg-[#141413]/85 text-amber-300 backdrop-blur-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    {activeSlide.badgeDisplay}
                  </span>
                  {activeSlide.house && (
                    <span
                      className="px-2.5 py-1 rounded-md text-[11px] font-mono uppercase font-bold text-white shadow-xs"
                      style={{
                        backgroundColor: getHouseThemePalette(
                          activeSlide.house.id,
                        ).primaryHex,
                      }}
                    >
                      {activeSlide.house.name}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Prize Winner & Achievement Details */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase font-bold text-amber-800">
                    {activeSlide.eventDisplay}
                    {activeSlide.story.studentName
                      ? ` · Winner: ${activeSlide.story.studentName}`
                      : ''}
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#141413] leading-snug mt-0.5">
                    {activeSlide.story.title}
                  </h3>
                </div>
                {activeSlide.houseStanding && (
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-bold text-[#141413]">
                      {formatPoints(activeSlide.houseStanding.totalPoints)} pts
                    </p>
                    <p className="text-[10px] font-mono text-stone-500">
                      {activeSlide.houseStanding.houseName}
                    </p>
                  </div>
                )}
              </div>

              <p className="text-xs text-stone-600 leading-relaxed line-clamp-2">
                {activeSlide.story.caption}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-stone-500 border-t border-stone-200">
                <span className="flex items-center gap-1 font-mono">
                  <Camera className="w-3.5 h-3.5" />
                  {activeSlide.story.credit || 'Admin Achievement Upload'}
                </span>
                {activeSlide.house ? (
                  <button
                    type="button"
                    onClick={() => onSelectHouse?.(activeSlide.house!.id)}
                    className="font-bold text-[#141413] hover:underline cursor-pointer"
                  >
                    View {activeSlide.house.name} House →
                  </button>
                ) : (
                  onNavigateStandings && (
                    <button
                      type="button"
                      onClick={onNavigateStandings}
                      className="font-bold text-[#141413] hover:underline cursor-pointer"
                    >
                      Full Standings →
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* Slide Progress Dots */}
        {deck.length > 1 && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {deck.map((slide, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Go to slide ${idx + 1}: ${slide.label}`}
                    title={slide.label}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      isCurrent
                        ? 'w-6 bg-[#141413]'
                        : 'w-2 bg-stone-400 hover:bg-stone-600'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-mono text-stone-600 shrink-0">
              {safeIndex + 1} / {deck.length} · {activeSlide?.label}
            </span>
          </div>
        )}
      </div>

      {/* Footer Metadata */}
      <div className="pt-3 mt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
        <span>Source kit v{data.settings.version} · Scoring v2.0</span>
        <span className="font-mono">Refreshed {freshnessFormatted}</span>
      </div>
    </div>
  );
}
