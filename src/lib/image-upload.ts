export type PreparedImage = {
  base64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
  width: number;
  height: number;
};

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const HALISI_MAX_BASE64_CHARS = 8_000_000;
const ALLOWED_UPLOAD_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function drawCenteredSquareJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  targetSize = 640,
): PreparedImage {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const side = Math.min(safeW, safeH);
  const sx = Math.floor((safeW - side) / 2);
  const sy = Math.floor((safeH - side) / 2);
  const outSize = Math.min(targetSize, side);

  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible de préparer l’image JPEG sur cet appareil.');
  }
  ctx.drawImage(source, sx, sy, side, side, 0, 0, outSize, outSize);

  let quality = 0.86;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > HALISI_MAX_BASE64_CHARS && quality > 0.4) {
    quality -= 0.15;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  const [, raw = ''] = dataUrl.split(',');
  const base64 = raw.replace(/\s+/g, '');
  if (!base64 || base64.length > HALISI_MAX_BASE64_CHARS) {
    throw new Error('L’image dépasse la limite autorisée (8 Mo Base64). Essayez une photo plus légère.');
  }

  return {
    base64,
    mimeType: 'image/jpeg',
    previewUrl: `data:image/jpeg;base64,${base64}`,
    width: outSize,
    height: outSize,
  };
}

export async function prepareImageForUpload(file: File, targetSize = 640): Promise<PreparedImage> {
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('La photo doit être inférieure à 15 Mo.');
  }
  if (file.type && !ALLOWED_UPLOAD_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Format non pris en charge. Choisissez une photo JPEG, PNG, WebP ou HEIC.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') {
    const [, raw = ''] = dataUrl.split(',');
    const base64 = raw.replace(/\s+/g, '');
    return { base64, mimeType: 'image/jpeg', previewUrl: dataUrl, width: targetSize, height: targetSize };
  }

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Format d’image non pris en charge ou fichier corrompu.'));
    img.src = dataUrl;
  });

  return drawCenteredSquareJpeg(image, image.width, image.height, targetSize);
}

export function captureVideoFrameAsPreparedImage(
  video: HTMLVideoElement,
  targetSize = 640,
): PreparedImage {
  const srcWidth = video.videoWidth || 640;
  const srcHeight = video.videoHeight || 640;
  return drawCenteredSquareJpeg(video, srcWidth, srcHeight, targetSize);
}
