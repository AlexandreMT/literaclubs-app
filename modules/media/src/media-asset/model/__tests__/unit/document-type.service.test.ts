import { detectDocumentType } from '../../document-type.service';
import { documentStorageKeyFor } from '../../document-purpose.constant';

describe('detectDocumentType', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);

  test('detects a PDF by its header', () => {
    expect(detectDocumentType(new TextEncoder().encode('%PDF-1.7 rest'))).toEqual({
      extension: 'pdf',
      mimeType: 'application/pdf',
    });
  });

  test('detects a JPEG by its header', () => {
    expect(detectDocumentType(bytes(0xff, 0xd8, 0xff, 0xe0, 0x00))).toEqual({
      extension: 'jpg',
      mimeType: 'image/jpeg',
    });
  });

  test('detects a PNG by its header', () => {
    expect(detectDocumentType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00))).toEqual({
      extension: 'png',
      mimeType: 'image/png',
    });
  });

  test.each([
    ['a GIF', new TextEncoder().encode('GIF89a....')],
    ['html', new TextEncoder().encode('<html></html>')],
    ['empty bytes', new Uint8Array(0)],
    ['a truncated PNG header', bytes(0x89, 0x50, 0x4e, 0x47)],
  ])('%s is not a document', (_name, input) => expect(detectDocumentType(input)).toBeNull());
});

describe('documentStorageKeyFor', () => {
  test('builds the key from purpose folder, media id and extension', () => {
    expect(documentStorageKeyFor('club-reading-material', 'abc', 'pdf')).toBe('club-reading-materials/abc.pdf');
  });
});
