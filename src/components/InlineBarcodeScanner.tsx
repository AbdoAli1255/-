import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Flashlight, RefreshCw } from 'lucide-react';
import { normalizeBarcode } from '../utils/accounting';
import {
  createNativeBarcodeDetector,
  createZxingReader,
  decodeCanvasFast,
  type NativeBarcodeDetectorLike,
} from '../utils/barcodeDecoder';
import { useI18n } from '../i18n';

interface Props {
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

function beep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
    setTimeout(() => void ctx.close(), 220);
  } catch {
    // Ignore audio errors
  }
}

export function InlineBarcodeScanner({ onDetected, onClose }: Props) {
  const { tx } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const timerRef = useRef<number | null>(null);
  const cooldownRef = useRef<number>(0);
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const [state, setState] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      stop();
      setState('starting');
      setErrorMsg('');

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          tx(
            'الكاميرا غير متاحة على هذا الجهاز. استخدم البحث أو زر المسح من صورة.',
            'Camera is unavailable on this device. Use search or scan from an image.'
          )
        );
        setState('error');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          },
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.name : '';
        setErrorMsg(
          msg === 'NotAllowedError'
            ? tx(
                'تم رفض صلاحية الكاميرا. اسمح بالوصول من إعدادات المتصفح.',
                'Camera permission was denied. Allow access in browser settings.'
              )
            : tx(
                'لم يُعثر على كاميرا متاحة. يمكنك المسح من صورة أو إدخال الرقم.',
                'No camera found. You can scan from an image or type the code.'
              )
        );
        setState('error');
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      try {
        await video.play();
      } catch {
        // Ignore async play resolution
      }

      if (cancelled) {
        stop();
        return;
      }

      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
          };
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            void track
              .applyConstraints({
                advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
          setTorchSupported(Boolean(caps.torch));
        } catch {
          // Ignore unsupported caps
        }
      }

      setState('active');
      const nativeDetector: NativeBarcodeDetectorLike | null = await createNativeBarcodeDetector();
      const zxing = createZxingReader();
      if (cancelled) return;

      if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let tick = 0;

      const loop = async () => {
        if (cancelled) return;
        const v = videoRef.current;
        if (v && ctx && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          const now = Date.now();
          if (now >= cooldownRef.current) {
            tick++;
            const scale = Math.max(v.videoWidth, v.videoHeight) > 1280 ? 1280 / Math.max(v.videoWidth, v.videoHeight) : 1;
            const w = Math.max(1, Math.round(v.videoWidth * scale));
            const h = Math.max(1, Math.round(v.videoHeight * scale));
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            ctx.drawImage(v, 0, 0, w, h);
            const decoded = await decodeCanvasFast(canvas, nativeDetector, zxing, tick % 4 === 0);
            if (decoded && !cancelled) {
              const clean = normalizeBarcode(decoded);
              if (clean) {
                cooldownRef.current = Date.now() + 1400;
                beep();
                onDetectedRef.current(clean);
              }
            }
          }
        }
        if (!cancelled) {
          timerRef.current = window.setTimeout(() => void loop(), 120);
        }
      };

      timerRef.current = window.setTimeout(() => void loop(), 150);
    };

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [retryKey, stop]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  return (
    <div className="relative bg-[#060B09] border border-[#1E332B] rounded-2xl overflow-hidden">
      <div className="relative h-44 sm:h-52 flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover"
        />
        {state === 'active' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-[74%] h-[54%] rounded-xl border-2 border-[#10B981]/90 shadow-[0_0_0_9999px_rgba(6,11,9,0.42)] flex items-center justify-center">
              <div className="w-[88%] h-0.5 bg-[#34D399] animate-pulse" />
            </div>
            <span className="absolute bottom-2 inset-x-3 text-center text-[11px] font-medium text-[#EDF7F2] drop-shadow">
              {tx(
                'وجّه الكاميرا نحو باركود الدواء للإضافة التلقائية',
                'Point camera at medicine barcode to add automatically'
              )}
            </span>
          </div>
        )}
        {state === 'starting' && (
          <div className="absolute inset-0 bg-[#060B09]/90 flex flex-col items-center justify-center gap-2 text-[#A7C4B8]">
            <Camera className="w-6 h-6 text-[#34D399] animate-pulse" />
            <span className="text-xs">{tx('جاري تشغيل الكاميرا...', 'Starting camera...')}</span>
          </div>
        )}
        {state === 'error' && (
          <div className="absolute inset-0 bg-[#0A1310] flex flex-col items-center justify-center gap-2 px-4 text-center">
            <CameraOff className="w-6 h-6 text-amber-300" />
            <p className="text-xs text-[#A7C4B8] max-w-sm">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-[#162720] text-[#EDF7F2] text-xs font-medium cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tx('إعادة المحاولة', 'Retry')}
            </button>
          </div>
        )}
      </div>

      <div className="px-3 py-2 bg-[#0C1612] border-t border-[#1E332B] flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#8FAEA0]">
          {state === 'active'
            ? tx('الماسح المباشر يعمل', 'Live scanner active')
            : tx('ماسح الباركود المدمج', 'Inline barcode scanner')}
        </span>
        <div className="flex items-center gap-1.5">
          {torchSupported && state === 'active' && (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              className="min-h-[34px] px-2.5 rounded-lg border border-[#1E332B] text-[11px] text-[#EDF7F2] inline-flex items-center gap-1 cursor-pointer"
            >
              <Flashlight className="w-3.5 h-3.5" />
              {torchOn ? tx('إطفاء الفلاش', 'Flash Off') : tx('فلاش', 'Flash')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stop();
              onClose();
            }}
            className="min-h-[34px] px-3 rounded-lg bg-[#162720] hover:bg-[#1E332B] text-[#EDF7F2] text-[11px] font-medium cursor-pointer"
          >
            {tx('إيقاف الكاميرا', 'Stop camera')}
          </button>
        </div>
      </div>
    </div>
  );
}
