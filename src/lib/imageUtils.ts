import { supabase } from './supabase';

export async function compressImageToDataUrl(
  file: File,
  maxDim = 800,
  quality = 0.78,
  maxLength = 650000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const compressedUrl = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

  if (compressedUrl.length > maxLength) {
    throw new Error(
      'Image is still too large after compression. Please select a smaller picture.'
    );
  }

  return compressedUrl;
}

const STORAGE_IMAGE_BUCKETS = [
  'product-images',
  'products',
  'images',
  'media',
];

async function tryUploadDataUrlToSupabaseStorage(
  dataUrl: string,
  originalFileName: string
): Promise<string | null> {
  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;

    const cleanStem = originalFileName
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'product';
    const objectPath = `catalog/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}-${cleanStem}.jpg`;

    for (const bucket of STORAGE_IMAGE_BUCKETS) {
      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(objectPath, blob, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        });

      if (!error && data?.path) {
        const { data: pubData } = supabase.storage
          .from(bucket)
          .getPublicUrl(data.path);
        const publicUrl = String(pubData?.publicUrl ?? '').trim();
        if (
          publicUrl.startsWith('https://') &&
          !publicUrl.includes('localhost')
        ) {
          return publicUrl;
        }
      }
    }
  } catch {
    // Storage bucket unavailable; fall back to compressed Data URL
  }
  return null;
}

export async function uploadProductImagePreferStorage(
  file: File,
  maxDim = 720,
  quality = 0.74,
  maxLength = 160000
): Promise<string> {
  const compressed = await compressImageToDataUrl(
    file,
    maxDim,
    quality,
    maxLength
  );
  const publicUrl = await tryUploadDataUrlToSupabaseStorage(
    compressed,
    file.name
  );
  return publicUrl || compressed;
}

