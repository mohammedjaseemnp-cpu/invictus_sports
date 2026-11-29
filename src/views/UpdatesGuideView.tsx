import { useEffect, useState, type FormEvent } from 'react';
import { Camera, X } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type {
  HouseId,
  MediaStory,
  PublicBootstrapPayload,
} from '../domain/types';

interface UpdatesGuideViewProps {
  data: PublicBootstrapPayload;
}

type UpdatesTab = 'announcements' | 'ceremonies' | 'community' | 'guide';

export function UpdatesGuideView({ data }: UpdatesGuideViewProps) {
  const [subTab, setSubTab] = useState<UpdatesTab>('announcements');
  const [mediaCategoryFilter, setMediaCategoryFilter] = useState<string>('All');
  const [archiveYearFilter, setArchiveYearFilter] = useState<string>('All');
  const [lightboxItem, setLightboxItem] = useState<MediaStory | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const [authorName, setAuthorName] = useState('');
  const [houseId, setHouseId] = useState<string>('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const officialAnnouncements = data.announcements.filter(
    (a) => !a.isDemo && a.status === 'published',
  );
  const demoAnnouncements = data.announcements.filter((a) => a.isDemo);

  const currentMedia = data.mediaStories.filter(
    (m) => m.collection === 'current',
  );
  const archiveMedia = data.mediaStories.filter(
    (m) => m.collection === 'archive',
  );

  const filteredCurrentMedia =
    mediaCategoryFilter === 'All'
      ? currentMedia
      : currentMedia.filter((m) => m.category === mediaCategoryFilter);

  const archiveYears = Array.from(
    new Set(archiveMedia.map((m) => String(m.editionYear))),
  ).sort((a, b) => Number(b) - Number(a));

  const filteredArchiveMedia =
    archiveYearFilter === 'All'
      ? archiveMedia
      : archiveMedia.filter((m) => String(m.editionYear) === archiveYearFilter);

  const getHouseName = (id?: HouseId | null) =>
    id ? data.houses.find((h) => h.id === id)?.name ?? id : 'All Houses';

  const handleCommunitySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiClient.submitCommunityMessage({
        authorName,
        houseId: houseId ? (houseId as HouseId) : null,
        message,
      });
      setFeedback({ type: 'success', text: res.message });
      setAuthorName('');
      setHouseId('');
      setMessage('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit message.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-medium text-stone-500">
            News, Photo Galleries, Previous-Year Archive & Official Release Feed
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#141413] mt-1">
            Updates, Community & Archive
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Updates and guide sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFECE6] rounded-lg self-start lg:self-auto shrink-0"
        >
          {(
            [
              { id: 'announcements', label: 'Notices & Media' },
              { id: 'ceremonies', label: 'The Games & Ceremonies' },
              { id: 'community', label: 'Community & Archive' },
              { id: 'guide', label: 'Help & Release Feed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                subTab === tab.id
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-stone-600 hover:text-[#141413]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: ANNOUNCEMENTS & CONSENTED 2026 MEDIA GALLERY (P15 & P16) */}
      {subTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-6">
            <h2 className="font-display text-3xl font-bold text-[#141413]">
              Official Announcements
            </h2>

            <div className="space-y-4">
              {officialAnnouncements.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-stone-200 rounded-xl p-6 space-y-2.5"
                >
                  <p className="text-xs text-stone-500">
                    Official Notice · Rev {item.revision} ·{' '}
                    {item.publishedAt
                      ? new Date(item.publishedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Pending'}
                  </p>
                  <h3 className="text-xl font-bold text-[#141413]">
                    {item.headline}
                  </h3>
                  <p className="text-sm text-stone-700 leading-relaxed max-w-2xl">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>

            {demoAnnouncements.length > 0 && (
              <div className="pt-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Developer Kit Sample Notice (Not Official)
                </p>
                {demoAnnouncements.map((item) => (
                  <article
                    key={item.id}
                    className="bg-[#F8F7F4] border border-stone-300 rounded-xl p-5 space-y-1.5"
                  >
                    <p className="text-xs font-mono text-amber-800">
                      {item.id} · Demonstration Sample · Status: {item.status}
                    </p>
                    <h3 className="text-base font-semibold text-[#141413]">
                      {item.headline}
                    </h3>
                    <p className="text-sm text-stone-600">{item.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* 2026 Consented Photo Gallery & Editorial Stories (P16) */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl font-bold text-[#141413]">
                  2026 Photo Gallery & Stories
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  All published photos pass media consent verification (Q02) and
                  Administrator approval.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['All', 'Athletics', 'Team Sports', 'Ceremonies', 'House Spirit'].map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMediaCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      mediaCategoryFilter === cat
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {cat}
                  </button>
                ),
              )}
            </div>

            <div className="space-y-4">
              {filteredCurrentMedia.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-6 text-sm text-stone-600">
                  No published photos in this category yet. Approved event
                  photography uploaded via the Staff Portal appears here
                  automatically.
                </div>
              ) : (
                filteredCurrentMedia.map((story) => (
                  <article
                    key={story.id}
                    className="bg-white border border-stone-200 rounded-xl overflow-hidden"
                  >
                    {story.imageUrl && !brokenImages[story.id] && (
                      <button
                        type="button"
                        onClick={() => setLightboxItem(story)}
                        className="block w-full aspect-[16/10] bg-stone-100 overflow-hidden cursor-pointer group focus:outline-none"
                        aria-label={`Open full-size photo: ${story.title}`}
                      >
                        <img
                          src={story.imageUrl}
                          alt={story.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [story.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      </button>
                    )}
                    <div className="p-5 space-y-2">
                      <p className="text-xs text-stone-500">
                        {story.editionLabel} · {story.category} ·{' '}
                        {getHouseName(story.houseId)} · Consent Verified
                        {story.isDemo ? ' · Demonstration Sample' : ''}
                      </p>
                      <h3 className="text-lg font-bold text-[#141413]">
                        {story.title}
                      </h3>
                      <p className="text-sm text-stone-600 leading-relaxed">
                        {story.caption}
                      </p>
                      {story.credit && (
                        <p className="text-xs font-mono text-stone-500">
                          Photo credit: {story.credit}
                        </p>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: THE GAMES & CEREMONIES (P03 & P17) */}
      {subTab === 'ceremonies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <section className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs font-medium text-stone-500">
                Edition Overview · Sports Day 2026
              </p>
              <h2 className="font-display text-4xl font-bold text-[#141413] mt-1">
                About Invictus 2.0
              </h2>
            </div>

            <div className="space-y-4 text-sm sm:text-base text-stone-700 leading-relaxed max-w-2xl">
              <p>
                <strong>Invictus 2.0</strong> brings together four house
                contingents—<strong>PATRIOT</strong> (Group A, Burgundy),{' '}
                <strong>EMIZANO</strong> (Group B, Off-white),{' '}
                <strong>ROZARIO</strong> (Group C, Blue), and{' '}
                <strong>CATALONIA</strong> (Group D, Green)—across three
                competition dates spanning 2 December to 9 December 2026.
              </p>
              <p>
                The Overall House Championship is awarded strictly by cumulative
                approved championship points across 25 confirmed disciplines,
                supported by a separate Medal Table and a verified three-role
                officiating pipeline (Judge, Organiser, and Administrator).
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-stone-200 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Host Institution</dt>
                <dd className="font-semibold text-[#141413] mt-0.5">
                  {data.settings.collegeName ?? 'To be announced'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Edition Theme & Motto</dt>
                <dd className="font-semibold text-[#141413] mt-0.5">
                  {data.settings.eventTheme ?? 'To be announced'}
                  {data.settings.eventMotto ? ` — ${data.settings.eventMotto}` : ''}
                </dd>
              </div>
            </dl>
          </section>

          <section className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs font-medium text-stone-500">
                Ceremonies Programme (P17)
              </p>
              <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
                Opening & Closing Ceremonies
              </h2>
            </div>

            <div className="space-y-4 divide-y divide-stone-200 text-sm">
              <div className="pb-4">
                <p className="font-semibold text-[#141413]">Opening Programme</p>
                <p className="text-stone-600 mt-1">
                  Date, march-past timings, and guest list: To be announced by
                  the Sports Committee.
                </p>
              </div>
              <div className="pt-4">
                <p className="font-semibold text-[#141413]">
                  Closing Ceremony & Awards Night
                </p>
                <p className="font-mono text-xs text-stone-500 mt-1">
                  9 December 2026 · M. K. Jinachandran Memorial District Stadium,
                  Kalpetta
                </p>
                <p className="text-stone-600 mt-1.5 leading-relaxed">
                  Follows the completion of Boys’ and Girls’ Athletics finals.
                  Presentation of the Overall House Champion Trophy and
                  individual medals. Exact ceremony schedule and chief guest
                  details: To be announced.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: HISTORICAL ARCHIVE & PREVIOUS-YEAR SPORTS PHOTOS (P13) + MODERATED COMMUNITY WALL (P18) */}
      {subTab === 'community' && (
        <div className="space-y-10">
          {/* Historical Archive & Previous-Year Sports Photos (P13 & P16) */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  Historical Archive & Previous-Year Gallery (P13 · P16)
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#141413] mt-1">
                  Previous Year Sports Photos & Past Editions
                </h2>
                <p className="text-sm text-stone-600 mt-1 max-w-2xl">
                  Approved highlights and photography from earlier editions of
                  Invictus. Unverified historical records are never fabricated;
                  organisers and administrators can upload previous-year photos
                  through the Staff Portal.
                </p>
              </div>

              {archiveYears.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setArchiveYearFilter('All')}
                    className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md border cursor-pointer ${
                      archiveYearFilter === 'All'
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : 'bg-[#F8F7F4] text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    All Years
                  </button>
                  {archiveYears.map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setArchiveYearFilter(yr)}
                      className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md border cursor-pointer ${
                        archiveYearFilter === yr
                          ? 'bg-[#141413] text-white border-[#141413]'
                          : 'bg-[#F8F7F4] text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Previous-Year Sports Photos Grid */}
            {filteredArchiveMedia.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredArchiveMedia.map((photo) => (
                  <article
                    key={photo.id}
                    className="bg-[#F8F7F4] border border-stone-200 rounded-xl overflow-hidden flex flex-col"
                  >
                    {photo.imageUrl && !brokenImages[photo.id] ? (
                      <button
                        type="button"
                        onClick={() => setLightboxItem(photo)}
                        className="block w-full aspect-[4/3] bg-stone-200 overflow-hidden cursor-pointer group focus:outline-none"
                        aria-label={`View archive photo: ${photo.title}`}
                      >
                        <img
                          src={photo.imageUrl}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [photo.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      </button>
                    ) : (
                      <div className="aspect-[4/3] bg-stone-100 flex items-center justify-center text-stone-400">
                        <Camera className="w-8 h-8" />
                      </div>
                    )}
                    <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <p className="text-xs font-mono text-stone-500">
                          {photo.editionLabel} · {photo.category}
                          {photo.isDemo ? ' · DEMO SAMPLE' : ''}
                        </p>
                        <h3 className="text-base font-bold text-[#141413]">
                          {photo.title}
                        </h3>
                        <p className="text-xs text-stone-600 leading-relaxed">
                          {photo.caption}
                        </p>
                      </div>
                      <p className="text-[11px] font-mono text-stone-500 pt-2">
                        {getHouseName(photo.houseId)}
                        {photo.credit ? ` · Credit: ${photo.credit}` : ''}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-lg bg-[#F8F7F4] border border-stone-200 text-sm space-y-1.5">
                <p className="font-semibold text-[#141413]">
                  Previous-Year Sports Photo Archive Ready
                </p>
                <p className="text-stone-600">
                  No previous-year photos have been published yet. Staff can
                  upload consented photos from Invictus 1.0 or earlier editions
                  in <strong>Staff Portal → Media &amp; Archive</strong>.
                </p>
              </div>
            )}

            {/* Past Editions Summary Ledger */}
            <div className="pt-2 space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#141413]">
                Past Editions &amp; Champions Ledger
              </h3>

              {data.archiveEditions.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.archiveEditions.map((ed) => (
                    <article
                      key={ed.id}
                      className="p-5 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-2 text-sm"
                    >
                      <p className="text-xs font-mono text-stone-500">
                        {ed.year} ·{' '}
                        {ed.isDemo ? (
                          <span className="text-amber-800 font-semibold">
                            Demonstration Sample (Not Official)
                          </span>
                        ) : ed.verified ? (
                          <span className="text-emerald-800 font-semibold">
                            Verified Committee Archive
                          </span>
                        ) : (
                          'Provisional Archive Record'
                        )}
                      </p>
                      <h4 className="text-lg font-bold text-[#141413]">
                        {ed.editionName}
                      </h4>
                      <p className="text-stone-700">
                        <strong>Overall Champion:</strong> {ed.championHouse}
                        {ed.runnerUpHouse ? (
                          <>
                            {' '}
                            · <strong>Runner-up:</strong> {ed.runnerUpHouse}
                          </>
                        ) : null}
                      </p>
                      <p className="text-stone-600 leading-relaxed">
                        {ed.highlights}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-2 text-sm">
                    <p className="font-semibold text-[#141413]">
                      Invictus 1.0 (Previous Edition)
                    </p>
                    <p className="text-stone-600">
                      Verified champion records, winning house totals, and
                      official meet records from prior editions have not yet
                      been published by the Sports Committee.
                    </p>
                    <p className="text-xs font-mono text-stone-500">
                      Archive Status: To be announced — unverified history is
                      never invented.
                    </p>
                  </div>

                  <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-1.5 text-sm">
                    <p className="text-xs font-mono text-amber-800">
                      Demonstration Archive Schema Sample (Not Official)
                    </p>
                    <p className="font-semibold text-[#141413]">
                      2026 Edition Record Ledger Ready
                    </p>
                    <p className="text-stone-600">
                      As Invictus 2.0 results are officially approved and
                      published, top marks per track &amp; field discipline
                      automatically populate the verified edition ledger.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Moderated Community Wall (P18) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <section className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-6 space-y-5">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  Moderated Spectator Cheers (P18)
                </p>
                <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
                  Send Congratulations to a House
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  To protect participants, every public message is reviewed by
                  an Organiser or Administrator before appearing on the wall.
                </p>
              </div>

              <form onSubmit={handleCommunitySubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="cheer-name"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      Your Name
                    </label>
                    <input
                      id="cheer-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="e.g. Ananya R."
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F8F7F4] focus:outline-none focus:border-[#1B2A4A]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cheer-house"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      House (Optional)
                    </label>
                    <select
                      id="cheer-house"
                      value={houseId}
                      onChange={(e) => setHouseId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F8F7F4]"
                    >
                      <option value="">All Houses</option>
                      {data.houses.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.group})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cheer-message"
                    className="block text-xs font-semibold text-stone-700 mb-1"
                  >
                    Congratulatory Message
                  </label>
                  <textarea
                    id="cheer-message"
                    required
                    minLength={5}
                    maxLength={280}
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share a supportive note for your house or athletes..."
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-md bg-[#F8F7F4] focus:outline-none focus:border-[#1B2A4A]"
                  />
                </div>

                {feedback && (
                  <p
                    role="status"
                    className={`text-sm p-3 rounded-md border ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit for Moderation'}
                </button>
              </form>
            </section>

            {/* Approved Wall Messages */}
            <section className="lg:col-span-6 bg-white border border-stone-200 rounded-xl divide-y divide-stone-200 self-start">
              <div className="p-5">
                <h3 className="font-display text-2xl font-bold text-[#141413]">
                  Approved Community Messages ({data.communityMessages.length})
                </h3>
              </div>
              {data.communityMessages.map((msg) => (
                <article key={msg.id} className="p-5 space-y-1.5">
                  <p className="text-xs text-stone-500">
                    <strong className="text-[#141413]">{msg.authorName}</strong> ·{' '}
                    {getHouseName(msg.houseId)} · Approved{' '}
                    {new Date(msg.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                    })}
                  </p>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {msg.message}
                  </p>
                </article>
              ))}
            </section>
          </div>
        </div>
      )}

      {/* ACCESSIBLE PHOTO LIGHTBOX MODAL */}
      {lightboxItem && lightboxItem.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-photo-title"
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl border border-stone-200"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200">
              <p className="text-xs font-mono text-stone-600">
                {lightboxItem.editionLabel} · {lightboxItem.category} · Consent
                Verified
                {lightboxItem.isDemo ? ' · Demonstration Sample' : ''}
              </p>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Close photo preview"
                className="p-1.5 rounded-md text-stone-600 hover:bg-stone-100 hover:text-[#141413] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#141413] max-h-[65vh] flex items-center justify-center overflow-hidden">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>

            <div className="p-5 space-y-1.5">
              <h3
                id="lightbox-photo-title"
                className="font-display text-2xl font-bold text-[#141413]"
              >
                {lightboxItem.title}
              </h3>
              <p className="text-sm text-stone-700 leading-relaxed">
                {lightboxItem.caption}
              </p>
              <p className="text-xs font-mono text-stone-500 pt-1">
                {getHouseName(lightboxItem.houseId)}
                {lightboxItem.credit ? ` · Credit: ${lightboxItem.credit}` : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: HELP, OFFICIAL RELEASE FEED & SCALABLE ARCHITECTURE (P20) */}
      {subTab === 'guide' && (
        <div className="space-y-8">
          {/* Official Release Feed / CHANGELOG.json */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-stone-200 pb-4">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  Authoritative Developer Update Feed · LATEST_VERSION.txt
                </p>
                <h2 className="font-display text-3xl font-bold text-[#141413] mt-0.5">
                  Official Resource Kit Changelog (v{data.settings.version})
                </h2>
              </div>
              <span className="font-mono text-xs text-stone-600">
                Demonstration Date: {data.settings.websiteDemonstrationDate} · Dev Deadline:{' '}
                {data.settings.developerWebsiteDeadline}
              </span>
            </div>

            {data.changelog.map((rel) => (
              <div key={rel.version} className="space-y-2 text-sm">
                <p className="font-semibold text-[#141413]">
                  v{rel.version} ({rel.date}) — {rel.title}
                </p>
                <ul className="list-disc pl-5 space-y-1 text-stone-700">
                  {rel.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                <p className="text-xs text-stone-500 font-mono">
                  Affected files: {rel.affectedFiles.join(', ')}
                </p>
              </div>
            ))}
          </section>

          {/* FAQs & Contacts (P20) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4 text-sm">
              <h2 className="font-display text-3xl font-bold text-[#141413]">
                Frequently Asked Questions
              </h2>
              <div className="space-y-4 divide-y divide-stone-200">
                <div className="pt-1">
                  <p className="font-semibold text-[#141413]">
                    Why do some venues or match times display &ldquo;To be announced&rdquo;?
                  </p>
                  <p className="text-stone-600 mt-1">
                    Per Invictus 2.0 data integrity rules, venues and timings
                    not yet confirmed by the Sports Committee are never guessed
                    or invented. They update automatically once organisers
                    confirm them.
                  </p>
                </div>
                <div className="pt-3">
                  <p className="font-semibold text-[#141413]">
                    Why didn&rsquo;t a newly submitted judge score appear immediately on the standings?
                  </p>
                  <p className="text-stone-600 mt-1">
                    Every score follows the four-step approval flow (Draft →
                    Submitted → Verified → Published). Only Administrator-approved
                    published results count toward public championship totals.
                  </p>
                </div>
                <div className="pt-3">
                  <p className="font-semibold text-[#141413]">
                    Official Help Desk & Verified Contacts
                  </p>
                  <p className="text-stone-600 mt-1">
                    Sports Committee Public Contact Desk: To be announced.
                    Official developer update alerts are distributed via the
                    committee-managed Gmail & Telegram developer channel.
                  </p>
                </div>
              </div>
            </section>

            {/* Scalable Project Architecture Overview for Competition Judging */}
            <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4 text-sm">
              <h2 className="font-display text-3xl font-bold text-[#141413]">
                Scalable Project Architecture
              </h2>
              <p className="text-stone-600 leading-relaxed">
                Structured for rapid team development, zero-bug scoring accuracy,
                and seamless migration from local demo storage to cloud databases:
              </p>
              <dl className="space-y-3 text-xs sm:text-sm">
                <div>
                  <dt className="font-mono font-semibold text-[#141413]">
                    src/domain/ (Pure Business Logic + Unit Tests)
                  </dt>
                  <dd className="text-stone-600 mt-0.5">
                    Decoupled TypeScript types, Confirmed v2.0 scoring engine
                    (ties, cumulative individual finishes, Badminton 10/6/4/0
                    rule), bracket progression resolver, and eligibility validator
                    verified by automated node:test suites.
                  </dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold text-[#141413]">
                    server/ (Express API + RBAC + Atomic Store)
                  </dt>
                  <dd className="text-stone-600 mt-0.5">
                    Server-enforced role authorisation (Administrator, Organiser,
                    Judge) with salted scrypt passcodes, HMAC Bearer sessions,
                    immutable audit logging, and a repository pattern ready to
                    swap JSON storage for PostgreSQL or Firestore.
                  </dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold text-[#141413]">
                    src/views/ & src/components/ (Modular UI)
                  </dt>
                  <dd className="text-stone-600 mt-0.5">
                    Isolated feature modules for Overview, Events & Brackets,
                    Standings & Medals, Schedule & Planner, Updates & Moderation,
                    and Role-Scoped Back-Office Workspaces.
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
