export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ValidatedImagePayload {
  mimeType: AllowedImageMime;
  extension: 'jpg' | 'png' | 'webp';
  buffer: Buffer;
  byteLength: number;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Inspects binary magic bytes to verify genuine JPEG, PNG, or WebP images.
 * Rejects SVG, HTML, scripts, and disguised payloads regardless of claimed MIME type.
 */
export function detectImageFromBytes(
  buffer: Buffer,
): { mimeType: AllowedImageMime; extension: 'jpg' | 'png' | 'webp' } | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Parses and validates a base64 data URL image payload on the server.
 */
export function validateBase64ImageUpload(
  dataUrl: string,
  maxBytes: number = MAX_IMAGE_BYTES,
): ValidatedImagePayload {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('Please upload a valid JPEG, PNG, or WebP image file.');
  }

  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Malformed image upload payload.');
  }

  const header = dataUrl.slice(0, commaIdx);
  if (!header.includes(';base64')) {
    throw new Error('Image upload must be base64-encoded.');
  }

  const base64Body = dataUrl.slice(commaIdx + 1).trim();
  if (base64Body.length === 0) {
    throw new Error('Image file is empty.');
  }

  // Quick length guard before allocating full buffer
  const estimatedBytes = Math.ceil((base64Body.length * 3) / 4);
  if (estimatedBytes > maxBytes + 1024) {
    throw new Error('Image exceeds the 5 MB maximum upload size.');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length > maxBytes) {
    throw new Error('Image exceeds the 5 MB maximum upload size.');
  }

  const detected = detectImageFromBytes(buffer);
  if (!detected) {
    throw new Error(
      'Unsupported image format. Only genuine JPEG, PNG, and WebP photos are allowed.',
    );
  }

  return {
    ...detected,
    buffer,
    byteLength: buffer.length,
  };
}

/**
 * Checks whether a media item is eligible to be published publicly under Q02 & P16 rules.
 */
export function canPublishMediaItem(item: {
  consentVerified: boolean;
  isDemo: boolean;
}): { allowed: boolean; reason?: string } {
  if (!item.consentVerified) {
    return {
      allowed: false,
      reason:
        'Media consent must be verified before publishing photos publicly (Q02 / P16).',
    };
  }
  return { allowed: true };
}
