import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Flashlight,
  ImagePlus,
  Keyboard,
  RefreshCw,
  ScanBarcode,
  X,
  ZoomIn,
} from 'lucide-react';
import { normalizeBarcode } from '../utils/accounting';
import {
  createNativeBarcodeDetector,
  createZxingReader,
  decodeCanvasFast,
  decodeImageFile,
  type NativeBarcodeDetectorLike,
} from '../utils/barcodeDecoder';
import { useI18n } from '../i18n';

interface Props {
  title?: string;
  subtitle?: string;
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

function playScanBeep() {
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
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => {
      void ctx.close();
    }, 250);
  } catch {
    // Ignore audio errors on restricted devices
  }
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(60);
    }
  } catch {
    // Ignore vibration errors
  }
}

async function openPreferredCameraStream(facingMode: 'environment' | 'user'): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('CAMERA_UNAVAILABLE');
  }

  // Try HD rear/front stream first so tiny medicine EAN-13 bars stay razor sharp
  const candidates: MediaStreamConstraints[] = [
    {
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 },
      },
    },
    {
      audio: false,
      video: {
        facingMode,
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    },
    {
      audio: false,
      video: { facingMode },
    },
    {
      audio: false,
      video: true,
    },
  ];

  let lastError: unknown;
  for (const constraints of candidates) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const name = err instanceof Error ? err.name : '';
      // Permission denial will fail for all constraints — stop immediately
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }
  throw lastError ?? new Error('CAMERA_OPEN_FAILED');
}

export function BarcodeScannerModal({
  title,
  subtitle,
  onDetected,
  onClose,
}: Props) {
  const { tx, dir } = useI18n();
  const resolvedTitle = title || tx('قراءة باركود الدواء', 'Scan Medicine Barcode');
  const resolvedSubtitle =
    subtitle ||
    tx(
      'وجّه الكاميرا نحو الباركود على علبة الدواء، أو اختر صورة أو أدخل الرقم يدوياً',
      'Point the camera at the barcode, pick an image, or enter the code manually'
    );
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const handledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Keep latest callbacks in refs so parent re-renders NEVER restart the camera
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onDetectedRef.current = onDetected;
    onCloseRef.current = onClose;
  }, [onDetected, onClose]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [retryKey, setRetryKey] = useState(0);
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [manualCode, setManualCode] = useState('');
  const [imageStatus, setImageStatus] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [isScanningFile, setIsScanningFile] = useState(false);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const emitSuccess = useCallback(
    (rawText: string) => {
      if (handledRef.current) return;
      const clean = normalizeBarcode(rawText);
      if (!clean) return;
      handledRef.current = true;
      playScanBeep();
      stopCamera();
      onDetectedRef.current(clean);
    },
    [stopCamera]
  );

  useEffect(() => {
    let cancelled = false;
    handledRef.current = false;

    const run = async () => {
      stopCamera();
      setCameraState('starting');
      setCameraError('');
      setTorchSupported(false);
      setTorchOn(false);
      setZoomRange(null);
      setZoomLevel(1);

      let stream: MediaStream;
      try {
        stream = await openPreferredCameraStream(facingMode);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err || '');
        if (/NotAllowedError|Permission|denied/i.test(msg)) {
          setCameraError(
            tx(
              'تم رفض صلاحية الكاميرا. اسمح للتطبيق بالوصول للكاميرا من إعدادات المتصفح، أو استخدم «مسح من صورة» أو الإدخال اليدوي.',
              'Camera permission denied. Allow access in browser settings, or use "Scan image" or manual entry.'
            )
          );
        } else if (/NotFoundError|DevicesNotFound|no camera|CAMERA_UNAVAILABLE/i.test(msg)) {
          setCameraError(
            tx(
              'لم يتم العثور على كاميرا في هذا الجهاز. يمكنك اختيار صورة للباركود أو استخدام قارئ USB / الإدخال اليدوي.',
              'No camera found on this device. Choose a barcode image or use a USB scanner / manual entry.'
            )
          );
        } else {
          setCameraError(
            tx(
              'تعذر تشغيل الكاميرا حالياً (قد تكون مستخدمة بتطبيق آخر). يمكنك اختيار صورة للباركود أو إدخال الرقم مباشرة بالأسفل.',
              'Could not start camera (it may be in use). Pick an image or enter the barcode below.'
            )
          );
        }
        setCameraState('error');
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
        // Some browsers resolve play asynchronously once metadata arrives
      }

      if (cancelled) {
        stopCamera();
        return;
      }

      // Apply continuous autofocus + read torch/zoom capabilities when supported
      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
            zoom?: { min: number; max: number; step?: number };
          };
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            void track
              .applyConstraints({
                advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
          setTorchSupported(Boolean(caps.torch));
          if (caps.zoom && caps.zoom.max > caps.zoom.min) {
            const min = caps.zoom.min;
            const max = Math.min(caps.zoom.max, 4);
            const step = caps.zoom.step || 0.25;
            setZoomRange({ min, max, step });
            setZoomLevel(min);
          }
        } catch {
          // Ignore unsupported track capabilities
        }
      }

      setCameraState('active');

      // Initialize dual engine (safely filtered native BarcodeDetector + ZXing TRY_HARDER)
      const nativeDetector: NativeBarcodeDetectorLike | null = await createNativeBarcodeDetector();
      const zxingReader = createZxingReader();
      if (cancelled) return;

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let tick = 0;

      const scanFrame = async () => {
        if (cancelled || handledRef.current) return;

        const currentVideo = videoRef.current;
        if (
          currentVideo &&
          ctx &&
          currentVideo.readyState >= 2 &&
          currentVideo.videoWidth > 0 &&
          currentVideo.videoHeight > 0
        ) {
          tick++;
          const vw = currentVideo.videoWidth;
          const vh = currentVideo.videoHeight;

          // Keep frame sharp enough for 1D EAN-13 bars (up to 1280px wide) without clipping quiet zones
          const maxDim = 1280;
          const scale = Math.max(vw, vh) > maxDim ? maxDim / Math.max(vw, vh) : 1;
          const targetW = Math.max(1, Math.round(vw * scale));
          const targetH = Math.max(1, Math.round(vh * scale));

          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          // Pass A: FULL frame (never cuts off wide EAN-13/CODE_128 quiet zones)
          ctx.drawImage(currentVideo, 0, 0, targetW, targetH);
          const includeInverted = tick % 4 === 0;
          let decoded = await decodeCanvasFast(canvas, nativeDetector, zxingReader, includeInverted);

          // Pass B: every 3rd frame, scan the center horizontal band at native resolution
          // for small/distant medicine barcodes
          if (!decoded && tick % 3 === 0) {
            const sx = Math.floor(vw * 0.05);
            const sy = Math.floor(vh * 0.28);
            const sw = Math.max(1, Math.floor(vw * 0.9));
            const sh = Math.max(1, Math.floor(vh * 0.44));
            if (canvas.width !== sw || canvas.height !== sh) {
              canvas.width = sw;
              canvas.height = sh;
            }
            ctx.drawImage(currentVideo, sx, sy, sw, sh, 0, 0, sw, sh);
            decoded = await decodeCanvasFast(canvas, nativeDetector, zxingReader, false);
          }

          if (decoded && !cancelled && !handledRef.current) {
            emitSuccess(decoded);
            return;
          }
        }

        if (!cancelled && !handledRef.current) {
          scanTimerRef.current = window.setTimeout(() => {
            void scanFrame();
          }, 110);
        }
      };

      scanTimerRef.current = window.setTimeout(() => {
        void scanFrame();
      }, 150);
    };

    void run();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [facingMode, retryKey, emitSuccess, stopCamera]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stopCamera]);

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

  const handleZoomChange = async (nextZoom: number) => {
    setZoomLevel(nextZoom);
    const track = trackRef.current;
    if (!track || !zoomRange) return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: nextZoom } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore zoom constraint errors on devices that reject live updates
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsScanningFile(true);
    setImageStatus({
      kind: 'info',
      text: tx('جاري قراءة الباركود من الصورة بدقة عالية...', 'Reading barcode from image...'),
    });
    try {
      const decoded = await decodeImageFile(file);
      if (decoded) {
        setImageStatus(null);
        emitSuccess(decoded);
      } else {
        setImageStatus({
          kind: 'error',
          text: tx(
            'تعذر قراءة باركود واضح من هذه الصورة. قرّب الصورة من الباركود مع إضاءة جيدة أو أدخل الرقم يدوياً.',
            'No clear barcode found in this image. Try a closer, well-lit photo or enter it manually.'
          ),
        });
      }
    } catch {
      setImageStatus({
        kind: 'error',
        text: tx(
          'حدث خطأ أثناء معالجة الصورة. جرّب صورة أخرى أو أدخل الرقم يدوياً.',
          'Failed to process the image. Try another photo or enter the code manually.'
        ),
      });
    } finally {
      setIsScanningFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeBarcode(manualCode);
    if (!clean) return;
    emitSuccess(clean);
  };

  const handleClose = () => {
    stopCamera();
    onCloseRef.current();
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
    >
      <div className="w-full max-w-md bg-[#0C1612] border border-[#1E332B] rounded-2xl overflow-hidden my-auto shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1E332B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 text-[#34D399] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#EDF7F2] truncate">{resolvedTitle}</h2>
              <p className="text-[11px] text-[#8AA99B] truncate">{resolvedSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label={tx('إغلاق ماسح الباركود', 'Close barcode scanner')}
            onClick={handleClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A7C4B8] hover:bg-[#162720] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera viewfinder */}
        <div className="p-4 space-y-3.5">
          <div className="relative bg-[#0D1714] rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />

            {/* Purely visual guide overlay (does NOT crop the scan canvas) */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-[82%] h-[46%] rounded-2xl border-2 border-[#2DD4BF]/85 shadow-[0_0_0_9999px_rgba(13,23,20,0.38)] flex items-center justify-center">
                  <div className="w-[90%] h-0.5 bg-[#2DD4BF]/90 animate-pulse" />
                </div>
                <span className="absolute bottom-2.5 inset-x-3 text-center text-[11px] font-medium text-white/95 drop-shadow">
                  {tx(
                    'ضع الباركود أفقياً داخل الإطار مع إضاءة واضحة',
                    'Align the barcode horizontally inside the frame'
                  )}
                </span>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90 bg-[#0D1714]/90 px-4 text-center">
                <Camera className="w-7 h-7 text-[#2DD4BF] animate-pulse" />
                <span className="text-xs font-medium">{tx('جاري تشغيل الكاميرا...', 'Starting camera...')}</span>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-white bg-[#13201C] px-5 text-center">
                <CameraOff className="w-8 h-8 text-amber-300" />
                <p className="text-xs leading-relaxed text-white/90">
                  {cameraError || tx('الكاميرا غير متاحة حالياً.', 'Camera is currently unavailable.')}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryKey((k) => k + 1)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {tx('إعادة المحاولة', 'Retry')}
                </button>
              </div>
            )}
          </div>

          {cameraState === 'active' && zoomRange && (
            <div className="flex items-center gap-2.5 px-1">
              <ZoomIn className="w-4 h-4 text-[#8AA99B] shrink-0" />
              <input
                type="range"
                aria-label={tx('تكبير الكاميرا', 'Camera zoom')}
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoomLevel}
                onChange={(e) => void handleZoomChange(Number(e.target.value))}
                className="flex-1 accent-[#10B981]"
              />
              <span dir="ltr" className="text-[11px] font-mono tabular-nums text-[#8AA99B] w-8 text-end">
                {zoomLevel.toFixed(1)}x
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#08100D] text-xs font-medium text-[#EDF7F2] hover:border-[#10B981]/50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#34D399]" />
              {tx('تبديل الكاميرا', 'Switch camera')}
            </button>

            {torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer ${
                  torchOn
                    ? 'bg-amber-950/60 border-amber-500/60 text-amber-200'
                    : 'bg-[#08100D] border-[#1E332B] text-[#EDF7F2] hover:border-[#10B981]/50'
                }`}
              >
                <Flashlight className="w-4 h-4" />
                {torchOn ? tx('إطفاء الفلاش', 'Flash Off') : tx('الفلاش', 'Flash')}
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label={tx('اختيار صورة باركود', 'Choose barcode image')}
              className="hidden"
              onChange={(e) => void handleFilePick(e)}
            />
            <button
              type="button"
              disabled={isScanningFile}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-[#1E332B] bg-[#08100D] text-xs font-medium text-[#EDF7F2] hover:border-[#10B981]/50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-[#34D399]" />
              {isScanningFile ? tx('جاري التحليل...', 'Scanning...') : tx('مسح من صورة', 'Scan image')}
            </button>
          </div>

          {imageStatus && (
            <p
              role="status"
              className={`text-xs rounded-xl px-3 py-2 border ${
                imageStatus.kind === 'error'
                  ? 'text-amber-200 bg-amber-950/50 border-amber-700/60'
                  : 'text-[#6EE7B7] bg-[#10B981]/12 border-[#10B981]/35'
              }`}
            >
              {imageStatus.text}
            </p>
          )}

          <form onSubmit={handleManualSubmit} className="pt-3 border-t border-[#172821] space-y-2">
            <label
              htmlFor="manual-barcode-input"
              className="flex items-center gap-1.5 text-xs font-medium text-[#A7C4B8]"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#34D399]" />
              {tx('أو أدخل رقم الباركود / امسحه بقارئ USB', 'Or enter barcode / use USB scanner')}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                inputMode="text"
                dir="ltr"
                placeholder="621100000000"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#1E332B] bg-[#060B09] text-sm font-mono text-[#EDF7F2] text-start focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#10B981] text-[#04120C] text-xs font-bold hover:bg-[#34D399] whitespace-nowrap cursor-pointer"
              >
                {tx('اعتماد', 'Apply')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
