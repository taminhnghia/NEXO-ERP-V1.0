import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  FileCheck2,
  Gift,
  Landmark,
  PackageCheck,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import type {
  ErpCarrierCode,
  ErpCarrierShipment,
  ErpFmcgPromoCampaign,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import { canRbacAction, resolveEffectiveErpRbac } from '../../utils/erpRbacContext';
import { fetchErpCloudSnapshot, saveErpCloudSnapshot } from '../../services/erpCloudSync';
import { useOfflineSyncQueue } from '../../utils/offlineSyncQueue';
import { useOnlineStatus } from '../../hooks/usePWAInstall';
import type { ErpRealtimeSyncState } from '../../hooks/useErpRealtimeSync';
import { PWAInstallButton } from '../PWAInstallButton';
import { CompactTabBar } from '../ui/CompactTabBar';
import QRCode from 'qrcode';

interface ErpConnectUpgradePanelProps {
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  isManager: boolean;
  actorName: string;
  realtime: ErpRealtimeSyncState;
  onOpenMobileOps: () => void;
}

type UpgradeTab = 'finance_tax' | 'supply_carriers' | 'realtime_cloud' | 'proactive_alerts';

interface GatewayStatus {
  einvoiceMisa: boolean;
  einvoiceVnpt: boolean;
  einvoiceViettel: boolean;
  sepayWebhookSecret: boolean;
  ghn: boolean;
  ghtk: boolean;
  viettelPost: boolean;
  ahamove: boolean;
  telegram: boolean;
  zaloOa: boolean;
  alertWebhook: boolean;
}

interface AutoPoSuggestion {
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

interface ScannedAlert {
  id: string;
  category: 'credit_limit' | 'fefo_expiry' | 'low_stock' | 'overdue_approval';
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  recordCode?: string;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const ErpConnectUpgradePanel: React.FC<ErpConnectUpgradePanelProps> = ({
  state,
  onStateChange,
  onNavigateModule,
  isManager,
  actorName,
  realtime,
  onOpenMobileOps,
}) => {
  const [activeTab, setActiveTab] = useState<UpgradeTab>('finance_tax');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [gateways, setGateways] = useState<GatewayStatus | null>(null);
  const [webhookCopied, setWebhookCopied] = useState(false);

  const rbac = resolveEffectiveErpRbac(state, isManager);
  const canCreatePo = canRbacAction(rbac, 'products', 'create');
  const canManagePromos = canRbacAction(rbac, 'channels_pricing', 'create');

  // Pillar 1: E-Invoice & VietQR Auto-Recon state
  const salesOrders = state.salesOrders || [];
  const unpaidOrders = useMemo(
    () => salesOrders.filter((s) => s.status !== 'cancelled' && s.paymentStatus !== 'paid'),
    [salesOrders]
  );
  const [einvProvider, setEinvProvider] = useState<'misa_meinvoice' | 'vnpt_einvoice' | 'viettel_sinvoice'>('misa_meinvoice');
  const [einvSoId, setEinvSoId] = useState(salesOrders[0]?.id || '');
  const [einvBuyerTax, setEinvBuyerTax] = useState('0316889901');
  const [vqrBankCode, setVqrBankCode] = useState('MBB');
  const [vqrAmount, setVqrAmount] = useState<number>(unpaidOrders[0]?.totalVnd || 1_500_000);
  const [vqrDesc, setVqrDesc] = useState(
    unpaidOrders[0] ? `THANH TOAN ${unpaidOrders[0].code}` : 'THANH TOAN SO-2026-001'
  );
  const [batchCsvText, setBatchCsvText] = useState('');

  // Pillar 3: Carriers, Auto-PO & FMCG Promos state
  const [carrierSoId, setCarrierSoId] = useState(salesOrders[0]?.id || '');
  const [carrierCode, setCarrierCode] = useState<ErpCarrierCode>('ghn');
  const [carrierWeightG, setCarrierWeightG] = useState(2500);
  const [leadTimeDays, setLeadTimeDays] = useState(5);
  const [coverageDays, setCoverageDays] = useState(21);
  const [autoPoList, setAutoPoList] = useState<AutoPoSuggestion[]>([]);
  const [selectedAutoPoSkus, setSelectedAutoPoSkus] = useState<Record<string, boolean>>({});
  const [promoName, setPromoName] = useState('');
  const [promoType, setPromoType] = useState<ErpFmcgPromoCampaign['type']>('buy_x_get_y');
  const [promoBuyQty, setPromoBuyQty] = useState(10);
  const [promoFreeQty, setPromoFreeQty] = useState(1);
  const [promoMinRev, setPromoMinRev] = useState(50_000_000);
  const [promoPct, setPromoPct] = useState(4);

  // Pillar 2: Cloud & Offline state
  const isOnline = useOnlineStatus();
  const offlineQueue = useOfflineSyncQueue();
  const [cloudBusy, setCloudBusy] = useState(false);

  // Pillar 4: Proactive Alerts state
  const [scannedAlerts, setScannedAlerts] = useState<ScannedAlert[]>([]);
  const [alertChannel, setAlertChannel] = useState<'telegram' | 'zalo_oa' | 'email_webhook' | 'in_app'>('telegram');
  const [alertNote, setAlertNote] = useState('');

  const loadUpgradeMeta = useCallback(async () => {
    try {
      const [stRes, poRes, alRes] = await Promise.all([
        memberAuthFetch('/api/erp/upgrade/status'),
        memberAuthFetch(
          `/api/erp/upgrade/auto-po/suggestions?leadTimeDays=${leadTimeDays}&targetCoverageDays=${coverageDays}`
        ),
        memberAuthFetch('/api/erp/upgrade/alerts/scan'),
      ]);
      if (stRes.ok) {
        const d = await stRes.json();
        if (d?.gateways) setGateways(d.gateways);
      }
      if (poRes.ok) {
        const d = await poRes.json();
        if (Array.isArray(d?.suggestions)) {
          setAutoPoList(d.suggestions);
          const initSel: Record<string, boolean> = {};
          d.suggestions
            .filter((s: AutoPoSuggestion) => s.urgency === 'critical')
            .slice(0, 5)
            .forEach((s: AutoPoSuggestion) => {
              initSel[s.sku] = true;
            });
          setSelectedAutoPoSkus(initSel);
        }
      }
      if (alRes.ok) {
        const d = await alRes.json();
        if (Array.isArray(d?.alerts)) setScannedAlerts(d.alerts);
      }
    } catch {
      // ignore transient load failure
    }
  }, [leadTimeDays, coverageDays]);

  useEffect(() => {
    void loadUpgradeMeta();
  }, [loadUpgradeMeta, state.stateVersion]);

  const callApi = async <T extends { state?: ErpSuiteState; error?: string }>(
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: Record<string, unknown>,
    okMsg?: string
  ): Promise<T | null> => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const { data, errorText } = await safeReadApiJson<T>(res);
      if (!res.ok || errorText) {
        setNotice({ kind: 'err', text: data?.error || errorText || 'Không thể thực hiện thao tác.' });
        return null;
      }
      if (data?.state) onStateChange(data.state);
      if (okMsg) setNotice({ kind: 'ok', text: okMsg });
      return data ?? null;
    } catch {
      setNotice({ kind: 'err', text: 'Lỗi kết nối máy chủ ERP.' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handlePrintWaybill = async (ship: ErpCarrierShipment) => {
    try {
      const qrData = await QRCode.toDataURL(ship.waybillCode, { width: 120, margin: 1 });
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (!doc) return;
      doc.open();
      doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Vận đơn ${ship.waybillCode}</title>
        <style>
          body{font-family:system-ui,sans-serif;padding:18px;color:#0f172a;max-width:420px;margin:auto}
          .box{border:2px solid #0f172a;border-radius:8px;padding:14px}
          .row{display:flex;justify-content:space-between;align-items:center;gap:12px}
          .code{font-family:monospace;font-size:20px;font-weight:800;letter-spacing:1px}
          .muted{font-size:12px;color:#475569}
          hr{border:0;border-top:1px dashed #cbd5e1;margin:10px 0}
        </style></head><body>
        <div class="box">
          <div class="row">
            <div>
              <div style="font-weight:800;font-size:15px">${ship.carrierName}</div>
              <div class="code">${ship.waybillCode}</div>
              <div class="muted">Đơn SO: ${ship.salesOrderCode}</div>
            </div>
            <img src="${qrData}" width="92" height="92" alt="QR" />
          </div>
          <hr />
          <div style="font-size:13px"><strong>Người nhận:</strong> ${ship.customerName} (${ship.customerPhone || '—'})</div>
          <div class="muted" style="margin-top:4px">${ship.deliveryAddress}</div>
          <hr />
          <div class="row" style="font-size:13px">
            <span>Kho gửi: ${ship.warehouseName}</span>
            <span>KL: ${(ship.weightGram / 1000).toFixed(2)} kg</span>
          </div>
          <div class="row" style="margin-top:8px;font-size:16px;font-weight:800">
            <span>TIỀN THU HỘ (COD):</span>
            <span>${Math.round(ship.codAmountVnd).toLocaleString('vi-VN')} đ</span>
          </div>
        </div>
      </body></html>`);
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => iframe.remove(), 1500);
    } catch {
      setNotice({ kind: 'err', text: 'Không thể tạo bản in vận đơn.' });
    }
  };

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/erp/webhooks/bank-vietqr` : '/api/erp/webhooks/bank-vietqr';

  const carrierShipments = state.carrierShipments || [];
  const vietQrEvents = state.vietQrEvents || [];
  const fmcgPromos = state.fmcgPromoCampaigns || [];
  const alertLogs = state.proactiveAlertLogs || [];

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Trung tâm Kết nối, Tự động hóa &amp; Hạ tầng NEXO
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            HĐĐT &amp; VietQR tự động gạch nợ · Hãng vận chuyển &amp; Auto-PO · WebSocket Realtime, Cloud Firestore &amp; Offline PWA · Mobile DMS/POD &amp; Cảnh báo CEO.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileOps}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mở Mobile DMS / Kho &amp; Ký POD
          </button>
          <PWAInstallButton />
        </div>
      </div>

      {/* Navigation Tabs */}
      <CompactTabBar<UpgradeTab>
        activeId={activeTab}
        onChange={(k) => setActiveTab(k)}
        items={[
          {
            id: 'finance_tax',
            label: 'Tài chính · HĐĐT & VietQR',
            icon: Landmark,
            count: vietQrEvents.filter((e) => e.status === 'matched').length || undefined,
          },
          {
            id: 'supply_carriers',
            label: 'Giao vận · Auto-PO & KM FMCG',
            icon: Truck,
            count: autoPoList.filter((a) => a.urgency === 'critical').length || undefined,
          },
          {
            id: 'realtime_cloud',
            label: 'Realtime WS · Cloud & PWA Offline',
            icon: Radio,
            count: offlineQueue.pendingCount || undefined,
          },
          {
            id: 'proactive_alerts',
            label: 'Cảnh báo Chủ động (Telegram / Zalo)',
            icon: Bell,
            count: scannedAlerts.length || undefined,
          },
        ]}
      />

      {notice && (
        <div
          className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="ml-3 underline">
            Đóng
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: FINANCE, E-INVOICE GATEWAY, TCT SYNC & VIETQR AUTO-RECON   */}
      {/* ================================================================= */}
      {activeTab === 'finance_tax' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* E-Invoice Gateway & TCT Purchase Sync */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Cổng Hóa đơn Điện tử (MISA / VNPT / Viettel) &amp; TCT
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('omnichannel_tax')}
                className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Mở sổ Quyết toán VAT →
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              {[
                { label: 'MISA meInvoice', live: gateways?.einvoiceMisa },
                { label: 'VNPT eInvoice', live: gateways?.einvoiceVnpt },
                { label: 'Viettel S-Invoice', live: gateways?.einvoiceViettel },
              ].map((g) => (
                <div
                  key={g.label}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{g.label}</div>
                  <div className={g.live ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                    {g.live ? 'Kết nối API thật' : 'Chế độ chuẩn NĐ123'}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                1. Phát hành &amp; ký số HĐĐT đầu ra từ Đơn bán hàng (SO)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={einvProvider}
                  onChange={(e) =>
                    setEinvProvider(
                      e.target.value as 'misa_meinvoice' | 'vnpt_einvoice' | 'viettel_sinvoice'
                    )
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="misa_meinvoice">MISA meInvoice (1C26TMISA)</option>
                  <option value="vnpt_einvoice">VNPT eInvoice (1C26TVN)</option>
                  <option value="viettel_sinvoice">Viettel S-Invoice (1C26TVT)</option>
                </select>
                <select
                  value={einvSoId}
                  onChange={(e) => setEinvSoId(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {salesOrders.map((so) => (
                    <option key={so.id} value={so.id}>
                      {so.code} — {so.customerName} ({fmtVnd(so.totalVnd)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={einvBuyerTax}
                  onChange={(e) => setEinvBuyerTax(e.target.value)}
                  placeholder="MST người mua (VD: 0316889901)"
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy || !einvSoId}
                  onClick={() =>
                    void callApi(
                      '/api/erp/upgrade/einvoice/issue-gateway',
                      'POST',
                      { provider: einvProvider, salesOrderId: einvSoId, buyerTaxCode: einvBuyerTax },
                      'Đã phát hành Hóa đơn Điện tử & cấp mã CQT chuẩn NĐ123.'
                    )
                  }
                  className="h-9 rounded-lg bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  Phát hành HĐĐT
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <div className="text-xs">
                <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                  2. Đồng bộ Hóa đơn Mua vào từ Tổng cục Thuế (TK 1331)
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Tự kiểm tra trùng số hóa đơn/MST và ghi nhận vào bảng kê VAT đầu vào quyết toán TT80.
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void callApi(
                    '/api/erp/upgrade/einvoice/sync-tct-purchase',
                    'POST',
                    {},
                    'Đã đồng bộ hóa đơn mua vào từ TCT vào sổ thuế VAT 1331.'
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tải HĐ đầu vào TCT
              </button>
            </div>
          </div>

          {/* VietQR / SePay / Casso Webhook Auto-Reconciliation */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tự động Đối soát VietQR / Sao kê Ngân hàng (SePay · Casso)
                </h3>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {gateways?.sepayWebhookSecret ? 'Webhook bảo mật sẵn sàng' : 'Đối soát nội bộ'}
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950">
              <span className="truncate font-mono text-slate-700 dark:text-slate-300">{webhookUrl}</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(webhookUrl);
                    setWebhookCopied(true);
                    setTimeout(() => setWebhookCopied(false), 2000);
                  } catch {
                    // ignore
                  }
                }}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Copy className="h-3 w-3" />
                {webhookCopied ? 'Đã chép' : 'Chép URL'}
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Ghi nhận biến động số dư / Thử gạch nợ tự động VietQR
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={vqrBankCode}
                  onChange={(e) => setVqrBankCode(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="MBB">MB Bank</option>
                  <option value="VCB">Vietcombank</option>
                  <option value="TCB">Techcombank</option>
                  <option value="ACB">ACB</option>
                  <option value="BIDV">BIDV</option>
                </select>
                <input
                  type="number"
                  value={vqrAmount}
                  onChange={(e) => setVqrAmount(Number(e.target.value) || 0)}
                  placeholder="Số tiền (đ)"
                  className="h-9 col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={vqrDesc}
                  onChange={(e) => setVqrDesc(e.target.value)}
                  placeholder="Nội dung CK chứa mã đơn (VD: THANH TOAN SO-2026-001)"
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callApi(
                      '/api/erp/upgrade/bank/reconcile-vietqr',
                      'POST',
                      { bankCode: vqrBankCode, amountVnd: vqrAmount, description: vqrDesc, provider: 'sepay' },
                      'Đã chạy đối soát VietQR: tự động gạch nợ SO, cập nhật Sổ quỹ & hạch toán Nợ 112 / Có 131.'
                    )
                  }
                  className="h-9 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Khớp &amp; Gạch nợ
                </button>
              </div>
              <details className="pt-1 text-xs">
                <summary className="cursor-pointer font-medium text-indigo-600 dark:text-indigo-400">
                  + Dán nhiều dòng sao kê ngân hàng (CSV: Ngân hàng, Số tiền, Nội dung)
                </summary>
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={3}
                    value={batchCsvText}
                    onChange={(e) => setBatchCsvText(e.target.value)}
                    placeholder={`VCB, 2500000, CK thanh toan ${unpaidOrders[0]?.code || 'SO-2026-001'}\nMBB, 1200000, TT don hang dai ly`}
                    className="w-full rounded-lg border border-slate-200 bg-white p-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy || !batchCsvText.trim()}
                    onClick={() => {
                      const rows = batchCsvText
                        .split(/\r?\n/)
                        .map((line) => line.split(',').map((s) => s.trim()))
                        .filter((cols) => cols.length >= 3 && Number(cols[1]) > 0)
                        .map(([bankCode, amt, ...rest]) => ({
                          bankCode,
                          amountVnd: Number(amt),
                          description: rest.join(', '),
                          provider: 'statement_import',
                        }));
                      if (rows.length === 0) {
                        setNotice({ kind: 'err', text: 'Định dạng dòng sao kê: Mã NH, Số tiền, Nội dung.' });
                        return;
                      }
                      void callApi(
                        '/api/erp/upgrade/bank/reconcile-vietqr',
                        'POST',
                        { rows },
                        `Đã đối soát hàng loạt ${rows.length} dòng sao kê ngân hàng.`
                      ).then((res) => {
                        if (res) setBatchCsvText('');
                      });
                    }}
                    className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                  >
                    Chạy đối soát Sao kê hàng loạt
                  </button>
                </div>
              </details>
            </div>

            {/* Recent VietQR Events */}
            <div className="max-h-52 space-y-1.5 overflow-y-auto">
              {vietQrEvents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500 dark:border-slate-800">
                  Chưa có giao dịch VietQR nào được ghi nhận. Nhấn “Khớp &amp; Gạch nợ” để kiểm thử tự động.
                </div>
              ) : (
                vietQrEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                        <span>{ev.bankCode}</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          +{fmtVnd(ev.amountVnd)}
                        </span>
                        {ev.matchedDocCode && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {ev.matchedDocCode}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">{ev.description}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                        ev.status === 'matched'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : ev.status === 'period_locked'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {ev.status === 'matched'
                        ? `Khớp ${ev.journalCode || ''}`
                        : ev.status === 'period_locked'
                          ? 'Kỳ đã khóa'
                          : 'Chưa khớp'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CARRIERS (GHN/GHTK/VTP/AHAMOVE), AUTO-PO & FMCG PROMOS     */}
      {/* ================================================================= */}
      {activeTab === 'supply_carriers' && (
        <div className="space-y-4">
          {/* Shipping Carriers */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-orange-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Kết nối Hãng vận chuyển (GHN · GHTK · Viettel Post · Ahamove) &amp; Đối soát COD
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(['ghn', 'ghtk', 'viettelPost', 'ahamove'] as const).map((k) => (
                  <span
                    key={k}
                    className={`rounded border px-2 py-0.5 font-medium ${
                      gateways?.[k]
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950'
                    }`}
                  >
                    {k === 'viettelPost' ? 'VTP' : k.toUpperCase()} {gateways?.[k] ? 'Live' : 'Sẵn sàng'}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <select
                value={carrierSoId}
                onChange={(e) => setCarrierSoId(e.target.value)}
                className="h-9 sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {salesOrders.map((so) => (
                  <option key={so.id} value={so.id}>
                    {so.code} — {so.customerName} (COD {fmtVnd(Math.max(0, so.totalVnd - (so.depositPaidVnd || 0)))})
                  </option>
                ))}
              </select>
              <select
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value as ErpCarrierCode)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ghn">Giao Hàng Nhanh (GHN)</option>
                <option value="ghtk">Giao Hàng Tiết Kiệm (GHTK)</option>
                <option value="viettel_post">Viettel Post (VTP)</option>
                <option value="ahamove">Ahamove (Giao nhanh 2H)</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={100}
                  step={500}
                  value={carrierWeightG}
                  onChange={(e) => setCarrierWeightG(Number(e.target.value) || 1000)}
                  placeholder="Gram"
                  className="h-9 w-24 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy || !carrierSoId}
                  onClick={() =>
                    void callApi(
                      '/api/erp/upgrade/carriers/dispatch-so',
                      'POST',
                      { salesOrderId: carrierSoId, carrier: carrierCode, weightGram: carrierWeightG },
                      'Đã đẩy vận đơn sang hãng vận chuyển & cập nhật trạng thái giao hàng.'
                    )
                  }
                  className="h-9 flex-1 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  Đẩy đơn 1 chạm
                </button>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Vận đơn / Hãng</th>
                    <th className="px-3 py-2 font-semibold">Đơn SO &amp; Khách hàng</th>
                    <th className="px-3 py-2 text-right font-semibold">Phí VC / COD</th>
                    <th className="px-3 py-2 font-semibold">Trạng thái</th>
                    <th className="px-3 py-2 text-right font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {carrierShipments.slice(0, 12).map((sh) => (
                    <tr key={sh.id}>
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{sh.waybillCode}</div>
                        <div className="text-[11px] text-slate-500">{sh.carrierName}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-semibold">{sh.salesOrderCode} · {sh.customerName}</div>
                        <div className="max-w-xs truncate text-[11px] text-slate-500">{sh.deliveryAddress}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        <div className="text-[11px] text-slate-500">Phí: {fmtVnd(sh.shippingFeeVnd)}</div>
                        <div className="font-semibold text-slate-900 dark:text-white">COD: {fmtVnd(sh.codAmountVnd)}</div>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={sh.status}
                          disabled={busy}
                          onChange={(e) =>
                            void callApi(
                              `/api/erp/upgrade/carriers/${encodeURIComponent(sh.id)}/status`,
                              'PATCH',
                              { status: e.target.value },
                              `Đã cập nhật vận đơn ${sh.waybillCode}.`
                            )
                          }
                          className="h-7 rounded border border-slate-200 bg-white px-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="created">Mới tạo</option>
                          <option value="picked">Đã lấy hàng</option>
                          <option value="in_transit">Đang giao</option>
                          <option value="delivered">Đã giao</option>
                          <option value="returned">Hoàn hàng</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePrintWaybill(sh)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <Printer className="h-3 w-3" /> In tem
                          </button>
                          {sh.codReconciled ? (
                            <span className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                              Đã đối soát COD
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void callApi(
                                  `/api/erp/upgrade/carriers/${encodeURIComponent(sh.id)}/reconcile-cod`,
                                  'POST',
                                  {},
                                  `Đã đối soát COD ${fmtVnd(sh.codAmountVnd)} vào Quỹ & Công nợ 131.`
                                )
                              }
                              className="h-7 rounded bg-emerald-600 px-2 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Đối soát COD
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Smart Auto-PO + Deep FMCG Promos */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Smart Auto-PO */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-violet-600" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Gợi ý Đặt hàng Thông minh (Auto-PO)
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <label className="flex items-center gap-1 text-slate-500">
                    Lead time
                    <input
                      type="number"
                      min={1}
                      max={45}
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(Number(e.target.value) || 5)}
                      className="h-7 w-12 rounded border border-slate-200 px-1.5 text-center font-mono dark:border-slate-700 dark:bg-slate-950"
                    />
                    ngày
                  </label>
                  <label className="flex items-center gap-1 text-slate-500">
                    Phủ kho
                    <input
                      type="number"
                      min={7}
                      max={90}
                      value={coverageDays}
                      onChange={(e) => setCoverageDays(Number(e.target.value) || 21)}
                      className="h-7 w-12 rounded border border-slate-200 px-1.5 text-center font-mono dark:border-slate-700 dark:bg-slate-950"
                    />
                    ngày
                  </label>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                    <tr>
                      <th className="w-8 px-2.5 py-2" />
                      <th className="px-2.5 py-2 font-semibold">SKU / Sản phẩm</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Tồn / Bán 30d</th>
                      <th className="px-2.5 py-2 text-right font-semibold">Đề xuất đặt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {autoPoList.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                          Tồn kho tất cả SKU đang ở mức an toàn!
                        </td>
                      </tr>
                    ) : (
                      autoPoList.slice(0, 15).map((item) => (
                        <tr key={item.sku}>
                          <td className="px-2.5 py-2">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedAutoPoSkus[item.sku])}
                              onChange={(e) =>
                                setSelectedAutoPoSkus((prev) => ({ ...prev, [item.sku]: e.target.checked }))
                              }
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.sku} · {item.productName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              NCC: {item.vendorName} · Phủ ~{item.daysOfCover >= 999 ? '∞' : `${item.daysOfCover}d`}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono">
                            <span
                              className={
                                item.urgency === 'critical'
                                  ? 'font-bold text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {item.onHandQty}
                            </span>
                            <span className="text-slate-400"> / {item.sold30dQty}</span>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono">
                            <div className="font-bold text-violet-700 dark:text-violet-400">
                              +{item.suggestedOrderQty} {item.unit}
                            </div>
                            <div className="text-[10px] text-slate-500">{fmtVnd(item.estimatedTotalVnd)}</div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                disabled={busy || !canCreatePo || Object.values(selectedAutoPoSkus).every((v) => !v)}
                onClick={() => {
                  const chosen = autoPoList
                    .filter((item) => selectedAutoPoSkus[item.sku] && item.suggestedOrderQty > 0)
                    .map((item) => ({
                      sku: item.sku,
                      productName: item.productName,
                      qty: item.suggestedOrderQty,
                      unit: item.unit,
                      vendorName: item.vendorName,
                      unitCostVnd: item.unitCostVnd,
                      leadTimeDays: item.leadTimeDays,
                    }));
                  void callApi(
                    '/api/erp/upgrade/auto-po/generate',
                    'POST',
                    { items: chosen },
                    `Đã tự động khởi tạo ${chosen.length} Đơn mua hàng (PO) bổ sung tồn kho.`
                  );
                }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                <PackageCheck className="h-4 w-4" />
                Tạo PO Tự động từ các SKU đã chọn
              </button>
            </div>

            {/* Deep FMCG Promotions & Rebates */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Gift className="h-4 w-4 text-rose-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Khuyến mãi FMCG (Mua X Tặng Y · Chiết khấu Bậc thang · Rebate)
                </h3>
              </div>

              {canManagePromos && (
                <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={promoName}
                      onChange={(e) => setPromoName(e.target.value)}
                      placeholder="Tên chương trình (VD: Mua 10 tặng 1 thùng)"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <select
                      value={promoType}
                      onChange={(e) => setPromoType(e.target.value as ErpFmcgPromoCampaign['type'])}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="buy_x_get_y">Mua X tặng Y (Bonus SKU)</option>
                      <option value="volume_tier_pct">Chiết khấu bậc thang (% doanh số)</option>
                      <option value="distributor_rebate">Thưởng Rebate cuối quý đại lý (%)</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {promoType === 'buy_x_get_y' ? (
                      <>
                        <input
                          type="number"
                          min={1}
                          value={promoBuyQty}
                          onChange={(e) => setPromoBuyQty(Number(e.target.value) || 1)}
                          placeholder="Mua X"
                          className="h-8 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="number"
                          min={1}
                          value={promoFreeQty}
                          onChange={(e) => setPromoFreeQty(Number(e.target.value) || 1)}
                          placeholder="Tặng Y"
                          className="h-8 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </>
                    ) : (
                      <>
                        <input
                          type="number"
                          min={0}
                          value={promoMinRev}
                          onChange={(e) => setPromoMinRev(Number(e.target.value) || 0)}
                          placeholder="Doanh số đạt (đ)"
                          className="h-8 w-36 rounded-lg border border-slate-200 px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="number"
                          min={0.5}
                          max={40}
                          step={0.5}
                          value={promoPct}
                          onChange={(e) => setPromoPct(Number(e.target.value) || 1)}
                          placeholder="% CK / Rebate"
                          className="h-8 w-24 rounded-lg border border-slate-200 px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busy || !promoName.trim()}
                      onClick={() =>
                        void callApi(
                          '/api/erp/upgrade/promos',
                          'POST',
                          {
                            name: promoName,
                            type: promoType,
                            buyQty: promoBuyQty,
                            freeQty: promoFreeQty,
                            minMonthlyRevenueVnd: promoMinRev,
                            discountPct: promoType === 'volume_tier_pct' ? promoPct : undefined,
                            rebatePct: promoType === 'distributor_rebate' ? promoPct : undefined,
                          },
                          'Đã tạo chương trình Khuyến mãi / Rebate FMCG.'
                        ).then((res) => {
                          if (res) setPromoName('');
                        })
                      }
                      className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Thêm CTKM
                    </button>
                  </div>
                </div>
              )}

              <div className="max-h-60 space-y-2 overflow-y-auto">
                {fmcgPromos.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        <span className="mr-1.5 font-mono text-rose-600 dark:text-rose-400">{p.code}</span>
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.type === 'buy_x_get_y'
                          ? `Mua ${p.buyQty} tặng ${p.freeQty}`
                          : p.type === 'volume_tier_pct'
                            ? `Đạt ${fmtVnd(p.minMonthlyRevenueVnd || 0)} giảm ${p.discountPct}%`
                            : `Đạt ${fmtVnd(p.minMonthlyRevenueVnd || 0)} thưởng Rebate ${p.rebatePct}%`}
                      </div>
                    </div>
                    {canManagePromos && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(
                              `/api/erp/upgrade/promos/${encodeURIComponent(p.id)}`,
                              'PATCH',
                              { active: !p.active },
                              `Đã ${p.active ? 'tạm dừng' : 'kích hoạt'} chương trình ${p.code}.`
                            )
                          }
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            p.active
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                          }`}
                        >
                          {p.active ? 'Đang chạy' : 'Tạm dừng'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void callApi(
                              `/api/erp/upgrade/promos/${encodeURIComponent(p.id)}`,
                              'DELETE',
                              undefined,
                              `Đã xóa chương trình ${p.code}.`
                            )
                          }
                          className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: REALTIME WEBSOCKET, CLOUD FIRESTORE & OFFLINE PWA          */}
      {/* ================================================================= */}
      {activeTab === 'realtime_cloud' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Realtime WebSocket / SSE Hub */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className={`h-4 w-4 ${realtime.connected ? 'text-emerald-600' : 'text-amber-500'}`} />
                <h3 className="text-sm font-bold">Đồng bộ Realtime (WebSocket)</h3>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                  realtime.connected
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                {realtime.connected ? realtime.transport : 'đang nối lại'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Tự đẩy tức thời thay đổi giữa POS, Bếp KDS, Kho WMS, Vận chuyển và VietQR sang mọi thiết bị đang mở.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                Thiết bị đang kết nối: {realtime.onlineUsers.length}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {realtime.onlineUsers.slice(0, 6).map((u) => (
                  <span
                    key={u.userId}
                    className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-300"
                  >
                    {u.userName}
                  </span>
                ))}
              </div>
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {realtime.events.length === 0 ? (
                <div className="text-xs text-slate-400">Chưa có sự kiện mới trong phiên này.</div>
              ) : (
                realtime.events.slice(0, 10).map((ev) => (
                  <div key={ev.id} className="rounded border border-slate-200 px-2.5 py-1.5 text-[11px] dark:border-slate-800">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{ev.summary}</div>
                    <div className="text-[10px] text-slate-500">
                      {ev.actorName || 'Hệ thống'} · {new Date(ev.timestamp).toLocaleTimeString('vi-VN')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Cloud Firestore Multi-Branch Sync */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold">Cơ sở dữ liệu Đám mây (Firestore)</h3>
            </div>
            <p className="text-xs text-slate-500">
              Phân mảnh (Sharded) dữ liệu đa chi nhánh, kho WMS, công nợ, VAT, vận đơn và khuyến mãi lên Cloud Firestore bền vững.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  setNotice(null);
                  try {
                    const ok = await saveErpCloudSnapshot(state, actorName);
                    setNotice({
                      kind: ok ? 'ok' : 'err',
                      text: ok
                        ? 'Đã đẩy toàn bộ dữ liệu ERP NEXO lên Cloud Firestore thành công.'
                        : 'Cần đăng nhập tài khoản Google đã xác thực email để lưu Cloud Firestore.',
                    });
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                <CloudUpload className="h-4 w-4" />
                Đẩy bản sao lưu lên Cloud Firestore
              </button>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  setNotice(null);
                  try {
                    const snap = await fetchErpCloudSnapshot();
                    if (snap) {
                      onStateChange({ ...state, ...snap });
                      setNotice({ kind: 'ok', text: 'Đã khôi phục dữ liệu ERP mới nhất từ Cloud Firestore.' });
                    } else {
                      setNotice({
                        kind: 'err',
                        text: 'Chưa có bản sao lưu Cloud hoặc tài khoản Google chưa đăng nhập.',
                      });
                    }
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <CloudDownload className="h-4 w-4" />
                Tải &amp; Khôi phục từ Cloud Firestore
              </button>
            </div>
          </div>

          {/* Offline-First PWA Queue */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isOnline ? (
                  <Wifi className="h-4 w-4 text-emerald-600" />
                ) : (
                  <WifiOff className="h-4 w-4 text-amber-600" />
                )}
                <h3 className="text-sm font-bold">PWA &amp; Hàng đợi Ngoại tuyến</h3>
              </div>
              <span className="font-mono text-xs font-bold text-indigo-600">
                {offlineQueue.pendingCount} chờ đẩy
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Khi mất mạng tại cửa hàng hoặc kho lạnh, thao tác POS, Kiểm kho quét mã và Check-in DMS được lưu tạm và tự đồng bộ khi có mạng.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offlineQueue.syncing || offlineQueue.pendingCount === 0}
                onClick={() => void offlineQueue.syncNow()}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${offlineQueue.syncing ? 'animate-spin' : ''}`} />
                Đồng bộ ngay ({offlineQueue.pendingCount})
              </button>
              <PWAInstallButton />
            </div>
            {offlineQueue.queue.length > 0 && (
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {offlineQueue.queue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] dark:border-amber-900/50 dark:bg-amber-950/30"
                  >
                    <span className="truncate font-medium">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => offlineQueue.removeItem(item.id)}
                      className="ml-2 text-rose-600 hover:underline"
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: PROACTIVE EXECUTIVE ALERTS (TELEGRAM / ZALO OA / EMAIL)    */}
      {/* ================================================================= */}
      {activeTab === 'proactive_alerts' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Live Risk Scanner */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-bold">
                  Quét rủi ro điều hành thời gian thực ({scannedAlerts.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void loadUpgradeMeta()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Quét lại
              </button>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {scannedAlerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Không phát hiện cảnh báo vượt công nợ, lô FEFO sắp hết hạn hay phiếu duyệt tồn đọng!
                </div>
              ) : (
                scannedAlerts.map((al) => (
                  <div
                    key={al.id}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      al.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30'
                        : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30'
                    }`}
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">{al.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{al.detail}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Multi-Channel Dispatch */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold">Gửi Cảnh báo Chủ động cho CEO / Kế toán</h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                { id: 'telegram', label: 'Telegram Bot', live: gateways?.telegram },
                { id: 'zalo_oa', label: 'Zalo OA API', live: gateways?.zaloOa },
                { id: 'email_webhook', label: 'Email / Webhook', live: gateways?.alertWebhook },
                { id: 'in_app', label: 'Thông báo nội bộ ERP', live: true },
              ].map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    setAlertChannel(ch.id as 'telegram' | 'zalo_oa' | 'email_webhook' | 'in_app')
                  }
                  className={`rounded-lg border px-3 py-2 text-left transition ${
                    alertChannel === ch.id
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                  }`}
                >
                  <div className="font-semibold">{ch.label}</div>
                  <div className={ch.live ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                    {ch.live ? 'Sẵn sàng gửi Live' : 'Ghi nhận nội bộ'}
                  </div>
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={alertNote}
              onChange={(e) => setAlertNote(e.target.value)}
              placeholder="Ghi chú tùy chọn (để trống để hệ thống tự tổng hợp toàn bộ cảnh báo rủi ro mới nhất)"
              className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void callApi(
                  '/api/erp/upgrade/alerts/dispatch',
                  'POST',
                  { channel: alertChannel, customMessage: alertNote.trim() || undefined },
                  `Đã gửi bản tin cảnh báo điều hành qua kênh ${alertChannel.toUpperCase()}.`
                ).then((res) => {
                  if (res) setAlertNote('');
                })
              }
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Phát Bản tin Cảnh báo Ngay
            </button>

            <div className="max-h-44 space-y-1.5 overflow-y-auto pt-1">
              {alertLogs.slice(0, 8).map((lg) => (
                <div
                  key={lg.id}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span className="truncate">{lg.title}</span>
                    <span className="shrink-0 uppercase text-indigo-600 dark:text-indigo-400">{lg.channel}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {lg.sentBy} · {new Date(lg.sentAt).toLocaleString('vi-VN')} ·{' '}
                    {lg.deliveryMode === 'live_gateway' ? 'Live Gateway' : 'Lưu nội bộ'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
