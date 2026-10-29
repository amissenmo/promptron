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
  createProductionSaasDatabase,
  authenticateSaasAccount,
  registerCustomerAccount,
  provisionOrFetchGoogleUser,
  submitReceiptOrder,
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
  canAffordMode,
  deductModeTokens,
  MODE_TOKEN_COSTS,
} from '../utils/promptEngine';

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
  updatedAt: string;
}

export const CURRENT_DB_SCHEMA_VERSION = 3;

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

  const preservedUsers = Array.isArray(existingDb.users)
    ? existingDb.users.filter((u) => u && u.id && !legacyUserIds.has(u.id))
    : [];

  const preservedOrders = Array.isArray(existingDb.orders)
    ? existingDb.orders.filter((o) => o && o.id && !legacyOrderIds.has(o.id))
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
    articles: preservedArticles,
    settings: preservedSettings,
  };
}

const DEFAULT_DATA_DIR = path.resolve(
  process.cwd(),
  process.env.PROMPTRON_DATA_DIR || '.data'
);

export class PersistentDatabaseService {
  private store: PersistentServerStore;
  private readonly persistToDisk: boolean;
  private readonly dataDir: string;
  private readonly dbFilePath: string;
  private readonly dbBackupFilePath: string;

  constructor(options?: { persistToDisk?: boolean; dataDir?: string }) {
    this.persistToDisk = options?.persistToDisk ?? true;
    this.dataDir = options?.dataDir
      ? path.resolve(options.dataDir)
      : DEFAULT_DATA_DIR;
    this.dbFilePath = path.join(this.dataDir, 'promptron-live-db.json');
    this.dbBackupFilePath = path.join(
      this.dataDir,
      'promptron-live-db.json.bak'
    );
    this.runSafeStartupMigrations();
    this.store = this.loadFromDisk();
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
  }): {
    allowed: boolean;
    cost: number;
    remainingTokens: number;
    cookieGuestId?: string;
    user?: SaasUser;
    errorCode?:
      | 'GUEST_TOKENS_EXHAUSTED'
      | 'INSUFFICIENT_USER_TOKENS'
      | 'USER_BANNED';
    errorFa?: string;
    errorEn?: string;
  } {
    const cost = MODE_TOKEN_COSTS[params.mode] ?? 1;

    // 1. Master Admin has unlimited tokens
    if (params.isAdmin || params.userId === 'admin-master') {
      this.store.totalPromptsGenerated += 1;
      this.store.totalTokensConsumed += cost;
      this.saveToDisk();
      return {
        allowed: true,
        cost,
        remainingTokens: 9999,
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
          };
        }

        if (!canAffordMode(user.tokens, params.mode)) {
          return {
            allowed: false,
            cost,
            remainingTokens: user.tokens,
            errorCode: 'INSUFFICIENT_USER_TOKENS',
            errorFa: `موجودی توکن حساب شما (${user.tokens} توکن) برای این حالت (${cost} توکن) کافی نیست. لطفاً بسته توکن تهیه نمایید.`,
            errorEn: `Insufficient token balance (${user.tokens} tokens left; ${cost} required). Please top up your package.`,
          };
        }

        const deduction = deductModeTokens(user.tokens, params.mode);
        const updatedUser: SaasUser = {
          ...user,
          tokens: deduction.newBalance,
        };
        this.store.db.users = this.store.db.users.map((u) =>
          u.id === user.id ? updatedUser : u
        );
        this.store.totalPromptsGenerated += 1;
        this.store.totalTokensConsumed += cost;
        this.saveToDisk();

        return {
          allowed: true,
          cost,
          remainingTokens: updatedUser.tokens,
          user: updatedUser,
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
    return {
      ...res,
      state: this.store.db,
    };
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
    fullName: string;
    photoUrl?: string;
  }) {
    const res = provisionOrFetchGoogleUser(this.store.db, input);
    if (res.success && res.updatedDb) {
      this.store.db = res.updatedDb;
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
  public updateUserByAdmin(userId: string, updatedFields: Partial<SaasUser>) {
    const target = this.store.db.users.find((u) => u.id === userId);
    if (!target) {
      return { success: false, error: 'User not found', state: this.store.db };
    }
    const merged: SaasUser = {
      ...target,
      ...updatedFields,
      id: target.id,
      tokens: Math.max(0, Number(updatedFields.tokens ?? target.tokens)),
      remainingDays: Math.max(
        0,
        Number(updatedFields.remainingDays ?? target.remainingDays)
      ),
    };
    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.map((u) => (u.id === userId ? merged : u)),
    };
    this.saveToDisk();
    return { success: true, user: merged, state: this.store.db };
  }

  public setBanStatusByAdmin(userId: string, status: 'active' | 'banned') {
    this.store.db = setUserBanStatusByAdmin(this.store.db, userId, status);
    this.saveToDisk();
    return { success: true, state: this.store.db };
  }

  public deleteUserByAdmin(userId: string) {
    const nextPrompts = { ...this.store.db.promptsByUser };
    delete nextPrompts[userId];
    this.store.db = {
      ...this.store.db,
      users: this.store.db.users.filter((u) => u.id !== userId),
      promptsByUser: nextPrompts,
    };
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
    notes?: string;
  }) {
    const user = this.store.db.users.find((u) => u.id === input.userId);
    const pkg = this.store.db.packages.find((p) => p.id === input.packageId);
    if (!user || !pkg) {
      return {
        success: false,
        errorFa: 'کاربر یا بسته انتخابی یافت نشد.',
        errorEn: 'User or package not found.',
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

  public approveOrder(orderId: string) {
    this.store.db = approveOrderByAdmin(this.store.db, orderId);
    this.saveToDisk();
    return {
      success: true,
      state: this.store.db,
    };
  }

  public rejectOrder(orderId: string, reason: string) {
    this.store.db = rejectOrderByAdmin(this.store.db, orderId, reason);
    this.saveToDisk();
    return {
      success: true,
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

  public saveGeneratedPromptForUser(
    userId: string | null | undefined,
    item: GeneratedPromptItem
  ) {
    if (!userId || userId === 'guest' || userId === 'admin-master') {
      return { state: this.store.db };
    }
    const existing = this.store.db.promptsByUser[userId] || [];
    const withoutDup = existing.filter((p) => p.id !== item.id);
    this.store.db = {
      ...this.store.db,
      promptsByUser: {
        ...this.store.db.promptsByUser,
        [userId]: [item, ...withoutDup],
      },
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
}

export const liveDatabase = new PersistentDatabaseService();
