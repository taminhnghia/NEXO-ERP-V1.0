import { useEffect, useRef } from 'react';

/**
 * Plays a distinct Web Audio feedback beep and triggers mobile haptic vibration.
 */
export function playScanFeedbackTone(kind: 'ok' | 'err', soundEnabled = true) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'ok' ? 45 : [60, 40, 80]);
    }
  } catch {
    // Ignore vibration errors on unsupported devices
  }

  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, ctx.currentTime);
      osc.frequency.setValueAtTime(1480, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.13);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.setValueAtTime(210, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 320);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

interface UseHardwareBarcodeScannerOptions {
  enabled: boolean;
  onScan: (code: string) => void;
  minLength?: number;
  maxIntervalMs?: number;
}

/**
 * Global USB / Bluetooth HID keyboard-wedge Barcode & QR scanner listener.
 * Captures rapid keystroke bursts (< 70ms per key) ending with Enter even when focus is not
 * inside the scanner input, while staying out of the way of regular typing in form inputs.
 */
export function useHardwareBarcodeScanner({
  enabled,
  onScan,
  minLength = 3,
  maxIntervalMs = 70,
}: UseHardwareBarcodeScannerOptions) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    let buffer = '';
    let lastKeyTime = 0;

    const resetBuffer = () => {
      buffer = '';
      lastKeyTime = 0;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      const isBarcodeInput = target?.dataset?.barcodeInput === 'true';

      // If user is typing inside an unrelated input/textarea/select/contentEditable, let them type normally.
      // If focus IS inside the dedicated barcode input, its own form onSubmit handles Enter cleanly.
      if (isBarcodeInput) {
        resetBuffer();
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        resetBuffer();
        return;
      }

      const now = Date.now();
      if (lastKeyTime > 0 && now - lastKeyTime > maxIntervalMs) {
        buffer = '';
      }

      if (event.key === 'Enter' || event.key === 'Tab') {
        const scanned = buffer.trim();
        if (scanned.length >= minLength && lastKeyTime > 0 && now - lastKeyTime <= maxIntervalMs * 2) {
          event.preventDefault();
          event.stopPropagation();
          resetBuffer();
          onScanRef.current(scanned);
        } else {
          resetBuffer();
        }
        return;
      }

      if (event.key.length === 1) {
        buffer += event.key;
        lastKeyTime = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [enabled, minLength, maxIntervalMs]);
}
