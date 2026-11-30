import { useCallback, useEffect, useState } from 'react';
import { getHouseThemePalette } from './domain/houseThemeEngine';
import { apiClient } from './services/apiClient';
import type {
  AuthSessionUser,
  HouseId,
  PublicBootstrapPayload,
  SportEvent,
} from './domain/types';
import { LayoutHeader, type NavTab } from './components/LayoutHeader';
import { EventDetailModal } from './components/EventDetailModal';
import { HouseIdentityModal } from './components/HouseIdentityModal';
import { HomeView } from './views/HomeView';
import { EventsFixturesView } from './views/EventsFixturesView';
import { StandingsView } from './views/StandingsView';
import { ScheduleVenuesView } from './views/ScheduleVenuesView';
import { UpdatesGuideView } from './views/UpdatesGuideView';
import { StaffPortalView } from './views/StaffPortalView';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [publicData, setPublicData] = useState<PublicBootstrapPayload | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Selected event modal
  const [selectedEvent, setSelectedEvent] = useState<SportEvent | null>(null);

  // Active House Theme & Selected House Identity Modal
  const [activeThemeHouseId, setActiveThemeHouseId] =
    useState<HouseId | null>(null);
  const [selectedModalHouseId, setSelectedModalHouseId] =
    useState<HouseId | null>(null);
  const [themeTransitionKey, setThemeTransitionKey] = useState(0);

  const activeHouseTheme = activeThemeHouseId
    ? getHouseThemePalette(activeThemeHouseId)
    : null;

  useEffect(() => {
    const root = document.documentElement;
    if (activeHouseTheme) {
      root.style.setProperty('--house-primary', activeHouseTheme.primaryHex);
      root.style.setProperty(
        '--house-primary-hover',
        activeHouseTheme.primaryHoverHex,
      );
      root.style.setProperty(
        '--house-accent-text',
        activeHouseTheme.accentTextHex,
      );
      root.style.setProperty('--house-page-bg', activeHouseTheme.pageBgHex);
      root.style.setProperty('--house-header-bg', activeHouseTheme.headerBgHex);
      root.style.setProperty('--house-card-tint', activeHouseTheme.cardTintHex);
      root.style.setProperty('--house-border', activeHouseTheme.borderHex);
    } else {
      root.style.setProperty('--house-primary', '#1b2a4a');
      root.style.setProperty('--house-primary-hover', '#14203a');
      root.style.setProperty('--house-accent-text', '#ffffff');
      root.style.setProperty('--house-page-bg', '#f8f7f4');
      root.style.setProperty('--house-header-bg', '#f8f7f4');
      root.style.setProperty('--house-card-tint', '#f8f7f4');
      root.style.setProperty('--house-border', '#e7e5e4');
    }
  }, [activeHouseTheme]);

  const handleSelectHouse = (houseId: HouseId) => {
    setActiveThemeHouseId(houseId);
    setSelectedModalHouseId(houseId);
    setThemeTransitionKey((k) => k + 1);
  };

  const handleResetHouseTheme = () => {
    setActiveThemeHouseId(null);
    setThemeTransitionKey((k) => k + 1);
  };

  // Public login-free Personal Planner bookmarks (no credentials stored here)
  const [followedEventIds, setFollowedEventIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('invictus_planner_events');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === 'string');
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
    return [];
  });

  // Staff Bearer session held strictly in React memory (never persisted in storage)
  const [staffToken, setStaffToken] = useState<string | null>(null);
  const [staffUser, setStaffUser] = useState<AuthSessionUser | null>(null);

  const fetchPublicData = useCallback(async () => {
    try {
      const payload = await apiClient.fetchPublicBootstrap();
      setPublicData(payload);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load championship data.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicData();
  }, [fetchPublicData]);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const handleToggleFollow = (eventId: string) => {
    setFollowedEventIds((prev) => {
      const next = prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId];
      try {
        window.localStorage.setItem(
          'invictus_planner_events',
          JSON.stringify(next),
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  return (
    <div
      className="min-h-screen flex flex-col text-[#141413] transition-colors duration-500 relative"
      style={{
        backgroundColor: activeHouseTheme
          ? activeHouseTheme.pageBgHex
          : '#F8F7F4',
      }}
    >
      {/* Animated Full-Viewport Theme Transition Sweep */}
      {themeTransitionKey > 0 && (
        <div
          key={themeTransitionKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 animate-house-theme-sweep"
          style={{
            background: activeHouseTheme
              ? `radial-gradient(circle at 50% 35%, ${activeHouseTheme.rippleHex} 0%, transparent 72%)`
              : 'radial-gradient(circle at 50% 35%, #1B2A4A 0%, transparent 72%)',
          }}
        />
      )}

      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <LayoutHeader
        activeTab={activeTab}
        onNavigate={handleNavigate}
        staffUser={staffUser}
        activeHouseTheme={activeHouseTheme}
        onResetHouseTheme={handleResetHouseTheme}
        onOpenHouseProfile={() => {
          if (activeThemeHouseId) {
            setSelectedModalHouseId(activeThemeHouseId);
          }
        }}
      />

      <main className="flex-1">
        {loading && !publicData ? (
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
            <div className="h-10 w-72 bg-stone-200 rounded animate-pulse" />
            <div className="h-40 w-full bg-stone-200/70 rounded-xl animate-pulse" />
          </div>
        ) : loadError && !publicData ? (
          <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
            <h1 className="font-display text-3xl font-bold text-[#141413]">
              Unable to Load Invictus 2.0 Portal
            </h1>
            <p className="text-sm text-stone-600">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchPublicData()}
              className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : publicData ? (
          <>
            {activeTab === 'overview' && (
              <HomeView
                data={publicData}
                onNavigate={handleNavigate}
                onSelectEvent={setSelectedEvent}
                activeThemeHouseId={activeThemeHouseId}
                onSelectHouse={handleSelectHouse}
                onResetHouseTheme={handleResetHouseTheme}
                onRefresh={fetchPublicData}
              />
            )}

            {activeTab === 'events' && (
              <EventsFixturesView
                data={publicData}
                followedEventIds={followedEventIds}
                onToggleFollow={handleToggleFollow}
                onSelectEvent={setSelectedEvent}
              />
            )}

            {activeTab === 'standings' && <StandingsView data={publicData} />}

            {activeTab === 'schedule' && (
              <ScheduleVenuesView
                data={publicData}
                followedEventIds={followedEventIds}
                onToggleFollow={handleToggleFollow}
                onSelectEvent={setSelectedEvent}
              />
            )}

            {activeTab === 'updates' && <UpdatesGuideView data={publicData} />}

            {activeTab === 'staff' && (
              <StaffPortalView
                token={staffToken}
                staffUser={staffUser}
                houses={publicData.houses}
                onSignedIn={(tok, usr) => {
                  setStaffToken(tok);
                  setStaffUser(usr);
                }}
                onSignOut={() => {
                  setStaffToken(null);
                  setStaffUser(null);
                }}
                onPublicDataChanged={fetchPublicData}
              />
            )}

            <EventDetailModal
              event={selectedEvent}
              venues={publicData.venues}
              houses={publicData.houses}
              entries={publicData.entries}
              publishedResults={publicData.publishedResults}
              scoringConfig={publicData.scoringConfig}
              isFollowed={
                selectedEvent
                  ? followedEventIds.includes(selectedEvent.event_id)
                  : false
              }
              onToggleFollow={handleToggleFollow}
              onClose={() => setSelectedEvent(null)}
            />

            <HouseIdentityModal
              houseId={selectedModalHouseId}
              data={publicData}
              activeThemeHouseId={activeThemeHouseId}
              onSelectHouse={handleSelectHouse}
              onResetTheme={handleResetHouseTheme}
              onSelectEvent={setSelectedEvent}
              onClose={() => setSelectedModalHouseId(null)}
            />
          </>
        ) : null}
      </main>

      <footer
        className="border-t transition-colors duration-500"
        style={{
          backgroundColor: activeHouseTheme
            ? activeHouseTheme.headerBgHex
            : '#FFFFFF',
          borderColor: activeHouseTheme
            ? activeHouseTheme.borderHex
            : '#e7e5e4',
        }}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-600">
          <div>
            <p className="font-semibold text-[#141413]">
              Invictus 2.0 — Sports Day 2026
            </p>
            <p className="mt-0.5">
              Official Houses: PATRIOT · EMIZANO · ROZARIO · CATALONIA ·
              Confirmed Scoring Scheme v2.0
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('standings')}
              className="hover:text-[#141413] hover:underline cursor-pointer"
            >
              Scoring Rules v2.0
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('schedule')}
              className="hover:text-[#141413] hover:underline cursor-pointer"
            >
              Kalpetta Venue Guide
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('updates')}
              className="hover:text-[#141413] hover:underline cursor-pointer"
            >
              Architecture & Feed
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
