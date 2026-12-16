export type StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  privateBucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
  forcePathStyle: boolean;
};

/** Injection token of the storage configuration. */
export const STORAGE_CONFIG = Symbol('STORAGE_CONFIG');

const REQUIRED_VARIABLES = [
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_BUCKET',
  'STORAGE_PRIVATE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'STORAGE_PUBLIC_BASE_URL',
] as const;

function required(
  env: NodeJS.ProcessEnv,
  name: (typeof REQUIRED_VARIABLES)[number],
): string {
  const value = env[name]?.trim();
  if (!value)
    throw new Error(`Missing storage configuration: ${name} is not set`);
  return value;
}

/** Reads the `STORAGE_*` variables; throws at boot naming the first one that is missing. */
export function readStorageConfig(env: NodeJS.ProcessEnv): StorageConfig {
  const [
    endpoint,
    region,
    bucket,
    privateBucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
  ] = REQUIRED_VARIABLES.map((name) => required(env, name));
  return {
    endpoint,
    region,
    bucket,
    privateBucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: publicBaseUrl.replace(/\/+$/, ''),
    forcePathStyle:
      env.STORAGE_FORCE_PATH_STYLE?.trim().toLowerCase() === 'true',
  };
}
