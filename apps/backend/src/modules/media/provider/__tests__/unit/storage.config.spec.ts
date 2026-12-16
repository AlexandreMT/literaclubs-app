import { readStorageConfig } from '../../storage.config';

const fullEnv = (): NodeJS.ProcessEnv => ({
  STORAGE_ENDPOINT: 'http://localhost:9000',
  STORAGE_REGION: 'us-east-1',
  STORAGE_BUCKET: 'literaclubs',
  STORAGE_PRIVATE_BUCKET: 'literaclubs-private',
  STORAGE_ACCESS_KEY_ID: 'key-id',
  STORAGE_SECRET_ACCESS_KEY: 'key-secret',
  STORAGE_PUBLIC_BASE_URL: 'http://localhost:9000/literaclubs',
  STORAGE_FORCE_PATH_STYLE: 'true',
});

describe('readStorageConfig', () => {
  it('parses a full environment', () => {
    expect(readStorageConfig(fullEnv())).toEqual({
      endpoint: 'http://localhost:9000',
      region: 'us-east-1',
      bucket: 'literaclubs',
      privateBucket: 'literaclubs-private',
      accessKeyId: 'key-id',
      secretAccessKey: 'key-secret',
      publicBaseUrl: 'http://localhost:9000/literaclubs',
      forcePathStyle: true,
    });
  });

  it('defaults forcePathStyle to false when the variable is absent', () => {
    const env = fullEnv();
    delete env.STORAGE_FORCE_PATH_STYLE;
    expect(readStorageConfig(env).forcePathStyle).toBe(false);
  });

  it('throws a message naming the first missing variable', () => {
    const env = fullEnv();
    delete env.STORAGE_BUCKET;
    expect(() => readStorageConfig(env)).toThrow('STORAGE_BUCKET');
  });

  it('throws a message naming STORAGE_PRIVATE_BUCKET when it is missing', () => {
    const env = fullEnv();
    delete env.STORAGE_PRIVATE_BUCKET;
    expect(() => readStorageConfig(env)).toThrow('STORAGE_PRIVATE_BUCKET');
  });

  it('treats a blank variable as missing', () => {
    const env = { ...fullEnv(), STORAGE_ENDPOINT: '  ' };
    expect(() => readStorageConfig(env)).toThrow('STORAGE_ENDPOINT');
  });
});
