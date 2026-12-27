import {
  AztecCodeReader,
  BarcodeFormat,
  BinaryBitmap,
  DataMatrixReader,
  DecodeHintType,
  EAN13Reader,
  GlobalHistogramBinarizer,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  MultiFormatOneDReader,
  PDF417Reader,
  QRCodeReader,
} from '@zxing/library';

interface DetectedBarcodeLike {
  rawValue: string;
}

export interface NativeBarcodeDetectorLike {
  detect(source: HTMLCanvasElement | HTMLVideoElement | ImageBitmap): Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats: string[] }): NativeBarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

const DESIRED_NATIVE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'codabar',
  'itf',
  'data_matrix',
  'qr_code',
  'aztec',
  'pdf417',
];

interface SimpleReader {
  decode(image: BinaryBitmap, hints?: Map<DecodeHintType, unknown>): { getText(): string };
  reset(): void;
}

export interface PharmacyZxingEngine {
  readers: SimpleReader[];
  hints: Map<DecodeHintType, unknown>;
}

export async function createNativeBarcodeDetector(): Promise<NativeBarcodeDetectorLike | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  if (!Ctor) return null;

  try {
    let formats = DESIRED_NATIVE_FORMATS;
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats();
      if (!Array.isArray(supported) || supported.length === 0) {
        return null;
      }
      formats = DESIRED_NATIVE_FORMATS.filter((f) => supported.includes(f));
      if (formats.length === 0) return null;
    }
    return new Ctor({ formats });
  } catch {
    return null;
  }
}

export function createZxingReader(): PharmacyZxingEngine {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);

  const oneDHints = new Map<DecodeHintType, unknown>();
  oneDHints.set(DecodeHintType.TRY_HARDER, true);
  oneDHints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.CODE_93,
    BarcodeFormat.CODABAR,
    BarcodeFormat.ITF,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.RSS_14,
  ]);

  // Individual readers avoid @zxing/library v0.23 MultiFormatReader's
  // spurious `console.warn('non-ReaderException')` spam on every miss,
  // and prioritizing EAN13Reader keeps full 13-digit leading zeros intact.
  const readers: SimpleReader[] = [
    new EAN13Reader(),
    new MultiFormatOneDReader(oneDHints),
    new DataMatrixReader(),
    new QRCodeReader(),
    new AztecCodeReader(),
    new PDF417Reader(),
  ];

  return { readers, hints };
}

function runReadersOnBitmap(engine: PharmacyZxingEngine, bitmap: BinaryBitmap): string | null {
  for (const reader of engine.readers) {
    try {
      const result = reader.decode(bitmap, engine.hints);
      const text = result?.getText();
      if (text && text.trim().length > 0) {
        return text;
      }
    } catch {
      // Expected on frame miss — keep trying remaining formats silently
    } finally {
      try {
        reader.reset();
      } catch {
        // Ignore reset errors
      }
    }
  }
  return null;
}

function tryZxingDecode(
  engine: PharmacyZxingEngine,
  canvas: HTMLCanvasElement
): string | null {
  try {
    const source = new HTMLCanvasElementLuminanceSource(canvas);

    // 1. GlobalHistogramBinarizer excels on 1D barcodes (EAN-13 / CODE_128) under glare or shadows
    const globalHit = runReadersOnBitmap(engine, new BinaryBitmap(new GlobalHistogramBinarizer(source)));
    if (globalHit) return globalHit;

    // 2. HybridBinarizer excels on 2D codes (DataMatrix / QR) and uneven lighting
    const hybridHit = runReadersOnBitmap(engine, new BinaryBitmap(new HybridBinarizer(source)));
    if (hybridHit) return hybridHit;
  } catch {
    // Ignore canvas luminance creation errors
  }
  return null;
}

function invertCanvas(src: HTMLCanvasElement, padRatio = 0.08): HTMLCanvasElement {
  const padX = padRatio > 0 ? Math.max(16, Math.round(src.width * padRatio)) : 0;
  const padY = padRatio > 0 ? Math.max(16, Math.round(src.height * padRatio)) : 0;
  const dst = document.createElement('canvas');
  dst.width = src.width + padX * 2;
  dst.height = src.height + padY * 2;
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.drawImage(src, padX, padY);
  const imageData = ctx.getImageData(0, 0, dst.width, dst.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i];
    data[i + 1] = 255 - data[i + 1];
    data[i + 2] = 255 - data[i + 2];
  }
  ctx.putImageData(imageData, 0, 0);
  return dst;
}

async function decodeSingleCanvas(
  canvas: HTMLCanvasElement,
  nativeDetector: NativeBarcodeDetectorLike | null,
  zxingEngine: PharmacyZxingEngine
): Promise<string | null> {
  if (nativeDetector) {
    try {
      const barcodes = await nativeDetector.detect(canvas);
      const hit = barcodes.find((b) => b.rawValue && b.rawValue.trim().length > 0);
      if (hit) return hit.rawValue;
    } catch {
      // Fall through to ZXing JS
    }
  }
  return tryZxingDecode(zxingEngine, canvas);
}

export async function decodeCanvasFast(
  canvas: HTMLCanvasElement,
  nativeDetector: NativeBarcodeDetectorLike | null,
  zxingEngine: PharmacyZxingEngine,
  includeInverted = false
): Promise<string | null> {
  if (canvas.width < 16 || canvas.height < 16) return null;

  const directHit = await decodeSingleCanvas(canvas, nativeDetector, zxingEngine);
  if (directHit) return directHit;

  if (includeInverted) {
    // Pixel inversion with white quiet zones decodes white-on-black labels
    // cleanly across both native BarcodeDetector and ZXing (unlike InvertedLuminanceSource)
    const inverted = invertCanvas(canvas, 0.06);
    return decodeSingleCanvas(inverted, nativeDetector, zxingEngine);
  }

  return null;
}

function rotateCanvas(src: HTMLCanvasElement, degrees: 90 | 180 | 270): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  if (degrees === 180) {
    dst.width = src.width;
    dst.height = src.height;
    ctx.translate(dst.width, dst.height);
    ctx.rotate(Math.PI);
  } else {
    dst.width = src.height;
    dst.height = src.width;
    if (degrees === 90) {
      ctx.translate(dst.width, 0);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(0, dst.height);
      ctx.rotate(-Math.PI / 2);
    }
  }
  ctx.drawImage(src, 0, 0);
  return dst;
}

function contrastStretchCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  dst.width = src.width;
  dst.height = src.height;
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  ctx.drawImage(src, 0, 0);
  const imageData = ctx.getImageData(0, 0, dst.width, dst.height);
  const data = imageData.data;

  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }

  const range = Math.max(1, max - min);
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    const stretched = Math.max(0, Math.min(255, Math.round(((lum - min) * 255) / range)));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }

  ctx.putImageData(imageData, 0, 0);
  return dst;
}

function cropRegionCanvas(
  src: HTMLCanvasElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  scale = 1
): HTMLCanvasElement {
  const sx = Math.max(0, Math.floor(src.width * rx));
  const sy = Math.max(0, Math.floor(src.height * ry));
  const sw = Math.max(1, Math.min(src.width - sx, Math.floor(src.width * rw)));
  const sh = Math.max(1, Math.min(src.height - sy, Math.floor(src.height * rh)));
  const dst = document.createElement('canvas');
  dst.width = Math.round(sw * scale);
  dst.height = Math.round(sh * scale);
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, dst.width, dst.height);
  return dst;
}

function scaleImageToCanvas(img: HTMLImageElement | ImageBitmap, maxEdge = 1600): HTMLCanvasElement {
  const origW = img.width;
  const origH = img.height;
  const largest = Math.max(origW, origH);
  const ratio = largest > maxEdge ? maxEdge / largest : 1;
  const width = Math.max(1, Math.round(origW * ratio));
  const height = Math.max(1, Math.round(origH * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
  }
  return canvas;
}

function addWhitePadding(src: HTMLCanvasElement, padRatio = 0.08): HTMLCanvasElement {
  const padX = Math.max(16, Math.round(src.width * padRatio));
  const padY = Math.max(16, Math.round(src.height * padRatio));
  const dst = document.createElement('canvas');
  dst.width = src.width + padX * 2;
  dst.height = src.height + padY * 2;
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  if (!ctx) return src;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dst.width, dst.height);
  ctx.drawImage(src, padX, padY);
  return dst;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    img.src = url;
  });
}

export async function decodeImageFile(file: File): Promise<string | null> {
  const [nativeDetector, zxingEngine] = await Promise.all([
    createNativeBarcodeDetector(),
    Promise.resolve(createZxingReader()),
  ]);

  let source: HTMLImageElement | ImageBitmap;
  try {
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } else {
      source = await loadImageElement(file);
    }
  } catch {
    source = await loadImageElement(file);
  }

  try {
    const base = scaleImageToCanvas(source, 1600);
    const padded = addWhitePadding(base, 0.08);

    // 1. Direct pass on padded image (fixes tight screenshots missing quiet zones!)
    const hit1 = await decodeCanvasFast(padded, nativeDetector, zxingEngine, false);
    if (hit1) return hit1;

    // 2. Pixel-inverted pass with white quiet zones (decodes white-on-black medicine labels in ~2ms!)
    const invertedBase = invertCanvas(base, 0.08);
    const hitInv = await decodeCanvasFast(invertedBase, nativeDetector, zxingEngine, false);
    if (hitInv) return hitInv;

    // 3. Direct pass on unpadded image
    const hit2 = await decodeCanvasFast(base, nativeDetector, zxingEngine, false);
    if (hit2) return hit2;

    // 4. Contrast-stretched grayscale pass (fixes dim/glare medicine box photos)
    const highContrast = contrastStretchCanvas(padded);
    const hit3 = await decodeCanvasFast(highContrast, nativeDetector, zxingEngine, false);
    if (hit3) return hit3;

    // 5. Center horizontal band & center zoom crops (for barcodes photographed far away)
    const band = cropRegionCanvas(base, 0.05, 0.25, 0.9, 0.5, 1.5);
    const hit4 = await decodeCanvasFast(band, nativeDetector, zxingEngine, true);
    if (hit4) return hit4;

    const centerZoom = cropRegionCanvas(base, 0.2, 0.2, 0.6, 0.6, 2);
    const hit5 = await decodeCanvasFast(centerZoom, nativeDetector, zxingEngine, true);
    if (hit5) return hit5;

    // 6. Try rotations (90°, 270°, 180°) for vertical or upside-down barcodes
    for (const deg of [90, 270, 180] as const) {
      const rotated = rotateCanvas(padded, deg);
      const hitRot = await decodeCanvasFast(rotated, nativeDetector, zxingEngine, false);
      if (hitRot) return hitRot;
      const rotatedInv = rotateCanvas(invertedBase, deg);
      const hitRotInv = await decodeCanvasFast(rotatedInv, nativeDetector, zxingEngine, false);
      if (hitRotInv) return hitRotInv;
    }

    // 7. Smaller downscaled copy (helps some very dense/large phone photos)
    if (Math.max(base.width, base.height) > 900) {
      const small = scaleImageToCanvas(source, 850);
      const smallPadded = addWhitePadding(small, 0.1);
      const hitSmall = await decodeCanvasFast(smallPadded, nativeDetector, zxingEngine, true);
      if (hitSmall) return hitSmall;
    }

    return null;
  } finally {
    if ('close' in source && typeof source.close === 'function') {
      source.close();
    }
  }
}
