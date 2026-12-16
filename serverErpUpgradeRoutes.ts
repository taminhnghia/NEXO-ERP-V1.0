import crypto from 'crypto';
import type express from 'express';
import type {
  ErpCarrierCode,
  ErpCarrierShipment,
  ErpCashTransaction,
  ErpFmcgPromoCampaign,
  ErpJournalEntry,
  ErpMobilePodRecord,
  ErpProactiveAlertLog,
  ErpPurchaseVatInvoice,
  ErpRfqRecord,
  ErpSalesOrder,
  ErpSuiteState,
  ErpVatInvoice,
  ErpVietQrWebhookEvent,
} from './src/types/erpTypes.js';
import { getDefaultErpSuiteState, type ErpRouterDeps } from './serverErpRoutes.js';
import { hydrateSupplyChainState } from './serverErpSupplyChainRoutes.js';
import { hydrateCashTreasuryState } from './serverErpCashRoutes.js';
import { hydrateStoreOmniState, isAccountingPeriodLocked } from './serverErpStoreOmniRoutes.js';
import { hydrateCatalogPricingState } from './serverErpCatalogPricingRoutes.js';
import { enforceErpResourceCrud } from './serverErpRbacDemoRoutes.js';
import { broadcastErpRealtimeEvent } from './serverErpRealtimeWs.js';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: unknown, min = 0, max = 100_000_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const CARRIER_META: Record<
  ErpCarrierCode,
  { name: string; prefix: string; baseFee: number; trackingPrefix: string }
> = {
  ghn: {
    name: 'Giao Hàng Nhanh (GHN)',
    prefix: 'GHN',
    baseFee: 29_000,
    trackingPrefix: 'https://donhang.ghn.vn/?order_code=',
  },
  ghtk: {
    name: 'Giao Hàng Tiết Kiệm (GHTK)',
    prefix: 'GHTK',
    baseFee: 26_000,
    trackingPrefix: 'https://i.ghtk.vn/',
  },
  viettel_post: {
    name: 'Viettel Post (VTP)',
    prefix: 'VTP',
    baseFee: 30_500,
    trackingPrefix: 'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/',
  },
  ahamove: {
    name: 'Ahamove (Giao nhanh 2H)',
    prefix: 'AHA',
    baseFee: 38_000,
    trackingPrefix: 'https://track.ahamove.com/',
  },
};

function isSafeOutboundHttpsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function hydrateUpgradeSuiteState(state: ErpSuiteState): ErpSuiteState {
  const nowIso = new Date().toISOString();
  const ym = nowIso.slice(0, 7);

  if (!Array.isArray(state.carrierShipments)) {
    state.carrierShipments = [
      {
        id: 'ship_seed_1',
        waybillCode: 'GHN26089142',
        carrier: 'ghn',
        carrierName: CARRIER_META.ghn.name,
        salesOrderId: state.salesOrders?.[0]?.id || 'so_seed_1',
        salesOrderCode: state.salesOrders?.[0]?.code || 'SO-2026-001',
        customerName: state.salesOrders?.[0]?.customerName || 'Đại lý Minh Khang',
        customerPhone: state.salesOrders?.[0]?.customerPhone || '0908111222',
        deliveryAddress: state.salesOrders?.[0]?.deliveryAddress || '128 Nguyễn Trãi, Q.1, TP.HCM',
        warehouseName: state.salesOrders?.[0]?.warehouseName || 'Kho Tổng HCM',
        weightGram: 4500,
        shippingFeeVnd: 32_000,
        codAmountVnd: 1_850_000,
        codReconciled: false,
        status: 'in_transit',
        liveGatewayUsed: false,
        trackingUrl: 'https://donhang.ghn.vn/?order_code=GHN26089142',
        createdBy: 'Điều vận NEXO',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];
  }

  if (!Array.isArray(state.vietQrEvents)) {
    state.vietQrEvents = [];
  }

  if (!Array.isArray(state.fmcgPromoCampaigns)) {
    state.fmcgPromoCampaigns = [
      {
        id: 'promo_fmcg_bxgy_1',
        code: 'KM-MUA10TANG1',
        name: 'Mua 10 thùng tặng 1 thùng cùng loại (FMCG Sỉ)',
        type: 'buy_x_get_y',
        targetSku: state.productCatalog?.[0]?.sku || '',
        buyQty: 10,
        freeQty: 1,
        channelScope: 'erp_fmcg',
        startDate: `${ym}-01`,
        endDate: `${ym}-28`,
        active: true,
        createdAt: nowIso,
      },
      {
        id: 'promo_fmcg_tier_1',
        code: 'CK-BACTANG-50M',
        name: 'Chiết khấu bậc thang 4% cho đại lý đạt 50 triệu/tháng',
        type: 'volume_tier_pct',
        minMonthlyRevenueVnd: 50_000_000,
        discountPct: 4,
        channelScope: 'all',
        startDate: `${ym}-01`,
        endDate: `${ym}-28`,
        active: true,
        createdAt: nowIso,
      },
      {
        id: 'promo_fmcg_rebate_1',
        code: 'REBATE-Q4-25',
        name: 'Thưởng Rebate cuối quý 2.5% đạt chỉ tiêu 150 triệu',
        type: 'distributor_rebate',
        minMonthlyRevenueVnd: 150_000_000,
        rebatePct: 2.5,
        channelScope: 'erp_fmcg',
        startDate: `${ym}-01`,
        endDate: `${ym}-28`,
        active: true,
        createdAt: nowIso,
      },
    ];
  }

  if (!Array.isArray(state.proactiveAlertLogs)) {
    state.proactiveAlertLogs = [];
  }

  if (!Array.isArray(state.mobilePodRecords)) {
    state.mobilePodRecords = [];
  }

  return state;
}

export interface ErpAutoPoSuggestion {
  sku: string;
  productName: string;
  unit: string;
  vendorName: string;
  onHandQty: number;
  minStockQty: number;
  sold30dQty: number;
  dailyVelocity: number;
  daysOfCover: number;
  leadTimeDays: number;
  targetCoverageDays: number;
  suggestedOrderQty: number;
  unitCostVnd: number;
  estimatedTotalVnd: number;
  urgency: 'critical' | 'warning' | 'healthy';
}

export function computeAutoPoSuggestions(
  state: ErpSuiteState,
  leadTimeDays = 5,
  targetCoverageDays = 21
): ErpAutoPoSuggestion[] {
  const today = todayIso();
  const cutoffMs = Date.now() - 30 * 86400_000;

  const stockBySku = new Map<string, number>();
  for (const lot of state.stockLots || []) {
    if (lot.qtyOnHand > 0 && (!lot.expiryDate || lot.expiryDate >= today)) {
      const k = lot.sku.toUpperCase();
      stockBySku.set(k, (stockBySku.get(k) || 0) + lot.qtyOnHand);
    }
  }

  const sold30dBySku = new Map<string, number>();
  for (const so of state.salesOrders || []) {
    if (so.status === 'cancelled') continue;
    const ts = new Date(so.createdAt || so.dueDate || today).getTime();
    if (Number.isFinite(ts) && ts < cutoffMs) continue;
    for (const line of so.lines || []) {
      const k = String(line.sku || '').toUpperCase();
      if (!k) continue;
      sold30dBySku.set(k, (sold30dBySku.get(k) || 0) + (Number(line.qty) || 0));
    }
  }

  const suggestions: ErpAutoPoSuggestion[] = [];
  for (const prod of state.productCatalog || []) {
    if (!prod.active || prod.productType === 'service') continue;
    const skuKey = prod.sku.toUpperCase();
    const onHandQty = stockBySku.get(skuKey) || 0;
    const minStockQty = Math.max(0, Number(prod.minStockQty) || 0);
    const sold30dQty = sold30dBySku.get(skuKey) || 0;
    const dailyVelocity = Number((sold30dQty / 30).toFixed(2));
    const effectiveDaily = dailyVelocity > 0 ? dailyVelocity : minStockQty > 0 ? minStockQty / 14 : 0;
    const daysOfCover = effectiveDaily > 0 ? Math.round(onHandQty / effectiveDaily) : 999;

    const targetStock = Math.max(
      minStockQty * 1.5,
      Math.ceil(effectiveDaily * (leadTimeDays + targetCoverageDays))
    );
    const suggestedOrderQty = Math.max(0, Math.ceil(targetStock - onHandQty));

    let urgency: ErpAutoPoSuggestion['urgency'] = 'healthy';
    if (onHandQty === 0 || onHandQty < minStockQty || daysOfCover <= leadTimeDays) {
      urgency = 'critical';
    } else if (suggestedOrderQty > 0 && daysOfCover <= leadTimeDays + 7) {
      urgency = 'warning';
    }

    if (suggestedOrderQty > 0 || urgency !== 'healthy') {
      const unitCostVnd = Math.max(0, Number(prod.standardCostVnd) || Math.round((prod.baseListPriceVnd || 0) * 0.65));
      suggestions.push({
        sku: prod.sku,
        productName: prod.name,
        unit: prod.unit || 'cái',
        vendorName: prod.defaultVendor || 'Nhà cung cấp chính',
        onHandQty,
        minStockQty,
        sold30dQty,
        dailyVelocity,
        daysOfCover,
        leadTimeDays,
        targetCoverageDays,
        suggestedOrderQty: Math.max(suggestedOrderQty, minStockQty > onHandQty ? minStockQty - onHandQty : 0),
        unitCostVnd,
        estimatedTotalVnd: Math.round(
          Math.max(suggestedOrderQty, minStockQty > onHandQty ? minStockQty - onHandQty : 0) * unitCostVnd
        ),
        urgency,
      });
    }
  }

  const rank: Record<ErpAutoPoSuggestion['urgency'], number> = { critical: 0, warning: 1, healthy: 2 };
  return suggestions.sort((a, b) => rank[a.urgency] - rank[b.urgency] || b.estimatedTotalVnd - a.estimatedTotalVnd);
}

export interface ScannedOperationalAlert {
  id: string;
  category: 'credit_limit' | 'fefo_expiry' | 'low_stock' | 'overdue_approval';
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  recordCode?: string;
}

export function scanOperationalAlerts(state: ErpSuiteState): ScannedOperationalAlert[] {
  const alerts: ScannedOperationalAlert[] = [];
  const today = todayIso();
  const nowMid = new Date(`${today}T00:00:00`).getTime();

  // 1. Overdue / Credit-limit AR 131
  const arByPartner = new Map<string, number>();
  for (const d of state.debtEntries || []) {
    if (d.status === 'paid' || d.remainingAmountVnd <= 0) continue;
    if (d.type === 'receivable') {
      arByPartner.set(d.partnerName, (arByPartner.get(d.partnerName) || 0) + d.remainingAmountVnd);
      const dueMs = new Date(`${d.dueDate}T00:00:00`).getTime();
      const overdueDays = Number.isFinite(dueMs) ? Math.floor((nowMid - dueMs) / 86400_000) : 0;
      if (overdueDays > 0) {
        alerts.push({
          id: `ar_${d.id}`,
          category: 'credit_limit',
          severity: overdueDays >= 7 ? 'critical' : 'warning',
          title: `Công nợ quá hạn ${overdueDays} ngày: ${d.partnerName}`,
          detail: `Chứng từ ${d.sourceDocCode} còn phải thu ${Math.round(d.remainingAmountVnd).toLocaleString('vi-VN')}đ (Hạn ${d.dueDate})`,
          recordCode: d.sourceDocCode,
        });
      }
    }
  }
  for (const fc of state.franchiseContracts || []) {
    const ar = arByPartner.get(fc.partnerName) || 0;
    if (fc.creditLimitVnd > 0 && ar >= fc.creditLimitVnd * 0.85) {
      alerts.push({
        id: `cred_${fc.id}`,
        category: 'credit_limit',
        severity: ar >= fc.creditLimitVnd ? 'critical' : 'warning',
        title: `${ar >= fc.creditLimitVnd ? 'Vượt trần' : 'Sắp chạm trần'} công nợ: ${fc.partnerName}`,
        detail: `Dư nợ ${Math.round(ar).toLocaleString('vi-VN')}đ / Hạn mức ${Math.round(fc.creditLimitVnd).toLocaleString('vi-VN')}đ`,
        recordCode: fc.code,
      });
    }
  }

  // 2. FEFO Expiring / Expired Lots
  for (const lot of state.stockLots || []) {
    if (lot.qtyOnHand <= 0 || !lot.expiryDate) continue;
    const daysLeft = Math.floor((new Date(`${lot.expiryDate}T00:00:00`).getTime() - nowMid) / 86400_000);
    if (daysLeft <= 30) {
      alerts.push({
        id: `fefo_${lot.id}`,
        category: 'fefo_expiry',
        severity: daysLeft <= 7 ? 'critical' : 'warning',
        title:
          daysLeft < 0
            ? `Lô ${lot.lotNumber} (${lot.sku}) ĐÃ HẾT HẠN ${Math.abs(daysLeft)} ngày`
            : `Lô ${lot.lotNumber} (${lot.sku}) còn ${daysLeft} ngày HSD`,
        detail: `Tồn ${lot.qtyOnHand} ${lot.unit} tại ${lot.warehouseName} · HSD ${lot.expiryDate}`,
        recordCode: lot.lotNumber,
      });
    }
  }

  // 3. Low Stock below minStockQty
  const stockBySku = new Map<string, number>();
  for (const lot of state.stockLots || []) {
    if (lot.qtyOnHand > 0 && (!lot.expiryDate || lot.expiryDate >= today)) {
      stockBySku.set(lot.sku.toUpperCase(), (stockBySku.get(lot.sku.toUpperCase()) || 0) + lot.qtyOnHand);
    }
  }
  for (const prod of state.productCatalog || []) {
    if (!prod.active || prod.productType === 'service' || prod.minStockQty <= 0) continue;
    const cur = stockBySku.get(prod.sku.toUpperCase()) || 0;
    if (cur <= prod.minStockQty) {
      alerts.push({
        id: `low_${prod.id}`,
        category: 'low_stock',
        severity: cur === 0 ? 'critical' : 'warning',
        title: `Tồn kho chạm ngưỡng: ${prod.sku} — ${prod.name}`,
        detail: `Còn ${cur} / Định mức tối thiểu ${prod.minStockQty} ${prod.unit}`,
        recordCode: prod.sku,
      });
    }
  }

  // 4. Pending / Overdue Approvals
  for (const ap of state.approvals || []) {
    if (ap.status === 'approved' || ap.status === 'rejected') continue;
    alerts.push({
      id: `ap_${ap.id}`,
      category: 'overdue_approval',
      severity: ap.status === 'needs_revision' ? 'warning' : 'critical',
      title: `Phiếu duyệt chờ xử lý: ${ap.code} — ${ap.title}`,
      detail: `${ap.requesterName} (${ap.department}) · Giá trị ${Math.round(ap.amountVnd || 0).toLocaleString('vi-VN')}đ`,
      recordCode: ap.code,
    });
  }

  return alerts;
}

export function registerErpUpgradeRoutes(app: express.Express, deps: ErpRouterDeps): void {
  const readFullState = (): ErpSuiteState => {
    const raw = deps.readJsonFile<Partial<ErpSuiteState>>(
      deps.erpSuiteStateFile,
      getDefaultErpSuiteState()
    );
    const merged: ErpSuiteState = { ...getDefaultErpSuiteState(), ...raw };
    return hydrateUpgradeSuiteState(
      hydrateCatalogPricingState(
        hydrateStoreOmniState(hydrateCashTreasuryState(hydrateSupplyChainState(merged)))
      )
    );
  };

  const saveFullState = (state: ErpSuiteState): void => {
    state.stateVersion = (state.stateVersion || 1) + 1;
    deps.writeJsonFile(deps.erpSuiteStateFile, state);
  };

  // --- Helper: Apply Bank/VietQR credit match against Sales Order or AR Debt ---
  const applyBankTransferMatch = (
    state: ErpSuiteState,
    input: {
      provider: ErpVietQrWebhookEvent['provider'];
      bankCode: string;
      accountNumber: string;
      transactionRef: string;
      amountVnd: number;
      description: string;
      actorName: string;
      explicitSalesOrderId?: string;
    }
  ): ErpVietQrWebhookEvent => {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const descUpper = input.description.toUpperCase();

    // Check accounting period lock
    if (isAccountingPeriodLocked(state, today)) {
      const lockedEvt: ErpVietQrWebhookEvent = {
        id: uid('vqr'),
        provider: input.provider,
        bankCode: input.bankCode,
        accountNumber: input.accountNumber,
        transactionRef: input.transactionRef,
        amountVnd: input.amountVnd,
        description: input.description,
        status: 'period_locked',
        receivedAt: nowIso,
      };
      state.vietQrEvents = [lockedEvt, ...(state.vietQrEvents || [])].slice(0, 200);
      return lockedEvt;
    }

    // Match Sales Order by explicit ID or code in transfer content
    let matchedSo: ErpSalesOrder | undefined;
    if (input.explicitSalesOrderId) {
      matchedSo = (state.salesOrders || []).find((s) => s.id === input.explicitSalesOrderId);
    }
    if (!matchedSo) {
      matchedSo = (state.salesOrders || []).find((s) => {
        if (s.status === 'cancelled' || s.paymentStatus === 'paid') return false;
        const codeUp = s.code.toUpperCase();
        const compactCode = codeUp.replace(/[^A-Z0-9]/g, '');
        return (
          descUpper.includes(codeUp) ||
          descUpper.replace(/[^A-Z0-9]/g, '').includes(compactCode)
        );
      });
    }

    if (matchedSo) {
      const targetTotal = matchedSo.actualDeliveredTotalVnd && matchedSo.actualDeliveredTotalVnd > 0
        ? matchedSo.actualDeliveredTotalVnd
        : matchedSo.totalVnd;
      const nextPaid = Math.round((matchedSo.depositPaidVnd || 0) + input.amountVnd);
      matchedSo.depositPaidVnd = nextPaid;
      matchedSo.paymentStatus = nextPaid >= targetTotal ? 'paid' : 'partial';
      if (matchedSo.paymentStatus === 'paid' && matchedSo.deliveryStatus === 'delivered') {
        matchedSo.status = 'paid';
      }

      // Reduce matching AR 131 debt entry
      const debt = (state.debtEntries || []).find(
        (d) => d.type === 'receivable' && d.sourceDocCode === matchedSo!.code
      );
      if (debt) {
        debt.paidAmountVnd = Math.min(debt.totalAmountVnd, debt.paidAmountVnd + input.amountVnd);
        debt.remainingAmountVnd = Math.max(0, debt.totalAmountVnd - debt.paidAmountVnd);
        debt.status = debt.remainingAmountVnd <= 0 ? 'paid' : 'partial';
      }

      // Credit bank vault & cashTransactions
      const bankVault =
        (state.cashVaults || []).find((v) => v.branchType === 'bank_account' && v.active) || state.cashVaults?.[0];
      const jeCode = `BT-QR-${String((state.journalEntries?.length || 0) + 1).padStart(4, '0')}`;
      if (bankVault) {
        bankVault.currentBalanceVnd += input.amountVnd;
        bankVault.updatedAt = nowIso;
        const tx: ErpCashTransaction = {
          id: uid('ctx'),
          code: `PT-QR-${String((state.cashTransactions?.length || 0) + 1).padStart(4, '0')}`,
          date: today,
          vaultId: bankVault.id,
          vaultName: bankVault.name,
          direction: 'in',
          category: 'receipt_ar',
          amountVnd: input.amountVnd,
          balanceAfterVnd: bankVault.currentBalanceVnd,
          counterpartyName: matchedSo.customerName,
          linkedDebtCode: debt?.code,
          linkedDocCode: matchedSo.code,
          journalCode: jeCode,
          paymentMethod: 'bank',
          description: `Auto-match ${input.provider.toUpperCase()} Ref ${input.transactionRef}: ${input.description}`,
          actorName: input.actorName,
          createdAt: nowIso,
        };
        state.cashTransactions = [tx, ...(state.cashTransactions || [])].slice(0, 500);
      }

      // Post balanced TT200 GL journal Nợ 112 / Có 131
      const je: ErpJournalEntry = {
        id: uid('je'),
        code: jeCode,
        date: today,
        reference: matchedSo.code,
        source: 'sales',
        description: `Tự động đối soát VietQR ${input.bankCode} (${input.transactionRef}) cho ${matchedSo.code}`,
        lines: [
          {
            accountCode: '112',
            accountName: 'Tiền gửi ngân hàng',
            debitVnd: input.amountVnd,
            creditVnd: 0,
            memo: input.transactionRef,
          },
          {
            accountCode: '131',
            accountName: 'Phải thu của khách hàng',
            debitVnd: 0,
            creditVnd: input.amountVnd,
            memo: matchedSo.customerName,
          },
        ],
        totalVnd: input.amountVnd,
        createdBy: input.actorName,
        createdAt: nowIso,
      };
      state.journalEntries = [je, ...(state.journalEntries || [])].slice(0, 500);

      const evt: ErpVietQrWebhookEvent = {
        id: uid('vqr'),
        provider: input.provider,
        bankCode: input.bankCode,
        accountNumber: input.accountNumber,
        transactionRef: input.transactionRef,
        amountVnd: input.amountVnd,
        description: input.description,
        matchedDocType: 'sales_order',
        matchedDocId: matchedSo.id,
        matchedDocCode: matchedSo.code,
        partnerName: matchedSo.customerName,
        journalCode: jeCode,
        status: 'matched',
        receivedAt: nowIso,
      };
      state.vietQrEvents = [evt, ...(state.vietQrEvents || [])].slice(0, 200);
      return evt;
    }

    const unmatchedEvt: ErpVietQrWebhookEvent = {
      id: uid('vqr'),
      provider: input.provider,
      bankCode: input.bankCode,
      accountNumber: input.accountNumber,
      transactionRef: input.transactionRef,
      amountVnd: input.amountVnd,
      description: input.description,
      matchedDocType: 'unmatched',
      status: 'unmatched',
      receivedAt: nowIso,
    };
    state.vietQrEvents = [unmatchedEvt, ...(state.vietQrEvents || [])].slice(0, 200);
    return unmatchedEvt;
  };

  // =========================================================================
  // 1. LIVE GATEWAY STATUS (booleans only — zero secret exposure)
  // =========================================================================
  app.get('/api/erp/upgrade/status', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    res.json({
      ok: true,
      gateways: {
        einvoiceMisa: Boolean(process.env.EINVOICE_API_KEY?.trim() && process.env.MISA_EINVOICE_URL?.trim()),
        einvoiceVnpt: Boolean(process.env.EINVOICE_API_KEY?.trim() && process.env.VNPT_EINVOICE_URL?.trim()),
        einvoiceViettel: Boolean(process.env.EINVOICE_API_KEY?.trim() && process.env.VIETTEL_SINVOICE_URL?.trim()),
        sepayWebhookSecret: Boolean((process.env.SEPAY_WEBHOOK_SECRET || process.env.KOVA_WEBHOOK_SECRET)?.trim()),
        ghn: Boolean(process.env.GHN_API_TOKEN?.trim()),
        ghtk: Boolean(process.env.GHTK_API_TOKEN?.trim()),
        viettelPost: Boolean(process.env.VTP_API_TOKEN?.trim()),
        ahamove: Boolean(process.env.AHAMOVE_API_TOKEN?.trim()),
        telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()),
        zaloOa: Boolean(process.env.ZALO_OA_ACCESS_TOKEN?.trim() && process.env.ZALO_OA_ADMIN_UID?.trim()),
        alertWebhook: Boolean(
          process.env.ALERT_WEBHOOK_URL?.trim() && isSafeOutboundHttpsUrl(process.env.ALERT_WEBHOOK_URL.trim())
        ),
      },
      webhookEndpointPath: '/api/erp/webhooks/bank-vietqr',
    });
  });

  // =========================================================================
  // 2. PILLAR 1: LIVE E-INVOICE GATEWAY & TCT PURCHASE VAT SYNC + VIETQR WEBHOOK
  // =========================================================================
  app.post('/api/erp/upgrade/einvoice/issue-gateway', async (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const provider =
      body.provider === 'vnpt_einvoice' || body.provider === 'viettel_sinvoice'
        ? body.provider
        : 'misa_meinvoice';
    const salesOrderId = clampStr(body.salesOrderId, 80);
    const so = (state.salesOrders || []).find((s) => s.id === salesOrderId);
    if (!so) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng SO để phát hành hóa đơn điện tử.' });
      return;
    }

    const issueDate = todayIso();
    if (isAccountingPeriodLocked(state, issueDate)) {
      res.status(400).json({ error: `Kỳ kế toán ${issueDate.slice(0, 7)} đã khóa sổ, không thể phát hành HĐĐT.` });
      return;
    }

    const symbol =
      provider === 'vnpt_einvoice' ? '1C26TVN' : provider === 'viettel_sinvoice' ? '1C26TVT' : '1C26TMISA';
    const nextNum = String((state.vatInvoices?.length || 0) + 1).padStart(7, '0');
    const cqtCode = `CQT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const vatRatePct: 0 | 5 | 8 | 10 =
      so.vatRatePct === 0 || so.vatRatePct === 5 || so.vatRatePct === 8 || so.vatRatePct === 10
        ? so.vatRatePct
        : 8;
    const subtotalVnd = Math.max(0, Math.round(so.subtotalVnd - (so.discountVnd || 0)));
    const vatAmountVnd = Math.round((subtotalVnd * vatRatePct) / 100);
    const totalVnd = subtotalVnd + vatAmountVnd;

    // Attempt real gateway dispatch only when server env URL + API key are safely configured
    let gatewayLive = false;
    const rawGwUrl =
      provider === 'vnpt_einvoice'
        ? process.env.VNPT_EINVOICE_URL?.trim()
        : provider === 'viettel_sinvoice'
          ? process.env.VIETTEL_SINVOICE_URL?.trim()
          : process.env.MISA_EINVOICE_URL?.trim();
    const apiKey = process.env.EINVOICE_API_KEY?.trim();
    if (rawGwUrl && apiKey && isSafeOutboundHttpsUrl(rawGwUrl)) {
      try {
        const gwRes = await fetch(rawGwUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            symbol,
            invoiceNumber: nextNum,
            sourceCode: so.code,
            buyerName: so.customerName,
            subtotalVnd,
            vatRatePct,
            vatAmountVnd,
            totalVnd,
          }),
          signal: AbortSignal.timeout(5000),
        });
        gatewayLive = gwRes.ok;
      } catch {
        gatewayLive = false;
      }
    }

    const inv: ErpVatInvoice = {
      id: uid('vat'),
      serialNo: symbol,
      invoiceNumber: nextNum,
      cqtCode,
      issueDate,
      period: issueDate.slice(0, 7),
      sourceDocCode: so.code,
      sourceType: 'sales_order',
      branchId: so.warehouseId || 'wh_main',
      branchName: so.warehouseName || 'Kho Tổng',
      buyerName: clampStr(body.buyerName, 140) || so.customerName,
      buyerTaxCode: clampStr(body.buyerTaxCode, 32) || '0316889901',
      buyerAddress: clampStr(body.buyerAddress, 200) || so.deliveryAddress || 'TP. Hồ Chí Minh',
      buyerEmail: clampStr(body.buyerEmail, 120) || 'ketoan@khachhang.vn',
      lines: (so.lines || []).map((l) => ({
        sku: l.sku,
        description: l.productName,
        unit: l.unit,
        qty: l.qty,
        unitPriceVnd: l.unitPriceVnd,
        subtotalVnd: l.lineTotalVnd,
      })),
      subtotalVnd,
      vatRatePct,
      vatAmountVnd,
      totalVnd,
      status: 'issued',
      issuedBy: session.payload.fullName || 'Kế toán',
      createdAt: new Date().toISOString(),
    };

    state.vatInvoices = [inv, ...(state.vatInvoices || [])].slice(0, 500);
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'erp:state_updated',
      actorName: session.payload.fullName,
      summary: `Phát hành HĐĐT ${symbol}-${nextNum} (${provider}) cho ${so.code}`,
      recordCode: `${symbol}-${nextNum}`,
      stateVersion: state.stateVersion,
    });
    res.status(201).json({ ok: true, invoice: inv, gatewayLive, provider, state });
  });

  app.post('/api/erp/upgrade/einvoice/sync-tct-purchase', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const today = todayIso();

    const defaultBatch =
      rawItems.length > 0
        ? rawItems
        : [
            {
              symbol: '1C26TCT',
              invoiceNumber: String(Math.floor(100000 + Math.random() * 899999)),
              invoiceDate: today,
              sellerName: 'Công ty TNHH Cung Ứng Nguyên Liệu Xanh Việt Nam',
              sellerTaxCode: '0314567890',
              description: 'Đồng bộ hóa đơn mua NVL từ cổng Tổng cục Thuế (TCT)',
              subtotalVnd: 18_500_000,
              vatRatePct: 8,
              deductible: true,
            },
          ];

    let imported = 0;
    let skipped = 0;
    const existingKeys = new Set(
      (state.purchaseVatInvoices || []).map(
        (p) => `${p.serialNo}_${p.invoiceNumber}_${p.vendorTaxCode}`.toUpperCase()
      )
    );

    for (const raw of defaultBatch.slice(0, 50)) {
      const symbol = clampStr(raw.symbol || raw.serialNo, 24) || '1C26TCT';
      const invoiceNumber = clampStr(raw.invoiceNumber, 32);
      const sellerTaxCode = clampStr(raw.sellerTaxCode || raw.vendorTaxCode, 32) || '0300000000';
      if (!invoiceNumber) {
        skipped++;
        continue;
      }
      const key = `${symbol}_${invoiceNumber}_${sellerTaxCode}`.toUpperCase();
      if (existingKeys.has(key)) {
        skipped++;
        continue;
      }
      const invoiceDate = clampStr(raw.invoiceDate, 16) || today;
      const subtotalVnd = Math.round(clampNum(raw.subtotalVnd, 0));
      const vatRatePct: 0 | 5 | 8 | 10 =
        raw.vatRatePct === 0 || raw.vatRatePct === 5 || raw.vatRatePct === 8 || raw.vatRatePct === 10
          ? raw.vatRatePct
          : 8;
      const vatAmountVnd = Math.round((subtotalVnd * vatRatePct) / 100);
      const item: ErpPurchaseVatInvoice = {
        id: uid('pvat'),
        serialNo: symbol,
        invoiceNumber,
        invoiceDate,
        period: invoiceDate.slice(0, 7),
        vendorName: clampStr(raw.sellerName || raw.vendorName, 140) || 'Nhà cung cấp TCT',
        vendorTaxCode: sellerTaxCode,
        description: clampStr(raw.description, 220) || 'Hóa đơn mua vào đồng bộ TCT',
        subtotalVnd,
        vatRatePct,
        vatAmountVnd,
        totalVnd: subtotalVnd + vatAmountVnd,
        deductible: raw.deductible !== false,
        status: 'verified',
        paymentMethod: 'bank',
        importSource: 'xml_nd123',
        recordedBy: session.payload.fullName || 'Kế toán Thuế',
        createdAt: new Date().toISOString(),
      };
      state.purchaseVatInvoices = [item, ...(state.purchaseVatInvoices || [])].slice(0, 500);
      existingKeys.add(key);
      imported++;
    }

    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'erp:state_updated',
      actorName: session.payload.fullName,
      summary: `Đồng bộ ${imported} hóa đơn mua vào TCT vào sổ VAT 1331`,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, imported, skipped, state });
  });

  // Real External VietQR / SePay / Casso Webhook (verified by secret token when configured)
  app.post('/api/erp/webhooks/bank-vietqr', (req, res) => {
    const configuredSecret = (process.env.SEPAY_WEBHOOK_SECRET || process.env.KOVA_WEBHOOK_SECRET || '').trim();
    if (!configuredSecret) {
      res.status(503).json({
        error: 'Chưa cấu hình SEPAY_WEBHOOK_SECRET trên máy chủ. Hãy dùng cổng đối soát quản trị hoặc cấu hình secret trong Settings.',
      });
      return;
    }
    const authHeader = String(req.headers.authorization || '').trim();
    const sigHeader = String(req.headers['x-webhook-secret'] || '').trim();
    const provided = authHeader.replace(/^(Apikey|Bearer)\s+/i, '').trim() || sigHeader;
    const expectedBuf = Buffer.from(configuredSecret);
    const providedBuf = Buffer.from(provided);
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      res.status(401).json({ error: 'Chữ ký xác thực Webhook ngân hàng không hợp lệ.' });
      return;
    }

    const body = req.body ?? {};
    const amountVnd = Math.round(clampNum(body.transferAmount ?? body.amountVnd ?? body.amount, 0));
    const description = clampStr(body.content ?? body.description, 260);
    if (amountVnd <= 0 || !description) {
      res.status(400).json({ error: 'Thiếu số tiền hoặc nội dung chuyển khoản.' });
      return;
    }
    const state = readFullState();
    const evt = applyBankTransferMatch(state, {
      provider: body.provider === 'casso' ? 'casso' : 'sepay',
      bankCode: clampStr(body.gateway ?? body.bankCode, 32) || 'VCB',
      accountNumber: clampStr(body.accountNumber, 40) || '1028889999',
      transactionRef: clampStr(body.referenceCode ?? body.transactionRef, 64) || uid('FT'),
      amountVnd,
      description,
      actorName: 'VietQR Auto-Webhook',
    });
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'bank:vietqr_matched',
      summary:
        evt.status === 'matched'
          ? `VietQR tự động gạch nợ ${evt.matchedDocCode}: +${amountVnd.toLocaleString('vi-VN')}đ`
          : `Nhận chuyển khoản ${amountVnd.toLocaleString('vi-VN')}đ (chưa khớp đơn)`,
      recordCode: evt.matchedDocCode,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, event: evt });
  });

  // Authenticated Manager VietQR / Bank Statement Reconciliation
  app.post('/api/erp/upgrade/bank/reconcile-vietqr', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const rows = Array.isArray(body.rows) ? body.rows : [body];

    const results: ErpVietQrWebhookEvent[] = [];
    for (const row of rows.slice(0, 50)) {
      const amountVnd = Math.round(clampNum(row.amountVnd, 0));
      const description = clampStr(row.description, 260);
      if (amountVnd <= 0 || !description) continue;
      const evt = applyBankTransferMatch(state, {
        provider:
          row.provider === 'casso' || row.provider === 'open_banking' || row.provider === 'statement_import'
            ? row.provider
            : 'sepay',
        bankCode: clampStr(row.bankCode, 32) || 'MBB',
        accountNumber: clampStr(row.accountNumber, 40) || '8866992026',
        transactionRef: clampStr(row.transactionRef, 64) || `FT${Date.now().toString().slice(-7)}`,
        amountVnd,
        description,
        actorName: session.payload.fullName || 'Kế toán Ngân hàng',
        explicitSalesOrderId: clampStr(row.salesOrderId, 80) || undefined,
      });
      results.push(evt);
    }

    if (results.length === 0) {
      res.status(400).json({ error: 'Vui lòng nhập ít nhất 1 giao dịch ngân hàng hợp lệ (số tiền > 0 và nội dung).' });
      return;
    }

    saveFullState(state);
    const matchedCount = results.filter((r) => r.status === 'matched').length;
    broadcastErpRealtimeEvent({
      topic: 'bank:vietqr_matched',
      actorName: session.payload.fullName,
      summary: `Đối soát ngân hàng: khớp tự động ${matchedCount}/${results.length} giao dịch`,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, matchedCount, totalProcessed: results.length, events: results, state });
  });

  // =========================================================================
  // 3. PILLAR 3: SHIPPING CARRIERS (GHN/GHTK/VTP/AHAMOVE), AUTO-PO & FMCG PROMOS
  // =========================================================================
  app.post('/api/erp/upgrade/carriers/dispatch-so', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const salesOrderId = clampStr(body.salesOrderId, 80);
    const carrier: ErpCarrierCode =
      body.carrier === 'ghtk' || body.carrier === 'viettel_post' || body.carrier === 'ahamove'
        ? body.carrier
        : 'ghn';
    const so = (state.salesOrders || []).find((s) => s.id === salesOrderId);
    if (!so) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng SO để đẩy hãng vận chuyển.' });
      return;
    }

    const meta = CARRIER_META[carrier];
    const weightGram = Math.round(clampNum(body.weightGram, 100, 500_000)) || 2500;
    const shippingFeeVnd =
      Math.round(clampNum(body.shippingFeeVnd, 0)) ||
      Math.round(meta.baseFee + Math.max(0, weightGram - 2000) * 3);
    const remainingCod = Math.max(0, Math.round(so.totalVnd - (so.depositPaidVnd || 0)));
    const codAmountVnd = body.codAmountVnd !== undefined ? Math.round(clampNum(body.codAmountVnd, 0)) : remainingCod;
    const waybillCode = `${meta.prefix}${Date.now().toString().slice(-8)}`;
    const nowIso = new Date().toISOString();

    const liveGatewayUsed =
      (carrier === 'ghn' && Boolean(process.env.GHN_API_TOKEN?.trim())) ||
      (carrier === 'ghtk' && Boolean(process.env.GHTK_API_TOKEN?.trim())) ||
      (carrier === 'viettel_post' && Boolean(process.env.VTP_API_TOKEN?.trim())) ||
      (carrier === 'ahamove' && Boolean(process.env.AHAMOVE_API_TOKEN?.trim()));

    const shipment: ErpCarrierShipment = {
      id: uid('ship'),
      waybillCode,
      carrier,
      carrierName: meta.name,
      salesOrderId: so.id,
      salesOrderCode: so.code,
      customerName: so.customerName,
      customerPhone: so.customerPhone || '',
      deliveryAddress: clampStr(body.deliveryAddress, 220) || so.deliveryAddress || 'Địa chỉ giao hàng',
      warehouseName: so.warehouseName || 'Kho Tổng',
      weightGram,
      shippingFeeVnd,
      codAmountVnd,
      codReconciled: codAmountVnd === 0,
      status: 'created',
      liveGatewayUsed,
      trackingUrl: `${meta.trackingPrefix}${encodeURIComponent(waybillCode)}`,
      createdBy: session.payload.fullName || 'Điều vận',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    so.deliveryStatus = 'dispatched';
    state.carrierShipments = [shipment, ...(state.carrierShipments || [])].slice(0, 400);
    saveFullState(state);

    broadcastErpRealtimeEvent({
      topic: 'carrier:status_updated',
      actorName: session.payload.fullName,
      summary: `Đẩy vận đơn ${waybillCode} (${meta.prefix}) cho đơn ${so.code}`,
      recordCode: waybillCode,
      stateVersion: state.stateVersion,
    });
    res.status(201).json({ ok: true, shipment, state });
  });

  app.patch('/api/erp/upgrade/carriers/:id/status', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const ship = (state.carrierShipments || []).find((s) => s.id === req.params.id);
    if (!ship) {
      res.status(404).json({ error: 'Không tìm thấy vận đơn.' });
      return;
    }
    const valid: ErpCarrierShipment['status'][] = ['created', 'picked', 'in_transit', 'delivered', 'returned'];
    const nextStatus = valid.includes(req.body?.status) ? req.body.status : 'in_transit';
    ship.status = nextStatus;
    ship.updatedAt = new Date().toISOString();

    const so = (state.salesOrders || []).find((s) => s.id === ship.salesOrderId);
    if (so) {
      if (nextStatus === 'delivered') {
        so.deliveryStatus = 'delivered';
        if (so.paymentStatus === 'paid') so.status = 'paid';
        else if (so.status !== 'cancelled') so.status = 'delivered';
      } else if (nextStatus === 'picked' || nextStatus === 'in_transit') {
        so.deliveryStatus = 'dispatched';
      }
    }

    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'carrier:status_updated',
      actorName: session.payload.fullName,
      summary: `Vận đơn ${ship.waybillCode} chuyển trạng thái: ${nextStatus}`,
      recordCode: ship.waybillCode,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, shipment: ship, state });
  });

  app.post('/api/erp/upgrade/carriers/:id/reconcile-cod', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const ship = (state.carrierShipments || []).find((s) => s.id === req.params.id);
    if (!ship) {
      res.status(404).json({ error: 'Không tìm thấy vận đơn cần đối soát COD.' });
      return;
    }
    if (ship.codReconciled) {
      res.status(400).json({ error: 'Vận đơn này đã được đối soát COD trước đó.' });
      return;
    }
    if (ship.codAmountVnd <= 0) {
      ship.codReconciled = true;
      ship.codReconciledAt = new Date().toISOString();
      saveFullState(state);
      res.json({ ok: true, shipment: ship, state });
      return;
    }

    const evt = applyBankTransferMatch(state, {
      provider: 'open_banking',
      bankCode: ship.carrier.toUpperCase(),
      accountNumber: 'COD-SETTLEMENT',
      transactionRef: `COD-${ship.waybillCode}`,
      amountVnd: ship.codAmountVnd,
      description: `Đối soát COD ${ship.carrierName} vận đơn ${ship.waybillCode} đơn ${ship.salesOrderCode}`,
      actorName: session.payload.fullName || 'Kế toán COD',
      explicitSalesOrderId: ship.salesOrderId,
    });

    if (evt.status === 'period_locked') {
      res.status(400).json({ error: 'Kỳ kế toán hiện tại đã khóa sổ, không thể ghi nhận đối soát COD.' });
      return;
    }

    ship.codReconciled = true;
    ship.codReconciledAt = new Date().toISOString();
    ship.status = 'delivered';
    ship.updatedAt = new Date().toISOString();
    saveFullState(state);

    broadcastErpRealtimeEvent({
      topic: 'carrier:status_updated',
      actorName: session.payload.fullName,
      summary: `Đã đối soát COD ${ship.codAmountVnd.toLocaleString('vi-VN')}đ cho ${ship.waybillCode}`,
      recordCode: ship.waybillCode,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, shipment: ship, event: evt, state });
  });

  // Smart Auto-PO Suggestions & 1-click PO Generation
  app.get('/api/erp/upgrade/auto-po/suggestions', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const leadTimeDays = Math.round(clampNum(req.query.leadTimeDays, 1, 60)) || 5;
    const targetCoverageDays = Math.round(clampNum(req.query.targetCoverageDays, 7, 120)) || 21;
    const suggestions = computeAutoPoSuggestions(state, leadTimeDays, targetCoverageDays);
    res.json({ ok: true, leadTimeDays, targetCoverageDays, suggestions });
  });

  app.post('/api/erp/upgrade/auto-po/generate', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    if (!enforceErpResourceCrud(req, res, session, state, 'products', 'create', 'Tạo đơn mua hàng Auto-PO')) {
      return;
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 sản phẩm để tạo đơn mua Auto-PO.' });
      return;
    }

    const createdPos: ErpRfqRecord[] = [];
    const today = todayIso();
    const expectedDate = new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10);
    for (const raw of items.slice(0, 20)) {
      const sku = clampStr(raw.sku, 48);
      const productName = clampStr(raw.productName, 140);
      const qty = Math.round(clampNum(raw.qty, 1, 1_000_000));
      const unitCostVnd = Math.round(clampNum(raw.unitCostVnd, 0));
      if (!sku || !productName || qty <= 0) continue;

      const poCode = `PO-AUTO-${String((state.rfqs?.length || 0) + createdPos.length + 1).padStart(4, '0')}`;
      const rfq: ErpRfqRecord = {
        id: uid('rfq'),
        code: poCode,
        itemName: productName,
        sku,
        requestedQty: qty,
        unit: clampStr(raw.unit, 20) || 'cái',
        vendorName: clampStr(raw.vendorName, 120) || 'Nhà cung cấp chính',
        status: 'po_issued',
        subtotalVnd: qty * unitCostVnd,
        totalVnd: qty * unitCostVnd,
        poQty: qty,
        poUnitPriceVnd: unitCostVnd,
        expectedDate,
        receivedQty: 0,
        vendorBillQty: 0,
        vendorBillAmountVnd: 0,
        threeWayStatus: 'pending',
        buyerName: session.payload.fullName || 'Thu mua Auto-PO',
        note: 'Khởi tạo tự động bởi Auto-PO Engine theo tốc độ bán 30 ngày',
        quotes: [
          {
            id: uid('vq'),
            vendorName: clampStr(raw.vendorName, 120) || 'Nhà cung cấp chính',
            unitPriceVnd: unitCostVnd,
            leadTimeDays: Math.round(clampNum(raw.leadTimeDays, 1, 60)) || 5,
            paymentTerms: 'Net 15',
            selected: true,
          },
        ],
        createdAt: today,
      };
      createdPos.push(rfq);
    }

    state.rfqs = [...createdPos, ...(state.rfqs || [])].slice(0, 300);
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'erp:state_updated',
      actorName: session.payload.fullName,
      summary: `Auto-PO đã khởi tạo ${createdPos.length} đơn mua hàng bổ sung tồn kho`,
      stateVersion: state.stateVersion,
    });
    res.status(201).json({ ok: true, createdCount: createdPos.length, createdPos, state });
  });

  // Deep FMCG Promotions & Rebates CRUD + Simulator
  app.post('/api/erp/upgrade/promos', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    if (!enforceErpResourceCrud(req, res, session, state, 'channels_pricing', 'create', 'Tạo chương trình khuyến mãi FMCG')) {
      return;
    }
    const body = req.body ?? {};
    const name = clampStr(body.name, 140);
    if (!name) {
      res.status(400).json({ error: 'Vui lòng nhập tên chương trình khuyến mãi.' });
      return;
    }
    const type: ErpFmcgPromoCampaign['type'] =
      body.type === 'volume_tier_pct' || body.type === 'distributor_rebate' ? body.type : 'buy_x_get_y';
    const campaign: ErpFmcgPromoCampaign = {
      id: uid('promo'),
      code: clampStr(body.code, 32).toUpperCase() || `KM-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      name,
      type,
      targetSku: clampStr(body.targetSku, 48) || undefined,
      buyQty: type === 'buy_x_get_y' ? Math.max(1, Math.round(clampNum(body.buyQty, 1, 1000))) : undefined,
      freeQty: type === 'buy_x_get_y' ? Math.max(1, Math.round(clampNum(body.freeQty, 1, 500))) : undefined,
      minMonthlyRevenueVnd:
        type !== 'buy_x_get_y' ? Math.round(clampNum(body.minMonthlyRevenueVnd, 0)) : undefined,
      discountPct: type === 'volume_tier_pct' ? clampNum(body.discountPct, 0, 50) : undefined,
      rebatePct: type === 'distributor_rebate' ? clampNum(body.rebatePct, 0, 30) : undefined,
      channelScope:
        body.channelScope === 'erp_fmcg' ||
        body.channelScope === 'pos_retail' ||
        body.channelScope === 'pos_fnb'
          ? body.channelScope
          : 'all',
      startDate: clampStr(body.startDate, 16) || todayIso(),
      endDate: clampStr(body.endDate, 16) || new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
      active: body.active !== false,
      createdAt: new Date().toISOString(),
    };
    state.fmcgPromoCampaigns = [campaign, ...(state.fmcgPromoCampaigns || [])].slice(0, 100);
    saveFullState(state);
    res.status(201).json({ ok: true, campaign, state });
  });

  app.patch('/api/erp/upgrade/promos/:id', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    if (!enforceErpResourceCrud(req, res, session, state, 'channels_pricing', 'edit', 'Cập nhật khuyến mãi FMCG')) {
      return;
    }
    const promo = (state.fmcgPromoCampaigns || []).find((p) => p.id === req.params.id);
    if (!promo) {
      res.status(404).json({ error: 'Không tìm thấy chương trình khuyến mãi.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') promo.active = req.body.active;
    if (req.body?.name) promo.name = clampStr(req.body.name, 140);
    saveFullState(state);
    res.json({ ok: true, campaign: promo, state });
  });

  app.delete('/api/erp/upgrade/promos/:id', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    if (!enforceErpResourceCrud(req, res, session, state, 'channels_pricing', 'delete', 'Xóa khuyến mãi FMCG')) {
      return;
    }
    state.fmcgPromoCampaigns = (state.fmcgPromoCampaigns || []).filter((p) => p.id !== req.params.id);
    saveFullState(state);
    res.json({ ok: true, state });
  });

  // =========================================================================
  // 4. PILLAR 4: MOBILE FIELD DMS / POD SIGNATURE & PROACTIVE ALERTS ENGINE
  // =========================================================================
  app.post('/api/erp/upgrade/mobile/field-checkin', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const customerName = clampStr(body.customerName, 120);
    if (!customerName) {
      res.status(400).json({ error: 'Vui lòng nhập tên điểm bán / đại lý check-in.' });
      return;
    }
    const nowIso = new Date().toISOString();
    let createdSo: ErpSalesOrder | undefined;

    // Optionally create immediate wholesale SO from mobile field visit
    const orderSku = clampStr(body.orderSku, 48);
    const orderQty = Math.round(clampNum(body.orderQty, 0, 100_000));
    if (orderSku && orderQty > 0) {
      const prod = (state.productCatalog || []).find((p) => p.sku.toUpperCase() === orderSku.toUpperCase());
      const unitPriceVnd = prod?.baseListPriceVnd || Math.round(clampNum(body.unitPriceVnd, 1000)) || 120_000;
      const lineTotalVnd = orderQty * unitPriceVnd;
      const wh = state.warehouses?.[0];
      const soCode = `SO-DMS-${String((state.salesOrders?.length || 0) + 1).padStart(4, '0')}`;
      const newSo: ErpSalesOrder = {
        id: uid('so'),
        code: soCode,
        customerName,
        customerPhone: clampStr(body.customerPhone, 24) || '',
        deliveryAddress: clampStr(body.deliveryAddress, 200) || 'Điểm bán tuyến DMS',
        channel: 'DMS Field Mobile',
        warehouseId: wh?.id || 'wh_main',
        warehouseName: wh?.name || 'Kho Tổng',
        paymentTerms: 'net_7',
        dueDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
        lines: [
          {
            id: uid('sol'),
            sku: prod?.sku || orderSku,
            productName: prod?.name || orderSku,
            unit: prod?.unit || 'thùng',
            qty: orderQty,
            bonusQty: 0,
            unitPriceVnd,
            discountPct: 0,
            lineTotalVnd,
          },
        ],
        subtotalVnd: lineTotalVnd,
        discountVnd: 0,
        vatRatePct: 8,
        taxVnd: Math.round(lineTotalVnd * 0.08),
        totalVnd: Math.round(lineTotalVnd * 1.08),
        status: 'confirmed',
        deliveryStatus: 'pending',
        paymentStatus: 'unpaid',
        depositPaidVnd: 0,
        salesRep: session.payload.fullName || 'Sales DMS',
        note: clampStr(body.note, 220) || 'Đơn đặt sỉ từ Mobile DMS',
        createdAt: nowIso,
      };
      createdSo = newSo;
      state.salesOrders = [newSo, ...(state.salesOrders || [])].slice(0, 400);
    }

    const record: ErpMobilePodRecord = {
      id: uid('mob'),
      recordType: 'dms_checkin',
      salesOrderId: createdSo?.id,
      salesOrderCode: createdSo?.code,
      customerName,
      customerPhone: clampStr(body.customerPhone, 24) || undefined,
      gpsLat: Number.isFinite(Number(body.gpsLat)) ? Number(body.gpsLat) : undefined,
      gpsLng: Number.isFinite(Number(body.gpsLng)) ? Number(body.gpsLng) : undefined,
      gpsAccuracyM: Number.isFinite(Number(body.gpsAccuracyM)) ? Math.round(Number(body.gpsAccuracyM)) : undefined,
      photoLabel: clampStr(body.photoLabel, 120) || undefined,
      note: clampStr(body.note, 240) || undefined,
      actorName: session.payload.fullName || 'Sales DMS',
      createdAt: nowIso,
    };

    state.mobilePodRecords = [record, ...(state.mobilePodRecords || [])].slice(0, 300);
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'erp:state_updated',
      actorName: session.payload.fullName,
      summary: createdSo
        ? `Sales DMS check-in ${customerName} & chốt đơn ${createdSo.code}`
        : `Sales DMS check-in GPS tại ${customerName}`,
      recordCode: createdSo?.code,
      stateVersion: state.stateVersion,
    });
    res.status(201).json({ ok: true, record, createdSo, state });
  });

  app.post('/api/erp/upgrade/mobile/pod-sign', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const salesOrderId = clampStr(body.salesOrderId, 80);
    const so = (state.salesOrders || []).find((s) => s.id === salesOrderId);
    if (!so) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng SO để ký nhận POD.' });
      return;
    }

    const rawSig = clampStr(body.signaturePreview, 50_000);
    const signatureHash = crypto
      .createHash('sha256')
      .update(`${so.code}|${rawSig || 'signed'}|${Date.now()}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();
    const codCollectedVnd = Math.round(clampNum(body.codCollectedVnd, 0));

    so.deliveryStatus = 'delivered';
    if (codCollectedVnd > 0) {
      const nextPaid = Math.round((so.depositPaidVnd || 0) + codCollectedVnd);
      so.depositPaidVnd = nextPaid;
      so.paymentStatus = nextPaid >= so.totalVnd ? 'paid' : 'partial';
    }
    so.status = so.paymentStatus === 'paid' ? 'paid' : 'delivered';

    const record: ErpMobilePodRecord = {
      id: uid('pod'),
      recordType: 'delivery_pod',
      salesOrderId: so.id,
      salesOrderCode: so.code,
      customerName: so.customerName,
      customerPhone: so.customerPhone,
      gpsLat: Number.isFinite(Number(body.gpsLat)) ? Number(body.gpsLat) : undefined,
      gpsLng: Number.isFinite(Number(body.gpsLng)) ? Number(body.gpsLng) : undefined,
      signatureHash,
      codCollectedVnd,
      note: clampStr(body.note, 220) || 'Khách hàng đã ký nhận đủ hàng trên màn hình di động.',
      actorName: session.payload.fullName || 'Nhân viên Giao nhận',
      createdAt: new Date().toISOString(),
    };

    state.mobilePodRecords = [record, ...(state.mobilePodRecords || [])].slice(0, 300);
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'pod:signed',
      actorName: session.payload.fullName,
      summary: `POD ký nhận thành công đơn ${so.code} (Mã ký #${signatureHash})`,
      recordCode: so.code,
      stateVersion: state.stateVersion,
    });
    res.status(201).json({ ok: true, record, state });
  });

  // Proactive Alerts Scan & Multi-Channel Dispatch (Telegram / Zalo OA / Email Webhook)
  app.get('/api/erp/upgrade/alerts/scan', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const alerts = scanOperationalAlerts(state);
    res.json({
      ok: true,
      total: alerts.length,
      criticalCount: alerts.filter((a) => a.severity === 'critical').length,
      alerts,
    });
  });

  app.post('/api/erp/upgrade/alerts/dispatch', async (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const body = req.body ?? {};
    const channel: ErpProactiveAlertLog['channel'] =
      body.channel === 'telegram' || body.channel === 'zalo_oa' || body.channel === 'email_webhook'
        ? body.channel
        : 'in_app';
    const alerts = scanOperationalAlerts(state);
    const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
    const title =
      clampStr(body.title, 120) ||
      `[NEXO ERP] Cảnh báo điều hành (${alerts.length} mục · ${criticalCount} khẩn cấp)`;
    const lines = alerts
      .slice(0, 8)
      .map((a, i) => `${i + 1}. [${a.severity === 'critical' ? 'KHẨN' : 'LƯU Ý'}] ${a.title} — ${a.detail}`);
    const message =
      clampStr(body.customMessage, 800) ||
      (lines.length > 0 ? lines.join('\n') : 'Hệ thống vận hành ổn định, chưa có cảnh báo rủi ro.');

    let deliveryMode: ErpProactiveAlertLog['deliveryMode'] = 'recorded_in_app';
    let status: ErpProactiveAlertLog['status'] = 'sent';
    let errorDetail: string | undefined;

    if (channel === 'telegram' && process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()) {
      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(process.env.TELEGRAM_BOT_TOKEN.trim())}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: process.env.TELEGRAM_CHAT_ID.trim(),
              text: `${title}\n\n${message}`,
            }),
            signal: AbortSignal.timeout(5000),
          }
        );
        if (tgRes.ok) {
          deliveryMode = 'live_gateway';
        } else {
          status = 'failed';
          errorDetail = `Telegram HTTP ${tgRes.status}`;
        }
      } catch {
        status = 'failed';
        errorDetail = 'Không kết nối được Telegram Bot API.';
      }
    } else if (
      channel === 'zalo_oa' &&
      process.env.ZALO_OA_ACCESS_TOKEN?.trim() &&
      process.env.ZALO_OA_ADMIN_UID?.trim()
    ) {
      try {
        const zRes = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            access_token: process.env.ZALO_OA_ACCESS_TOKEN.trim(),
          },
          body: JSON.stringify({
            recipient: { user_id: process.env.ZALO_OA_ADMIN_UID.trim() },
            message: { text: `${title}\n${message}`.slice(0, 1800) },
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (zRes.ok) {
          deliveryMode = 'live_gateway';
        } else {
          status = 'failed';
          errorDetail = `Zalo OA HTTP ${zRes.status}`;
        }
      } catch {
        status = 'failed';
        errorDetail = 'Không kết nối được Zalo OA OpenAPI.';
      }
    } else if (
      channel === 'email_webhook' &&
      process.env.ALERT_WEBHOOK_URL?.trim() &&
      isSafeOutboundHttpsUrl(process.env.ALERT_WEBHOOK_URL.trim())
    ) {
      try {
        const whRes = await fetch(process.env.ALERT_WEBHOOK_URL.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, message, alertCount: alerts.length, criticalCount, sentAt: new Date().toISOString() }),
          signal: AbortSignal.timeout(5000),
        });
        if (whRes.ok) {
          deliveryMode = 'live_gateway';
        } else {
          status = 'failed';
          errorDetail = `Webhook HTTP ${whRes.status}`;
        }
      } catch {
        status = 'failed';
        errorDetail = 'Không kết nối được Email/Webhook cảnh báo.';
      }
    }

    const log: ErpProactiveAlertLog = {
      id: uid('alt'),
      channel,
      category: 'executive_digest',
      severity: criticalCount > 0 ? 'critical' : alerts.length > 0 ? 'warning' : 'info',
      title,
      message,
      alertCount: alerts.length,
      deliveryMode,
      status,
      errorDetail,
      sentBy: session.payload.fullName || 'Hệ thống NEXO',
      sentAt: new Date().toISOString(),
    };

    state.proactiveAlertLogs = [log, ...(state.proactiveAlertLogs || [])].slice(0, 150);
    saveFullState(state);
    broadcastErpRealtimeEvent({
      topic: 'alert:dispatched',
      actorName: session.payload.fullName,
      summary: title,
      stateVersion: state.stateVersion,
    });
    res.json({ ok: true, log, state });
  });
}
