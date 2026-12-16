import type { DocumentExtension } from './document-purpose.constant';

export type DocumentType = {
  extension: DocumentExtension;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
};

const SIGNATURES: readonly { magic: readonly number[]; type: DocumentType }[] = [
  { magic: [0x25, 0x50, 0x44, 0x46, 0x2d], type: { extension: 'pdf', mimeType: 'application/pdf' } },
  { magic: [0xff, 0xd8, 0xff], type: { extension: 'jpg', mimeType: 'image/jpeg' } },
  {
    magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    type: { extension: 'png', mimeType: 'image/png' },
  },
];

/** Identifies an accepted document by its leading bytes only; the declared type or file name is never trusted. */
export function detectDocumentType(bytes: Uint8Array): DocumentType | null {
  const found = SIGNATURES.find(({ magic }) => magic.every((value, index) => bytes[index] === value));
  return found ? found.type : null;
}
