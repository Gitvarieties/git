import { supabase, SUPABASE_URL } from './supabase';

export const RECEIPTS_BUCKET = 'receipts';
export const MAX_RECEIPT_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB stored limit
const MAX_RAW_IMAGE_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression camera photo
export const RECEIPT_UPLOAD_ERROR_MESSAGE = 'Receipt upload failed, try again';

export type AllowedReceiptExt = 'jpg' | 'png' | 'webp' | 'pdf';

export interface PreparedReceiptPayload {
  blob: Blob;
  contentType: string;
  ext: AllowedReceiptExt;
}

export interface PreparedReceipt extends PreparedReceiptPayload {
  fileName: string;
  previewUrl: string;
  isImage: boolean;
}

const MIME_TO_EXT: Record<string, AllowedReceiptExt> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function randomSuffix(length = 8): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const bytes = new Uint8Array(Math.ceil(length / 2));
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, length);
    }
  } catch {
    // Fallback below
  }
  return Math.random().toString(36).slice(2, 2 + length);
}

function sanitizePathSegment(raw: string, fallback: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.slice(0, 80) || fallback;
}

async function compressImageToJpegBlob(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<Blob | null> {
  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode_failed'));
      el.src = tempUrl;
    });

    let { naturalWidth: width, naturalHeight: height } = img;
    if (!width || !height) return null;

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * maxDim) / width));
        width = maxDim;
      } else {
        width = Math.max(1, Math.round((width * maxDim) / height));
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality);
    });
    return blob;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export async function prepareReceiptFile(file: File): Promise<PreparedReceipt> {
  const rawName = (file.name || 'receipt').trim();
  const lowerName = rawName.toLowerCase();
  const rawMime = (file.type || '').trim().toLowerCase();

  if (
    rawMime === 'image/svg+xml' ||
    lowerName.endsWith('.svg') ||
    rawMime === 'text/html' ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm')
  ) {
    throw new Error('Please upload a JPG, PNG, WebP image or PDF receipt.');
  }

  const isPdf =
    rawMime === 'application/pdf' ||
    (lowerName.endsWith('.pdf') && (!rawMime || rawMime === 'application/octet-stream'));

  if (isPdf) {
    if (file.size === 0) {
      throw new Error('Selected receipt file is empty.');
    }
    if (file.size > MAX_RECEIPT_UPLOAD_BYTES) {
      throw new Error('PDF receipt must be 5 MB or smaller.');
    }
    return {
      blob: file,
      contentType: 'application/pdf',
      ext: 'pdf',
      fileName: rawName.slice(0, 200),
      previewUrl: '',
      isImage: false,
    };
  }

  const isImage =
    rawMime.startsWith('image/') ||
    /\.(jpe?g|png|webp|heic|heif)$/i.test(lowerName);

  if (!isImage) {
    throw new Error('Please upload a JPG, PNG, WebP image or PDF receipt.');
  }

  if (file.size === 0) {
    throw new Error('Selected receipt image is empty.');
  }

  if (file.size > MAX_RAW_IMAGE_INPUT_BYTES) {
    throw new Error('Receipt image is too large. Please upload an image under 5 MB.');
  }

  const directExt = MIME_TO_EXT[rawMime];
  const needsConversion =
    !directExt ||
    (directExt === 'png' && file.size > 1.5 * 1024 * 1024) ||
    (directExt !== 'png' && file.size > 900 * 1024);

  let finalBlob: Blob = file;
  let finalMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  let finalExt: AllowedReceiptExt | undefined = directExt;

  if (needsConversion) {
    const compressed = await compressImageToJpegBlob(file, 1600, 0.82);
    if (compressed && compressed.size > 0) {
      if (!directExt || compressed.size < file.size || file.size > MAX_RECEIPT_UPLOAD_BYTES) {
        finalBlob = compressed;
        finalMime = 'image/jpeg';
        finalExt = 'jpg';
      }
    }
  }

  if (finalBlob.size > MAX_RECEIPT_UPLOAD_BYTES) {
    const smaller = await compressImageToJpegBlob(file, 1200, 0.72);
    if (smaller && smaller.size > 0 && smaller.size <= MAX_RECEIPT_UPLOAD_BYTES) {
      finalBlob = smaller;
      finalMime = 'image/jpeg';
      finalExt = 'jpg';
    }
  }

  if (!finalExt || finalExt === 'pdf') {
    throw new Error('Unsupported image format. Please upload a JPG, PNG, WebP, or PDF receipt.');
  }

  if (finalBlob.size > MAX_RECEIPT_UPLOAD_BYTES) {
    throw new Error('Receipt image must be 5 MB or smaller. Please try a smaller screenshot.');
  }

  return {
    blob: finalBlob,
    contentType: finalMime || 'image/jpeg',
    ext: finalExt,
    fileName: rawName.slice(0, 200),
    previewUrl: URL.createObjectURL(finalBlob),
    isImage: true,
  };
}

export async function uploadOrderReceiptToStorage(params: {
  receipt: PreparedReceiptPayload;
  orderId: string;
  userId: string;
}): Promise<string> {
  const { receipt, orderId, userId } = params;
  if (!receipt.blob || receipt.blob.size === 0 || receipt.blob.size > MAX_RECEIPT_UPLOAD_BYTES) {
    throw new Error(RECEIPT_UPLOAD_ERROR_MESSAGE);
  }

  const allowedExt = MIME_TO_EXT[receipt.contentType.toLowerCase()];
  if (!allowedExt) {
    throw new Error(RECEIPT_UPLOAD_ERROR_MESSAGE);
  }

  const safeUser = sanitizePathSegment(userId, 'user');
  const safeOrder = sanitizePathSegment(orderId, 'order');
  const objectPath = `${safeUser}/${safeOrder}-${Date.now()}-${randomSuffix(8)}.${allowedExt}`;

  try {
    const { data, error } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .upload(objectPath, receipt.blob, {
        contentType: receipt.contentType === 'image/jpg' ? 'image/jpeg' : receipt.contentType,
        cacheControl: '31536000',
        upsert: false,
      });

    if (error || !data?.path) {
      console.error('Receipt upload to Supabase Storage failed:', error);
      throw new Error(RECEIPT_UPLOAD_ERROR_MESSAGE);
    }

    const { data: pubData } = supabase.storage
      .from(RECEIPTS_BUCKET)
      .getPublicUrl(data.path);

    const publicUrl = String(pubData?.publicUrl ?? '').trim();
    const safeUrl = getSafeReceiptUrl(publicUrl);
    if (!safeUrl.startsWith('https://') || safeUrl.includes('localhost')) {
      console.error('Invalid public receipt URL returned by Supabase Storage.');
      throw new Error(RECEIPT_UPLOAD_ERROR_MESSAGE);
    }

    return safeUrl;
  } catch (err) {
    if (err instanceof Error && err.message === RECEIPT_UPLOAD_ERROR_MESSAGE) {
      throw err;
    }
    console.error('Unexpected error uploading payment receipt:', err);
    throw new Error(RECEIPT_UPLOAD_ERROR_MESSAGE);
  }
}

export function getSafeReceiptUrl(raw: string | null | undefined): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';

  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i.test(value)) {
    return value;
  }
  if (/^data:application\/pdf;base64,[a-zA-Z0-9+/=\s]+$/i.test(value)) {
    return value;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or relative URLs
  }

  return '';
}

export function isReceiptPdfUrl(safeUrl: string, fileName?: string): boolean {
  if (!safeUrl) return false;
  if (/^data:application\/pdf;/i.test(safeUrl)) return true;
  try {
    if (safeUrl.startsWith('https://')) {
      const parsed = new URL(safeUrl);
      if (parsed.pathname.toLowerCase().endsWith('.pdf')) return true;
    }
  } catch {
    // ignore
  }
  return String(fileName ?? '').trim().toLowerCase().endsWith('.pdf');
}

export function isReceiptImageUrl(safeUrl: string, fileName?: string): boolean {
  if (!safeUrl) return false;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);/i.test(safeUrl)) return true;
  if (isReceiptPdfUrl(safeUrl, fileName)) return false;
  return safeUrl.startsWith('https://');
}

export function isEmbeddableReceiptPdfUrl(safeUrl: string): boolean {
  if (!safeUrl) return false;
  if (/^data:application\/pdf;base64,/i.test(safeUrl)) return true;
  const base = SUPABASE_URL.replace(/\/+$/, '');
  return safeUrl.startsWith(`${base}/storage/v1/object/public/${RECEIPTS_BUCKET}/`);
}

export function deriveReceiptFileName(
  safeUrl: string,
  storedName?: string,
  orderNumber?: string
): string {
  const cleanStored = String(storedName ?? '').trim();
  if (cleanStored) return cleanStored;
  if (safeUrl.startsWith('https://')) {
    try {
      const parsed = new URL(safeUrl);
      const last = parsed.pathname.split('/').pop();
      if (last) return decodeURIComponent(last);
    } catch {
      // ignore
    }
  }
  const fallbackBase = String(orderNumber ?? 'order').trim() || 'order';
  return isReceiptPdfUrl(safeUrl)
    ? `${fallbackBase}-receipt.pdf`
    : `${fallbackBase}-receipt.jpg`;
}
