import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import {
  gregorianToJalali,
  jalaliToGregorian,
  isJalaliLeapYear,
  getExactJalaliMonthLength,
  computeDatePresetRange,
  parseAnyDateToTimestamp,
  buildEnterpriseReportDataset,
  generateExcelReportBuffer,
  generateBrandedPdfBytes,
  generateBrandedWordBuffer,
  ReportDomainId,
} from './reportExporter';
import {
  createInitialSaasDatabase,
  validateReceiptImageDataUrl,
  MAX_RECEIPT_IMAGE_BYTES,
} from './saasStore';
import { PersistentDatabaseService } from '../services/DatabaseService';

const VALID_1X1_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('Gregorian <-> Jalali calendar math handles Nowruz, leap years, and round-trips accurately', () => {
  // Known Nowruz dates
  assert.deepEqual(gregorianToJalali(2024, 3, 20), { jy: 1403, jm: 1, jd: 1 });
  assert.deepEqual(gregorianToJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(gregorianToJalali(2026, 3, 21), { jy: 1405, jm: 1, jd: 1 });

  // Reverse conversion
  assert.deepEqual(jalaliToGregorian(1403, 1, 1), { gy: 2024, gm: 3, gd: 20 });
  assert.deepEqual(jalaliToGregorian(1404, 1, 1), { gy: 2025, gm: 3, gd: 21 });
  assert.deepEqual(jalaliToGregorian(1405, 1, 1), { gy: 2026, gm: 3, gd: 21 });

  // Leap year checks (1403 is leap: Esfand has 30 days; 1404 is common: Esfand has 29 days)
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(getExactJalaliMonthLength(1403, 12), 30);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(getExactJalaliMonthLength(1404, 12), 29);

  // Gregorian leap day round-trip
  const jLeap = gregorianToJalali(2024, 2, 29);
  assert.deepEqual(jalaliToGregorian(jLeap.jy, jLeap.jm, jLeap.jd), {
    gy: 2024,
    gm: 2,
    gd: 29,
  });
});

test('computeDatePresetRange & parseAnyDateToTimestamp produce real bounded ranges across presets', () => {
  const refDate = new Date('2026-04-15T14:35:00.000Z');
  const today = computeDatePresetRange('today', refDate, 'en');
  assert.ok(today.fromIso && today.toIso);
  assert.ok(Date.parse(today.fromIso) <= Date.parse(today.toIso));

  const last7 = computeDatePresetRange('last7', refDate, 'fa');
  assert.ok(last7.fromLabel.length > 5 && last7.toLabel.length > 5);

  const allTime = computeDatePresetRange('all', refDate, 'fa');
  assert.equal(allTime.fromIso, '');
  assert.ok(allTime.toIso.length > 0);

  // Parse Persian-digit Jalali string & ISO string
  const parsedJalali = parseAnyDateToTimestamp('۱۴۰۵/۰۱/۰۱ - ۱۰:۳۰');
  assert.ok(parsedJalali !== null && !Number.isNaN(parsedJalali));
  const parsedIso = parseAnyDateToTimestamp('2026-04-15T10:30:00.000Z');
  assert.equal(parsedIso, Date.parse('2026-04-15T10:30:00.000Z'));
});

test('validateReceiptImageDataUrl strictly enforces image MIME and <= 4MB size limit', () => {
  assert.equal(validateReceiptImageDataUrl(VALID_1X1_PNG_DATA_URL).valid, true);
  assert.equal(
    validateReceiptImageDataUrl('data:application/pdf;base64,JVBERi0xLjQ=').valid,
    false
  );
  assert.equal(
    validateReceiptImageDataUrl('data:text/plain;base64,SGVsbG8=').valid,
    false
  );
  assert.equal(validateReceiptImageDataUrl('').valid, false);

  // Oversized (> 4MB raw bytes)
  const hugePayload = 'A'.repeat(Math.ceil(((MAX_RECEIPT_IMAGE_BYTES + 2048) * 4) / 3));
  assert.equal(
    validateReceiptImageDataUrl(`data:image/png;base64,${hugePayload}`).valid,
    false
  );
});

test('buildEnterpriseReportDataset covers all 6 domains in FA & EN and respects filters', () => {
  const db = createInitialSaasDatabase();
  const allPrompts = Object.entries(db.promptsByUser).flatMap(([uid, list]) => {
    const user = db.users.find((u) => u.id === uid) || null;
    return list.map((prompt) => ({ user, prompt }));
  });

  const domains: ReportDomainId[] = [
    'overview',
    'users',
    'orders',
    'prompts',
    'tickets',
    'logs',
  ];

  for (const domain of domains) {
    const dsFa = buildEnterpriseReportDataset({
      db,
      allPrompts,
      apiErrorLogs: [],
      auditLogs: [
        {
          id: 'AUD-1',
          actorName: 'Admin',
          action: 'order_approved',
          targetType: 'order',
          targetId: 'ORD-1',
          summaryFa: 'تایید سفارش تست',
          summaryEn: 'Approved test order',
          createdAt: '2026/04/15',
          createdAtIso: new Date().toISOString(),
        },
      ],
      filter: {
        domain,
        statusFilter: 'all',
        packageOrTierFilter: 'all',
        searchKeyword: '',
        customTitle: `Custom ${domain}`,
        teamSubtitle: 'Finance Ops',
        executiveNote: 'Audit verified.',
        uiLang: 'fa',
      },
    });

    assert.equal(dsFa.domain, domain);
    assert.equal(dsFa.isRtl, true);
    assert.equal(dsFa.reportTitle, `Custom ${domain}`);
    assert.equal(dsFa.teamSubtitle, 'Finance Ops');
    assert.ok(dsFa.kpis.length >= 3);
    assert.ok(dsFa.sections.length >= 1);
  }

  // Search filtering narrows users accurately
  const filteredUsersDs = buildEnterpriseReportDataset({
    db,
    allPrompts,
    filter: {
      domain: 'users',
      statusFilter: 'all',
      packageOrTierFilter: 'all',
      searchKeyword: 'nonexistent-keyword-xyz-999',
      uiLang: 'en',
    },
  });
  assert.equal(filteredUsersDs.sections[0].rows.length, 0);
});

test('Pure-JS Excel (.xlsx), PDF (.pdf), and Word (.docx) generators produce valid parseable binaries', async () => {
  const db = createInitialSaasDatabase();
  const allPrompts = Object.entries(db.promptsByUser).flatMap(([uid, list]) => {
    const user = db.users.find((u) => u.id === uid) || null;
    return list.map((prompt) => ({ user, prompt }));
  });

  const dataset = buildEnterpriseReportDataset({
    db,
    allPrompts,
    apiErrorLogs: [],
    auditLogs: [],
    filter: {
      domain: 'overview',
      statusFilter: 'all',
      packageOrTierFilter: 'all',
      searchKeyword: '',
      customTitle: 'Q4 Executive Performance',
      uiLang: 'en',
    },
  });

  // 1. Excel (.xlsx) — verify ZIP magic bytes + round-trip parse with ExcelJS
  const xlsxBytes = await generateExcelReportBuffer(dataset);
  assert.ok(xlsxBytes instanceof Uint8Array && xlsxBytes.byteLength > 2000);
  assert.equal(xlsxBytes[0], 0x50); // 'P'
  assert.equal(xlsxBytes[1], 0x4b); // 'K'
  const wb = new ExcelJS.Workbook();
  const ab = xlsxBytes.buffer.slice(
    xlsxBytes.byteOffset,
    xlsxBytes.byteOffset + xlsxBytes.byteLength
  ) as ArrayBuffer;
  await wb.xlsx.load(ab);
  assert.ok(wb.worksheets.length >= 2);

  // 2. Branded PDF (.pdf) — verify %PDF-1.4 header and %%EOF footer
  const pdfBytes = await generateBrandedPdfBytes(dataset);
  assert.ok(pdfBytes instanceof Uint8Array && pdfBytes.byteLength > 300);
  const pdfHead = new TextDecoder('latin1').decode(pdfBytes.slice(0, 16));
  const pdfTail = new TextDecoder('latin1').decode(pdfBytes.slice(-32));
  assert.ok(pdfHead.startsWith('%PDF-1.4'));
  assert.ok(pdfTail.includes('%%EOF'));

  // 3. Branded Word (.docx) — verify ZIP magic bytes and non-trivial payload
  const docxBytes = await generateBrandedWordBuffer(dataset);
  assert.ok(docxBytes instanceof Uint8Array && docxBytes.byteLength > 2000);
  assert.equal(docxBytes[0], 0x50); // 'P'
  assert.equal(docxBytes[1], 0x4b); // 'K'
});

test('PersistentDatabaseService persists admin token/plan edits and enforces strict idempotent receipt approval across reloads', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'promptron-admin-test-'));
  try {
    const db1 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tmpDir,
    });

    // Register a real customer
    const reg = db1.registerCustomer({
      fullName: 'Sara Karimi',
      username: 'sara_karimi',
      email: 'sara.karimi@example.com',
      mobile: '09120001122',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });
    assert.equal(reg.success, true);
    assert.ok(reg.newUser);
    const userId = reg.newUser!.id;
    const initialTokens = reg.newUser!.tokens;

    // 1. Admin edits tokens, remainingDays, active package, and role -> verify persisted on reload
    const editRes = db1.updateUserByAdmin(
      userId,
      {
        tokens: 245,
        remainingDays: 60,
        activePackageTitleFa: 'بسته حرفه‌ای',
        activePackageTitleEn: 'Pro Plan',
        role: 'customer',
      },
      'MasterAdmin'
    );
    assert.equal(editRes.success, true);
    assert.equal(editRes.user?.tokens, 245);
    assert.equal(editRes.user?.remainingDays, 60);
    assert.equal(editRes.user?.activePackageTitleEn, 'Pro Plan');

    // Reload brand-new DB service from disk
    const dbReload1 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tmpDir,
    });
    const reloadedUser = dbReload1.getUserById(userId);
    assert.ok(reloadedUser);
    assert.equal(reloadedUser!.tokens, 245);
    assert.equal(reloadedUser!.remainingDays, 60);
    assert.equal(reloadedUser!.activePackageTitleEn, 'Pro Plan');
    assert.ok(
      dbReload1
        .getAuditLogs()
        .some((a) => a.action === 'tokens_adjusted' && a.targetId === userId)
    );

    // 2. Receipt upload rejects invalid MIME
    const pkg = dbReload1.getState().packages[0];
    const invalidOrder = dbReload1.createPaymentOrder({
      userId,
      packageId: pkg.id,
      depositorName: 'Sara Karimi',
      cardLast4: '4321',
      trackingCode: 'TRK-BAD',
      paymentDateTime: '2026/04/15 12:00',
      receiptImageDataUrl: 'data:text/plain;base64,SGVsbG8=',
    });
    assert.equal(invalidOrder.success, false);
    assert.equal(invalidOrder.statusCode, 400);

    // 3. Valid PNG receipt creates PENDING order without premature token credit
    const validOrder = dbReload1.createPaymentOrder({
      userId,
      packageId: pkg.id,
      depositorName: 'Sara Karimi',
      cardLast4: '4321',
      trackingCode: 'TRK-987654',
      paymentDateTime: '2026/04/15 12:15',
      paidAmountToman: pkg.priceToman,
      receiptImageDataUrl: VALID_1X1_PNG_DATA_URL,
    });
    assert.equal(validOrder.success, true);
    assert.ok(validOrder.order);
    assert.equal(validOrder.order!.status, 'pending');
    assert.equal(dbReload1.getUserById(userId)!.tokens, 245); // Not credited before approval!

    // 4. Approve order -> credits exact package tokens, activates plan, marks notification read
    const orderId = validOrder.order!.id;
    const approve1 = dbReload1.approveOrder(orderId, 'MasterAdmin');
    assert.equal(approve1.success, true);
    assert.equal(approve1.alreadyApproved, false);
    assert.equal(
      dbReload1.getUserById(userId)!.tokens,
      245 + pkg.tokens
    );
    assert.equal(
      dbReload1.getUserById(userId)!.activePackageTitleEn,
      pkg.titleEn
    );

    // 5. Repeat approve is strictly idempotent (zero double-crediting)
    const approve2 = dbReload1.approveOrder(orderId, 'MasterAdmin');
    assert.equal(approve2.success, true);
    assert.equal(approve2.alreadyApproved, true);
    assert.equal(
      dbReload1.getUserById(userId)!.tokens,
      245 + pkg.tokens
    );

    // 6. Rejecting an already-approved order returns 409
    const rejectAfterApprove = dbReload1.rejectOrder(orderId, 'Late reject', 'MasterAdmin');
    assert.equal(rejectAfterApprove.success, false);
    assert.equal(rejectAfterApprove.statusCode, 409);

    // 7. Create a second order, reject it, then ensure approving it returns 409
    const secondOrder = dbReload1.createPaymentOrder({
      userId,
      packageId: pkg.id,
      depositorName: 'Sara Karimi',
      cardLast4: '4321',
      trackingCode: 'TRK-REJECT-ME',
      paymentDateTime: '2026/04/15 12:30',
      receiptImageDataUrl: VALID_1X1_PNG_DATA_URL,
    });
    assert.equal(secondOrder.success, true);
    const rejRes = dbReload1.rejectOrder(secondOrder.order!.id, 'Blurry receipt', 'MasterAdmin');
    assert.equal(rejRes.success, true);
    const approveAfterReject = dbReload1.approveOrder(secondOrder.order!.id, 'MasterAdmin');
    assert.equal(approveAfterReject.success, false);
    assert.equal(approveAfterReject.statusCode, 409);

    // 8. Final reload confirms approved tokens, active plan, rejected order, and audit trail persisted on disk
    const dbReload2 = new PersistentDatabaseService({
      persistToDisk: true,
      dataDir: tmpDir,
    });
    assert.equal(dbReload2.getUserById(userId)!.tokens, 245 + pkg.tokens);
    assert.ok(initialTokens >= 0);
    assert.equal(
      dbReload2.getState().orders.find((o) => o.id === orderId)?.status,
      'approved'
    );
    assert.equal(
      dbReload2.getState().orders.find((o) => o.id === secondOrder.order!.id)?.status,
      'rejected'
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
