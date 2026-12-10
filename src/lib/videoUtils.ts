import { supabase } from './supabase';

export const MAX_PRODUCT_VIDEO_BYTES = 20 * 1024 * 1024; // 20MB
export const MAX_PRODUCT_VIDEO_SECONDS = 30;
export const VIDEO_STORAGE_PREFIX = '__video__:';

export type VideoProvider = 'mp4' | 'youtube' | 'tiktok' | 'instagram' | 'link';

export interface ParsedProductVideo {
  provider: VideoProvider;
  embedUrl: string;
  originalUrl: string;
  isDirectVideo: boolean;
}

export function isDirectVideoUrl(url: string): boolean {
  const clean = url.trim();
  if (!clean) return false;
  if (/^data:video\//i.test(clean)) return true;
  if (/^blob:/i.test(clean)) return true;
  if (/\/storage\/v1\/object\/public\/.*\.(mp4|mov|webm)(\?.*)?$/i.test(clean)) {
    return true;
  }
  return /\.(mp4|m4v|webm|mov)(\?.*)?$/i.test(clean);
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{6,20}$/.test(vParam)) {
        return vParam;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        ['shorts', 'embed', 'live', 'v'].includes(parts[0].toLowerCase()) &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractTikTokVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (!host.endsWith('tiktok.com')) return null;
    const match = parsed.pathname.match(/\/video\/(\d+)/i);
    if (match?.[1]) return match[1];
    const embedMatch = parsed.pathname.match(/\/embed\/v2\/(\d+)/i);
    if (embedMatch?.[1]) return embedMatch[1];
  } catch {
    return null;
  }
  return null;
}

export function extractInstagramEmbedPath(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'instagram.com' && host !== 'instagr.am') return null;
    const match = parsed.pathname.match(/^\/(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/i);
    if (!match) return null;
    const kind = match[1].toLowerCase() === 'reels' ? 'reel' : match[1].toLowerCase();
    const code = match[2];
    return `https://www.instagram.com/${kind}/${code}/embed`;
  } catch {
    return null;
  }
}

export function parseProductVideo(rawUrl?: string | null): ParsedProductVideo | null {
  const clean = String(rawUrl ?? '').trim();
  if (!clean) return null;

  if (isDirectVideoUrl(clean)) {
    return {
      provider: 'mp4',
      embedUrl: clean,
      originalUrl: clean,
      isDirectVideo: true,
    };
  }

  const ytId = extractYouTubeVideoId(clean);
  if (ytId) {
    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&playsinline=1`,
      originalUrl: clean,
      isDirectVideo: false,
    };
  }

  const tikTokId = extractTikTokVideoId(clean);
  if (tikTokId) {
    return {
      provider: 'tiktok',
      embedUrl: `https://www.tiktok.com/embed/v2/${tikTokId}`,
      originalUrl: clean,
      isDirectVideo: false,
    };
  }

  const igEmbed = extractInstagramEmbedPath(clean);
  if (igEmbed) {
    return {
      provider: 'instagram',
      embedUrl: igEmbed,
      originalUrl: clean,
      isDirectVideo: false,
    };
  }

  if (/^https?:\/\//i.test(clean)) {
    return {
      provider: 'link',
      embedUrl: clean,
      originalUrl: clean,
      isDirectVideo: false,
    };
  }

  return null;
}

export function validateVideoLinkInput(rawUrl: string): {
  valid: boolean;
  normalizedUrl: string;
  warning?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }
  if (isDirectVideoUrl(trimmed)) {
    return { valid: true, normalizedUrl: trimmed };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Please enter a valid YouTube, TikTok, Instagram, or MP4 video link (starting with https://).',
    };
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Video link must start with https://',
    };
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const isYt =
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com';
  const isTt = host.endsWith('tiktok.com');
  const isIg = host === 'instagram.com' || host === 'instagr.am';

  if (!isYt && !isTt && !isIg) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Please paste a YouTube, TikTok, or Instagram video link, or upload an MP4 file.',
    };
  }

  if (isTt && !extractTikTokVideoId(trimmed)) {
    return {
      valid: true,
      normalizedUrl: trimmed,
      warning:
        'Short TikTok links may not play inline. For best playback, copy the full TikTok link containing /video/...',
    };
  }

  return { valid: true, normalizedUrl: trimmed };
}

export async function readVideoDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      resolve(0);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';

    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      video.removeAttribute('src');
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out while checking video duration.'));
    }, 8000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      resolve(dur);
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Could not read MP4 video file. Please try another MP4 file.'));
    };

    video.src = objectUrl;
  });
}

async function tryUploadVideoToSupabaseStorage(file: File): Promise<string | null> {
  const candidateBuckets = ['product-videos', 'videos', 'products', 'media'];
  const ext = file.name.toLowerCase().endsWith('.mp4') ? 'mp4' : 'mp4';
  const objectPath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;

  for (const bucket of candidateBuckets) {
    try {
      const { error } = await supabase.storage
        .from(bucket)
        .upload(objectPath, file, {
          contentType: 'video/mp4',
          upsert: false,
        });
      if (!error) {
        const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Try next candidate bucket
    }
  }
  return null;
}

export async function prepareProductVideoUpload(file: File): Promise<string> {
  const isMp4 =
    file.type === 'video/mp4' || /\.mp4$/i.test(file.name);
  if (!isMp4) {
    throw new Error('Please upload an MP4 video file (.mp4).');
  }

  if (file.size > MAX_PRODUCT_VIDEO_BYTES) {
    throw new Error(
      'Video file is larger than 20MB. Please choose a video up to 20MB.'
    );
  }

  const durationSeconds = await readVideoDurationSeconds(file);
  if (durationSeconds > MAX_PRODUCT_VIDEO_SECONDS + 0.5) {
    throw new Error(
      `Video is ${Math.ceil(durationSeconds)} seconds long. Maximum length is 30 seconds.`
    );
  }

  // 1. Try direct upload to Supabase Storage if a public bucket exists
  const storageUrl = await tryUploadVideoToSupabaseStorage(file);
  if (storageUrl) {
    return storageUrl;
  }

  // 2. Fallback: encode MP4 cleanly to Data URL so it persists inside Supabase products row
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read MP4 video file.'));
    reader.readAsDataURL(file);
  });

  if (!dataUrl.startsWith('data:video/')) {
    return dataUrl.replace(/^data:[^;]*;/, 'data:video/mp4;');
  }
  return dataUrl;
}
