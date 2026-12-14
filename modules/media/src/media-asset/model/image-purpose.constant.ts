export const IMAGE_PURPOSES = ['club-cover'] as const;

// A string union (not an enum) so other modules can import it as a type and pass the literal.
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];

const STORAGE_FOLDERS: Record<ImagePurpose, string> = {
  'club-cover': 'club-covers',
};

/** The only place a storage key is built. */
export function storageKeyFor(purpose: ImagePurpose, mediaId: string): string {
  return `${STORAGE_FOLDERS[purpose]}/${mediaId}.webp`;
}
