import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPublishMediaItem,
  detectImageFromBytes,
  validateBase64ImageUpload,
} from './mediaValidation';

// Minimal valid 1x1 transparent PNG
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('accepts valid PNG magic bytes and rejects SVG/script payloads', () => {
  const pngPayload = validateBase64ImageUpload(
    `data:image/png;base64,${VALID_PNG_BASE64}`,
  );
  assert.equal(pngPayload.mimeType, 'image/png');
  assert.equal(pngPayload.extension, 'png');
  assert.ok(pngPayload.byteLength > 20);

  // Disguised SVG claiming to be image/png MUST fail magic-byte check
  const fakeSvg = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
  assert.throws(
    () => validateBase64ImageUpload(`data:image/png;base64,${fakeSvg}`),
    /Unsupported image format/,
  );

  // Oversized buffer rejected
  assert.throws(
    () =>
      validateBase64ImageUpload(
        `data:image/png;base64,${VALID_PNG_BASE64}`,
        10,
      ),
    /maximum upload size/,
  );
});

test('detectImageFromBytes recognizes JPEG and WebP headers', () => {
  const jpegBuf = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);
  assert.equal(detectImageFromBytes(jpegBuf)?.extension, 'jpg');

  const webpBuf = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
  assert.equal(detectImageFromBytes(webpBuf)?.extension, 'webp');
});

test('consent gate blocks publishing unconsented media items', () => {
  assert.equal(
    canPublishMediaItem({ consentVerified: false, isDemo: false }).allowed,
    false,
  );
  assert.equal(
    canPublishMediaItem({ consentVerified: true, isDemo: false }).allowed,
    true,
  );
});
