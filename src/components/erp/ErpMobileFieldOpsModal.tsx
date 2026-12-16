import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Eraser,
  MapPin,
  PenTool,
  ScanLine,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { ErpSuiteState } from '../../types/erpTypes';
import type { ProductItem } from '../../types';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import { enqueueOfflineAction } from '../../utils/offlineSyncQueue';
import { useOnlineStatus } from '../../hooks/usePWAInstall';
import { CameraBarcodeScannerModal } from '../CameraBarcodeScannerModal';

interface ErpMobileFieldOpsModalProps {
  open: boolean;
  onClose: () => void;
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
}

type MobileTab = 'dms' | 'stocktake' | 'pod';

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const ErpMobileFieldOpsModal: React.FC<ErpMobileFieldOpsModalProps> = ({
  open,
  onClose,
  state,
  onStateChange,
}) => {
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<MobileTab>('dms');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Tab 1: DMS Check-in & Quick Wholesale Order
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [photoLabel, setPhotoLabel] = useState('');
  const [orderSku, setOrderSku] = useState(state.productCatalog?.[0]?.sku || '');
  const [orderQty, setOrderQty] = useState(0);
  const [dmsNote, setDmsNote] = useState('');

  // Tab 2: Mobile Stocktake Scanner
  const activeStocktakes = useMemo(
    () => (state.stocktakes || []).filter((s) => s.status === 'counting'),
    [state.stocktakes]
  );
  const [stId, setStId] = useState(activeStocktakes[0]?.id || '');
  const [scanCode, setScanCode] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);

  // Tab 3: POD Touch Signature
  const openOrders = useMemo(
    () => (state.salesOrders || []).filter((s) => s.status !== 'cancelled'),
    [state.salesOrders]
  );
  const [podSoId, setPodSoId] = useState(openOrders[0]?.id || '');
  const [podCod, setPodCod] = useState(0);
  const [podNote, setPodNote] = useState('');
  const [hasSigned, setHasSigned] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!stId && activeStocktakes[0]) setStId(activeStocktakes[0].id);
  }, [activeStocktakes, stId]);

  useEffect(() => {
    const so = openOrders.find((s) => s.id === podSoId);
    if (so) setPodCod(Math.max(0, Math.round(so.totalVnd - (so.depositPaidVnd || 0))));
  }, [podSoId, openOrders]);

  const scannerProducts = useMemo<ProductItem[]>(
    () =>
      (state.productCatalog || []).map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.catalogGroup || p.category,
        unit: p.unit,
        costPrice: p.standardCostVnd || 0,
        salePrice: p.baseListPriceVnd || 0,
        stock: 0,
        lowStockThreshold: p.minStockQty || 0,
        updatedAt: p.createdAt,
      })),
    [state.productCatalog]
  );

  if (!open) return null;

  const captureGps = () => {
    setMsg(null);
    if (!navigator.geolocation) {
      setMsg({ ok: false, text: 'Thiết bị không hỗ trợ định vị GPS.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          acc: Math.round(pos.coords.accuracy || 15),
        });
        setMsg({ ok: true, text: 'Đã khóa tọa độ GPS thực tế!' });
      },
      () => {
        setMsg({ ok: false, text: 'Chưa cấp quyền vị trí GPS trên trình duyệt.' });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleDmsSubmit = async () => {
    if (!customerName.trim()) {
      setMsg({ ok: false, text: 'Vui lòng nhập tên đại lý / điểm bán.' });
      return;
    }
    const payload: Record<string, unknown> = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      gpsLat: gps?.lat,
      gpsLng: gps?.lng,
      gpsAccuracyM: gps?.acc,
      photoLabel,
      orderSku: orderQty > 0 ? orderSku : '',
      orderQty,
      note: dmsNote.trim(),
    };

    if (!isOnline) {
      enqueueOfflineAction({
        kind: 'dms_field_order',
        endpoint: '/api/erp/upgrade/mobile/field-checkin',
        method: 'POST',
        payload,
        label: `Check-in DMS ${customerName.trim()}${orderQty > 0 ? ` (+${orderQty} ${orderSku})` : ''}`,
      });
      setMsg({ ok: true, text: 'Đang ngoại tuyến: đã lưu phiếu Check-in DMS vào hàng đợi tự đồng bộ!' });
      setCustomerName('');
      setOrderQty(0);
      setDmsNote('');
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const res = await memberAuthFetch('/api/erp/upgrade/mobile/field-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; createdSo?: { code: string }; error?: string }>(res);
      if (!res.ok || !data?.state) {
        setMsg({ ok: false, text: data?.error || errorText || 'Không thể lưu Check-in DMS.' });
        return;
      }
      onStateChange(data.state);
      setMsg({
        ok: true,
        text: data.createdSo
          ? `Check-in thành công & đã tạo đơn sỉ ${data.createdSo.code}!`
          : 'Đã ghi nhận Check-in GPS & ảnh trưng bày!',
      });
      setCustomerName('');
      setOrderQty(0);
      setDmsNote('');
      setPhotoLabel('');
    } catch {
      enqueueOfflineAction({
        kind: 'dms_field_order',
        endpoint: '/api/erp/upgrade/mobile/field-checkin',
        method: 'POST',
        payload,
        label: `Check-in DMS ${customerName.trim()}`,
      });
      setMsg({ ok: true, text: 'Mất kết nối tạm thời: đã xếp hàng đợi tự động đồng bộ!' });
    } finally {
      setBusy(false);
    }
  };

  const handleMobileStocktakeScan = async (raw: string) => {
    const code = raw.trim();
    if (!code || !stId) {
      setMsg({ ok: false, text: 'Chọn phiếu kiểm kho đang mở và nhập/quét mã SKU.' });
      return;
    }
    const payload = { scanSku: code, scanMode: 'increment', delta: 1 };
    const endpoint = `/api/erp/store-ops/stocktakes/${encodeURIComponent(stId)}`;

    if (!isOnline) {
      enqueueOfflineAction({
        kind: 'stocktake_scan',
        endpoint,
        method: 'PATCH',
        payload,
        label: `Kiểm kho Offline +1 mã ${code}`,
      });
      setScanCode('');
      setMsg({ ok: true, text: `Ngoại tuyến: đã ghi nhận +1 mã "${code}" vào hàng đợi đồng bộ.` });
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const res = await memberAuthFetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const { data, errorText } = await safeReadApiJson<{
        state?: ErpSuiteState;
        matchedLine?: { sku: string; countedQty: number; unit: string };
        error?: string;
      }>(res);
      if (!res.ok || !data?.state) {
        setMsg({ ok: false, text: data?.error || errorText || `Không tìm thấy mã "${code}".` });
        return;
      }
      onStateChange(data.state);
      setScanCode('');
      setMsg({
        ok: true,
        text: data.matchedLine
          ? `Đã quét ${data.matchedLine.sku}: thực đếm ${data.matchedLine.countedQty} ${data.matchedLine.unit}`
          : `Đã cập nhật mã ${code}`,
      });
    } catch {
      enqueueOfflineAction({
        kind: 'stocktake_scan',
        endpoint,
        method: 'PATCH',
        payload,
        label: `Kiểm kho Offline +1 mã ${code}`,
      });
      setScanCode('');
      setMsg({ ok: true, text: `Đã lưu tạm quét "${code}" vào hàng đợi Offline.` });
    } finally {
      setBusy(false);
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  };

  const handlePodSubmit = async () => {
    if (!podSoId) return;
    const sigData = canvasRef.current?.toDataURL('image/png') || '';
    const payload = {
      salesOrderId: podSoId,
      codCollectedVnd: podCod,
      gpsLat: gps?.lat,
      gpsLng: gps?.lng,
      signaturePreview: sigData.slice(0, 4000),
      note: podNote.trim(),
    };
    setBusy(true);
    setMsg(null);
    try {
      const res = await memberAuthFetch('/api/erp/upgrade/mobile/pod-sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const { data, errorText } = await safeReadApiJson<{
        state?: ErpSuiteState;
        record?: { signatureHash?: string; salesOrderCode?: string };
        error?: string;
      }>(res);
      if (!res.ok || !data?.state) {
        setMsg({ ok: false, text: data?.error || errorText || 'Không thể lưu ký nhận POD.' });
        return;
      }
      onStateChange(data.state);
      clearSignature();
      setPodNote('');
      setMsg({
        ok: true,
        text: `Đã hoàn tất giao hàng & ký POD đơn ${data.record?.salesOrderCode || ''} (Hash #${data.record?.signatureHash || ''})!`,
      });
    } catch {
      setMsg({ ok: false, text: 'Lỗi kết nối máy chủ khi gửi POD.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[105] flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-slate-50 shadow-2xl sm:h-[82vh] sm:rounded-2xl dark:border-slate-800 dark:bg-slate-950">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-indigo-600" />
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                NEXO Mobile (1 Tay · DMS &amp; Kho)
              </div>
              <div className="text-[11px] text-slate-500">
                {isOnline ? 'Trực tuyến · Đồng bộ tức thời' : 'Chế độ Ngoại tuyến · Tự đồng bộ'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {!isOnline && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              Đang ngoại tuyến — thao tác sẽ tự lưu và đồng bộ khi có sóng!
            </div>
          )}

          {msg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                msg.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              {msg.text}
            </div>
          )}

          {tab === 'dms' && (
            <div className="space-y-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Tên đại lý / Cửa hàng tạp hóa *"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Số điện thoại chủ tiệm"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={captureGps}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
                >
                  <MapPin className="h-4 w-4" />
                  {gps ? `GPS (${gps.acc}m)` : 'Lấy tọa độ GPS'}
                </button>
                <label className="flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <Camera className="h-4 w-4" />
                  {photoLabel ? 'Đã chụp ảnh kệ' : 'Chụp ảnh kệ hàng'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setPhotoLabel(`${f.name} (${Math.round(f.size / 1024)}KB)`);
                    }}
                  />
                </label>
              </div>
              {gps && (
                <div className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                  Tọa độ: {gps.lat}, {gps.lng} (±{gps.acc}m)
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Lên đơn sỉ nhanh tại điểm bán (tùy chọn)
                </div>
                <select
                  value={orderSku}
                  onChange={(e) => setOrderSku(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {(state.productCatalog || []).slice(0, 40).map((p) => (
                    <option key={p.id} value={p.sku}>
                      {p.sku} — {p.name} ({fmtVnd(p.baseListPriceVnd)})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Số lượng đặt:</span>
                  <button
                    type="button"
                    onClick={() => setOrderQty((q) => Math.max(0, q - 1))}
                    className="h-9 w-9 rounded-lg border border-slate-200 text-base font-bold dark:border-slate-700"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={orderQty}
                    onChange={(e) => setOrderQty(Math.max(0, Number(e.target.value) || 0))}
                    className="h-9 w-20 rounded-lg border border-slate-200 text-center font-mono text-sm font-bold dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => setOrderQty((q) => q + 1)}
                    className="h-9 w-9 rounded-lg border border-slate-200 text-base font-bold dark:border-slate-700"
                  >
                    +
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={dmsNote}
                onChange={(e) => setDmsNote(e.target.value)}
                placeholder="Ghi chú tồn kệ / phản hồi chủ tiệm..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDmsSubmit()}
                className="h-12 w-full rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {orderQty > 0 ? 'Check-in GPS & Chốt Đơn Sỉ' : 'Xác nhận Check-in Điểm bán'}
              </button>
            </div>
          )}

          {tab === 'stocktake' && (
            <div className="space-y-3">
              <select
                value={stId}
                onChange={(e) => setStId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                {activeStocktakes.length === 0 ? (
                  <option value="">Chưa có phiếu kiểm kho đang mở</option>
                ) : (
                  activeStocktakes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} — {st.warehouseName} ({st.lines.length} dòng)
                    </option>
                  ))
                )}
              </select>

              <button
                type="button"
                disabled={!stId}
                onClick={() => setCameraOpen(true)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <Camera className="h-5 w-5" />
                Quét Mã vạch / QR bằng Camera ĐT
              </button>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleMobileStocktakeScan(scanCode);
                    }
                  }}
                  placeholder="Hoặc quét máy Bluetooth / nhập SKU..."
                  className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={busy || !stId || !scanCode.trim()}
                  onClick={() => void handleMobileStocktakeScan(scanCode)}
                  className="h-11 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                >
                  +1
                </button>
              </div>

              {activeStocktakes.find((s) => s.id === stId)?.lines.slice(0, 8).map((ln) => (
                <div
                  key={ln.lotId}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white">{ln.sku}</div>
                    <div className="truncate text-[11px] text-slate-500">{ln.productName}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                      {ln.countedQty}/{ln.systemQty}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleMobileStocktakeScan(ln.sku)}
                      className="h-8 rounded-lg bg-teal-50 px-2.5 text-xs font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
                    >
                      +1
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'pod' && (
            <div className="space-y-3">
              <select
                value={podSoId}
                onChange={(e) => setPodSoId(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                {openOrders.map((so) => (
                  <option key={so.id} value={so.id}>
                    {so.code} — {so.customerName} ({fmtVnd(so.totalVnd)})
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Tiền COD thực thu:</span>
                <input
                  type="number"
                  min={0}
                  value={podCod}
                  onChange={(e) => setPodCod(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 w-36 rounded-lg border border-slate-200 px-2 text-right font-mono font-bold dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <PenTool className="h-3.5 w-3.5" /> Khách hàng ký nhận trực tiếp trên màn hình:
                  </span>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                  >
                    <Eraser className="h-3 w-3" /> Ký lại
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={150}
                  onPointerDown={(e) => {
                    const canvas = canvasRef.current;
                    if (!canvas) return;
                    canvas.setPointerCapture(e.pointerId);
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return;
                    const pt = getCanvasPoint(e);
                    ctx.strokeStyle = '#0f172a';
                    ctx.lineWidth = 2.5;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(pt.x, pt.y);
                    drawingRef.current = true;
                    setHasSigned(true);
                  }}
                  onPointerMove={(e) => {
                    if (!drawingRef.current || !canvasRef.current) return;
                    const ctx = canvasRef.current.getContext('2d');
                    if (!ctx) return;
                    const pt = getCanvasPoint(e);
                    ctx.lineTo(pt.x, pt.y);
                    ctx.stroke();
                  }}
                  onPointerUp={() => {
                    drawingRef.current = false;
                  }}
                  className="w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white dark:border-slate-700"
                />
              </div>

              <input
                type="text"
                value={podNote}
                onChange={(e) => setPodNote(e.target.value)}
                placeholder="Ghi chú giao nhận (VD: Đủ hàng, đã giao lễ tân)"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />

              <button
                type="button"
                disabled={busy || !podSoId || !hasSigned}
                onClick={() => void handlePodSubmit()}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Xác nhận Giao hàng &amp; Lưu Chữ ký POD
              </button>
            </div>
          )}
        </div>

        {/* Bottom One-Hand Thumb Navigation */}
        <div className="grid grid-cols-3 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'dms' as MobileTab, label: 'DMS & Đặt Sỉ', icon: MapPin },
            { id: 'stocktake' as MobileTab, label: 'Kiểm kho QR', icon: ScanLine },
            { id: 'pod' as MobileTab, label: 'Giao & Ký POD', icon: ClipboardCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMsg(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <CameraBarcodeScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        products={scannerProducts}
        title="Quét mã Kiểm kho di động"
        subtitle="Đưa mã vạch hoặc QR sản phẩm vào khung hình để cộng số lượng thực đếm."
        onDetected={(code, matched) => {
          setCameraOpen(false);
          void handleMobileStocktakeScan(matched?.sku || code);
        }}
      />
    </div>
  );
};
