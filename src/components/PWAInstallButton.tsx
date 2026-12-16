import React, { useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useOfflineSyncQueue } from '../utils/offlineSyncQueue';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Cài đặt ứng dụng NEXO ERP (PWA) hỗ trợ POS & Kiểm kho ngoại tuyến"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-950 ${
          compact ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Cài App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Cài đặt NEXO trên iPhone / iPad"
          className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${
            compact ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Cài trên iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Cài đặt NEXO ERP trên iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li>
                  1. Chạm biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh công cụ dưới cùng của Safari.
                </li>
                <li>
                  2. Kéo xuống và chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.
                </li>
                <li>
                  3. Nhấn <strong>Thêm</strong> để mở NEXO như ứng dụng độc lập, hỗ trợ POS &amp; Kiểm kho ngoại tuyến.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { pendingCount, syncing, lastSyncMsg, syncNow } = useOfflineSyncQueue();

  if (isOnline && pendingCount === 0 && !lastSyncMsg) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[110] flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-300/80 bg-amber-500 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      {!isOnline ? (
        <>
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Chế độ Ngoại tuyến (Offline)
            {pendingCount > 0 ? ` · ${pendingCount} giao dịch chờ đồng bộ` : ' · Đang lưu tạm cục bộ'}
          </span>
        </>
      ) : pendingCount > 0 ? (
        <>
          <span>Đã có mạng · {pendingCount} giao dịch chờ đẩy lên máy chủ</span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncNow()}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/30"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
            Đồng bộ
          </button>
        </>
      ) : (
        <span>{lastSyncMsg}</span>
      )}
    </div>
  );
};
