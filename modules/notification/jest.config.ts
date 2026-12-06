import type { Config } from 'jest';

const config: Config = {
  verbose: true,
  preset: 'ts-jest',
  testMatch: ['**/__tests__/unit/**/*.test.ts'],
  passWithNoTests: true,
};

export default config;
