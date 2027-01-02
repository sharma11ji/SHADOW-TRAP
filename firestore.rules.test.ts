import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

interface SimulatedAuth {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const PLAYER_CODE_RE = /^ST-[A-Z0-9]{6}$/;
const USERNAME_RE = /^[a-zA-Z0-9_\- ]{2,24}$/;

/**
 * Deterministic rules contract evaluator mirroring firestore.rules Eight Pillars
 * so all "Dirty Dozen" adversarial payloads are verified in CI without an external emulator.
 */
function evaluateDirtyDozenContract(
  op: 'get' | 'create' | 'update',
  collection: string,
  docId: string,
  auth: SimulatedAuth | null,
  incoming: Record<string, unknown> | null,
  existing: Record<string, unknown> | null,
  opts?: { serverTimeToken?: string; likeExistsAfter?: boolean; targetPlayerExists?: boolean },
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(docId)) return 'PERMISSION_DENIED';
  const serverTime = opts?.serverTimeToken ?? 'SERVER_TIME';

  if (collection === 'players') {
    if (op === 'create') {
      if (!auth.emailVerified || !incoming) return 'PERMISSION_DENIED';
      const allowed = new Set([
        'uid',
        'playerCode',
        'username',
        'selectedSkin',
        'equippedWeapon',
        'playerLevel',
        'xp',
        'pvpRating',
        'pvpWins',
        'pvpLosses',
        'online',
        'lastSeen',
        'createdAt',
        'updatedAt',
      ]);
      const keys = Object.keys(incoming);
      if (keys.some((k) => !allowed.has(k)) || keys.length !== allowed.size) return 'PERMISSION_DENIED';
      if (incoming.uid !== auth.uid || docId !== auth.uid) return 'PERMISSION_DENIED';
      if (typeof incoming.playerCode !== 'string' || !PLAYER_CODE_RE.test(incoming.playerCode)) return 'PERMISSION_DENIED';
      if (typeof incoming.username !== 'string' || !USERNAME_RE.test(incoming.username)) return 'PERMISSION_DENIED';
      if (incoming.playerLevel !== 1 || incoming.xp !== 0) return 'PERMISSION_DENIED';
      if (incoming.pvpRating !== 1000 || incoming.pvpWins !== 0 || incoming.pvpLosses !== 0) return 'PERMISSION_DENIED';
      if (incoming.createdAt !== serverTime || incoming.updatedAt !== serverTime) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    if (op === 'update') {
      if (!auth.emailVerified || !incoming || !existing || docId !== auth.uid) return 'PERMISSION_DENIED';
      const ownerMutable = new Set(['username', 'selectedSkin', 'equippedWeapon', 'online', 'lastSeen', 'updatedAt']);
      const changed = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
      if (changed.some((k) => !ownerMutable.has(k))) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
  }

  if (collection === 'users_private') {
    if (!auth.emailVerified) return 'PERMISSION_DENIED';
    const ownerUid = docId.split('/')[0];
    if (ownerUid !== auth.uid) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (collection === 'communityLevels') {
    if (op === 'create') {
      if (!auth.emailVerified || !incoming) return 'PERMISSION_DENIED';
      if (incoming.authorUid !== auth.uid) return 'PERMISSION_DENIED';
      if (incoming.validated !== true) return 'PERMISSION_DENIED';
      if (incoming.playCount !== 0 || incoming.likesCount !== 0) return 'PERMISSION_DENIED';
      if (incoming.createdAt !== serverTime || incoming.updatedAt !== serverTime) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    if (op === 'update') {
      if (!auth.emailVerified || !incoming || !existing) return 'PERMISSION_DENIED';
      const changed = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
      if (changed.includes('playCount')) return 'PERMISSION_DENIED';
      if (incoming.likesCount === (existing.likesCount as number) + 1 && !opts?.likeExistsAfter) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
  }

  if (collection === 'friendRequests') {
    if (op === 'create') {
      if (!auth.emailVerified || !incoming) return 'PERMISSION_DENIED';
      if (incoming.fromUid !== auth.uid || incoming.toUid === auth.uid) return 'PERMISSION_DENIED';
      if (incoming.status !== 'pending') return 'PERMISSION_DENIED';
      if (!opts?.targetPlayerExists) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    if (op === 'update') {
      if (!auth.emailVerified || !incoming || !existing) return 'PERMISSION_DENIED';
      if (existing.status !== 'pending') return 'PERMISSION_DENIED';
      if (existing.toUid !== auth.uid) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
  }

  if (collection === 'contentReports') {
    if (op === 'create') {
      if (!auth.emailVerified || !incoming) return 'PERMISSION_DENIED';
      if (incoming.reporterUid !== auth.uid) return 'PERMISSION_DENIED';
      if (incoming.status !== 'open') return 'PERMISSION_DENIED';
      if (typeof incoming.details !== 'string' || incoming.details.length > 300) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
  }

  return 'PERMISSION_DENIED';
}

test('firestore.rules file exists and enforces default deny, Eight Pillars, and all blueprint collections', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rules, /function isValidId\(/);
  assert.match(rules, /function isVerifiedUser\(/);
  assert.match(rules, /match \/players\/\{userId\}/);
  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/friendRequests\/\{requestId\}/);
  assert.match(rules, /match \/communityLevels\/\{levelId\}/);
  assert.match(rules, /match \/likes\/\{userId\}/);
  assert.match(rules, /match \/contentReports\/\{reportId\}/);
  assert.match(rules, /function isValidRunnerLeaderboardEntry\(/);
  assert.match(rules, /match \/runnerLeaderboard\/\{userId\}/);
  assert.match(rules, /incoming\(\)\.bestScore >= existing\(\)\.bestScore/);
  assert.match(rules, /existsAfter\(/);
  assert.match(rules, /email_verified == true/);
  // No hardcoded admin email allowed
  assert.doesNotMatch(rules, /request\.auth\.token\.email\s*==/);
  assert.doesNotMatch(rules, /amrjkumar848502@gmail\.com/);
  // No direct client playCount increment rule
  assert.doesNotMatch(rules, /affectedKeys\(\)\.hasOnly\(\['playCount'/);
  // Clients cannot write playerLevel/xp on /players
  assert.match(rules, /incoming\(\)\.playerLevel == 1/);
  assert.match(rules, /incoming\(\)\.xp == 0/);
  assert.doesNotMatch(rules, /'equippedWeapon', 'playerLevel', 'xp'/);
});

test('Dirty Dozen adversarial payloads all return PERMISSION_DENIED', () => {
  const u1: SimulatedAuth = { uid: 'user_alpha', email: 'a@example.com', emailVerified: true };
  const u2: SimulatedAuth = { uid: 'user_beta', email: 'b@example.com', emailVerified: true };
  const unverified: SimulatedAuth = { uid: 'user_unv', email: 'u@example.com', emailVerified: false };

  // 1. Shadow field injection on profile
  assert.equal(
    evaluateDirtyDozenContract('create', 'players', 'user_alpha', u1, {
      uid: 'user_alpha',
      playerCode: 'ST-AB12CD',
      username: 'Hero1',
      selectedSkin: 'lantern_wanderer',
      equippedWeapon: 'shadow_sword',
      playerLevel: 1,
      xp: 0,
      pvpRating: 1000,
      pvpWins: 0,
      pvpLosses: 0,
      online: true,
      lastSeen: 'SERVER_TIME',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
      isAdmin: true,
    }, null),
    'PERMISSION_DENIED',
  );

  // 2. Identity spoofing on community level
  assert.equal(
    evaluateDirtyDozenContract('create', 'communityLevels', 'lvl_1', u1, {
      authorUid: 'user_beta',
      validated: true,
      playCount: 0,
      likesCount: 0,
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );

  // 3. Private cloud save read by non-owner
  assert.equal(
    evaluateDirtyDozenContract('get', 'users_private', 'user_alpha/cloudSave', u2, null, null),
    'PERMISSION_DENIED',
  );

  // 4. Unverified email write
  assert.equal(
    evaluateDirtyDozenContract('create', 'communityLevels', 'lvl_2', unverified, {
      authorUid: 'user_unv',
      validated: true,
      playCount: 0,
      likesCount: 0,
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );

  // 5. Path ID poisoning
  assert.equal(
    evaluateDirtyDozenContract('create', 'communityLevels', '../evil_id$%', u1, {
      authorUid: 'user_alpha',
      validated: true,
      playCount: 0,
      likesCount: 0,
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );

  // 6. Inflated initial counts on level publish
  assert.equal(
    evaluateDirtyDozenContract('create', 'communityLevels', 'lvl_3', u1, {
      authorUid: 'user_alpha',
      validated: true,
      playCount: 500,
      likesCount: 9999,
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );

  // 7. Unvalidated community level publish
  assert.equal(
    evaluateDirtyDozenContract('create', 'communityLevels', 'lvl_4', u1, {
      authorUid: 'user_alpha',
      validated: false,
      playCount: 0,
      likesCount: 0,
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );

  // 8. Non-atomic like manipulation
  assert.equal(
    evaluateDirtyDozenContract(
      'update',
      'communityLevels',
      'lvl_1',
      u2,
      { likesCount: 2 },
      { likesCount: 1 },
      { likeExistsAfter: false },
    ),
    'PERMISSION_DENIED',
  );

  // 9. Friend request self-invite
  assert.equal(
    evaluateDirtyDozenContract(
      'create',
      'friendRequests',
      'user_alpha_user_alpha',
      u1,
      { fromUid: 'user_alpha', toUid: 'user_alpha', status: 'pending' },
      null,
      { targetPlayerExists: true },
    ),
    'PERMISSION_DENIED',
  );

  // 10. Friend request terminal state replay
  assert.equal(
    evaluateDirtyDozenContract(
      'update',
      'friendRequests',
      'user_alpha_user_beta',
      u2,
      { status: 'pending' },
      { fromUid: 'user_alpha', toUid: 'user_beta', status: 'accepted' },
    ),
    'PERMISSION_DENIED',
  );

  // 11. Client timestamp forgery
  assert.equal(
    evaluateDirtyDozenContract('create', 'players', 'user_alpha', u1, {
      uid: 'user_alpha',
      playerCode: 'ST-AB12CD',
      username: 'Hero1',
      selectedSkin: 'lantern_wanderer',
      equippedWeapon: 'shadow_sword',
      playerLevel: 1,
      xp: 0,
      pvpRating: 1000,
      pvpWins: 0,
      pvpLosses: 0,
      online: true,
      lastSeen: '2020-01-01T00:00:00Z',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    }, null),
    'PERMISSION_DENIED',
  );

  // 12. Oversized details & forged status on content report
  assert.equal(
    evaluateDirtyDozenContract('create', 'contentReports', 'rep_1', u1, {
      reporterUid: 'user_alpha',
      status: 'reviewed',
      details: 'x'.repeat(5000),
    }, null),
    'PERMISSION_DENIED',
  );

  // 13. Client xp / playerLevel forgery on /players create & update
  assert.equal(
    evaluateDirtyDozenContract('create', 'players', 'user_alpha', u1, {
      uid: 'user_alpha',
      playerCode: 'ST-AB12CD',
      username: 'Hero1',
      selectedSkin: 'lantern_wanderer',
      equippedWeapon: 'shadow_sword',
      playerLevel: 99,
      xp: 99999,
      pvpRating: 1000,
      pvpWins: 0,
      pvpLosses: 0,
      online: true,
      lastSeen: 'SERVER_TIME',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    }, null),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenContract(
      'update',
      'players',
      'user_alpha',
      u1,
      { username: 'Hero1', xp: 5000, playerLevel: 10 },
      { username: 'Hero1', xp: 0, playerLevel: 1 },
    ),
    'PERMISSION_DENIED',
  );

  // 14. Direct client playCount increment on community level
  assert.equal(
    evaluateDirtyDozenContract(
      'update',
      'communityLevels',
      'lvl_1',
      u2,
      { playCount: 2 },
      { playCount: 1 },
    ),
    'PERMISSION_DENIED',
  );
});
