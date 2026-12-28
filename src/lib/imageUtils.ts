/**
 * Utility for client-side image compression and Base64 conversion
 * Ensures profile pictures (JPG/PNG/WebP) are resized to optimal dimensions (max 256x256)
 * and compressed (~15-40KB) so they can be saved safely into Firestore database documents.
 */
export async function processAndCompressImage(file: File, maxWidth = 300, maxHeight = 400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File yang diunggah harus berupa gambar (JPG, PNG, WebP)!'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = (readerEvent) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gagal memproses gambar'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate aspect ratio crop/fit (square for avatar)
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context tidak tersedia'));
          return;
        }

        // Fill white background for transparent PNGs converted to JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        ctx.drawImage(img, 0, 0, width, height);

        // Convert to standard JPEG data URI (compact size)
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };
      img.src = readerEvent.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export interface PrintAssetImageOptions {
  maxWidth: number;
  maxHeight: number;
  preserveTransparency?: boolean;
  quality?: number;
  maxBytes?: number;
}

/**
 * Compresses school branding & print assets (Logo, TTD, Stempel, Kop Header/Footer).
 * Preserves alpha transparency (PNG/WebP) when needed for signatures, stamps, and logos.
 */
export async function processPrintAssetImage(
  file: File,
  options: PrintAssetImageOptions
): Promise<string> {
  const {
    maxWidth,
    maxHeight,
    preserveTransparency = true,
    quality = 0.88,
    maxBytes = 350000
  } = options;

  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File yang diunggah harus berupa gambar (PNG, JPG, WebP)!'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = (readerEvent) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Gagal memproses file gambar'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context tidak tersedia'));
          return;
        }

        if (!preserveTransparency) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        } else {
          ctx.clearRect(0, 0, width, height);
        }

        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = preserveTransparency
          ? canvas.toDataURL('image/webp', quality)
          : canvas.toDataURL('image/jpeg', quality);

        // Fallback to PNG if browser doesn't support WebP encoding
        if (preserveTransparency && !dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/png');
        }

        // Secondary quality step-down if still larger than maxBytes
        if (dataUrl.length > maxBytes) {
          const fallbackMime = preserveTransparency ? 'image/webp' : 'image/jpeg';
          const smaller = canvas.toDataURL(fallbackMime, 0.72);
          if (smaller.length < dataUrl.length) {
            dataUrl = smaller;
          }
        }

        if (dataUrl.length > maxBytes) {
          reject(
            new Error(
              `Ukuran gambar setelah kompresi terlalu besar (${Math.round(dataUrl.length / 1024)} KB). Gunakan gambar yang lebih ringkas.`
            )
          );
          return;
        }

        resolve(dataUrl);
      };
      img.src = readerEvent.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}
