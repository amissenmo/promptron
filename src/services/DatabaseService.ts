import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  SaasDatabaseState,
  SaasUser,
  PaymentOrder,
  SupportTicket,
  TicketDepartment,
  TicketPriority,
  TicketStatus,
  PlatformSettings,
  PackagePlan,
  BlogArticle,
  AdminNotificationItem,
  AdminAuditLogEntry,
  PromptProjectThreadRecord,
  TokenLedgerEntry,
  FREE_TIER_TOKEN_CAP,
  FREE_TIER_REFILL_WINDOW_MS,
  isPaidPackageTitle,
  isFreeRefillEligibleUser,
  createProductionSaasDatabase,
  authenticateSaasAccount,
  registerCustomerAccount,
  provisionOrFetchGoogleUser,
  submitReceiptOrder,
  validateReceiptImageDataUrl,
  approveOrderByAdmin,
  rejectOrderByAdmin,
  setUserBanStatusByAdmin,
  saveOrUpdateBlogArticle,
  deleteBlogArticleByAdmin,
  addBlogComment,
  purgeDatabaseRecords,
  validateStrictAccountUniqueness,
} from '../utils/saasStore';
import {
  PromptModeId,
  GeneratedPromptItem,
  PromptThreadStep,
  canAffordMode,
  deductModeTokens,
  MODE_TOKEN_COSTS,
} from '../utils/promptEngine';
import {
  StoredServerAiConfig,
  PublicSanitizedAiConfig,
  EffectiveAiConfig,
  DEFAULT_GAPGPT_BASE_URL,
  DEFAULT_TIER_MODELS,
  validateGapGptBaseUrl,
  normalizeGapGptBaseUrl,
  resolveEffectiveAiConfig,
  toPublicSanitizedAiConfig,
} from './aiProvider';

export interface GuestQuotaRecord {
  key: string;
  tokens: number;
  totalUsed: number;
  createdAt: string;
  updatedAt: string;
}

export interface PersistentServerStore {
  schemaVersion: number;
  db: SaasDatabaseState;
  guestQuotas: Record<string, GuestQuotaRecord>;
  totalPromptsGenerated: number;
  totalTokensConsumed: number;
  appliedMigrations: string[];
  aiConfig?: StoredServerAiConfig;
  updatedAt: string;
}

export const CURRENT_DB_SCHEMA_VERSION = 5;

/**
 * Idempotent, strictly non-destructive SQL migrations for PostgreSQL production deployments.
 * NEVER uses DROP TABLE, TRUNCATE, or force-sync commands.
 */
export const SAFE_PRODUCTION_MIGRATIONS: ReadonlyArray<{
  id: string;
  description: string;
  sql: string;
}> = [
  {
    id: '001_init_core_tables_if_not_exists',
    description:
      'Create core tables (users, orders, support_tickets, blog_articles, platform_settings, guest_quotas) if they do not exist',
    sql: `
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(128) PRIMARY KEY,
        role VARCHAR(32) NOT NULL DEFAULT 'customer',
        full_name VARCHAR(255) NOT NULL,
        username VARCHAR(128) NOT NULL UNIQUE,
        email VARCHAR(255) NOT NULL UNIQUE,
        mobile VARCHAR(32) NOT NULL DEFAULT '',
        national_id VARCHAR(16) DEFAULT '',
        tokens INTEGER NOT NULL DEFAULT 10,
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        auth_provider VARCHAR(32) NOT NULL DEFAULT 'credentials',
        created_at VARCHAR(64) NOT NULL
      );
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(128) PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        package_id VARCHAR(128) NOT NULL,
        amount_toman BIGINT NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at VARCHAR(64) NOT NULL
      );
      CREATE TABLE IF NOT EXISTS support_tickets (
        id VARCHAR(128) PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        title VARCHAR(255) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'open',
        created_at VARCHAR(64) NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guest_quotas (
        quota_key VARCHAR(255) PRIMARY KEY,
        remaining_tokens INTEGER NOT NULL DEFAULT 10,
        total_used INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `,
  },
  {
    id: '002_add_national_id_and_oauth_columns_safely',
    description:
      'Non-destructively add national_id and photo_url columns to existing production tables',
    sql: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS national_id VARCHAR(16) DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT '';
      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS user_national_id VARCHAR(16) DEFAULT '';
    `,
  },
  {
    id: '003_add_ai_engine_config_table',
    description:
      'Create server-only ai_engine_config table for GapGPT gateway URL, encrypted/server key, and tier models',
    sql: `
      CREATE TABLE IF NOT EXISTS ai_engine_config (
        id VARCHAR(64) PRIMARY KEY,
        base_url VARCHAR(512) NOT NULL DEFAULT 'https://api.gapgpt.ir/v1',
        api_key TEXT NOT NULL DEFAULT '',
        tier1_model VARCHAR(128) NOT NULL DEFAULT 'gpt-4o-mini',
        tier2_model VARCHAR(128) NOT NULL DEFAULT 'claude-sonnet-4-6',
        tier3_model VARCHAR(128) NOT NULL DEFAULT 'claude-opus-4-7',
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `,
  },
  {
    id: '004_add_free_tier_refill_columns_safely',
    description:
      'Non-destructively add has_purchased_subscription and free_token_refill_at columns to users without touching existing balances',
    sql: `
      ALTER TABLE users ADD COLUMN IF NOT EXISTS has_purchased_subscription BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS free_token_refill_at VARCHAR(64) DEFAULT NULL;
    `,
  },
];

const DESTRUCTIVE_DB_PATTERNS = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+DATABASE\b/i,
  /\bDROP\s+SCHEMA\b/i,
  /\bTRUNCATE\s+TABLE\b/i,
  /\bTRUNCATE\b/i,
  /sync\s*\(\s*\{\s*force\s*:\s*true\s*\}\s*\)/i,
  /db:push\s+--force-reset/i,
  /migrate\s+reset/i,
];

/**
 * Audits SQL/ORM migration commands and blocks any destructive operation in production.
 */
export function assertSafeDatabaseMigration(
  commandOrSql: string,
  nodeEnv: string = process.env.NODE_ENV || 'development'
): { safe: boolean; reason?: string } {
  for (const pattern of DESTRUCTIVE_DB_PATTERNS) {
    if (pattern.test(commandOrSql)) {
      const reason = `Blocked destructive database operation matching ${pattern.toString()} in environment "${nodeEnv}".`;
      if (
        nodeEnv === 'production' ||
        process.env.DB_ALLOW_DESTRUCTIVE_SYNC !== 'true'
      ) {
        throw new Error(reason);
      }
      return { safe: false, reason };
    }
  }
  return { safe: true };
}

/**
 * Merges loaded production database records with any newly introduced schema fields
 * WITHOUT overwriting or resetting existing users, admin configurations, orders, or tickets.
 */
export function mergeNonDestructiveDatabaseState(
  existingDb: Partial<SaasDatabaseState>
): SaasDatabaseState {
  const baseline = createProductionSaasDatabase();
  const legacyUserIds = new Set(['usr-101', 'usr-102', 'usr-103']);
  const legacyOrderIds = new Set(['ORD-2409', 'ORD-2385']);
  const legacyTicketIds = new Set(['TCK-502', 'TCK-498']);
  const legacyCommentIds = new Set(['cmt-1', 'cmt-2']);

  const preservedOrders = Array.isArray(existingDb.orders)
    ? existingDb.orders.filter((o) => o && o.id && !legacyOrderIds.has(o.id))
    : [];

  const approvedOrders = preservedOrders.filter((o) => o.status === 'approved');

  const preservedUsers = Array.isArray(existingDb.users)
    ? existingDb.users
        .filter((u) => u && u.id && !legacyUserIds.has(u.id))
        .map((u) => {
          if (u.role === 'admin' || u.id === 'admin-master') {
            return {
              ...u,
              hasPurchasedSubscription: Boolean(u.hasPurchasedSubscription),
              freeTokenRefillAt: null,
            };
          }
          // Additive migration: infer paid history from existing approved orders or paid package title
          // without EVER mutating or resetting u.tokens.
          const inferredPaid =
            u.hasPurchasedSubscription === true ||
            !isFreeRefillEligibleUser(
              { ...u, hasPurchasedSubscription: false },
              approvedOrders
            );
          const validRefillAt =
            !inferredPaid &&
            typeof u.freeTokenRefillAt === 'string' &&
            u.freeTokenRefillAt.trim().length > 0 &&
            Number.isFinite(Date.parse(u.freeTokenRefillAt))
              ? u.freeTokenRefillAt
              : null;
          return {
            ...u,
            hasPurchasedSubscription: inferredPaid,
            freeTokenRefillAt: validRefillAt,
          };
        })
    : [];

  const preservedTickets = Array.isArray(existingDb.tickets)
    ? existingDb.tickets.filter((t) => t && t.id && !legacyTicketIds.has(t.id))
    : [];

  const preservedArticles =
    Array.isArray(existingDb.articles) && existingDb.articles.length > 0
      ? existingDb.articles.map((a) => ({
          ...a,
          comments: Array.isArray(a.comments)
            ? a.comments.filter(
                (c) =>
                  !legacyCommentIds.has(c.id) &&
                  c.userFullName !== 'سارا محمدی'
              )
            : [],
        }))
      : baseline.articles;

  const preservedPackages =
    Array.isArray(existingDb.packages) && existingDb.packages.length > 0
      ? existingDb.packages
      : baseline.packages;

  const preservedSettings: PlatformSettings = {
    ...baseline.settings,
    ...(existingDb.settings || {}),
  };

  return {
    users: preservedUsers,
    packages: preservedPackages,
    orders: preservedOrders,
    tickets: preservedTickets,
    notifications: Array.isArray(existingDb.notifications)
      ? existingDb.notifications
      : baseline.notifications,
    promptsByUser:
      existingDb.promptsByUser && typeof existingDb.promptsByUser === 'object'
        ? existingDb.promptsByUser
        : {},
    threadsByUser:
      existingDb.threadsByUser && typeof existingDb.threadsByUser === 'object'
        ? existingDb.threadsByUser
        : {},
    tokenLedgerByUser:
      existingDb.tokenLedgerByUser &&
      typeof existingDb.tokenLedgerByUser === 'object'
        ? existingDb.tokenLedgerByUser
        : {},
    articles: preservedArticles,
    settings: preservedSettings,
    auditLogs: Array.isArray(existingDb.auditLogs) ? existingDb.auditLogs : [],
  };
}

export const PARSPACK_DEFAULT_PVC_DIR = '/app/data';

export function isDirectoryWritable(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) return false;
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.R_OK | fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the persistent storage directory in strict priority order:
 *  1) Explicit constructor option (used by unit tests)
 *  2) process.env.PROMPTRON_DATA_DIR || process.env.DATA_DIR
 *  3) /app/data (if mounted and writable — ParsPack PVC)
 *  4) Fallback to path.join(process.cwd(), '.data')
 */
export function resolvePersistentDataDir(options?: {
  explicitDir?: string;
  env?: Record<string, string | undefined>;
  pvcDir?: string;
  cwd?: string;
  checkWritable?: (dirPath: string) => boolean;
}): string {
  const cwd = options?.cwd || process.cwd();
  const env = options?.env || process.env;
  const pvcDir = options?.pvcDir ?? PARSPACK_DEFAULT_PVC_DIR;
  const checkWritable = options?.checkWritable || isDirectoryWritable;

  if (options?.explicitDir && options.explicitDir.trim()) {
    return path.resolve(cwd, options.explicitDir.trim());
  }

  const envDir = (env.PROMPTRON_DATA_DIR || env.DATA_DIR || '').trim();
  if (envDir) {
    return path.resolve(cwd, envDir);
  }

  if (pvcDir && checkWritable(pvcDir)) {
    return path.resolve(pvcDir);
  }

  return path.join(cwd, '.data');
}

export class PersistentDatabaseService {
  private store: PersistentServerStore;
  private readonly persistToDisk: boolean;
  private readonly dataDir: string;
  private readonly dbFilePath: string;
  private readonly dbBackupFilePath: string;

  constructor(options?: { persistToDisk?: boolean; dataDir?: string }) {
    this.persistToDisk = options?.persistToDisk ?? true;
    this.dataDir = resolvePersistentDataDir({
      explicitDir: options?.dataDir,
    });
    this.dbFilePath = path.join(this.dataDir, 'promptron-live-db.json');
    this.dbBackupFilePath = path.join(
      this.dataDir,
      'promptron-live-db.json.bak'
    );
    this.runSafeStartupMigrations();
    this.store = this.loadFromDisk();
  }

  public getDataDir(): string {
    return this.dataDir;
  }

  /**
   * Validates all startup migrations to ensure zero destructive SQL or ORM sync commands run.
   */
  private runSafeStartupMigrations(): void {
    for (const migration of SAFE_PRODUCTION_MIGRATIONS) {
      assertSafeDatabaseMigration(migration.sql);
    }
  }

  private parseAndUpgradeStore(rawJson: string): PersistentServerStore | null {
    try {
      const parsed = JSON.parse(rawJson) as Partial<PersistentServerStore>;
      if (!parsed || !parsed.db || typeof parsed.db !== 'object') {
        return null;
      }
      const mergedDb = mergeNonDestructiveDatabaseState(parsed.db);
      const migrationIds = SAFE_PRODUCTION_MIGRATIONS.map((m) => m.id);
      return {
        schemaVersion: CURRENT_DB_SCHEMA_VERSION,
        db: mergedDb,
        guestQuotas:
          parsed.guestQuotas && typeof parsed.guestQuotas === 'object'
            ? parsed.guestQuotas
            : {},
        totalPromptsGenerated: Number(parsed.totalPromptsGenerated || 0),
        totalTokensConsumed: Number(parsed.totalTokensConsumed || 0),
        appliedMigrations: Array.from(
          new Set([...(parsed.appliedMigrations || []), ...migrationIds])
        ),
        aiConfig:
          parsed.aiConfig && typeof parsed.aiConfig === 'object'
            ? {
                baseUrl: normalizeGapGptBaseUrl(
                  String(parsed.aiConfig.baseUrl || DEFAULT_GAPGPT_BASE_URL)
                ),
                apiKey: String(parsed.aiConfig.apiKey || ''),
                tier1Model: String(
                  parsed.aiConfig.tier1Model || DEFAULT_TIER_MODELS[1]
                ),
                tier2Model: String(
                  parsed.aiConfig.tier2Model || DEFAULT_TIER_MODELS[2]
                ),
                tier3Model: String(
                  parsed.aiConfig.tier3Model || DEFAULT_TIER_MODELS[3]
                ),
                updatedAt:
                  parsed.aiConfig.updatedAt || new Date().toISOString(),
              }
            : undefined,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  private loadFromDisk(): PersistentServerStore {
    if (this.persistToDisk) {
      // 1. Attempt loading primary persistent database file
      if (fs.existsSync(this.dbFilePath)) {
        try {
          const raw = fs.readFileSync(this.dbFilePath, 'utf-8');
          const upgraded = this.parseAndUpgradeStore(raw);
          if (upgraded) {
            return upgraded;
          }
        } catch (err) {
          console.error(
            '[Promptron DB] Error reading primary database file, attempting backup recovery:',
            err
          );
        }
      }

      // 2. Attempt automatic recovery from atomic .bak file if primary was interrupted
      if (fs.existsSync(this.dbBackupFilePath)) {
        try {
          const backupRaw = fs.readFileSync(this.dbBackupFilePath, 'utf-8');
          const recovered = this.parseAndUpgradeStore(backupRaw);
          if (recovered) {
            console.warn(
              '[Promptron DB] Successfully recovered production state from .bak snapshot.'
            );
            this.saveToDisk(recovered);
            return recovered;
          }
        } catch (err) {
          console.error('[Promptron DB] Error reading backup database file:', err);
        }
      }

      // 3. CRITICAL PRODUCTION GUARD: Never overwrite an existing non-empty production file
      const primaryExistsWithData =
        fs.existsSync(this.dbFilePath) &&
        fs.statSync(this.dbFilePath).size > 16;
      if (primaryExistsWithData && process.env.NODE_ENV === 'production') {
        console.error(
          '[Promptron DB] CRITICAL: Existing production database file could not be parsed. Skipping destructive overwrite to protect disk state.'
        );
        return {
          schemaVersion: CURRENT_DB_SCHEMA_VERSION,
          db: createProductionSaasDatabase(),
          guestQuotas: {},
          totalPromptsGenerated: 0,
          totalTokensConsumed: 0,
          appliedMigrations: SAFE_PRODUCTION_MIGRATIONS.map((m) => m.id),
          updatedAt: new Date().toISOString(),
        };
      }
    }

    // 4. First-time bootstrap (only runs when no database file exists yet)
    const initial: PersistentServerStore = {
      schemaVersion: CURRENT_DB_SCHEMA_VERSION,
      db: createProductionSaasDatabase(),
      guestQuotas: {},
      totalPromptsGenerated: 0,
      totalTokensConsumed: 0,
      appliedMigrations: SAFE_PRODUCTION_MIGRATIONS.map((m) => m.id),
      updatedAt: new Date().toISOString(),
    };
    this.saveToDisk(initial);
    return initial;
  }

  /**
   * Atomically persists database state using a write-ahead temporary file (.tmp) and backup (.bak)
   * so container restarts or crashes never corrupt or wipe production data.
   */
  private saveToDisk(storeToSave: PersistentServerStore = this.store): void {
    storeToSave.updatedAt = new Date().toISOString();
    storeToSave.schemaVersion = CURRENT_DB_SCHEMA_VERSION;
    if (!this.persistToDisk) return;
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      const serialized = JSON.stringify(storeToSave, null, 2);
      const tempFilePath = `${this.dbFilePath}.tmp`;

      fs.writeFileSync(tempFilePath, serialized, 'utf-8');
      if (fs.existsSync(this.dbFilePath)) {
        fs.copyFileSync(this.dbFilePath, this.dbBackupFilePath);
      }
      fs.renameSync(tempFilePath, this.dbFilePath);
    } catch (err) {
      console.error('[Promptron DB] Non-fatal write error:', err);
    }
  }

  public getAppliedMigrations(): string[] {
    return this.store.appliedMigrations || [];
  }

  public getState(): SaasDatabaseState {
    return this.store.db;
  }

  public getAuditLogs(): AdminAuditLogEntry[] {
    return Array.isArray(this.store.db.auditLogs)
      ? this.store.db.auditLogs
      : [];
  }

  private appendAuditLog(
    entry: Omit<AdminAuditLogEntry, 'id' | 'createdAt' | 'createdAtIso'>
  ): AdminAuditLogEntry {
    const nowDate = new Date();
    const record: AdminAuditLogEntry = {
      ...entry,
      id: `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: nowDate.toLocaleDateString('fa-IR'),
      createdAtIso: nowDate.toISOString(),
    };
    this.store.db = {
      ...this.store.db,
      auditLogs: [record, ...(this.store.db.auditLogs || [])].slice(0, 500),
    };
    return record;
  }

  public getSystemMetrics() {
    const usersCount = this.store.db.users.length;
    const activeUsersCount = this.store.db.users.filter(
      (u) => u.status === 'active'
    ).length;
    const bannedUsersCount = this.store.db.users.filter(
      (u) => u.status === 'banned'
    ).length;
    const openTicketsCount = this.store.db.tickets.filter(
      (t) => t.status === 'open' || t.status === 'in_progress'
    ).length;
    const pendingOrdersCount = this.store.db.orders.filter(
      (o) => o.status === 'pending'
    ).length;
    const approvedRevenueToman = this.store.db.orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + o.amountToman, 0);

    let totalSavedPrompts = 0;
    Object.values(this.store.db.promptsByUser).forEach((list) => {
      totalSavedPrompts += list.length;
    });

    return {
      usersCount,
      activeUsersCount,
      bannedUsersCount,
      openTicketsCount,
      pendingOrdersCount,
      approvedRevenueToman,
      articlesCount: (this.store.db.articles || []).length,
      totalPromptsGenerated: Math.max(
        this.store.totalPromptsGenerated,
        totalSavedPrompts
      ),
      totalTokensConsumed: this.store.totalTokensConsumed,
      trackedGuestsCount: Object.keys(this.store.guestQuotas).length,
      updatedAt: this.store.updatedAt,
    };
  }

  // ===========================================================================
  // GUEST QUOTA & TOKEN ECONOMICS (10 FREE TOKENS ONCE PER GUEST)
  // ===========================================================================
  public normalizeGuestKeys(params: {
    ip?: string;
    cookieGuestId?: string;
    headerGuestId?: string;
  }): {
    keys: string[];
    cookieGuestId: string;
  } {
    const cleanIp = (params.ip || '127.0.0.1')
      .split(',')[0]
      .trim()
      .replace(/^::ffff:/, '');
    const cookieId =
      params.cookieGuestId && params.cookieGuestId.trim().length >= 8
        ? params.cookieGuestId.trim()
        : params.headerGuestId && params.headerGuestId.trim().length >= 8
        ? params.headerGuestId.trim()
        : `gst_${crypto.randomBytes(12).toString('hex')}`;

    const keys: string[] = [`ip:${cleanIp}`, `cookie:${cookieId}`];
    if (
      params.headerGuestId &&
      params.headerGuestId.trim().length >= 8 &&
      params.headerGuestId.trim() !== cookieId
    ) {
      keys.push(`fp:${params.headerGuestId.trim()}`);
    }

    return { keys, cookieGuestId: cookieId };
  }

  public getGuestQuota(params: {
    ip?: string;
    cookieGuestId?: string;
    headerGuestId?: string;
  }): {
    remainingTokens: number;
    totalUsed: number;
    cookieGuestId: string;
  } {
    const { keys, cookieGuestId } = this.normalizeGuestKeys(params);
    const nowIso = new Date().toISOString();

    const existingRecords = keys
      .map((k) => this.store.guestQuotas[k])
      .filter(Boolean);

    let minTokens = 10;
    let maxUsed = 0;

    if (existingRecords.length > 0) {
      minTokens = Math.min(...existingRecords.map((r) => r.tokens));
      maxUsed = Math.max(...existingRecords.map((r) => r.totalUsed || 0));
    }

    let mutated = false;
    for (const k of keys) {
      const current = this.store.guestQuotas[k];
      if (!current || current.tokens !== minTokens) {
        this.store.guestQuotas[k] = {
          key: k,
          tokens: minTokens,
          totalUsed: maxUsed,
          createdAt: current?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        mutated = true;
      }
    }

    if (mutated) {
      this.saveToDisk();
    }

    return {
      remainingTokens: minTokens,
      totalUsed: maxUsed,
      cookieGuestId,
    };
  }

  // ===========================================================================
  // FREE-TIER 24-HOUR TOKEN REPLENISHMENT (STRICT CAP = 10, NO DAILY STACKING)
  // ===========================================================================

  /**
   * Idempotently evaluates and applies the 24-hour free-tier token top-up back to 10 tokens.
   * Rules enforced:
   *  - Applies ONLY to regular free-tier customers with no purchased subscription/package.
   *  - Never stacks above 10 tokens; if balance >= 10, clears timer and adds 0.
   *  - If balance < 10 and now >= freeTokenRefillAt, tops up to exactly 10 (delta = 10 - balance),
   *    clears freeTokenRefillAt = null, and appends a 'free_refill' token ledger entry.
   *  - Paid/subscribed users and admins NEVER receive free refills and always have freeTokenRefillAt = null.
   */
  public syncFreeTokenRefill(
    userId: string,
    now?: Date | number
  ): {
    user: SaasUser | null;
    refilled: boolean;
    deltaAdded: number;
    isFreeRefillEligible: boolean;
    freeTokenRefillAt: string | null;
  } {
    const cleanId = (userId || '').trim();
    if (!cleanId || cleanId === 'admin-master' || cleanId === 'guest' || cleanId === 'guest-client') {
      return {
        user: null,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: false,
        freeTokenRefillAt: null,
      };
    }

    const user = this.store.db.users.find((u) => u.id === cleanId);
    if (!user) {
      return {
        user: null,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: false,
        freeTokenRefillAt: null,
      };
    }

    const nowMs =
      typeof now === 'number'
        ? now
        : now instanceof Date
        ? now.getTime()
        : Date.now();

    if (user.role === 'admin') {
      if (user.freeTokenRefillAt) {
        const cleanedAdmin: SaasUser = { ...user, freeTokenRefillAt: null };
        this.store.db.users = this.store.db.users.map((u) =>
          u.id === user.id ? cleanedAdmin : u
        );
        this.saveToDisk();
        return {
          user: cleanedAdmin,
          refilled: false,
          deltaAdded: 0,
          isFreeRefillEligible: false,
          freeTokenRefillAt: null,
        };
      }
      return {
        user,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: false,
        freeTokenRefillAt: null,
      };
    }

    const eligible = isFreeRefillEligibleUser(user, this.store.db.orders);
    if (!eligible) {
      if (user.hasPurchasedSubscription !== true || user.freeTokenRefillAt !== null) {
        const normalizedPaid: SaasUser = {
          ...user,
          hasPurchasedSubscription: true,
          freeTokenRefillAt: null,
        };
        this.store.db.users = this.store.db.users.map((u) =>
          u.id === user.id ? normalizedPaid : u
        );
        this.saveToDisk();
        return {
          user: normalizedPaid,
          refilled: false,
          deltaAdded: 0,
          isFreeRefillEligible: false,
          freeTokenRefillAt: null,
        };
      }
      return {
        user,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: false,
        freeTokenRefillAt: null,
      };
    }

    // Eligible free-tier user with >= 10 tokens: never stack, ensure timer is cleared
    if (user.tokens >= FREE_TIER_TOKEN_CAP) {
      if (user.freeTokenRefillAt !== null && user.freeTokenRefillAt !== undefined) {
        const clearedUser: SaasUser = {
          ...user,
          freeTokenRefillAt: null,
        };
        this.store.db.users = this.store.db.users.map((u) =>
          u.id === user.id ? clearedUser : u
        );
        this.saveToDisk();
        return {
          user: clearedUser,
          refilled: false,
          deltaAdded: 0,
          isFreeRefillEligible: true,
          freeTokenRefillAt: null,
        };
      }
      return {
        user,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: true,
        freeTokenRefillAt: null,
      };
    }

    // Eligible free-tier user with balance < 10
    const parsedRefillAtMs = user.freeTokenRefillAt
      ? Date.parse(user.freeTokenRefillAt)
      : NaN;

    if (Number.isFinite(parsedRefillAtMs)) {
      if (nowMs >= parsedRefillAtMs) {
        const deltaAdded = Math.max(0, FREE_TIER_TOKEN_CAP - user.tokens);
        const updatedUser: SaasUser = {
          ...user,
          tokens: FREE_TIER_TOKEN_CAP,
          freeTokenRefillAt: null,
        };
        const nowDate = new Date(nowMs);
        const ledgerEntry: TokenLedgerEntry = {
          id: `ldg-refill-${nowMs}-${Math.floor(100 + Math.random() * 899)}`,
          userId: user.id,
          type: 'free_refill',
          titleFa: `شارژ مجدد رایگان ۲۴ ساعته (+${deltaAdded} توکن تا سقف ۱۰ توکن)`,
          titleEn: `24h Free-Tier Refill (+${deltaAdded} tokens back to 10)`,
          delta: deltaAdded,
          balanceAfter: FREE_TIER_TOKEN_CAP,
          createdAt: nowDate.toLocaleDateString('fa-IR'),
          createdAtIso: nowDate.toISOString(),
        };
        const prevLedgerMap = this.store.db.tokenLedgerByUser || {};
        const prevUserLedger = Array.isArray(prevLedgerMap[user.id])
          ? prevLedgerMap[user.id]
          : [];

        this.store.db = {
          ...this.store.db,
          users: this.store.db.users.map((u) =>
            u.id === user.id ? updatedUser : u
          ),
          tokenLedgerByUser: {
            ...prevLedgerMap,
            [user.id]: [ledgerEntry, ...prevUserLedger].slice(0, 100),
          },
        };
        this.saveToDisk();

        return {
          user: updatedUser,
          refilled: true,
          deltaAdded,
          isFreeRefillEligible: true,
          freeTokenRefillAt: null,
        };
      }

      // Active 24h window still in progress — never reset or delay
      return {
        user,
        refilled: false,
        deltaAdded: 0,
        isFreeRefillEligible: true,
        freeTokenRefillAt: user.freeTokenRefillAt || null,
      };
    }

    // Legacy free-tier user already below 10 tokens with no active refill timestamp yet:
    // anchor a persistent 24h refill deadline without granting immediate extra tokens.
    const anchoredRefillAt = new Date(
      nowMs + FREE_TIER_REFILL_WINDOW_MS
    ).toISOString();
    const anchoredUser: SaasUser = {
      ...user,
      freeTokenRefillAt: anchoredRefillAt,
    };
    this.store.db.users = this.store.db.users.map((u) =>
      u.id === user.id ? anchoredUser : u
    );
    this.saveToDisk();

    return {
      user: anchoredUser,
      refilled: false,
      deltaAdded: 0,
      isFreeRefillEligible: true,
      freeTokenRefillAt: anchoredRefillAt,
    };
  }

  /**
   * Synchronizes all customer accounts for due free-tier refills.
   * Only writes to disk when at least one user actually changes.
   */
  public syncAllUsersFreeTokenRefills(now?: Date | number): number {
    let refilledCount = 0;
    const userIds = this.store.db.users.map((u) => u.id);
    for (const id of userIds) {
      const res = this.syncFreeTokenRefill(id, now);
      if (res.refilled) refilledCount += 1;
    }
    return refilledCount;
  }

  /**
   * Atomically validates and deducts tokens for a prompt generation request.
   * Enforces strict database token deduction for authenticated users and 10-token lifetime cap for guests.
   */
  public deductTokensForGeneration(params: {
    userId?: string | null;
    isAdmin?: boolean;
    mode: PromptModeId;
    ip?: string;
    cookieGuestId?: string;
    headerGuestId?: string;
    now?: Date | number;
  }): {
    allowed: boolean;
    cost: number;
    remainingTokens: number;
    cookieGuestId?: string;
    user?: SaasUser;
    freeTokenRefillAt?: string | null;
    isFreeRefillEligible?: boolean;
    refilledBeforeDeduction?: boolean;
    errorCode?:
      | 'GUEST_TOKENS_EXHAUSTED'
      | 'INSUFFICIENT_USER_TOKENS'
      | 'USER_BANNED';
    errorFa?: string;
    errorEn?: string;
  } {
    const cost = MODE_TOKEN_COSTS[params.mode] ?? 1;
    const nowMs =
      typeof params.now === 'number'
        ? params.now
        : params.now instanceof Date
        ? params.now.getTime()
        : Date.now();

    // 1. Master Admin has unlimited tokens
    if (params.isAdmin || params.userId === 'admin-master') {
      this.store.totalPromptsGenerated += 1;
      this.store.totalTokensConsumed += cost;
      this.saveToDisk();
      return {
        allowed: true,
        cost,
        remainingTokens: 9999,
        freeTokenRefillAt: null,
        isFreeRefillEligible: false,
      };
    }

    // 2. Authenticated Customer User
    const cleanUserId = (params.userId || '').trim();
    if (cleanUserId && cleanUserId !== 'guest' && cleanUserId !== 'guest-client') {
      const user = this.store.db.users.find((u) => u.id === cleanUserId);
      if (user) {
        if (user.status === 'banned') {
          return {
            allowed: false,
            cost,
            remainingTokens: 0,
            freeTokenRefillAt: null,
            isFreeRefillEligible: false,
            errorCode: 'USER_BANNED',
            errorFa: 'حساب کاربری شما توسط مدیریت مسدود شده است.',
            errorEn: 'Your account has been suspended by the administrator.',
          };
        }

        if (user.role === 'admin') {
          this.store.totalPromptsGenerated += 1;
          this.store.totalTokensConsumed += cost;
          this.saveToDisk();
          return {
            allowed: true,
            cost,
            remainingTokens: user.tokens,
            user,
            freeTokenRefillAt: null,
            isFreeRefillEligible: false,
          };
        }

        // Sync any due 24h free-tier refill BEFORE checking balance so a user at 0 tokens
        // whose 24h window just elapsed immediately refills to 10 and succeeds seamlessly.
        const refillSync = this.syncFreeTokenRefill(cleanUserId, nowMs);
        const activeUser = refillSync.user || user;

        if (!canAffordMode(activeUser.tokens, params.mode)) {
          return {
            allowed: false,
            cost,
            remainingTokens: activeUser.tokens,
            user: activeUser,
            freeTokenRefillAt: activeUser.freeTokenRefillAt ?? null,
            isFreeRefillEligible: refillSync.isFreeRefillEligible,
            refilledBeforeDeduction: refillSync.refilled,
            errorCode: 'INSUFFICIENT_USER_TOKENS',
            errorFa: `موجودی توکن حساب شما (${activeUser.tokens} توکن) برای این حالت (${cost} توکن) کافی نیست. لطفاً بسته توکن تهیه نمایید.`,
            errorEn: `Insufficient token balance (${activeUser.tokens} tokens left; ${cost} required). Please top up your package.`,
          };
        }

        const deduction = deductModeTokens(activeUser.tokens, params.mode);

        // Free-tier 24h refill anchor:
        // - Start timer ONLY when eligible free user's balance drops below 10 AND no timer is active.
        // - Never reset/delay an already-active freeTokenRefillAt on subsequent usage.
        // - Paid users always keep freeTokenRefillAt = null.
        let nextFreeTokenRefillAt: string | null = null;
        if (
          refillSync.isFreeRefillEligible &&
          deduction.newBalance < FREE_TIER_TOKEN_CAP
        ) {
          const existingValid =
            typeof activeUser.freeTokenRefillAt === 'string' &&
            activeUser.freeTokenRefillAt.trim().length > 0 &&
            Number.isFinite(Date.parse(activeUser.freeTokenRefillAt));
          nextFreeTokenRefillAt = existingValid
            ? activeUser.freeTokenRefillAt!
            : new Date(nowMs + FREE_TIER_REFILL_WINDOW_MS).toISOString();
        }

        const updatedUser: SaasUser = {
          ...activeUser,
          tokens: deduction.newBalance,
          freeTokenRefillAt: nextFreeTokenRefillAt,
        };
        this.store.db.users = this.store.db.users.map((u) =>
          u.id === activeUser.id ? updatedUser : u
        );
        this.store.totalPromptsGenerated += 1;
        this.store.totalTokensConsumed += cost;
        this.saveToDisk();

        return {
          allowed: true,
          cost,
          remainingTokens: updatedUser.tokens,
          user: updatedUser,
          freeTokenRefillAt: updatedUser.freeTokenRefillAt ?? null,
          isFreeRefillEligible: refillSync.isFreeRefillEligible,
          refilledBeforeDeduction: refillSync.refilled,
        };
      }
    }

    // 3. Guest User (Strict 10-Token One-Time Allowance across IP + Cookie + Fingerprint)
    const guestQuota = this.getGuestQuota({
      ip: params.ip,
      cookieGuestId: params.cookieGuestId,
      headerGuestId: params.headerGuestId,
    });

    if (!canAffordMode(guestQuota.remainingTokens, params.mode)) {
      return {
        allowed: false,
        cost,
        remainingTokens: guestQuota.remainingTokens,
        cookieGuestId: guestQuota.cookieGuestId,
        errorCode: 'GUEST_TOKENS_EXHAUSTED',
        errorFa:
          'سهمیه ۱۰ توکن رایگان مهمان شما به پایان رسیده است. برای ادامه استفاده، لطفاً با حساب گوگل وارد شوید یا ثبت‌نام کنید.',
        errorEn:
          'Your one-time 10 free guest tokens have been used. Please sign in with Google or register an account to continue.',
      };
    }

    const deduction = deductModeTokens(guestQuota.remainingTokens, params.mode);
    const { keys } = this.normalizeGuestKeys({
      ip: params.ip,
      cookieGuestId: guestQuota.cookieGuestId,
      headerGuestId: params.headerGuestId,
    });
    const nowIso = new Date().toISOString();

    for (const k of keys) {
      const prev = this.store.guestQuotas[k];
      this.store.guestQuotas[k] = {
        key: k,
        tokens: deduction.newBalance,
        totalUsed: (prev?.totalUsed || 0) + cost,
        createdAt: prev?.createdAt || nowIso,
        updatedAt: nowIso,
      };
    }

    this.store.totalPromptsGenerated += 1;
    this.store.totalTokensConsumed += cost;
    this.saveToDisk();

    return {
      allowed: true,
      cost,
      remainingTokens: deduction.newBalance,
      cookieGuestId: guestQuota.cookieGuestId,
    };
  }

  // ===========================================================================
  // AUTHENTICATION & GOOGLE OAUTH PROVISIONING
  // ===========================================================================
  public loginWithCredentials(identifier: string, password: string) {
    const res = authenticateSaasAccount(this.store.db, identifier, password);
    if (res.success && res.user && res.user.id !== 'admin-master') {
      const synced = this.syncFreeTokenRefill(res.user.id);
      const baseUser = synced.user || res.user;
      const nowIso = new Date().toISOString();
      const updatedUser: SaasUser = {
        ...baseUser,
        lastLoginAt: nowIso,
      };
      this.store.db.users = this.store.db.users.map((u) =>
        u.id === updatedUser.id ? updatedUser : u
      );
      this.saveToDisk();
      return {
        ...res,
        user: updatedUser,
        state: this.store.db,
      };
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  public getUserById(userId: string, now?: Date | number): SaasUser | null {
    const cleanId = (userId || '').trim();
    if (!cleanId) return null;
    if (cleanId === 'admin-master') {
      return {
        id: 'admin-master',
        role: 'admin',
        fullName: this.store.db.settings.adminDisplayName,
        username: this.store.db.settings.adminUsername,
        email: this.store.db.settings.adminNotificationEmail,
        mobile: '09120000000',
        password: this.store.db.settings.adminPassword,
        tokens: 9999,
        activePackageTitleFa: 'دسترسی مدیریت کل پلتفرم',
        activePackageTitleEn: 'Master Admin Access',
        remainingDays: 365,
        totalValidityDays: 365,
        status: 'active',
        createdAt: '۱۴۰۵/۰۱/۰۱',
        hasPurchasedSubscription: false,
        freeTokenRefillAt: null,
      };
    }
    const existing = this.store.db.users.find((u) => u.id === cleanId);
    if (!existing) return null;
    if (existing.role === 'customer') {
      const synced = this.syncFreeTokenRefill(cleanId, now);
      return synced.user || existing;
    }
    return existing;
  }

  public registerCustomer(input: {
    fullName: string;
    username: string;
    email: string;
    mobile: string;
    nationalId?: string;
    password: string;
    confirmPassword: string;
  }) {
    const res = registerCustomerAccount(this.store.db, input);
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
      this.saveToDisk();
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  public loginOrProvisionGoogleUser(input: {
    uid: string;
    email: string;
    fullName?: string;
    displayName?: string;
    photoUrl?: string;
    photoURL?: string;
  }) {
    const res = provisionOrFetchGoogleUser(this.store.db, input);
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
      if (res.user && res.user.role === 'customer') {
        const synced = this.syncFreeTokenRefill(res.user.id);
        this.saveToDisk();
        return {
          ...res,
          user: synced.user || res.user,
          state: this.store.db,
        };
      }
      this.saveToDisk();
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  // ===========================================================================
  // REAL-TIME ADMIN & USER CRUD MUTATIONS
  // ===========================================================================
  public updateUserByAdmin(
    userId: string,
    updatedFields: Partial<SaasUser> & {
      tokenDelta?: number;
      addTokens?: number;
      daysDelta?: number;
    },
    actorName: string = 'Admin'
  ) {
    const normalizedEmail = (updatedFields.email || '').trim().toLowerCase();
    const target =
      this.store.db.users.find((u) => u.id === userId) ||
      (normalizedEmail
        ? this.store.db.users.find(
            (u) => u.email.trim().toLowerCase() === normalizedEmail
          )
        : undefined);

    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'User not found',
        errorFa: 'کاربر مورد نظر در پایگاه داده یافت نشد.',
        errorEn: 'User not found in database.',
        state: this.store.db,
      };
    }

    const baseTokens = Math.max(0, Math.round(Number(target.tokens) || 0));
    const hasDeltaTokens =
      updatedFields.tokenDelta !== undefined ||
      updatedFields.addTokens !== undefined;
    const deltaTokens = Math.round(
      Number(updatedFields.tokenDelta ?? updatedFields.addTokens ?? 0) || 0
    );
    const resolvedTokens = hasDeltaTokens
      ? Math.max(0, baseTokens + deltaTokens)
      : updatedFields.tokens !== undefined &&
        !Number.isNaN(Number(updatedFields.tokens))
      ? Math.max(0, Math.round(Number(updatedFields.tokens)))
      : baseTokens;

    const baseDays = Math.max(0, Math.round(Number(target.remainingDays) || 0));
    const hasDeltaDays = updatedFields.daysDelta !== undefined;
    const deltaDays = Math.round(Number(updatedFields.daysDelta ?? 0) || 0);
    const resolvedDays = hasDeltaDays
      ? Math.max(0, baseDays + deltaDays)
      : updatedFields.remainingDays !== undefined &&
        !Number.isNaN(Number(updatedFields.remainingDays))
      ? Math.max(0, Math.round(Number(updatedFields.remainingDays)))
      : baseDays;

    const {
      tokenDelta: _td,
      addTokens: _at,
      daysDelta: _dd,
      ...cleanUserFields
    } = updatedFields;

    const resolvedRole =
      cleanUserFields.role === 'admin' || cleanUserFields.role === 'customer'
        ? cleanUserFields.role
        : target.role;
    const resolvedStatus =
      cleanUserFields.status === 'banned' || cleanUserFields.status === 'active'
        ? cleanUserFields.status
        : target.status;

    const resolvedTitleFa =
      typeof cleanUserFields.activePackageTitleFa === 'string' &&
      cleanUserFields.activePackageTitleFa.trim()
        ? cleanUserFields.activePackageTitleFa.trim()
        : target.activePackageTitleFa;
    const resolvedTitleEn =
      typeof cleanUserFields.activePackageTitleEn === 'string' &&
      cleanUserFields.activePackageTitleEn.trim()
        ? cleanUserFields.activePackageTitleEn.trim()
        : target.activePackageTitleEn;

    const isPaidAfterUpdate =
      resolvedRole !== 'admin' &&
      (cleanUserFields.hasPurchasedSubscription === true ||
        target.hasPurchasedSubscription === true ||
        isPaidPackageTitle(resolvedTitleFa, resolvedTitleEn));

    const resolvedFreeTokenRefillAt =
      resolvedRole === 'admin' ||
      isPaidAfterUpdate ||
      resolvedTokens >= FREE_TIER_TOKEN_CAP
        ? null
        : target.freeTokenRefillAt ?? null;

    const merged: SaasUser = {
      ...target,
      ...cleanUserFields,
      id: target.id,
      role: resolvedRole,
      status: resolvedStatus,
      tokens: resolvedTokens,
      remainingDays: resolvedDays,
      totalValidityDays: Math.max(
        Number(cleanUserFields.totalValidityDays ?? target.totalValidityDays) ||
          0,
        resolvedDays
      ),
      activePackageTitleFa: resolvedTitleFa,
      activePackageTitleEn: resolvedTitleEn,
      hasPurchasedSubscription:
        resolvedRole === 'admin'
          ? Boolean(target.hasPurchasedSubscription)
          : isPaidAfterUpdate,
      freeTokenRefillAt: resolvedFreeTokenRefillAt,
    };

    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.map((u) => (u.id === target.id ? merged : u)),
    };

    const tokenDiff = resolvedTokens - baseTokens;
    const daysDiff = resolvedDays - baseDays;
    const auditEntry = this.appendAuditLog({
      action: tokenDiff !== 0 ? 'tokens_adjusted' : 'user_updated',
      actorName,
      targetType: 'user',
      targetId: target.id,
      summaryFa:
        tokenDiff !== 0
          ? `ویرایش توکن کاربر «${merged.fullName}» (${baseTokens} ← ${resolvedTokens} | تغییر: ${tokenDiff >= 0 ? `+${tokenDiff}` : tokenDiff}) و اعتبار ${resolvedDays} روز`
          : `ویرایش مشخصات کاربر «${merged.fullName}» (توکن: ${resolvedTokens}، اعتبار: ${resolvedDays} روز، وضعیت: ${merged.status})`,
      summaryEn:
        tokenDiff !== 0
          ? `Updated tokens for ${merged.fullName} (${baseTokens} -> ${resolvedTokens}, delta ${tokenDiff >= 0 ? `+${tokenDiff}` : tokenDiff}) & ${resolvedDays} days`
          : `Updated profile for ${merged.fullName} (tokens: ${resolvedTokens}, days: ${resolvedDays}, status: ${merged.status})`,
      metadata: {
        previousTokens: baseTokens,
        newTokens: resolvedTokens,
        tokenDiff,
        previousDays: baseDays,
        newDays: resolvedDays,
        daysDiff,
        role: merged.role,
        status: merged.status,
      },
    });

    this.saveToDisk();
    return {
      success: true,
      user: merged,
      auditEntry,
      state: this.store.db,
    };
  }

  public setBanStatusByAdmin(
    userId: string,
    status: 'active' | 'banned',
    actorName: string = 'Admin'
  ) {
    const target = this.store.db.users.find((u) => u.id === userId);
    this.store.db = setUserBanStatusByAdmin(this.store.db, userId, status);
    if (target) {
      this.appendAuditLog({
        action: 'user_ban_toggled',
        actorName,
        targetType: 'user',
        targetId: userId,
        summaryFa:
          status === 'banned'
            ? `مسدودسازی حساب کاربر «${target.fullName}» (@${target.username})`
            : `فعال‌سازی مجدد حساب کاربر «${target.fullName}» (@${target.username})`,
        summaryEn:
          status === 'banned'
            ? `Suspended user account ${target.fullName} (@${target.username})`
            : `Reactivated user account ${target.fullName} (@${target.username})`,
        metadata: { status },
      });
    }
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public deleteUserByAdmin(userId: string, actorName: string = 'Admin') {
    const target = this.store.db.users.find((u) => u.id === userId);
    const nextPrompts = { ...this.store.db.promptsByUser };
    delete nextPrompts[userId];
    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.filter((u) => u.id !== userId),
      promptsByUser: nextPrompts,
    };
    if (target) {
      this.appendAuditLog({
        action: 'user_deleted',
        actorName,
        targetType: 'user',
        targetId: userId,
        summaryFa: `حذف حساب کاربر «${target.fullName}» (@${target.username})`,
        summaryEn: `Deleted user account ${target.fullName} (@${target.username})`,
      });
    }
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public updateCustomerProfile(
    userId: string,
    input: {
      fullName: string;
      username: string;
      email: string;
      mobile: string;
      bio: string;
    }
  ) {
    const uniqueCheck = validateStrictAccountUniqueness(this.store.db, {
      username: input.username,
      email: input.email,
      mobile: input.mobile,
      excludeUserId: userId,
    });
    if (!uniqueCheck.isUnique) {
      return {
        success: false,
        errorFa: uniqueCheck.errorFa,
        errorEn: uniqueCheck.errorEn,
        state: this.store.db,
      };
    }

    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              fullName: input.fullName.trim(),
              username: input.username.trim().toLowerCase(),
              email: input.email.trim().toLowerCase(),
              mobile: input.mobile.trim(),
              bio: input.bio,
            }
          : u
      ),
    };
    this.saveToDisk();
    return {
      success: true,
      state: this.store.db,
    };
  }

  public updateCustomerPassword(
    userId: string,
    input: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }
  ) {
    const user = this.store.db.users.find((u) => u.id === userId);
    if (!user) {
      return {
        success: false,
        errorFa: 'کاربر یافت نشد.',
        errorEn: 'User not found.',
        state: this.store.db,
      };
    }
    if (user.password !== input.currentPassword) {
      return {
        success: false,
        errorFa: 'رمز عبور فعلی اشتباه است.',
        errorEn: 'Current password is incorrect.',
        state: this.store.db,
      };
    }
    if (
      input.newPassword.length < 4 ||
      input.newPassword !== input.confirmPassword
    ) {
      return {
        success: false,
        errorFa:
          'رمز عبور جدید و تکرار آن باید حداقل ۴ کاراکتر و یکسان باشند.',
        errorEn: 'New password and confirmation must match (min 4 chars).',
        state: this.store.db,
      };
    }
    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.map((u) =>
        u.id === userId ? { ...u, password: input.newPassword } : u
      ),
    };
    this.saveToDisk();
    return {
      success: true,
      state: this.store.db,
    };
  }

  public createSupportTicket(input: {
    userId: string;
    title: string;
    department: TicketDepartment;
    priority: TicketPriority;
    messageText: string;
    mobile?: string;
    nationalId?: string;
    email?: string;
    attachmentDataUrl?: string;
  }) {
    const user = this.store.db.users.find((u) => u.id === input.userId);
    const nowStr = new Date().toLocaleDateString('fa-IR');
    const newTckId = `TCK-${Math.floor(100 + Math.random() * 900)}`;

    const newTicket: SupportTicket = {
      id: newTckId,
      userId: input.userId,
      userFullName: user?.fullName || 'کاربر پرامپترون',
      userEmail: input.email?.trim() || user?.email || '',
      userMobile: input.mobile?.trim() || user?.mobile || '',
      userNationalId: input.nationalId?.trim() || user?.nationalId || undefined,
      title: input.title.trim(),
      department: input.department,
      priority: input.priority,
      status: 'open',
      createdAt: nowStr,
      updatedAt: nowStr,
      messages: [
        {
          id: `msg-${Date.now()}`,
          senderRole: 'customer',
          senderName: user?.fullName || 'کاربر',
          text: input.messageText.trim(),
          attachmentDataUrl: input.attachmentDataUrl,
          createdAt: nowStr,
        },
      ],
    };

    const nextNotifs: AdminNotificationItem[] = this.store.db.settings
      .notifyOnSupportTicket
      ? [
          {
            id: `notif-${Date.now()}`,
            type: 'support_ticket',
            titleFa: `تیکت جدید (#${newTckId}): ${newTicket.title}`,
            titleEn: `New Support Ticket (#${newTckId}): ${newTicket.title}`,
            detailFa: `توسط ${newTicket.userFullName} در دپارتمان پشتیبانی`,
            detailEn: `Submitted by ${newTicket.userFullName}`,
            targetEmail: this.store.db.settings.adminNotificationEmail,
            createdAt: nowStr,
            read: false,
            targetModule: 'tickets',
            targetEntityId: newTckId,
          },
          ...this.store.db.notifications,
        ]
      : this.store.db.notifications;

    this.store.db = {
      ...this.store.db,
      tickets: [newTicket, ...this.store.db.tickets],
      notifications: nextNotifs,
    };
    this.saveToDisk();

    return {
      success: true,
      ticket: newTicket,
      state: this.store.db,
    };
  }

  public replySupportTicket(
    ticketId: string,
    input: {
      senderRole: 'customer' | 'admin';
      senderName?: string;
      messageText: string;
      attachmentDataUrl?: string;
      nextStatus?: TicketStatus;
    }
  ) {
    const nowStr = new Date().toLocaleDateString('fa-IR');
    const defaultStatus: TicketStatus =
      input.senderRole === 'admin' ? 'admin_replied' : 'open';
    const nextStatus = input.nextStatus || defaultStatus;

    this.store.db = {
      ...this.store.db,
      tickets: this.store.db.tickets.map((tck) =>
        tck.id === ticketId
          ? {
              ...tck,
              status: nextStatus,
              updatedAt: nowStr,
              messages: [
                ...tck.messages,
                {
                  id: `msg-${Date.now()}`,
                  senderRole: input.senderRole,
                  senderName:
                    input.senderName ||
                    (input.senderRole === 'admin'
                      ? this.store.db.settings.adminDisplayName
                      : tck.userFullName),
                  text: input.messageText.trim(),
                  attachmentDataUrl: input.attachmentDataUrl,
                  createdAt: nowStr,
                },
              ],
            }
          : tck
      ),
    };
    this.saveToDisk();
    return {
      success: true,
      state: this.store.db,
    };
  }

  public createPaymentOrder(input: {
    userId: string;
    packageId: string;
    depositorName: string;
    cardLast4: string;
    trackingCode: string;
    paymentDateTime: string;
    receiptImageDataUrl: string;
    paidAmountToman?: number;
    notes?: string;
  }): {
    success: boolean;
    statusCode?: number;
    updatedDb?: SaasDatabaseState;
    order?: PaymentOrder;
    errorFa?: string;
    errorEn?: string;
    state: SaasDatabaseState;
  } {
    const user = this.store.db.users.find((u) => u.id === input.userId);
    const pkg = this.store.db.packages.find((p) => p.id === input.packageId);
    if (!user || !pkg) {
      return {
        success: false,
        statusCode: 404,
        errorFa: 'کاربر یا بسته انتخابی یافت نشد.',
        errorEn: 'User or package not found.',
        state: this.store.db,
      };
    }

    const imageCheck = validateReceiptImageDataUrl(input.receiptImageDataUrl);
    if (!imageCheck.valid) {
      return {
        success: false,
        statusCode: 400,
        errorFa: imageCheck.errorFa,
        errorEn: imageCheck.errorEn,
        state: this.store.db,
      };
    }

    const res = submitReceiptOrder(this.store.db, {
      user,
      pkg,
      depositorName: input.depositorName,
      cardLast4: input.cardLast4,
      trackingCode: input.trackingCode,
      paymentDateTime: input.paymentDateTime,
      receiptImageDataUrl: input.receiptImageDataUrl,
      paidAmountToman: input.paidAmountToman,
      notes: input.notes,
    });
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
      this.saveToDisk();
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  public approveOrder(orderId: string, reviewedBy: string = 'Admin') {
    const existingOrder = this.store.db.orders.find((o) => o.id === orderId);
    if (!existingOrder) {
      return {
        success: false,
        statusCode: 404,
        error: 'Order not found',
        errorFa: 'فیش واریزی مورد نظر یافت نشد.',
        errorEn: 'Payment order not found.',
        state: this.store.db,
      };
    }

    const normalizedEmail = (existingOrder.userEmail || '')
      .trim()
      .toLowerCase();
    const targetUserBefore =
      this.store.db.users.find((u) => u.id === existingOrder.userId) ||
      (normalizedEmail
        ? this.store.db.users.find(
            (u) => u.email.trim().toLowerCase() === normalizedEmail
          )
        : undefined);

    if (!targetUserBefore) {
      return {
        success: false,
        statusCode: 404,
        error: 'Customer account for this order was not found',
        errorFa: 'حساب کاربری مرتبط با این فیش یافت نشد.',
        errorEn: 'Customer account associated with this order was not found.',
        state: this.store.db,
      };
    }

    if (existingOrder.status === 'approved') {
      return {
        success: true,
        alreadyApproved: true,
        order: existingOrder,
        user: targetUserBefore,
        state: this.store.db,
      };
    }

    if (existingOrder.status === 'rejected') {
      return {
        success: false,
        statusCode: 409,
        error: 'Order was already rejected',
        errorFa: 'این فیش قبلاً رد شده است و امکان تایید آن وجود ندارد.',
        errorEn: 'This payment receipt was already rejected and cannot be approved.',
        state: this.store.db,
      };
    }

    this.store.db = approveOrderByAdmin(this.store.db, orderId, reviewedBy);
    this.saveToDisk();

    const approvedOrder =
      this.store.db.orders.find((o) => o.id === orderId) || existingOrder;
    const updatedUser =
      this.store.db.users.find((u) => u.id === targetUserBefore.id) ||
      targetUserBefore;

    return {
      success: true,
      alreadyApproved: false,
      order: approvedOrder,
      user: updatedUser,
      state: this.store.db,
    };
  }

  public rejectOrder(
    orderId: string,
    reason: string,
    reviewedBy: string = 'Admin'
  ) {
    const existingOrder = this.store.db.orders.find((o) => o.id === orderId);
    if (!existingOrder) {
      return {
        success: false,
        statusCode: 404,
        errorFa: 'فیش واریزی مورد نظر یافت نشد.',
        errorEn: 'Payment order not found.',
        state: this.store.db,
      };
    }
    if (existingOrder.status !== 'pending') {
      return {
        success: false,
        statusCode: 409,
        errorFa: 'تنها فیش‌های در انتظار بررسی قابل رد کردن هستند.',
        errorEn: 'Only pending payment orders can be rejected.',
        state: this.store.db,
      };
    }
    this.store.db = rejectOrderByAdmin(
      this.store.db,
      orderId,
      reason,
      reviewedBy
    );
    this.saveToDisk();
    const updatedOrder =
      this.store.db.orders.find((o) => o.id === orderId) || existingOrder;
    return {
      success: true,
      order: updatedOrder,
      state: this.store.db,
    };
  }

  public saveArticle(input: {
    id?: string;
    slug: string;
    titleFa: string;
    titleEn?: string;
    excerptFa: string;
    contentHtmlFa: string;
    coverImageUrl?: string;
    categoryFa?: string;
    metaDescription: string;
    metaKeywords: string | string[];
  }) {
    const res = saveOrUpdateBlogArticle(this.store.db, input);
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
      this.saveToDisk();
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  public deleteArticle(articleId: string) {
    this.store.db = deleteBlogArticleByAdmin(this.store.db, articleId);
    this.saveToDisk();
    return {
      success: true,
      state: this.store.db,
    };
  }

  public addArticleComment(input: {
    articleIdOrSlug: string;
    userId: string;
    isAdmin?: boolean;
    content: string;
  }) {
    const user: SaasUser | null = input.isAdmin
      ? {
          id: 'admin-master',
          role: 'admin',
          fullName: this.store.db.settings.adminDisplayName,
          username: this.store.db.settings.adminUsername,
          email: this.store.db.settings.adminNotificationEmail,
          mobile: '09120000000',
          password: '',
          tokens: 9999,
          activePackageTitleFa: 'مدیریت کل',
          activePackageTitleEn: 'Master Admin',
          remainingDays: 365,
          totalValidityDays: 365,
          status: 'active',
          createdAt: '۱۴۰۵/۰۱/۰۱',
        }
      : this.store.db.users.find((u) => u.id === input.userId) || null;

    const res = addBlogComment(this.store.db, {
      articleIdOrSlug: input.articleIdOrSlug,
      user,
      content: input.content,
    });
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
      this.saveToDisk();
    }
    return {
      ...res,
      state: this.store.db,
    };
  }

  public saveThreadRecordForUser(
    userId: string | null | undefined,
    thread: PromptProjectThreadRecord
  ) {
    if (!userId || userId === 'guest' || userId === 'admin-master' || !thread?.id) {
      return { state: this.store.db };
    }
    const existingMap = this.store.db.threadsByUser || {};
    const existingThreads = existingMap[userId] || [];
    const normalizedSteps = Array.isArray(thread.steps)
      ? thread.steps.slice(-24)
      : [];
    const nextRecord: PromptProjectThreadRecord = {
      ...thread,
      updatedAt: thread.updatedAt || new Date().toISOString(),
      steps: normalizedSteps,
    };
    const withoutDup = existingThreads.filter((t) => t.id !== nextRecord.id);
    this.store.db = {
      ...this.store.db,
      threadsByUser: {
        ...existingMap,
        [userId]: [nextRecord, ...withoutDup].slice(0, 40),
      },
    };
    this.saveToDisk();
    return { thread: nextRecord, state: this.store.db };
  }

  public saveGeneratedPromptForUser(
    userId: string | null | undefined,
    item: GeneratedPromptItem
  ) {
    if (!userId || userId === 'guest' || userId === 'admin-master') {
      return { state: this.store.db };
    }
    const existing = this.store.db.promptsByUser[userId] || [];
    const withoutDup = existing.filter((p) => p.id !== item.id);

    let nextThreadsByUser = this.store.db.threadsByUser || {};
    if (item.projectId) {
      const userThreads = nextThreadsByUser[userId] || [];
      const existingThread = userThreads.find((t) => t.id === item.projectId);
      const stepRecord: PromptThreadStep = {
        id: item.id,
        stepNumber: item.stepNumber || (existingThread?.steps.length || 0) + 1,
        title: item.title || item.userInput.slice(0, 48),
        userInput: item.userInput,
        concisePrompt: item.concisePrompt,
        previousPrompt: item.previousPrompt,
        previousOutput: item.previousOutput,
        refinementNotes: item.refinementNotes,
        nextObjective: item.nextObjective,
        outputLanguage: item.outputLanguage,
        createdAt: item.createdAt,
      };
      const baseSteps =
        existingThread?.steps && existingThread.steps.length > 0
          ? existingThread.steps
          : Array.isArray(item.threadHistory)
          ? item.threadHistory
          : [];
      const mergedSteps = [
        ...baseSteps.filter((s) => s.id !== stepRecord.id),
        stepRecord,
      ].slice(-24);
      const updatedThread: PromptProjectThreadRecord = {
        id: item.projectId,
        title:
          item.projectTitle ||
          existingThread?.title ||
          item.title ||
          item.userInput.slice(0, 48),
        category: item.category,
        customDomain: item.customDomain || existingThread?.customDomain,
        updatedAt: new Date().toISOString(),
        steps: mergedSteps,
      };
      nextThreadsByUser = {
        ...nextThreadsByUser,
        [userId]: [
          updatedThread,
          ...userThreads.filter((t) => t.id !== item.projectId),
        ].slice(0, 40),
      };
    }

    this.store.db = {
      ...this.store.db,
      promptsByUser: {
        ...this.store.db.promptsByUser,
        [userId]: [item, ...withoutDup],
      },
      threadsByUser: nextThreadsByUser,
    };
    this.saveToDisk();
    return { state: this.store.db };
  }

  public deletePromptById(promptId: string, userId?: string) {
    const nextMap: Record<string, GeneratedPromptItem[]> = {};
    Object.entries(this.store.db.promptsByUser).forEach(([uId, list]) => {
      if (!userId || uId === userId) {
        nextMap[uId] = list.filter((p) => p.id !== promptId);
      } else {
        nextMap[uId] = list;
      }
    });
    this.store.db = {
      ...this.store.db,
      promptsByUser: nextMap,
    };
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public updateSettingsAndPackages(
    settings: PlatformSettings,
    packages: PackagePlan[]
  ) {
    this.store.db = {
      ...this.store.db,
      settings,
      packages,
    };
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public purgeData(options: {
    purgeClosedTickets: boolean;
    purgeOldLogs: boolean;
    purgeRejectedOrders: boolean;
  }) {
    const res = purgeDatabaseRecords(this.store.db, options);
    this.store.db = res.updatedDb;
    this.saveToDisk();
    return {
      ...res,
      state: this.store.db,
    };
  }

  public markNotificationRead(notifId?: string) {
    this.store.db = {
      ...this.store.db,
      notifications: this.store.db.notifications.map((n) =>
        !notifId || n.id === notifId ? { ...n, read: true } : n
      ),
    };
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public sendTestAdminEmail() {
    const nowStr = new Date().toLocaleDateString('fa-IR');
    const testNotif: AdminNotificationItem = {
      id: `notif-${Date.now()}`,
      type: 'test_email',
      titleFa: `ارسال ایمیل تست سیستم به ${this.store.db.settings.adminNotificationEmail}`,
      titleEn: `System Test Email Dispatched to ${this.store.db.settings.adminNotificationEmail}`,
      detailFa: 'اتصال سرویس اطلاع‌رسانی ایمیل مدیریت برقرار و فعال است.',
      detailEn: 'Admin notification email pipeline verified active.',
      targetEmail: this.store.db.settings.adminNotificationEmail,
      createdAt: nowStr,
      read: false,
      targetModule: 'overview',
    };
    this.store.db = {
      ...this.store.db,
      notifications: [testNotif, ...this.store.db.notifications],
    };
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  // =========================================================================
  // SERVER-ONLY AI ENGINE & GAPGPT CONFIGURATION (Never in /api/db/state)
  // =========================================================================
  public getStoredAiConfig(): StoredServerAiConfig | undefined {
    if (!this.store.aiConfig) return undefined;
    return {
      ...this.store.aiConfig,
      baseUrl: normalizeGapGptBaseUrl(this.store.aiConfig.baseUrl),
    };
  }

  public getEffectiveAiConfig(
    customApiKey?: string,
    env?: Record<string, string | undefined>
  ): EffectiveAiConfig {
    return resolveEffectiveAiConfig({
      dbConfig: this.store.aiConfig,
      customApiKey,
      env,
    });
  }

  public getPublicSanitizedAiConfig(
    env?: Record<string, string | undefined>
  ): PublicSanitizedAiConfig {
    return toPublicSanitizedAiConfig(this.store.aiConfig, env);
  }

  public updateServerAiConfig(input: {
    baseUrl?: string;
    apiKey?: string;
    clearApiKey?: boolean;
    tier1Model?: string;
    tier2Model?: string;
    tier3Model?: string;
  }): {
    success: boolean;
    config?: PublicSanitizedAiConfig;
    errorFa?: string;
    errorEn?: string;
  } {
    const prev: StoredServerAiConfig = this.store.aiConfig || {
      baseUrl: DEFAULT_GAPGPT_BASE_URL,
      apiKey: '',
      tier1Model: DEFAULT_TIER_MODELS[1],
      tier2Model: DEFAULT_TIER_MODELS[2],
      tier3Model: DEFAULT_TIER_MODELS[3],
      updatedAt: new Date().toISOString(),
    };

    const urlValidation = validateGapGptBaseUrl(
      typeof input.baseUrl === 'string' ? input.baseUrl : prev.baseUrl
    );
    if (!urlValidation.valid) {
      return {
        success: false,
        errorFa: 'آدرس Base URL نامعتبر است. فرمت معتبر: https://api.gapgpt.ir/v1',
        errorEn: urlValidation.error || 'Invalid GapGPT Base URL.',
      };
    }

    const incomingKey =
      typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
    const nextApiKey = input.clearApiKey
      ? ''
      : incomingKey.length > 0
      ? incomingKey
      : prev.apiKey;

    const sanitizeModelId = (val: unknown, fallback: string): string => {
      if (typeof val !== 'string') return fallback;
      const trimmed = val.trim().slice(0, 128);
      return trimmed || fallback;
    };

    const nextConfig: StoredServerAiConfig = {
      baseUrl: urlValidation.normalizedUrl,
      apiKey: nextApiKey,
      tier1Model: sanitizeModelId(input.tier1Model, prev.tier1Model),
      tier2Model: sanitizeModelId(input.tier2Model, prev.tier2Model),
      tier3Model: sanitizeModelId(input.tier3Model, prev.tier3Model),
      updatedAt: new Date().toISOString(),
    };

    this.store.aiConfig = nextConfig;
    this.saveToDisk();

    return {
      success: true,
      config: this.getPublicSanitizedAiConfig(),
    };
  }
}

export const liveDatabase = new PersistentDatabaseService();
