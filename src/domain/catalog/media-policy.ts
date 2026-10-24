export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_DERIVATIVE_EDGE = 1600;
export class MediaPolicyError extends Error {
  readonly code: 'invalid_image' | 'unsupported_media_type' | 'image_too_small' | 'image_too_large';
  constructor(code: MediaPolicyError['code']) { super(code); this.code = code; }
}
export function imageFormat(mime: string, extension: string): 'jpeg' | 'png' | 'webp' {
  const format = ['jpg', 'jpeg'].includes(extension.toLowerCase()) ? 'jpeg' : extension.toLowerCase();
  if (!['jpeg', 'png', 'webp'].includes(format) || mime !== `image/${format}`) throw new MediaPolicyError('unsupported_media_type');
  return format as 'jpeg' | 'png' | 'webp';
}
export function validateImageSignature(bytes: Uint8Array, format: 'jpeg' | 'png' | 'webp') {
  const starts = (values: number[]) => values.every((value, index) => bytes[index] === value);
  const valid = format === 'jpeg' ? starts([255, 216, 255]) : format === 'png' ? starts([137, 80, 78, 71, 13, 10, 26, 10]) :
    starts([82, 73, 70, 70]) && [87, 69, 66, 80].every((value, index) => bytes[index + 8] === value);
  if (!bytes.length || !valid) throw new MediaPolicyError('invalid_image');
}
