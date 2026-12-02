const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

export function assertLocalSeedTarget(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV === 'production') {
    throw new Error('The seed refuses to run with NODE_ENV=production');
  }
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run the seed');
  }

  let hostname: string;
  let params: URLSearchParams;
  try {
    const url = new URL(env.DATABASE_URL);
    hostname = url.hostname;
    params = url.searchParams;
  } catch {
    throw new Error('The seed refuses an unparseable DATABASE_URL');
  }

  // pg honours ?host= and ?hostaddr= over the URL host, so they could point the seed elsewhere.
  if (params.has('host') || params.has('hostaddr')) {
    throw new Error(
      'The seed refuses a DATABASE_URL with host or hostaddr query parameters',
    );
  }

  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(
      `The seed only runs against a local database, got host "${hostname}"`,
    );
  }
}
