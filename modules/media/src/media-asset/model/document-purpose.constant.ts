export const DOCUMENT_PURPOSES = ['club-reading-material'] as const;

// A string union (not an enum) so other modules can import it as a type and pass the literal.
export type DocumentPurpose = (typeof DOCUMENT_PURPOSES)[number];

export type DocumentExtension = 'pdf' | 'jpg' | 'png';

const DOCUMENT_STORAGE_FOLDERS: Record<DocumentPurpose, string> = {
  'club-reading-material': 'club-reading-materials',
};

/** The only place a document storage key is built. */
export function documentStorageKeyFor(purpose: DocumentPurpose, mediaId: string, extension: DocumentExtension): string {
  return `${DOCUMENT_STORAGE_FOLDERS[purpose]}/${mediaId}.${extension}`;
}
