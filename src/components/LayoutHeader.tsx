import { useState } from 'react';
import { Menu, RotateCcw, X } from 'lucide-react';
import type { HouseThemePalette } from '../domain/houseThemeEngine';
import type { AuthSessionUser } from '../domain/types';

export type NavTab =
  | 'overview'
  | 'events'
  | 'standings'
  | 'schedule'
  | 'updates'
  | 'staff';

interface LayoutHeaderProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  staffUser: AuthSessionUser | null;
  activeHouseTheme?: HouseThemePalette | null;
  onResetHouseTheme?: () => void;
  onOpenHouseProfile?: () => void;
}

const PRIMARY_LINKS: Array<{ id: NavTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'events', label: 'Events' },
  { id: 'standings', label: 'Standings' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'updates', label: 'Updates' },
];

export function LayoutHeader({
  activeTab,
  onNavigate,
  staffUser,
  activeHouseTheme,
  onResetHouseTheme,
  onOpenHouseProfile,
}: LayoutHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (tab: NavTab) => {
    onNavigate(tab);
    setMobileOpen(false);
  };

  return (
    <header
      className="sticky top-0 z-40 backdrop-blur-sm border-b transition-colors duration-500"
      style={{
        backgroundColor: activeHouseTheme
          ? activeHouseTheme.headerBgHex
          : 'rgba(248, 247, 244, 0.95)',
        borderColor: activeHouseTheme
          ? activeHouseTheme.borderHex
          : 'rgba(231, 229, 228, 0.9)',
      }}
    >
      {/* Top 3px House Theme Accent Bar when a house theme is active */}
      {activeHouseTheme && (
        <div
          className="h-1 w-full transition-colors duration-500"
          style={{ backgroundColor: activeHouseTheme.primaryHex }}
        />
      )}

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="font-display text-2xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B2A4A] cursor-pointer"
          >
            INVICTUS 2.0
          </button>

          {activeHouseTheme && (
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-all duration-300"
              style={{
                backgroundColor: activeHouseTheme.cardTintHex,
                borderColor: activeHouseTheme.borderHex,
                color: '#141413',
              }}
            >
              <button
                type="button"
                onClick={onOpenHouseProfile}
                className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs border border-black/20"
                  style={{ backgroundColor: activeHouseTheme.primaryHex }}
                />
                <span>{activeHouseTheme.houseName} Theme</span>
              </button>
              {onResetHouseTheme && (
                <button
                  type="button"
                  onClick={onResetHouseTheme}
                  title="Reset to default championship theme"
                  aria-label="Reset to default championship theme"
                  className="ml-1 pl-1.5 border-l border-stone-300 text-stone-600 hover:text-[#141413] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {PRIMARY_LINKS.map((link) => {
            const active = activeTab === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => handleSelect(link.id)}
                aria-current={active ? 'page' : undefined}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B2A4A] ${
                  active
                    ? 'text-[#141413]'
                    : 'text-stone-600 border-transparent hover:text-[#141413] hover:border-stone-300'
                }`}
                style={
                  active
                    ? {
                        borderColor: activeHouseTheme
                          ? activeHouseTheme.primaryHex
                          : '#1B2A4A',
                      }
                    : undefined
                }
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('staff')}
            className="px-4 py-2 text-sm font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A]"
            style={{
              backgroundColor:
                activeTab === 'staff'
                  ? '#141413'
                  : activeHouseTheme
                    ? activeHouseTheme.primaryHex
                    : '#1B2A4A',
              color:
                activeTab === 'staff'
                  ? '#FFFFFF'
                  : activeHouseTheme
                    ? activeHouseTheme.accentTextHex
                    : '#FFFFFF',
            }}
          >
            {staffUser
              ? `${staffUser.role[0].toUpperCase()}${staffUser.role.slice(1)} Desk`
              : 'Staff Portal'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-stone-300 text-stone-700 hover:bg-stone-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-stone-200 bg-white px-4 py-3 space-y-1"
        >
          {activeHouseTheme && (
            <div className="flex items-center justify-between px-3 py-2 mb-2 rounded-md border text-xs"
              style={{
                backgroundColor: activeHouseTheme.cardTintHex,
                borderColor: activeHouseTheme.borderHex,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenHouseProfile?.();
                }}
                className="font-semibold text-[#141413] flex items-center gap-1.5"
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: activeHouseTheme.primaryHex }}
                />
                {activeHouseTheme.houseName} Theme Active
              </button>
              {onResetHouseTheme && (
                <button
                  type="button"
                  onClick={() => {
                    onResetHouseTheme();
                    setMobileOpen(false);
                  }}
                  className="text-stone-600 underline"
                >
                  Reset
                </button>
              )}
            </div>
          )}
          {PRIMARY_LINKS.map((link) => {
            const active = activeTab === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => handleSelect(link.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full text-left px-3 py-3 text-sm font-medium rounded-md transition-colors ${
                  active
                    ? 'bg-stone-100 text-[#141413] font-semibold'
                    : 'text-stone-700 hover:bg-stone-50'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
