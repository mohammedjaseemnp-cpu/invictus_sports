import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
  validateEntriesEligibility,
} from '../src/domain/bracketEngine';
import {
  canPublishMediaItem,
  validateBase64ImageUpload,
} from '../src/domain/mediaValidation';
import { computeStandings } from '../src/domain/scoringEngine';
import { buildSupabaseRankingTables } from '../src/domain/supabaseRankingMapper';
import {
  buildVenueSearchQuery,
  isGoogleMapsQuotaExceeded,
  parsePlacesTextSearchResponse,
  type VenueMapLocation,
} from '../src/domain/venueMapUtils';
import type {
  Announcement,
  ArchiveEditionRecord,
  AthleteEntry,
  CommunityMessage,
  EventResult,
  EventStatus,
  HouseId,
  MedalAward,
  MediaStory,
  PublicBootstrapPayload,
  ResultStatus,
  StaffRole,
} from '../src/domain/types';
import {
  type AuthenticatedRequest,
  getRoleConfigurationStatus,
  hashPasscode,
  issueSessionToken,
  requireAuth,
  requireRole,
  verifyRolePasscode,
} from './auth';
import { ensureUploadsDir, resolveSafeUploadPath, store } from './store';
import {
  checkSupabaseStatus,
  syncDatabaseToSupabase,
  uploadImageToSupabaseStorage,
} from './supabaseSync';

const VALID_HOUSES = new Set<HouseId>([
  'group-a',
  'group-b',
  'group-c',
  'group-d',
]);

const VALID_RESULT_STATUSES = new Set<ResultStatus>([
  'FINISHED',
  'DNS',
  'DNF',
  'DQ',
  'WITHDRAWN',
  'UNRANKED',
]);

const VALID_MEDALS = new Set<MedalAward>(['gold', 'silver', 'bronze', 'none']);
const VALID_EVENT_STATUSES = new Set<EventStatus>([
  'scheduled',
  'live',
  'completed',
  'canceled',
]);

function cleanString(val: unknown, maxLen = 240): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function buildApiRouter(): Router {
  const router = Router();

  // ---------------------------------------------------------------------------
  // PUBLIC READ-ONLY ENDPOINT (strictly filters unpublished & private records)
  // ---------------------------------------------------------------------------
  router.get('/public/bootstrap', (_req, res) => {
    const db = store.getState();

    const publishedResults = db.results.filter(
      (r) => !r.isDemo && r.workflow_status === 'published' && r.approved,
    );
    const demoResults = db.results.filter((r) => r.isDemo);

    const standings = computeStandings(
      db.houses,
      db.events,
      db.results,
      db.scoringConfig,
      { includeDemo: false },
    );

    const publicAnnouncements = db.announcements.filter(
      (a) => a.status === 'published' || a.isDemo,
    );
    const publicMedia = db.mediaStories.filter(
      (m) => m.status === 'published' && m.consentVerified,
    );
    const publicArchiveEditions = db.archiveEditions.filter(
      (a) => a.status === 'published',
    );
    const publicCommunity = db.communityMessages.filter(
      (c) => c.status === 'approved',
    );
    const publicEntries = db.entries.filter((e) => e.approved || e.isDemo);

    const payload: PublicBootstrapPayload = {
      settings: db.settings,
      houses: db.houses,
      venues: db.venues,
      schedule: db.schedule,
      events: db.events,
      fixtures: db.fixtures,
      entries: publicEntries,
      publishedResults,
      demoResults,
      announcements: publicAnnouncements,
      mediaStories: publicMedia,
      archiveEditions: publicArchiveEditions,
      communityMessages: publicCommunity,
      changelog: db.changelog,
      scoringConfig: db.scoringConfig,
      standings,
    };

    res.json(payload);
  });

  // ---------------------------------------------------------------------------
  // GOOGLE MAPS VENUE LOCATION PROXY (Places API New - prevents browser CORS)
  // ---------------------------------------------------------------------------
  const venueMapCache: Record<string, { data: VenueMapLocation; cachedAtMs: number }> = {};
  const VENUE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

  router.get('/venues/map-client-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.json({
      configured: Boolean(apiKey),
      apiKey,
    });
  });

  router.get('/venues/:venueId/map-location', async (req, res) => {
    const venueId = cleanString(req.params.venueId, 100);
    const db = store.getState();
    const venue = db.venues.find((v) => v.id === venueId);
    if (!venue) {
      res.status(404).json({ error: 'Venue not found.' });
      return;
    }

    const cached = venueMapCache[venueId];
    if (cached && Date.now() - cached.cachedAtMs < VENUE_CACHE_TTL_MS) {
      res.json({ mapLocation: cached.data });
      return;
    }

    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    if (!apiKey) {
      res.status(503).json({
        error: 'Google Maps API key is not configured for this environment.',
      });
      return;
    }

    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.location',
      'places.googleMapsUri',
      'places.googleMapsLinks',
    ].join(',');

    const candidateQueries = [
      buildVenueSearchQuery(venue),
      ...(venue.alsoKnownAs[0]
        ? [buildVenueSearchQuery(venue, venue.alsoKnownAs[0])]
        : []),
    ];

    try {
      for (const textQuery of candidateQueries) {
        const gmpRes = await fetch(
          'https://places.googleapis.com/v1/places:searchText',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Api-Key': apiKey,
              'X-Goog-FieldMask': fieldMask,
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            body: JSON.stringify({
              textQuery,
              regionCode: 'in',
              languageCode: 'en',
              pageSize: 1,
            }),
          },
        );

        const gmpJson = await gmpRes.json().catch(() => ({}));
        if (isGoogleMapsQuotaExceeded(gmpRes.status, gmpJson)) {
          res.status(429).json({
            error: 'Google Maps Platform quota exceeded.',
            status: 'RESOURCE_EXHAUSTED',
          });
          return;
        }

        if (!gmpRes.ok) {
          continue;
        }

        const parsed = parsePlacesTextSearchResponse(venue.id, gmpJson);
        if (parsed) {
          venueMapCache[venue.id] = {
            data: parsed,
            cachedAtMs: Date.now(),
          };
          res.json({ mapLocation: parsed });
          return;
        }
      }

      res.status(404).json({
        error: 'Unable to locate this venue on Google Maps.',
      });
    } catch {
      res.status(502).json({
        error: 'Unable to reach Google Maps location service.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // SAFE PUBLIC IMAGE SERVING FOR UPLOADED MEDIA & ARCHIVE PHOTOS
  // ---------------------------------------------------------------------------
  router.get('/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    const safePath = resolveSafeUploadPath(filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Uploaded media file not found.' });
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    const contentType = mimeMap[ext];
    if (!contentType) {
      res.status(404).json({ error: 'Unsupported media file.' });
      return;
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(safePath);
  });

  // ---------------------------------------------------------------------------
  // PUBLIC MODERATED COMMUNITY SUBMISSION (always enters pending queue)
  // ---------------------------------------------------------------------------
  router.post('/community', (req, res) => {
    const authorName = cleanString(req.body?.authorName, 60);
    const message = cleanString(req.body?.message, 280);
    const rawHouseId = req.body?.houseId;
    const houseId: HouseId | null =
      typeof rawHouseId === 'string' && VALID_HOUSES.has(rawHouseId as HouseId)
        ? (rawHouseId as HouseId)
        : null;

    if (authorName.length < 2) {
      res.status(400).json({ error: 'Please provide your name (at least 2 characters).' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ error: 'Please write a message of at least 5 characters.' });
      return;
    }

    const record: CommunityMessage = {
      id: `COMM-${Date.now()}`,
      authorName,
      houseId,
      message,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    store.mutate((db) => {
      db.communityMessages.unshift(record);
    });

    res.status(201).json({
      message:
        'Thank you! Your message has been submitted to the moderation queue and will appear publicly once approved by an organiser or administrator.',
      id: record.id,
      status: record.status,
    });
  });

  // ---------------------------------------------------------------------------
  // AUTHENTICATION & FIRST-RUN ROLE PASSCODE CLAIM
  // ---------------------------------------------------------------------------
  router.get('/auth/status', (_req, res) => {
    const db = store.getState();
    res.json(getRoleConfigurationStatus(db.roleCredentials));
  });

  router.post('/auth/setup', (req, res) => {
    const db = store.getState();
    const status = getRoleConfigurationStatus(db.roleCredentials);
    if (status.initialized) {
      res.status(409).json({
        error: 'Role passcodes are already configured. Please sign in normally.',
      });
      return;
    }

    const adminPasscode = cleanString(req.body?.adminPasscode, 128);
    const organiserPasscode = cleanString(req.body?.organiserPasscode, 128);
    const judgePasscode = cleanString(req.body?.judgePasscode, 128);

    const neededAdmin = !status.roles.admin.configured;
    const neededOrg = !status.roles.organiser.configured;
    const neededJudge = !status.roles.judge.configured;

    if (neededAdmin && adminPasscode.length < 6) {
      res.status(400).json({ error: 'Administrator passcode must be at least 6 characters.' });
      return;
    }
    if (neededOrg && organiserPasscode.length < 6) {
      res.status(400).json({ error: 'Organiser passcode must be at least 6 characters.' });
      return;
    }
    if (neededJudge && judgePasscode.length < 6) {
      res.status(400).json({ error: 'Judge passcode must be at least 6 characters.' });
      return;
    }

    // Enforce distinct passcodes per A06 ("no shared admin credentials")
    const chosen = [
      neededAdmin ? adminPasscode : null,
      neededOrg ? organiserPasscode : null,
      neededJudge ? judgePasscode : null,
    ].filter(Boolean) as string[];
    if (new Set(chosen).size !== chosen.length) {
      res.status(400).json({
        error:
          'Each back-office role (Administrator, Organiser, Judge) must have a distinct passcode.',
      });
      return;
    }

    store.mutate((state) => {
      state.rolePasscodes = state.rolePasscodes ?? {};
      if (neededAdmin) {
        state.roleCredentials.admin = hashPasscode(adminPasscode);
        state.rolePasscodes.admin = adminPasscode;
      }
      if (neededOrg) {
        state.roleCredentials.organiser = hashPasscode(organiserPasscode);
        state.rolePasscodes.organiser = organiserPasscode;
      }
      if (neededJudge) {
        state.roleCredentials.judge = hashPasscode(judgePasscode);
        state.rolePasscodes.judge = judgePasscode;
      }
    });

    store.appendAudit({
      actorRole: 'admin',
      actorName: 'Initial Setup',
      action: 'CLAIM_ROLE_PASSCODES',
      entityType: 'auth',
      entityId: 'staff-credentials',
      summary: 'Initialized distinct salted scrypt passcodes for Administrator, Organiser, and Judge roles.',
    });

    res.status(201).json({
      ok: true,
      ...getRoleConfigurationStatus(store.getState().roleCredentials),
    });
  });

  router.patch(
    '/auth/passcodes',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const adminPasscode = cleanString(req.body?.adminPasscode, 128);
      const organiserPasscode = cleanString(req.body?.organiserPasscode, 128);
      const judgePasscode = cleanString(req.body?.judgePasscode, 128);

      if (!adminPasscode && !organiserPasscode && !judgePasscode) {
        res.status(400).json({
          error: 'Enter at least one new passcode to update.',
        });
        return;
      }

      if (adminPasscode && adminPasscode.length < 4) {
        res.status(400).json({
          error: 'Administrator passcode must be at least 4 characters.',
        });
        return;
      }
      if (organiserPasscode && organiserPasscode.length < 4) {
        res.status(400).json({
          error: 'Organiser passcode must be at least 4 characters.',
        });
        return;
      }
      if (judgePasscode && judgePasscode.length < 4) {
        res.status(400).json({
          error: 'Judge passcode must be at least 4 characters.',
        });
        return;
      }

      const updatedRoles: string[] = [];
      store.mutate((state) => {
        state.rolePasscodes = state.rolePasscodes ?? {};
        if (adminPasscode) {
          state.roleCredentials.admin = hashPasscode(adminPasscode);
          state.rolePasscodes.admin = adminPasscode;
          updatedRoles.push('Administrator');
        }
        if (organiserPasscode) {
          state.roleCredentials.organiser = hashPasscode(organiserPasscode);
          state.rolePasscodes.organiser = organiserPasscode;
          updatedRoles.push('Organiser');
        }
        if (judgePasscode) {
          state.roleCredentials.judge = hashPasscode(judgePasscode);
          state.rolePasscodes.judge = judgePasscode;
          updatedRoles.push('Judge');
        }
      });

      store.appendAudit({
        actorRole: req.staffUser!.role,
        actorName: req.staffUser!.displayName,
        action: 'UPDATE_ROLE_PASSCODES',
        entityType: 'auth',
        entityId: 'staff-credentials',
        summary: `Updated Staff Portal passcodes for: ${updatedRoles.join(', ')}.`,
      });

      res.json({
        ok: true,
        updatedRoles,
        ...getRoleConfigurationStatus(store.getState().roleCredentials),
      });
    },
  );

  router.post('/auth/login', (req, res) => {
    const role = req.body?.role as StaffRole;
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const displayNameInput = cleanString(req.body?.displayName, 60);

    if (role !== 'admin' && role !== 'organiser' && role !== 'judge') {
      res.status(400).json({ error: 'Select a valid role: admin, organiser, or judge.' });
      return;
    }

    const db = store.getState();
    const configStatus = getRoleConfigurationStatus(db.roleCredentials);
    if (!configStatus.roles[role].configured && !db.rolePasscodes?.[role]) {
      res.status(400).json({
        error: 'Role passcodes have not been initialized yet. Complete first-run setup first.',
      });
      return;
    }

    const valid =
      verifyRolePasscode(role, passcode, db.roleCredentials) ||
      (Boolean(db.rolePasscodes?.[role]) && passcode === db.rolePasscodes?.[role]);
    if (!valid) {
      res.status(401).json({ error: 'Invalid passcode for the selected role.' });
      return;
    }

    const defaultNames: Record<StaffRole, string> = {
      admin: 'Chief Administrator',
      organiser: 'Event Organiser',
      judge: 'Field & Track Judge',
    };
    const displayName = displayNameInput || defaultNames[role];

    const user = { role, displayName };
    const token = issueSessionToken(user);

    store.appendAudit({
      actorRole: role,
      actorName: displayName,
      action: 'STAFF_SIGN_IN',
      entityType: 'auth',
      entityId: role,
      summary: `${displayName} signed into the ${role} workspace.`,
    });

    res.json({ token, user });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.staffUser });
  });

  // ---------------------------------------------------------------------------
  // PROTECTED STAFF WORKSPACE DATA
  // ---------------------------------------------------------------------------
  router.get(
    '/staff/workspace',
    requireAuth,
    requireRole('admin', 'organiser', 'judge'),
    (req: AuthenticatedRequest, res) => {
      const db = store.getState();
      const role = req.staffUser!.role;
      const eligibilityIssues = validateEntriesEligibility(
        db.entries,
        db.events,
        db.houses,
      );

      res.json({
        user: req.staffUser,
        settings: db.settings,
        results: db.results,
        entries: db.entries,
        fixtures: db.fixtures,
        events: db.events,
        schedule: db.schedule,
        venues: db.venues,
        announcements: db.announcements,
        mediaStories: role === 'judge' ? [] : db.mediaStories,
        archiveEditions: role === 'judge' ? [] : db.archiveEditions,
        communityMessages:
          role === 'judge' ? [] : db.communityMessages,
        auditLog: role === 'judge' ? [] : db.auditLog.slice(0, 120),
        eligibilityIssues: role === 'judge' ? [] : eligibilityIssues,
        roleConfig: getRoleConfigurationStatus(db.roleCredentials),
      });
    },
  );

  // ---------------------------------------------------------------------------
  // RESULTS ENTRY, APPROVAL WORKFLOW & ATTRIBUTABLE CORRECTIONS (A03, A04, A07)
  // ---------------------------------------------------------------------------
  router.post(
    '/results',
    requireAuth,
    requireRole('judge', 'organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const db = store.getState();
      const user = req.staffUser!;

      const eventId = cleanString(req.body?.event_id, 80);
      const houseId = req.body?.house_id as HouseId;
      const competitor = cleanString(req.body?.competitor_or_team, 100);
      const performance = cleanString(req.body?.performance, 60);
      const resultType = (req.body?.result_type ?? 'time') as EventResult['result_type'];
      const resultStatus = (req.body?.result_status ?? 'FINISHED') as ResultStatus;
      const medalAward = (req.body?.medal_award ?? 'none') as MedalAward;
      const notes = cleanString(req.body?.notes, 240);
      const isDemo = Boolean(req.body?.isDemo);
      const submitImmediately = Boolean(req.body?.submit);

      const rawPos = req.body?.position;
      const position =
        rawPos === null || rawPos === '' || rawPos === undefined
          ? null
          : Number(rawPos);

      const event = db.events.find((e) => e.event_id === eventId);
      if (!event) {
        res.status(400).json({ error: 'Selected event does not exist.' });
        return;
      }
      if (!VALID_HOUSES.has(houseId)) {
        res.status(400).json({ error: 'Select a valid official house.' });
        return;
      }
      if (competitor.length < 2) {
        res.status(400).json({ error: 'Competitor or team name is required.' });
        return;
      }
      if (!VALID_RESULT_STATUSES.has(resultStatus)) {
        res.status(400).json({ error: 'Invalid result status.' });
        return;
      }
      if (!VALID_MEDALS.has(medalAward)) {
        res.status(400).json({ error: 'Invalid medal award.' });
        return;
      }
      if (
        resultStatus === 'FINISHED' &&
        (position === null || !Number.isInteger(position) || position < 1 || position > 50)
      ) {
        res.status(400).json({
          error: 'Finished results require a valid whole-number placement (1 or higher).',
        });
        return;
      }

      // Enforce strict separation: newly entered results can ONLY start as draft or submitted.
      // Never allow direct publishing on creation.
      const initialWorkflow = submitImmediately ? 'submitted' : 'draft';
      const now = new Date().toISOString();
      const resultId = `${isDemo ? 'DEMO-RES' : 'RES'}-${Date.now()}`;

      const newResult: EventResult = {
        result_id: resultId,
        event_id: eventId,
        house_id: houseId,
        participant_id: cleanString(req.body?.participant_id, 60) || null,
        competitor_or_team: competitor,
        position: resultStatus === 'FINISHED' ? position : null,
        performance: performance || (resultStatus === 'FINISHED' ? 'Recorded' : resultStatus),
        result_type: ['time', 'distance', 'height', 'score', 'rank'].includes(resultType)
          ? resultType
          : 'rank',
        result_status: resultStatus,
        workflow_status: initialWorkflow,
        approved: false,
        scoring_eligible: resultStatus === 'FINISHED',
        medal_award: resultStatus === 'FINISHED' ? medalAward : 'none',
        revision: 1,
        approved_at: null,
        notes: notes || null,
        isDemo,
        reviewHistory: [
          {
            revision: 1,
            action: submitImmediately ? 'submitted' : 'entered',
            byRole: user.role,
            byName: user.displayName,
            at: now,
            reason: notes || undefined,
          },
        ],
      };

      store.mutate((state) => {
        state.results.unshift(newResult);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: submitImmediately ? 'SUBMIT_RESULT' : 'CREATE_RESULT_DRAFT',
        entityType: 'result',
        entityId: resultId,
        summary: `Entered ${event.event_name} (${event.gender_group}) result for ${competitor} (${houseId}, pos ${newResult.position ?? resultStatus}) as ${initialWorkflow}.`,
        newValue: {
          position: newResult.position,
          performance: newResult.performance,
          medal_award: newResult.medal_award,
          workflow_status: newResult.workflow_status,
        },
      });

      res.status(201).json(newResult);
    },
  );

  router.patch(
    '/results/:resultId/workflow',
    requireAuth,
    requireRole('judge', 'organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const resultId = req.params.resultId;
      const targetStatus = req.body?.targetStatus as EventResult['workflow_status'];
      const reason = cleanString(req.body?.reason, 240);

      const db = store.getState();
      const target = db.results.find((r) => r.result_id === resultId);
      if (!target) {
        res.status(404).json({ error: 'Result record not found.' });
        return;
      }

      // STRICT SERVER-SIDE ROLE AUTHORISATION (A04 & A06)
      if (targetStatus === 'submitted') {
        if (target.workflow_status !== 'draft' && target.workflow_status !== 'rejected') {
          res.status(400).json({ error: 'Only draft or rejected results can be submitted.' });
          return;
        }
      } else if (targetStatus === 'verified') {
        if (user.role === 'judge') {
          res.status(403).json({
            error: 'Judges cannot verify results. Only an Organiser or Administrator may verify submissions.',
          });
          return;
        }
        if (
          target.workflow_status !== 'submitted' &&
          target.workflow_status !== 'published'
        ) {
          res.status(400).json({
            error: 'Only submitted results can be verified (or published results unpublished by an Admin).',
          });
          return;
        }
        if (target.workflow_status === 'published' && user.role !== 'admin') {
          res.status(403).json({
            error: 'Only an Administrator can unpublish an already published result.',
          });
          return;
        }
      } else if (targetStatus === 'published') {
        if (user.role !== 'admin') {
          res.status(403).json({
            error: 'Only an Administrator can approve and publish official results.',
          });
          return;
        }
        if (target.isDemo) {
          res.status(400).json({
            error: 'Demonstration sample results cannot be published as official results.',
          });
          return;
        }
        if (target.workflow_status !== 'verified' && target.workflow_status !== 'submitted') {
          res.status(400).json({
            error: 'Result must be submitted or verified before final approval and publication.',
          });
          return;
        }
      } else if (targetStatus === 'rejected') {
        if (user.role === 'judge') {
          res.status(403).json({
            error: 'Judges cannot reject results; edit and resubmit instead.',
          });
          return;
        }
        if (reason.length < 3) {
          res.status(400).json({ error: 'Please provide a reason when rejecting/returning a result.' });
          return;
        }
      } else {
        res.status(400).json({ error: 'Unsupported workflow transition.' });
        return;
      }

      const prevStatus = target.workflow_status;
      const now = new Date().toISOString();

      let updated: EventResult | undefined;
      store.mutate((state) => {
        const item = state.results.find((r) => r.result_id === resultId);
        if (!item) return;

        item.workflow_status = targetStatus;
        if (targetStatus === 'published') {
          item.approved = true;
          item.approved_at = now;
          item.approved_by = user.displayName;
          item.rejection_reason = null;
        } else if (targetStatus === 'rejected') {
          item.approved = false;
          item.rejection_reason = reason;
        } else if (targetStatus === 'verified' && prevStatus === 'published') {
          item.approved = false;
          item.approved_at = null;
        }

        const actionMap: Record<string, EventResult['reviewHistory'][number]['action']> = {
          submitted: 'submitted',
          verified: prevStatus === 'published' ? 'unpublished' : 'verified',
          published: 'published',
          rejected: 'rejected',
        };

        item.reviewHistory.push({
          revision: item.revision,
          action: actionMap[targetStatus] ?? 'submitted',
          byRole: user.role,
          byName: user.displayName,
          at: now,
          reason: reason || undefined,
        });

        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: `RESULT_${targetStatus.toUpperCase()}`,
        entityType: 'result',
        entityId: resultId,
        summary: `Transitioned result ${resultId} (${target.competitor_or_team}) from ${prevStatus} to ${targetStatus}.`,
        reason: reason || undefined,
        previousValue: { workflow_status: prevStatus, approved: prevStatus === 'published' },
        newValue: { workflow_status: targetStatus, approved: targetStatus === 'published' },
      });

      res.json(updated);
    },
  );

  router.post(
    '/results/:resultId/correct',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const resultId = req.params.resultId;
      const reason = cleanString(req.body?.reason, 280);
      const performance = cleanString(req.body?.performance, 60);
      const resultStatus = req.body?.result_status as ResultStatus;
      const medalAward = req.body?.medal_award as MedalAward;
      const rawPos = req.body?.position;
      const position =
        rawPos === null || rawPos === '' || rawPos === undefined
          ? null
          : Number(rawPos);

      if (reason.length < 5) {
        res.status(400).json({
          error: 'An official correction requires a documented reason (at least 5 characters).',
        });
        return;
      }
      if (!VALID_RESULT_STATUSES.has(resultStatus)) {
        res.status(400).json({ error: 'Invalid result status.' });
        return;
      }
      if (!VALID_MEDALS.has(medalAward)) {
        res.status(400).json({ error: 'Invalid medal award.' });
        return;
      }
      if (
        resultStatus === 'FINISHED' &&
        (position === null || !Number.isInteger(position) || position < 1 || position > 50)
      ) {
        res.status(400).json({ error: 'Finished status requires a valid placement.' });
        return;
      }

      const db = store.getState();
      const target = db.results.find((r) => r.result_id === resultId);
      if (!target) {
        res.status(404).json({ error: 'Result not found.' });
        return;
      }

      const previousSnapshot = {
        position: target.position,
        performance: target.performance,
        medal_award: target.medal_award,
        result_status: target.result_status,
        revision: target.revision,
      };

      const now = new Date().toISOString();
      let updated: EventResult | undefined;

      store.mutate((state) => {
        const item = state.results.find((r) => r.result_id === resultId);
        if (!item) return;

        item.revision += 1;
        item.position = resultStatus === 'FINISHED' ? position : null;
        item.performance = performance || item.performance;
        item.result_status = resultStatus;
        item.scoring_eligible = resultStatus === 'FINISHED';
        item.medal_award = resultStatus === 'FINISHED' ? medalAward : 'none';
        if (item.workflow_status === 'published') {
          item.approved_at = now;
          item.approved_by = user.displayName;
        }

        item.reviewHistory.push({
          revision: item.revision,
          action: 'corrected',
          byRole: user.role,
          byName: user.displayName,
          at: now,
          reason,
          previousPosition: previousSnapshot.position,
          previousPerformance: previousSnapshot.performance,
          previousMedal: previousSnapshot.medal_award,
          previousResultStatus: previousSnapshot.result_status,
        });
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'RESULT_CORRECTION',
        entityType: 'result',
        entityId: resultId,
        summary: `Issued Revision ${updated?.revision} correction on ${resultId} (${target.competitor_or_team}).`,
        reason,
        previousValue: previousSnapshot,
        newValue: {
          position: updated?.position,
          performance: updated?.performance,
          medal_award: updated?.medal_award,
          result_status: updated?.result_status,
          revision: updated?.revision,
        },
      });

      res.json(updated);
    },
  );

  // ---------------------------------------------------------------------------
  // FIXTURES & BRACKET PROGRESSION (Organiser updates, Admin approves/publishes)
  // ---------------------------------------------------------------------------
  router.patch(
    '/fixtures/:matchId',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const matchId = req.params.matchId;
      const db = store.getState();
      const fixture = db.fixtures.find((f) => f.match_id === matchId);
      if (!fixture) {
        res.status(404).json({ error: 'Fixture not found.' });
        return;
      }

      const status = req.body?.status;
      if (status && !['scheduled', 'live', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Invalid match status.' });
        return;
      }

      const approvedRequested = req.body?.approved;
      if (approvedRequested === true && user.role !== 'admin') {
        res.status(403).json({
          error: 'Only an Administrator can mark a fixture outcome as officially approved.',
        });
        return;
      }

      const winnerHouseId = req.body?.winner_house_id;
      if (
        winnerHouseId !== undefined &&
        winnerHouseId !== null &&
        winnerHouseId !== '' &&
        !VALID_HOUSES.has(winnerHouseId)
      ) {
        res.status(400).json({ error: 'Invalid winner house ID.' });
        return;
      }

      const prev = {
        status: fixture.status,
        home_score: fixture.home_score,
        away_score: fixture.away_score,
        winner_house_id: fixture.winner_house_id,
        approved: fixture.approved,
      };

      let updatedFixture = fixture;
      store.mutate((state) => {
        const target = state.fixtures.find((f) => f.match_id === matchId);
        if (!target) return;
        if (status) target.status = status;
        if (req.body?.home_score !== undefined) {
          target.home_score = cleanString(req.body.home_score, 30) || null;
        }
        if (req.body?.away_score !== undefined) {
          target.away_score = cleanString(req.body.away_score, 30) || null;
        }
        if (req.body?.scheduled_time !== undefined) {
          target.scheduled_time = cleanString(req.body.scheduled_time, 30) || null;
        }
        if (req.body?.venue !== undefined) {
          target.venue = cleanString(req.body.venue, 120) || null;
        }
        if (winnerHouseId !== undefined) {
          target.winner_house_id = winnerHouseId ? (winnerHouseId as HouseId) : null;
        }
        if (typeof approvedRequested === 'boolean' && user.role === 'admin') {
          target.approved = approvedRequested;
        }
        updatedFixture = target;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'UPDATE_FIXTURE',
        entityType: 'fixture',
        entityId: matchId,
        summary: `Updated ${fixture.sport} fixture ${matchId} (${updatedFixture.status}, score ${updatedFixture.home_score ?? '-'} : ${updatedFixture.away_score ?? '-'}).`,
        previousValue: prev,
        newValue: {
          status: updatedFixture.status,
          home_score: updatedFixture.home_score,
          away_score: updatedFixture.away_score,
          winner_house_id: updatedFixture.winner_house_id,
          approved: updatedFixture.approved,
        },
      });

      res.json(updatedFixture);
    },
  );

  // Admin convenience: publish derived final team-sport placements once both Final & 3rd-Place are approved
  router.post(
    '/fixtures/:sport/publish-placements',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const sport = req.params.sport;
      if (sport !== 'football' && sport !== 'cricket') {
        res.status(400).json({ error: 'Sport must be football or cricket.' });
        return;
      }
      const user = req.staffUser!;
      const db = store.getState();
      const sportFixtures = db.fixtures.filter((f) => f.sport === sport);
      const derived = deriveTournamentFinalPlacements(sportFixtures, db.houses);

      if (!derived.complete) {
        res.status(400).json({
          error:
            'Both the Final and Third-Place Playoff must be completed and approved before publishing final team placements.',
        });
        return;
      }

      const eventId = sport === 'football' ? 'sport-boys-17' : 'sport-boys-18';
      const now = new Date().toISOString();
      const medalByPos: Record<number, MedalAward> = {
        1: 'gold',
        2: 'silver',
        3: 'bronze',
        4: 'none',
      };

      const created: EventResult[] = [];
      store.mutate((state) => {
        // Remove any prior auto-generated bracket placement results for this event
        state.results = state.results.filter(
          (r) => !r.result_id.startsWith(`BRACKET-${sport.toUpperCase()}-`),
        );
        for (const p of derived.placements) {
          const item: EventResult = {
            result_id: `BRACKET-${sport.toUpperCase()}-P${p.position}`,
            event_id: eventId,
            house_id: p.houseId,
            competitor_or_team: `${p.houseName} ${sport === 'football' ? 'Football' : 'Cricket'} XI`,
            position: p.position,
            performance:
              p.position === 1
                ? 'Champion'
                : p.position === 2
                  ? 'Runner-up'
                  : p.position === 3
                    ? '3rd Place'
                    : '4th Place',
            result_type: 'rank',
            result_status: 'FINISHED',
            workflow_status: 'published',
            approved: true,
            scoring_eligible: true,
            medal_award: medalByPos[p.position],
            revision: 1,
            approved_at: now,
            approved_by: user.displayName,
            notes: 'Derived from approved Final and Third-Place Playoff fixtures.',
            isDemo: false,
            reviewHistory: [
              {
                revision: 1,
                action: 'published',
                byRole: user.role,
                byName: user.displayName,
                at: now,
                reason: 'Published from approved tournament bracket.',
              },
            ],
          };
          state.results.unshift(item);
          created.push(item);
        }
        const ev = state.events.find((e) => e.event_id === eventId);
        if (ev) ev.status = 'completed';
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'PUBLISH_TOURNAMENT_PLACEMENTS',
        entityType: 'fixture',
        entityId: eventId,
        summary: `Published approved ${sport} final placements (20/12/8/0 points) from completed bracket.`,
        newValue: derived.placements,
      });

      res.json({ ok: true, results: created, resolved: resolveBracketFixtures(sportFixtures, db.houses) });
    },
  );

  // ---------------------------------------------------------------------------
  // SCHEDULE & EVENTS MANAGEMENT (Organiser & Admin)
  // ---------------------------------------------------------------------------
  router.patch(
    '/events/:eventId',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const eventId = req.params.eventId;
      const db = store.getState();
      const ev = db.events.find((e) => e.event_id === eventId);
      if (!ev) {
        res.status(404).json({ error: 'Event not found.' });
        return;
      }

      const status = req.body?.status as EventStatus | undefined;
      if (status && !VALID_EVENT_STATUSES.has(status)) {
        res.status(400).json({ error: 'Invalid event status.' });
        return;
      }

      const prev = {
        status: ev.status,
        startTime: ev.startTime,
        venueId: ev.venueId,
        date: ev.date,
      };

      let updated = ev;
      store.mutate((state) => {
        const target = state.events.find((e) => e.event_id === eventId);
        if (!target) return;
        if (status) target.status = status;
        if (req.body?.startTime !== undefined) {
          target.startTime = cleanString(req.body.startTime, 60) || null;
        }
        if (req.body?.venueId !== undefined) {
          target.venueId = cleanString(req.body.venueId, 120) || null;
        }
        if (req.body?.date !== undefined) {
          const cleanDate = cleanString(req.body.date, 20);
          if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
            target.date = cleanDate;
          }
        }
        updated = target;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'UPDATE_EVENT_SCHEDULE',
        entityType: 'event',
        entityId: eventId,
        summary: `Updated event ${ev.event_name} (${ev.gender_group}): status=${updated.status}, time=${updated.startTime ?? 'TBA'}, venue=${updated.venueId ?? 'TBA'}.`,
        previousValue: prev,
        newValue: {
          status: updated.status,
          startTime: updated.startTime,
          venueId: updated.venueId,
          date: updated.date,
        },
      });

      res.json(updated);
    },
  );

  router.patch(
    '/schedule-days/:dayId',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const dayId = cleanString(req.params.dayId, 60);
      const db = store.getState();
      const day = db.schedule.find((d) => d.id === dayId);
      if (!day) {
        res.status(404).json({ error: 'Schedule day not found.' });
        return;
      }

      const prev = {
        startTime: day.startTime,
        endTime: day.endTime,
        venueId: day.venueId,
        venueStatus: day.venueStatus,
      };

      const applyVenueToDayEvents = Boolean(req.body?.applyVenueToDayEvents);
      let updatedDay = day;

      store.mutate((state) => {
        const target = state.schedule.find((d) => d.id === dayId);
        if (!target) return;

        if (req.body?.startTime !== undefined) {
          target.startTime = cleanString(req.body.startTime, 60) || null;
        }
        if (req.body?.endTime !== undefined) {
          target.endTime = cleanString(req.body.endTime, 60) || null;
        }
        if (req.body?.venueId !== undefined) {
          target.venueId = cleanString(req.body.venueId, 120) || null;
        }
        if (req.body?.venueStatus !== undefined) {
          target.venueStatus =
            cleanString(req.body.venueStatus, 160) || 'To be announced';
        } else if (target.venueId) {
          const matchedVenue = state.venues.find((v) => v.id === target.venueId);
          target.venueStatus = matchedVenue
            ? `Confirmed Venue · ${matchedVenue.name}, ${matchedVenue.city}`
            : `Confirmed Venue · ${target.venueId}`;
        }

        if (applyVenueToDayEvents) {
          const resolvedVenueLabel = (() => {
            if (!target.venueId) return null;
            const v = state.venues.find((item) => item.id === target.venueId);
            return v ? `${v.name}, ${v.city}` : target.venueId;
          })();

          for (const ev of state.events) {
            if (ev.date === target.date) {
              ev.venueId = target.venueId;
              if (target.startTime && !ev.startTime) {
                ev.startTime = target.startTime;
              }
            }
          }

          if (target.date === '2026-12-02') {
            for (const fix of state.fixtures) {
              if (!fix.venue) {
                fix.venue = resolvedVenueLabel;
              }
              if (target.startTime && !fix.scheduled_time) {
                fix.scheduled_time = target.startTime;
              }
            }
          }
        }

        updatedDay = target;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'UPDATE_DAY_SCHEDULE_VENUE',
        entityType: 'event',
        entityId: dayId,
        summary: `Updated ${updatedDay.label} (${updatedDay.date}): startTime=${updatedDay.startTime ?? 'TBA'}, venue=${updatedDay.venueId ?? 'TBA'} (${updatedDay.venueStatus})${applyVenueToDayEvents ? ' and applied to all events on this day' : ''}.`,
        previousValue: prev,
        newValue: {
          startTime: updatedDay.startTime,
          endTime: updatedDay.endTime,
          venueId: updatedDay.venueId,
          venueStatus: updatedDay.venueStatus,
        },
      });

      res.json(updatedDay);
    },
  );

  router.post(
    '/venues',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const name = cleanString(req.body?.name, 120);
      const city = cleanString(req.body?.city, 80) || 'Wayanad';
      const district = cleanString(req.body?.district, 80) || 'Wayanad';
      const stateName = cleanString(req.body?.state, 80) || 'Kerala';
      const addressForDirections =
        cleanString(req.body?.addressForDirections, 240) ||
        `${name}, ${city}, ${district}, ${stateName}`;
      const venueStatus =
        cleanString(req.body?.venueStatus, 140) ||
        'Confirmed Competition Venue';
      const assignToDayId = cleanString(req.body?.assignToDayId, 40);

      if (name.length < 3) {
        res.status(400).json({
          error: 'Venue name must be at least 3 characters.',
        });
        return;
      }

      const rawFacilities = Array.isArray(req.body?.facilities)
        ? req.body.facilities
        : typeof req.body?.facilities === 'string'
          ? req.body.facilities.split(',')
          : [];
      const facilities = rawFacilities
        .map((f: unknown) => cleanString(f, 100))
        .filter(Boolean);

      const newVenue = {
        id: `venue-${Date.now()}`,
        name,
        alsoKnownAs: [city],
        city,
        district,
        state: stateName,
        country: 'India',
        addressForDirections,
        venueStatus,
        sourceNote: `Added by ${user.displayName} (${user.role}) via Staff Portal.`,
        facilities:
          facilities.length > 0
            ? facilities
            : [
                'Competition playing ground / court',
                'First-aid & hydration station',
                'Spectator viewing area',
              ],
        accessibilityNotes:
          cleanString(req.body?.accessibilityNotes, 240) ||
          'Ground-level access available for athletes, officials, and spectators.',
      };

      store.mutate((state) => {
        state.venues.push(newVenue);

        if (assignToDayId) {
          const day = state.schedule.find((d) => d.id === assignToDayId);
          if (day) {
            day.venueId = newVenue.id;
            day.venueStatus = `Confirmed Venue · ${newVenue.name}, ${newVenue.city}`;
            for (const ev of state.events) {
              if (ev.date === day.date) {
                ev.venueId = newVenue.id;
              }
            }
            if (day.date === '2026-12-02') {
              for (const fix of state.fixtures) {
                fix.venue = `${newVenue.name}, ${newVenue.city}`;
              }
            }
          }
        }
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'ADD_COMPETITION_VENUE',
        entityType: 'event',
        entityId: newVenue.id,
        summary: `Added official venue "${newVenue.name}" (${newVenue.city})${assignToDayId ? ` and assigned to ${assignToDayId}` : ''}.`,
      });

      res.status(201).json(newVenue);
    },
  );

  // ---------------------------------------------------------------------------
  // ENTRIES & REGISTRATIONS MANAGEMENT (Organiser & Admin)
  // ---------------------------------------------------------------------------
  router.post(
    '/entries',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const displayName = cleanString(req.body?.displayName, 80);
      const houseId = req.body?.houseId as HouseId;
      const genderCategory = req.body?.genderCategory;
      const rawEventIds = Array.isArray(req.body?.eventIds) ? req.body.eventIds : [];
      const eventIds = rawEventIds
        .filter((id: unknown): id is string => typeof id === 'string')
        .slice(0, 10);
      const isDemo = Boolean(req.body?.isDemo);

      if (displayName.length < 2) {
        res.status(400).json({ error: 'Athlete display name is required.' });
        return;
      }
      if (!VALID_HOUSES.has(houseId)) {
        res.status(400).json({ error: 'Select a valid house.' });
        return;
      }
      if (genderCategory !== 'Boys' && genderCategory !== 'Girls') {
        res.status(400).json({ error: 'Gender category must be Boys or Girls.' });
        return;
      }
      if (eventIds.length === 0) {
        res.status(400).json({ error: 'Select at least one event.' });
        return;
      }

      const entry: AthleteEntry = {
        id: `${isDemo ? 'DEMO-ATH' : 'ATH'}-${Date.now()}`,
        displayName,
        houseId,
        genderCategory,
        eventIds,
        squadRole: cleanString(req.body?.squadRole, 60) || undefined,
        isDemo,
        approved: user.role === 'admin' && !isDemo,
      };

      store.mutate((state) => {
        state.entries.unshift(entry);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'CREATE_ENTRY',
        entityType: 'entry',
        entityId: entry.id,
        summary: `Registered ${displayName} (${houseId}, ${genderCategory}) in ${eventIds.join(', ')}.`,
      });

      res.status(201).json(entry);
    },
  );

  router.patch(
    '/entries/:entryId',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const entryId = req.params.entryId;
      const db = store.getState();
      const target = db.entries.find((e) => e.id === entryId);
      if (!target) {
        res.status(404).json({ error: 'Student entry not found.' });
        return;
      }

      if (
        typeof req.body?.approved === 'boolean' &&
        req.body.approved === true &&
        user.role !== 'admin'
      ) {
        res.status(403).json({
          error: 'Only an Administrator can mark a student entry as officially approved.',
        });
        return;
      }

      let updated = target;
      store.mutate((state) => {
        const item = state.entries.find((e) => e.id === entryId);
        if (!item) return;
        if (typeof req.body?.displayName === 'string') {
          const cleanName = cleanString(req.body.displayName, 80);
          if (cleanName.length >= 2) item.displayName = cleanName;
        }
        if (req.body?.squadRole !== undefined) {
          item.squadRole = cleanString(req.body.squadRole, 60) || undefined;
        }
        if (typeof req.body?.approved === 'boolean' && user.role === 'admin') {
          item.approved = req.body.approved;
          if (req.body.approved) {
            item.isDemo = false;
          }
        }
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'UPDATE_ENTRY',
        entityType: 'entry',
        entityId: entryId,
        summary: `Updated student entry ${updated.displayName} (${updated.houseId}, approved=${updated.approved}).`,
      });

      res.json(updated);
    },
  );

  router.delete(
    '/entries/:entryId',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const entryId = req.params.entryId;
      const db = store.getState();
      const exists = db.entries.find((e) => e.id === entryId);
      if (!exists) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }

      store.mutate((state) => {
        state.entries = state.entries.filter((e) => e.id !== entryId);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'DELETE_ENTRY',
        entityType: 'entry',
        entityId: entryId,
        summary: `Removed entry ${exists.displayName} (${exists.houseId}).`,
      });

      res.json({ ok: true });
    },
  );

  // ---------------------------------------------------------------------------
  // STUDENT DETAILS & INDIVIDUAL RANKINGS + SUPABASE BACKEND SYNC
  // ---------------------------------------------------------------------------
  router.get('/students/rankings', (_req, res) => {
    const db = store.getState();
    const mapped = buildSupabaseRankingTables({
      houses: db.houses,
      events: db.events,
      entries: db.entries,
      results: db.results,
      scoringConfig: db.scoringConfig,
    });
    res.json(mapped);
  });

  router.get(
    '/supabase/status',
    requireAuth,
    requireRole('organiser', 'admin'),
    async (_req: AuthenticatedRequest, res) => {
      const status = await checkSupabaseStatus(store.getState());
      res.json(status);
    },
  );

  router.post(
    '/supabase/sync',
    requireAuth,
    requireRole('organiser', 'admin'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const db = store.getState();
      const syncResult = await syncDatabaseToSupabase(db);
      const status = await checkSupabaseStatus(db);

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'SUPABASE_BACKEND_SYNC',
        entityType: 'settings',
        entityId: 'supabase-sync',
        summary: syncResult.ok
          ? `Synchronized ${syncResult.counts.students} student details, ${syncResult.counts.eventRankings} event rankings, and ${syncResult.counts.houseStandings} house standings to Supabase.`
          : `Attempted Supabase sync (${syncResult.error ?? 'table setup required'}).`,
      });

      res.json({
        syncResult,
        status,
      });
    },
  );

  // ---------------------------------------------------------------------------
  // ANNOUNCEMENTS EDITORIAL WORKFLOW (A05)
  // ---------------------------------------------------------------------------
  router.post(
    '/announcements',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const headline = cleanString(req.body?.headline, 140);
      const body = cleanString(req.body?.body, 1000);
      const category = (req.body?.category ?? 'official') as Announcement['category'];
      const publishNow = Boolean(req.body?.publishNow) && user.role === 'admin';

      if (headline.length < 4 || body.length < 8) {
        res.status(400).json({ error: 'Headline and announcement body are required.' });
        return;
      }

      const announcement: Announcement = {
        id: `ANN-${Date.now()}`,
        headline,
        body,
        category: ['official', 'schedule', 'result', 'ceremony', 'demo'].includes(category)
          ? category
          : 'official',
        status: publishNow ? 'published' : 'draft',
        isDemo: category === 'demo',
        publishedAt: publishNow ? new Date().toISOString() : null,
        revision: 1,
        authorRole: user.role,
      };

      store.mutate((state) => {
        state.announcements.unshift(announcement);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: publishNow ? 'PUBLISH_ANNOUNCEMENT' : 'DRAFT_ANNOUNCEMENT',
        entityType: 'announcement',
        entityId: announcement.id,
        summary: `${publishNow ? 'Published' : 'Drafted'} announcement: "${headline}".`,
      });

      res.status(201).json(announcement);
    },
  );

  router.patch(
    '/announcements/:id/status',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const status = req.body?.status as Announcement['status'];
      if (!['draft', 'approved', 'published', 'archived'].includes(status)) {
        res.status(400).json({ error: 'Invalid announcement status.' });
        return;
      }

      const db = store.getState();
      const target = db.announcements.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Announcement not found.' });
        return;
      }

      let updated = target;
      store.mutate((state) => {
        const item = state.announcements.find((a) => a.id === id);
        if (!item) return;
        item.status = status;
        item.revision += 1;
        if (status === 'published' && !item.publishedAt) {
          item.publishedAt = new Date().toISOString();
        }
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: `ANNOUNCEMENT_${status.toUpperCase()}`,
        entityType: 'announcement',
        entityId: id,
        summary: `Updated announcement "${target.headline}" status to ${status}.`,
      });

      res.json(updated);
    },
  );

  // ---------------------------------------------------------------------------
  // MEDIA GALLERY & PREVIOUS-YEAR SPORTS PHOTOS (P16, P13, Q02, A05)
  // ---------------------------------------------------------------------------
  const VALID_MEDIA_CATEGORIES = new Set<MediaStory['category']>([
    'Athletics',
    'Team Sports',
    'Ceremonies',
    'House Spirit',
    'Archive Highlight',
  ]);

  router.post(
    '/media',
    requireAuth,
    requireRole('organiser', 'admin'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const title = cleanString(req.body?.title, 120);
      const caption = cleanString(req.body?.caption, 500);
      const collection =
        req.body?.collection === 'archive' ? 'archive' : 'current';
      const rawYear = Number(req.body?.editionYear);
      const editionYear =
        Number.isInteger(rawYear) && rawYear >= 1990 && rawYear <= 2035
          ? rawYear
          : collection === 'archive'
            ? 2025
            : 2026;
      const editionLabel =
        cleanString(req.body?.editionLabel, 80) ||
        (collection === 'archive'
          ? `Invictus 1.0 (${editionYear})`
          : `Invictus 2.0 (${editionYear})`);
      const rawCategory = req.body?.category as MediaStory['category'];
      const category: MediaStory['category'] = VALID_MEDIA_CATEGORIES.has(
        rawCategory,
      )
        ? rawCategory
        : collection === 'archive'
          ? 'Archive Highlight'
          : 'Athletics';
      const rawHouseId = req.body?.houseId;
      const houseId: HouseId | null =
        typeof rawHouseId === 'string' && VALID_HOUSES.has(rawHouseId as HouseId)
          ? (rawHouseId as HouseId)
          : null;
      const credit = cleanString(req.body?.credit, 80) || null;
      const consentVerified = Boolean(req.body?.consentVerified);
      const isDemo = Boolean(req.body?.isDemo);
      const publishRequested = Boolean(req.body?.publishNow);
      const imageDataUrl =
        typeof req.body?.imageDataUrl === 'string'
          ? req.body.imageDataUrl.trim()
          : '';

      if (title.length < 3) {
        res.status(400).json({ error: 'Photo title must be at least 3 characters.' });
        return;
      }
      if (caption.length < 5) {
        res.status(400).json({ error: 'Caption must be at least 5 characters.' });
        return;
      }

      // Enforce Q02 consent gate if Admin attempts immediate publication
      let initialStatus: MediaStory['status'] = 'draft';
      if (publishRequested && user.role === 'admin') {
        const consentCheck = canPublishMediaItem({ consentVerified, isDemo });
        if (!consentCheck.allowed) {
          res.status(400).json({ error: consentCheck.reason });
          return;
        }
        initialStatus = 'published';
      }

      let imageUrl: string | null = null;
      if (imageDataUrl) {
        try {
          const validated = validateBase64ImageUpload(imageDataUrl);
          ensureUploadsDir();
          const filename = `${crypto.randomUUID()}.${validated.extension}`;
          const targetPath = resolveSafeUploadPath(filename);
          if (!targetPath) {
            res.status(500).json({ error: 'Unable to allocate safe media storage path.' });
            return;
          }
          fs.writeFileSync(targetPath, validated.buffer);
          const supabasePublicUrl = await uploadImageToSupabaseStorage(
            filename,
            validated.buffer,
            validated.mimeType,
          );
          imageUrl = supabasePublicUrl ?? imageDataUrl;
        } catch (err) {
          res.status(400).json({
            error:
              err instanceof Error
                ? err.message
                : 'Invalid image file uploaded.',
          });
          return;
        }
      }

      const studentName = cleanString(req.body?.studentName, 100) || null;
      const achievementBadge = cleanString(req.body?.achievementBadge, 80) || null;
      const eventName = cleanString(req.body?.eventName, 120) || null;
      const featuredInSlideshow =
        typeof req.body?.featuredInSlideshow === 'boolean'
          ? req.body.featuredInSlideshow
          : true;

      const now = new Date().toISOString();
      const record: MediaStory = {
        id: `MED-${Date.now()}`,
        title,
        caption,
        collection,
        editionYear,
        editionLabel,
        category,
        houseId,
        imageUrl,
        credit,
        consentVerified,
        status: initialStatus,
        isDemo,
        publishedAt: initialStatus === 'published' ? now : null,
        uploadedByRole: user.role,
        uploadedAt: now,
        studentName,
        achievementBadge,
        eventName,
        featuredInSlideshow,
      };

      store.mutate((state) => {
        state.mediaStories.unshift(record);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: imageUrl ? 'UPLOAD_MEDIA_PHOTO' : 'CREATE_MEDIA_STORY',
        entityType: 'media',
        entityId: record.id,
        summary: `${initialStatus === 'published' ? 'Published' : 'Uploaded draft'} ${collection === 'archive' ? `archive photo (${editionLabel})` : '2026 gallery item'}: "${title}"${studentName ? ` (Winner: ${studentName})` : ''} (consent=${consentVerified}).`,
      });

      res.status(201).json(record);
    },
  );

  router.patch(
    '/media/:id',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const db = store.getState();
      const target = db.mediaStories.find((m) => m.id === id);
      if (!target) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }

      const nextStatus = req.body?.status as MediaStory['status'] | undefined;
      if (
        nextStatus !== undefined &&
        !['draft', 'published', 'archived'].includes(nextStatus)
      ) {
        res.status(400).json({ error: 'Invalid media status.' });
        return;
      }

      const nextConsent =
        typeof req.body?.consentVerified === 'boolean'
          ? req.body.consentVerified
          : target.consentVerified;
      const effectiveStatus = nextStatus ?? target.status;

      if (effectiveStatus === 'published') {
        const consentCheck = canPublishMediaItem({
          consentVerified: nextConsent,
          isDemo: target.isDemo,
        });
        if (!consentCheck.allowed) {
          res.status(400).json({ error: consentCheck.reason });
          return;
        }
      }

      const prev = {
        status: target.status,
        consentVerified: target.consentVerified,
        featuredInSlideshow: target.featuredInSlideshow,
      };

      let updated = target;
      store.mutate((state) => {
        const item = state.mediaStories.find((m) => m.id === id);
        if (!item) return;
        item.consentVerified = nextConsent;
        item.status = effectiveStatus;
        if (typeof req.body?.featuredInSlideshow === 'boolean') {
          item.featuredInSlideshow = req.body.featuredInSlideshow;
        }
        if (req.body?.studentName !== undefined) {
          item.studentName = cleanString(req.body.studentName, 100) || null;
        }
        if (req.body?.achievementBadge !== undefined) {
          item.achievementBadge = cleanString(req.body.achievementBadge, 80) || null;
        }
        if (req.body?.eventName !== undefined) {
          item.eventName = cleanString(req.body.eventName, 120) || null;
        }
        if (effectiveStatus === 'published' && !item.publishedAt) {
          item.publishedAt = new Date().toISOString();
        }
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: `MEDIA_${effectiveStatus.toUpperCase()}`,
        entityType: 'media',
        entityId: id,
        summary: `Updated media item "${target.title}": status=${updated.status}, consentVerified=${updated.consentVerified}, slideshow=${Boolean(updated.featuredInSlideshow)}.`,
        previousValue: prev,
        newValue: {
          status: updated.status,
          consentVerified: updated.consentVerified,
          featuredInSlideshow: updated.featuredInSlideshow,
        },
      });

      res.json(updated);
    },
  );

  router.delete(
    '/media/:id',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const db = store.getState();
      const target = db.mediaStories.find((m) => m.id === id);
      if (!target) {
        res.status(404).json({ error: 'Media item not found.' });
        return;
      }

      if (target.imageUrl && target.imageUrl.startsWith('/api/uploads/')) {
        const filename = target.imageUrl.slice('/api/uploads/'.length);
        const safePath = resolveSafeUploadPath(filename);
        if (safePath && fs.existsSync(safePath)) {
          try {
            fs.unlinkSync(safePath);
          } catch {
            // Ignore unlink error if file already removed
          }
        }
      }

      store.mutate((state) => {
        state.mediaStories = state.mediaStories.filter((m) => m.id !== id);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'DELETE_MEDIA_ITEM',
        entityType: 'media',
        entityId: id,
        summary: `Removed media item "${target.title}" (${target.editionLabel}).`,
      });

      res.json({ ok: true });
    },
  );

  // ---------------------------------------------------------------------------
  // HISTORICAL ARCHIVE — PAST EDITIONS LEDGER (P13, A05)
  // ---------------------------------------------------------------------------
  router.post(
    '/archive-editions',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const editionName = cleanString(req.body?.editionName, 80);
      const rawYear = Number(req.body?.year);
      const championHouse = cleanString(req.body?.championHouse, 80);
      const runnerUpHouse = cleanString(req.body?.runnerUpHouse, 80) || null;
      const highlights = cleanString(req.body?.highlights, 400);
      const verified = Boolean(req.body?.verified);
      const isDemo = Boolean(req.body?.isDemo);
      const publishNow = Boolean(req.body?.publishNow) && user.role === 'admin';

      if (editionName.length < 3) {
        res.status(400).json({ error: 'Edition name is required (at least 3 characters).' });
        return;
      }
      if (!Number.isInteger(rawYear) || rawYear < 1990 || rawYear > 2030) {
        res.status(400).json({ error: 'Enter a valid edition year (1990–2030).' });
        return;
      }
      if (championHouse.length < 2) {
        res.status(400).json({ error: 'Champion house or status is required.' });
        return;
      }
      if (highlights.length < 5) {
        res.status(400).json({ error: 'Provide a short edition highlight summary.' });
        return;
      }

      const record: ArchiveEditionRecord = {
        id: `ARCH-${Date.now()}`,
        editionName,
        year: rawYear,
        championHouse,
        runnerUpHouse,
        highlights,
        verified: isDemo ? false : verified,
        isDemo,
        status: publishNow ? 'published' : 'draft',
      };

      store.mutate((state) => {
        state.archiveEditions.unshift(record);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: publishNow ? 'PUBLISH_ARCHIVE_EDITION' : 'DRAFT_ARCHIVE_EDITION',
        entityType: 'archive',
        entityId: record.id,
        summary: `${publishNow ? 'Published' : 'Drafted'} historical archive record for ${editionName} (${rawYear}).`,
      });

      res.status(201).json(record);
    },
  );

  router.patch(
    '/archive-editions/:id/status',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const status = req.body?.status;
      if (status !== 'draft' && status !== 'published') {
        res.status(400).json({ error: 'Status must be draft or published.' });
        return;
      }

      const db = store.getState();
      const target = db.archiveEditions.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Archive edition record not found.' });
        return;
      }

      let updated = target;
      store.mutate((state) => {
        const item = state.archiveEditions.find((a) => a.id === id);
        if (!item) return;
        item.status = status;
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: `ARCHIVE_EDITION_${status.toUpperCase()}`,
        entityType: 'archive',
        entityId: id,
        summary: `Updated archive edition "${target.editionName}" (${target.year}) status to ${status}.`,
      });

      res.json(updated);
    },
  );

  router.delete(
    '/archive-editions/:id',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const db = store.getState();
      const target = db.archiveEditions.find((a) => a.id === id);
      if (!target) {
        res.status(404).json({ error: 'Archive edition record not found.' });
        return;
      }

      store.mutate((state) => {
        state.archiveEditions = state.archiveEditions.filter((a) => a.id !== id);
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'DELETE_ARCHIVE_EDITION',
        entityType: 'archive',
        entityId: id,
        summary: `Removed archive edition record "${target.editionName}" (${target.year}).`,
      });

      res.json({ ok: true });
    },
  );

  // ---------------------------------------------------------------------------
  // COMMUNITY MODERATION (Organiser & Admin — P18)
  // ---------------------------------------------------------------------------
  router.patch(
    '/community/:id/moderate',
    requireAuth,
    requireRole('organiser', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const id = req.params.id;
      const decision = req.body?.decision;
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      const db = store.getState();
      const msg = db.communityMessages.find((m) => m.id === id);
      if (!msg) {
        res.status(404).json({ error: 'Community message not found.' });
        return;
      }

      let updated = msg;
      store.mutate((state) => {
        const item = state.communityMessages.find((m) => m.id === id);
        if (!item) return;
        item.status = decision;
        item.moderatedBy = user.displayName;
        item.moderatedAt = new Date().toISOString();
        updated = item;
      });

      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: `COMMUNITY_${decision.toUpperCase()}`,
        entityType: 'community',
        entityId: id,
        summary: `${decision === 'approved' ? 'Approved' : 'Rejected'} community message from ${msg.authorName}.`,
      });

      res.json(updated);
    },
  );

  // ---------------------------------------------------------------------------
  // ADMIN EDITION SETTINGS & RESET (A01)
  // ---------------------------------------------------------------------------
  router.patch(
    '/settings',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      const prev = structuredClone(store.getState().settings);

      store.mutate((state) => {
        if (typeof req.body?.standingsFinalised === 'boolean') {
          state.settings.standingsFinalised = req.body.standingsFinalised;
        }
        if (req.body?.collegeName !== undefined) {
          state.settings.collegeName = cleanString(req.body.collegeName, 120) || null;
        }
        if (req.body?.eventTheme !== undefined) {
          state.settings.eventTheme = cleanString(req.body.eventTheme, 120) || null;
        }
        if (req.body?.eventMotto !== undefined) {
          state.settings.eventMotto = cleanString(req.body.eventMotto, 140) || null;
        }
      });

      const next = store.getState().settings;
      store.appendAudit({
        actorRole: user.role,
        actorName: user.displayName,
        action: 'UPDATE_EDITION_SETTINGS',
        entityType: 'settings',
        entityId: 'invictus-2.0',
        summary: `Updated edition settings (standingsFinalised=${next.standingsFinalised}).`,
        previousValue: {
          standingsFinalised: prev.standingsFinalised,
          collegeName: prev.collegeName,
        },
        newValue: {
          standingsFinalised: next.standingsFinalised,
          collegeName: next.collegeName,
        },
      });

      res.json(next);
    },
  );

  router.post(
    '/admin/reset-seed',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const user = req.staffUser!;
      store.resetKeepCredentials(user.displayName);
      res.json({ ok: true });
    },
  );

  return router;
}
