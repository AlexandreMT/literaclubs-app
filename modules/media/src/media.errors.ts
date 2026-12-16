export const MediaErrors = {
  IMAGE_TOO_LARGE: 'IMAGE_TOO_LARGE',
  IMAGE_INVALID_TYPE: 'IMAGE_INVALID_TYPE',
  IMAGE_NOT_LANDSCAPE: 'IMAGE_NOT_LANDSCAPE',
  DOCUMENT_TOO_LARGE: 'DOCUMENT_TOO_LARGE',
  DOCUMENT_INVALID_TYPE: 'DOCUMENT_INVALID_TYPE',
  MEDIA_NOT_FOUND: 'MEDIA_NOT_FOUND',
  MEDIA_ASSET_INVALID: 'MEDIA_ASSET_INVALID',
} as const;

const MEDIA_ERROR_CODES: readonly string[] = Object.values(MediaErrors);

export function isMediaErrorCode(code: string): boolean {
  return MEDIA_ERROR_CODES.includes(code);
}
