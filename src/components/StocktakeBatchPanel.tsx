import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Minus,
  PackageCheck,
  Plus,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Trash2,
  Usb,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  InventoryBatch,
  Language,
  ProductItem,
  StocktakeSession,
  UserRole,
} from '../types';
import { recordAuditLog } from '../utils/operationsHelpers';
import { parseScannedInventoryCode } from '../utils/barcodeQrParser';
import {
  playScanFeedbackTone,
  useHardwareBarcodeScanner,
} from '../utils/useHardwareBarcodeScanner';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';

interface StocktakeBatchPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today.getTime()) / 86400_000);
}

export const StocktakeBatchPanel: React.FC<StocktakeBatchPanelProps> = ({
  lang,
  effectiveRole,
  products,
  onRefreshProducts,
}) => {
  const [subMode, setSubMode] = useState<'stocktake' | 'batches'>('stocktake');

  // Stocktake state
  const [countedMap, setCountedMap] = useState<Record<string, number>>({});
  const [scanCode, setScanCode] = useState('');
  const [lastScannedSku, setLastScannedSku] = useState('');
  const [stocktakeNote, setStocktakeNote] = useState('');
  const [sessions, setSessions] = useState<StocktakeSession[]>([]);
  const [submittingAudit, setSubmittingAudit] = useState(false);
  const [usbScannerMode, setUsbScannerMode] = useState(true);
  const [scanMode, setScanMode] = useState<'increment' | 'set'>('increment');
  const [scanStep, setScanStep] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanHistory, setScanHistory] = useState<
    Array<{
      id: string;
      productId: string;
      sku: string;
      name: string;
      unit: string;
      previousQty: number;
      nextQty: number;
      delta: number;
      source: 'USB/Bluetooth' | 'Camera ĐT';
      at: string;
    }>
  >([]);
  const scanInputRef = useRef<HTMLInputElement | null>(null);

  // Universal camera scanner modal state
  const [cameraOpen, setCameraOpen] = useState(false);

  // FEFO Batch state
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [mfgDate, setMfgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(
    () => new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10)
  );
  const [batchQty, setBatchQty] = useState('20');
  const [binLocation, setBinLocation] = useState('Kệ A1');
  const [savingBatch, setSavingBatch] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    // Initialize counted map from current stock if empty
    setCountedMap((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (next[p.id] === undefined) next[p.id] = p.stock;
      }
      return next;
    });
    if (!batchProductId && products.length > 0) {
      setBatchProductId(products[0].id);
    }
  }, [products]);

  useEffect(() => {
    fetch('/api/inventory/batches')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setBatches(d.items as InventoryBatch[]);
      })
      .catch(() => {});

    fetch('/api/inventory/stocktakes')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setSessions(d.items as StocktakeSession[]);
      })
      .catch(() => {});
  }, []);

  const applyScannedBarcode = (
    rawCode: string,
    sourceLabel: 'USB/Bluetooth' | 'Camera ĐT' = 'USB/Bluetooth'
  ) => {
    const parsed = parseScannedInventoryCode(rawCode);
    const lowerCands = parsed.candidates.map((c) => c.toLowerCase());
    if (lowerCands.length === 0) return;

    // 1) Try matching FEFO batch code first (if QR/Barcode contains lotCode)
    const matchedBatch = batches.find((b) =>
      lowerCands.includes(b.batchCode.trim().toLowerCase())
    );
    const matched =
      (matchedBatch && products.find((p) => p.id === matchedBatch.productId)) ||
      products.find((p) => lowerCands.includes(p.sku.trim().toLowerCase())) ||
      products.find((p) =>
        lowerCands.some(
          (c) =>
            c.length >= 3 &&
            (p.sku.toLowerCase().includes(c) || p.name.toLowerCase().includes(c))
        )
      );

    if (!matched) {
      playScanFeedbackTone('err', soundEnabled);
      setFeedback({
        kind: 'err',
        text:
          lang === 'vi'
            ? `[${sourceLabel}] Không tìm thấy sản phẩm khớp mã "${parsed.primaryCode || rawCode.trim()}".`
            : `[${sourceLabel}] No SKU matched code "${parsed.primaryCode || rawCode.trim()}".`,
      });
      return;
    }

    const safeStep = Math.max(1, Math.round(Number(scanStep) || 1));
    const prevQty = countedMap[matched.id] ?? matched.stock;
    const nextQty =
      scanMode === 'set'
        ? Math.max(0, safeStep)
        : Math.max(0, prevQty + safeStep);
    const appliedDelta = nextQty - prevQty;

    playScanFeedbackTone('ok', soundEnabled);
    setCountedMap((prev) => ({
      ...prev,
      [matched.id]: nextQty,
    }));
    setLastScannedSku(matched.sku);
    setScanHistory((prev) =>
      [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          productId: matched.id,
          sku: matched.sku,
          name: matched.name,
          unit: matched.unit,
          previousQty: prevQty,
          nextQty,
          delta: appliedDelta,
          source: sourceLabel,
          at: new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
        ...prev,
      ].slice(0, 8)
    );
    setFeedback({
      kind: 'ok',
      text:
        lang === 'vi'
          ? `[${sourceLabel}] ${scanMode === 'set' ? `Đặt = ${nextQty}` : `Cộng +${safeStep}`} cho [${matched.sku}] ${matched.name} (Thực đếm: ${nextQty} ${matched.unit})`
          : `[${sourceLabel}] ${scanMode === 'set' ? `Set = ${nextQty}` : `+${safeStep}`} for [${matched.sku}] ${matched.name} (Counted: ${nextQty})`,
    });
    if (usbScannerMode && sourceLabel === 'USB/Bluetooth') {
      window.setTimeout(() => scanInputRef.current?.focus(), 30);
    }
  };

  useHardwareBarcodeScanner({
    enabled: subMode === 'stocktake' && usbScannerMode && !cameraOpen,
    onScan: (code) => {
      applyScannedBarcode(code, 'USB/Bluetooth');
    },
  });

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    applyScannedBarcode(scanCode, 'USB/Bluetooth');
    setScanCode('');
  };

  const handleUndoLastScan = (entryId: string, productId: string, previousQty: number, sku: string) => {
    setCountedMap((prev) => ({
      ...prev,
      [productId]: previousQty,
    }));
    setScanHistory((prev) => prev.filter((item) => item.id !== entryId));
    setFeedback({
      kind: 'ok',
      text:
        lang === 'vi'
          ? `Đã hoàn tác lần quét [${sku}] về ${previousQty}.`
          : `Reverted [${sku}] count to ${previousQty}.`,
    });
  };

  const stocktakeLines = useMemo(() => {
    return products.map((p) => {
      const counted = countedMap[p.id] ?? p.stock;
      const variance = counted - p.stock;
      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        systemQty: p.stock,
        countedQty: counted,
        variance,
        costPrice: p.costPrice,
        varianceValueVnd: variance * p.costPrice,
      };
    });
  }, [products, countedMap]);

  const totalVarianceUnits = useMemo(
    () => stocktakeLines.reduce((s, l) => s + l.variance, 0),
    [stocktakeLines]
  );
  const totalVarianceValueVnd = useMemo(
    () => stocktakeLines.reduce((s, l) => s + l.varianceValueVnd, 0),
    [stocktakeLines]
  );

  const handleResetToZeroForFreshCount = () => {
    const zeros: Record<string, number> = {};
    for (const p of products) zeros[p.id] = 0;
    setCountedMap(zeros);
  };

  const handleSubmitStocktake = async (reconcile: boolean) => {
    if (stocktakeLines.length === 0) return;
    setSubmittingAudit(true);
    try {
      const res = await fetch('/api/inventory/stocktakes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conductedBy: effectiveRole === 'manager' ? 'Quản lý kho' : 'Nhân viên kho',
          reconcile,
          note: stocktakeNote.trim(),
          lines: stocktakeLines,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setSessions(data.items as StocktakeSession[]);
        setStocktakeNote('');
        if (reconcile) {
          await onRefreshProducts();
          await recordAuditLog({
            actor: effectiveRole === 'manager' ? 'Manager' : 'Staff',
            action: 'stock_updated',
            entityLabel: data.item?.code || 'Kiểm kê kho',
            detail: `Cân bằng tồn kho sau kiểm kê: lệch ${totalVarianceUnits} ĐV (${formatCurrency(totalVarianceValueVnd, 'VND')}).`,
          });
        }
        setFeedback({
          kind: 'ok',
          text: reconcile
            ? lang === 'vi'
              ? `Đã lưu phiếu kiểm kê ${data.item?.code || ''} và cập nhật tồn kho thực tế thành công.`
              : `Saved stocktake ${data.item?.code || ''} and reconciled live stock.`
            : lang === 'vi'
              ? `Đã lưu biên bản kiểm kê ${data.item?.code || ''} (chưa thay đổi tồn kho).`
              : `Saved stocktake draft ${data.item?.code || ''}.`,
        });
        setScanHistory([]);
      }
    } finally {
      setSubmittingAudit(false);
    }
  };

  // Batch stats
  const batchStats = useMemo(() => {
    let expired = 0;
    let critical30 = 0;
    let warn60 = 0;
    for (const b of batches) {
      const d = daysUntil(b.expiryDate);
      if (d <= 0) expired += 1;
      else if (d <= 30) critical30 += 1;
      else if (d <= 60) warn60 += 1;
    }
    return { total: batches.length, expired, critical30, warn60 };
  }, [batches]);

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === batchProductId);
    if (!prod || !batchCode.trim()) return;
    setSavingBatch(true);
    try {
      const res = await fetch('/api/inventory/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          batchCode: batchCode.trim().toUpperCase(),
          mfgDate,
          expiryDate,
          qty: Number(batchQty) || 0,
          binLocation: binLocation.trim() || 'Kệ A1',
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setBatches(data.items as InventoryBatch[]);
        setBatchCode('');
        setFeedback({
          kind: 'ok',
          text:
            lang === 'vi'
              ? `Đã thêm lô hàng ${data.item?.batchCode || ''} vào theo dõi FEFO.`
              : `Added batch ${data.item?.batchCode || ''} to FEFO tracker.`,
        });
      }
    } finally {
      setSavingBatch(false);
    }
  };

  const handleDeleteBatch = async (id: string) => {
    const res = await fetch(`/api/inventory/batches/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setBatches(data.items as InventoryBatch[]);
    }
  };

  const handleCopyClearancePromo = async (b: InventoryBatch, daysLeft: number) => {
    const msg =
      lang === 'vi'
        ? `ƯU ĐÃI FLASH SALE XẢ KHO: ${b.productName} (Lô ${b.batchCode}, HSD còn ${Math.max(1, daysLeft)} ngày) — Giảm ngay 25% khi đặt hôm nay (còn ${b.qty} sản phẩm). Nhắn em chốt giữ suất ngay nhé!`
        : `FLASH CLEARANCE: ${b.productName} (Lot ${b.batchCode}, ${Math.max(1, daysLeft)} days to expiry) — 25% OFF today (${b.qty} units left)!`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(b.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubMode('stocktake')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'stocktake'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Kiểm kê Mã vạch / QR' : 'Barcode/QR Stocktake'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCameraOpen(false);
              setSubMode('batches');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'batches'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Lô hàng & Hạn sử dụng FEFO (${batches.length})`
                : `FEFO Batches & Expiry (${batches.length})`}
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subMode === 'stocktake' && (
        <div className="space-y-6">
          {/* Scanner Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? 'Quét mã vạch & QR Code Kiểm kê Kho Trực tiếp'
                    : 'Direct Barcode & QR Stocktake Scanner'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Hỗ trợ bắn trực tiếp bằng máy quét mã vạch USB/Bluetooth (tự nhận mọi lúc) hoặc Camera điện thoại (Barcode EAN-13, Code-128 & QR Code).'
                    : 'Supports USB/Bluetooth HID scanners (auto-capture) and phone camera scanning for Barcodes & QR codes.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetToZeroForFreshCount}
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {lang === 'vi' ? 'Đặt toàn bộ về 0 để đếm mới' : 'Reset Count to 0'}
                </button>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <QrCode className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'vi' ? 'Quét Camera ĐT (QR & Barcode)' : 'Phone Camera (QR & Barcode)'}
                  </span>
                </button>
              </div>
            </div>

            <form onSubmit={handleBarcodeSubmit} className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <ScanBarcode className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={scanInputRef}
                  data-barcode-input="true"
                  type="text"
                  autoFocus={usbScannerMode}
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Quét mã vạch (USB/Bluetooth), tem QR hoặc gõ SKU / Mã lô rồi Enter...'
                      : 'Scan USB/Bluetooth barcode, QR code, or type SKU and press Enter...'
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-xs font-mono-num text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-9 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
              >
                {scanMode === 'set'
                  ? lang === 'vi'
                    ? `Đặt = ${scanStep}`
                    : `Set = ${scanStep}`
                  : lang === 'vi'
                    ? `Cộng +${scanStep}`
                    : `Add +${scanStep}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !usbScannerMode;
                  setUsbScannerMode(next);
                  if (next) window.setTimeout(() => scanInputRef.current?.focus(), 30);
                }}
                title="Tự động bắt chuỗi quét từ đầu đọc mã vạch USB / Bluetooth"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  usbScannerMode
                    ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Usb className="w-3.5 h-3.5" />
                <span>USB/BT: {usbScannerMode ? 'Bật' : 'Tắt'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Âm báo quét"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </form>

            {/* Scan Mode & Step Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5">
                  <button
                    type="button"
                    onClick={() => setScanMode('increment')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      scanMode === 'increment'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'vi' ? 'Cộng dồn' : 'Increment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanMode('set')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      scanMode === 'set'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'vi' ? 'Ghi đè SL' : 'Set Exact Qty'}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {scanMode === 'set'
                      ? lang === 'vi'
                        ? 'Số đặt:'
                        : 'Set qty:'
                      : lang === 'vi'
                        ? 'Mỗi lần quét:'
                        : 'Step:'}
                  </span>
                  {[1, 6, 12, 24].map((stepVal) => (
                    <button
                      key={stepVal}
                      type="button"
                      onClick={() => setScanStep(stepVal)}
                      className={`h-7 min-w-[34px] rounded-md px-2 font-mono-num text-[11px] font-semibold cursor-pointer ${
                        scanStep === stepVal
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {scanMode === 'set' ? stepVal : `+${stepVal}`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={scanStep}
                    onChange={(e) => setScanStep(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Scan step"
                    className="h-7 w-14 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-center font-mono-num text-[11px] text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'EAN-13 · Code-128 · QR SKU / Mã lô FEFO'
                  : 'EAN-13 · Code-128 · QR SKU / FEFO Lot'}
              </span>
            </div>

            {scanHistory.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/20">
                {scanHistory.slice(0, 4).map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 truncate text-slate-700 dark:text-slate-200">
                      <span className="font-mono-num text-slate-400">{entry.at}</span>
                      {' · '}
                      <span className="text-slate-500 dark:text-slate-400">{entry.source}</span>
                      {' · '}
                      <strong className="font-mono-num text-slate-900 dark:text-white">{entry.sku}</strong>
                      {' — '}
                      <span>{entry.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                        {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} → {entry.nextQty} {entry.unit}
                      </span>
                      {idx === 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUndoLastScan(entry.id, entry.productId, entry.previousQty, entry.sku)
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Hoàn tác' : 'Undo'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <CameraBarcodeScannerModal
              open={cameraOpen}
              onClose={() => setCameraOpen(false)}
              products={products}
              allowContinuous={true}
              defaultContinuous={true}
              title={lang === 'vi' ? 'Quét kiểm kê kho bằng Camera & QR' : 'Stocktake Camera & QR Scanner'}
              subtitle={
                lang === 'vi'
                  ? 'Chế độ quét liên tục đang bật — hỗ trợ Barcode & QR Code để cập nhật tồn thực đếm ngay.'
                  : 'Continuous scan enabled — supports Barcodes & QR codes to update counted stock live.'
              }
              liveFeedback={feedback}
              scanStep={scanStep}
              onScanStepChange={setScanStep}
              scanMode={scanMode}
              onScanModeChange={setScanMode}
              onDetected={(code, matched) => {
                applyScannedBarcode(matched ? matched.sku : code, 'Camera ĐT');
              }}
            />
          </div>

          {/* Variance Reconciliation Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Tổng chênh lệch SL:' : 'Net Unit Variance:'}{' '}
                  <strong
                    className={`font-mono-num ${
                      totalVarianceUnits < 0
                        ? 'text-red-600 dark:text-red-400'
                        : totalVarianceUnits > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {totalVarianceUnits > 0 ? `+${totalVarianceUnits}` : totalVarianceUnits}
                  </strong>
                </span>
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Giá trị lệch (theo giá vốn):' : 'Variance Value (at Cost):'}{' '}
                  <strong
                    className={`font-mono-num ${
                      totalVarianceValueVnd < 0
                        ? 'text-red-600 dark:text-red-400'
                        : totalVarianceValueVnd > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatCurrency(totalVarianceValueVnd, 'VND')}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={stocktakeNote}
                  onChange={(e) => setStocktakeNote(e.target.value)}
                  placeholder={lang === 'vi' ? 'Ghi chú kiểm kê...' : 'Audit note...'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={submittingAudit}
                  onClick={() => handleSubmitStocktake(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {lang === 'vi' ? 'Lưu biên bản' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={submittingAudit}
                  onClick={() => handleSubmitStocktake(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Cân bằng Kho ngay' : 'Reconcile Stock'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                    <th className="py-2.5 px-4">{lang === 'vi' ? 'SKU · Sản phẩm' : 'SKU · Product'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Tồn hệ thống' : 'System'}</th>
                    <th className="py-2.5 px-4 text-center">{lang === 'vi' ? 'Tồn thực tế đếm được' : 'Counted'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Chênh lệch' : 'Variance'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Giá trị lệch (VND)' : 'Variance Value'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {stocktakeLines.map((ln) => (
                    <tr
                      key={ln.productId}
                      className={
                        lastScannedSku === ln.sku
                          ? 'bg-blue-50/60 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{ln.name}</div>
                        <div className="font-mono-num text-[11px] text-slate-500">{ln.sku}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {ln.systemQty} {ln.unit}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCountedMap((prev) => ({
                                ...prev,
                                [ln.productId]: Math.max(0, (prev[ln.productId] ?? ln.systemQty) - 1),
                              }))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                            aria-label="Giảm 1"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={ln.countedQty}
                            onChange={(e) =>
                              setCountedMap((prev) => ({
                                ...prev,
                                [ln.productId]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="h-7 w-16 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 font-mono-num font-semibold text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCountedMap((prev) => ({
                                ...prev,
                                [ln.productId]: (prev[ln.productId] ?? ln.systemQty) + 1,
                              }))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                            aria-label="Tăng 1"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-num font-bold ${
                          ln.variance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : ln.variance > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {ln.variance > 0 ? `+${ln.variance}` : ln.variance}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-num ${
                          ln.varianceValueVnd < 0
                            ? 'text-red-600 dark:text-red-400'
                            : ln.varianceValueVnd > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(ln.varianceValueVnd, 'VND')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Past Stocktake History */}
          {sessions.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                <span>{lang === 'vi' ? 'Lịch sử Phiếu Kiểm kê Kho' : 'Stocktake History'}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {sessions.slice(0, 8).map((s) => (
                  <div key={s.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {s.code}
                      </span>{' '}
                      · <span className="text-slate-500">{s.conductedBy}</span> ·{' '}
                      <span className="font-mono-num text-slate-400">
                        {new Date(s.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      {s.note ? ` · ${s.note}` : ''}
                    </div>
                    <div className="font-mono-num flex items-center gap-3">
                      <span
                        className={
                          s.totalVarianceValueVnd < 0
                            ? 'text-red-600 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        Lệch: {s.totalVarianceUnits} ĐV ({formatCurrency(s.totalVarianceValueVnd, 'VND')})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {s.reconciled
                          ? lang === 'vi'
                            ? 'Đã cân bằng kho'
                            : 'Reconciled'
                          : lang === 'vi'
                            ? 'Lưu nháp'
                            : 'Draft'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subMode === 'batches' && (
        <div className="space-y-6">
          {/* FEFO KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Tổng số Lô đang theo dõi' : 'Tracked Lots'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
                {batchStats.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Đã hết hạn (Cần hủy/khóa)' : 'Expired Lots'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-red-600 dark:text-red-400">
                {batchStats.expired}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Cận date ≤ 30 ngày (Ưu tiên xuất)' : 'Expiring ≤ 30 Days'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
                {batchStats.critical30}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Cảnh báo sớm 31–60 ngày' : 'Expiring 31–60 Days'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
                {batchStats.warn60}
              </div>
            </div>
          </div>

          {/* Add New Lot Form */}
          <form
            onSubmit={handleAddBatch}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Nhập Lô hàng mới theo Hạn sử dụng (FEFO — Hết hạn trước xuất trước)'
                : 'Register New Inventory Lot / Expiry (FEFO)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <select
                value={batchProductId}
                onChange={(e) => setBatchProductId(e.target.value)}
                className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                placeholder={lang === 'vi' ? 'Mã Lô (LOT-2026A) *' : 'Lot Code *'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                title={lang === 'vi' ? 'Ngày hết hạn (HSD)' : 'Expiry Date'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={1}
                value={batchQty}
                onChange={(e) => setBatchQty(e.target.value)}
                placeholder={lang === 'vi' ? 'Số lượng' : 'Qty'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={binLocation}
                  onChange={(e) => setBinLocation(e.target.value)}
                  placeholder="Vị trí kệ"
                  className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={savingBatch}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Thêm Lô' : 'Add Lot'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* FEFO Batch List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {batches.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                {lang === 'vi'
                  ? 'Chưa có lô hàng nào. Hãy thêm mã lô & hạn sử dụng ở trên để kích hoạt cảnh báo cận date FEFO.'
                  : 'No lots registered yet. Add a batch with expiry date above to track FEFO.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Mã Lô · Sản phẩm' : 'Lot · Product'}</th>
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Vị trí kệ' : 'Bin'}</th>
                      <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Số lượng' : 'Qty'}</th>
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Hạn sử dụng (FEFO)' : 'Expiry (FEFO)'}</th>
                      <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Thao tác' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {batches.map((b) => {
                      const dLeft = daysUntil(b.expiryDate);
                      const isExpired = dLeft <= 0;
                      const isCritical = dLeft > 0 && dLeft <= 30;
                      const isWarn = dLeft > 30 && dLeft <= 60;
                      return (
                        <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                              {b.batchCode} · <span className="font-sans font-medium">{b.productName}</span>
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {b.sku} · NSX: {b.mfgDate}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {b.binLocation}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                            {b.qty}
                          </td>
                          <td className="py-2.5 px-4 font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {b.expiryDate}
                            </div>
                            <div
                              className={`text-[11px] inline-flex items-center gap-1 font-medium ${
                                isExpired
                                  ? 'text-red-600 dark:text-red-400'
                                  : isCritical
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : isWarn
                                      ? 'text-blue-600 dark:text-blue-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isExpired ? (
                                <>
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>{lang === 'vi' ? 'Đã hết hạn!' : 'Expired!'}</span>
                                </>
                              ) : isCritical ? (
                                <>
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>
                                    {lang === 'vi'
                                      ? `Còn ${dLeft} ngày · Ưu tiên xuất`
                                      : `${dLeft}d left · Ship First`}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    {lang === 'vi' ? `Còn ${dLeft} ngày` : `${dLeft}d remaining`}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!isExpired && dLeft <= 60 && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyClearancePromo(b, dLeft)}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
                                >
                                  {copiedId === b.id ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>
                                    {copiedId === b.id
                                      ? lang === 'vi'
                                        ? 'Đã copy'
                                        : 'Copied'
                                      : lang === 'vi'
                                        ? 'Tin xả kho'
                                        : 'Promo Copy'}
                                  </span>
                                </button>
                              )}
                              {effectiveRole === 'manager' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBatch(b.id)}
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                  aria-label="Delete batch"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
