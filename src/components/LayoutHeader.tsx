import { useState } from 'react';
import { Menu, X } from 'lucide-react';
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
}: LayoutHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (tab: NavTab) => {
    onNavigate(tab);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-sm border-b border-stone-200/90">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="font-display text-2xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B2A4A] cursor-pointer"
        >
          INVICTUS 2.0
        </button>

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
                    ? 'border-[#1B2A4A] text-[#141413]'
                    : 'text-stone-600 border-transparent hover:text-[#141413] hover:border-stone-300'
                }`}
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
            className={`px-4 py-2 text-sm font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A] ${
              activeTab === 'staff'
                ? 'bg-[#141413] text-white'
                : 'bg-[#1B2A4A] text-white hover:bg-[#14203A]'
            }`}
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
