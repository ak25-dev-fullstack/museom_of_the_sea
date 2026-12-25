import { DEFAULT_AI_DAILY_LIMIT } from '../ai/dailyLimit.js';

/** Load the local env file when present; environment variables already set win. */
try {
  process.loadEnvFile();
} catch (error) {
  if (
    typeof error !== 'object' ||
    error === null ||
    !('code' in error) ||
    error.code !== 'ENOENT'
  ) {
    throw error;
  }
}

const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;

/** Environment configuration used by the server. */
export interface Env {
  NODE_ENV: (typeof NODE_ENV_VALUES)[number];
  PORT: number;
  CLIENT_ORIGIN: string;
  /** True only when `AI_FALLBACK=true`: Claude answers questions no entry covers. */
  AI_FALLBACK: boolean;
  /** Most questions sent to Claude per UTC day. */
  AI_DAILY_LIMIT: number;
  /** How many proxies are in front of the server. 0 on a laptop, usually 1 when hosted. */
  TRUST_PROXY: number;
}

function isNodeEnvironment(value: string): value is Env['NODE_ENV'] {
  return NODE_ENV_VALUES.some((candidate) => candidate === value);
}

function isValidUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const errors: Record<string, string[]> = {};
const nodeEnvValue = process.env.NODE_ENV ?? 'development';
let nodeEnv: Env['NODE_ENV'] = 'development';
const port = process.env.PORT === undefined ? 3001 : Number(process.env.PORT);
const clientOrigin = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
const aiFallbackValue = process.env.AI_FALLBACK ?? 'false';
const aiDailyLimit =
  process.env.AI_DAILY_LIMIT === undefined
    ? DEFAULT_AI_DAILY_LIMIT
    : Number(process.env.AI_DAILY_LIMIT);

const trustProxy = process.env.TRUST_PROXY === undefined ? 0 : Number(process.env.TRUST_PROXY);

if (isNodeEnvironment(nodeEnvValue)) {
  nodeEnv = nodeEnvValue;
} else {
  errors.NODE_ENV = ['Invalid enum value'];
}
if (!Number.isInteger(port) || port <= 0) {
  errors.PORT = ['Expected a positive integer'];
}
if (!isValidUrl(clientOrigin)) {
  errors.CLIENT_ORIGIN = ['Invalid URL'];
}
if (aiFallbackValue !== 'true' && aiFallbackValue !== 'false') {
  errors.AI_FALLBACK = ['Expected "true" or "false"'];
}
if (!Number.isInteger(aiDailyLimit) || aiDailyLimit < 0) {
  errors.AI_DAILY_LIMIT = ['Expected a whole number, 0 or more'];
}

if (!Number.isInteger(trustProxy) || trustProxy < 0) {
  errors.TRUST_PROXY = ['Expected a whole number, 0 or more'];
}

if (Object.keys(errors).length > 0) {
  console.error('Invalid environment variables:', errors);
  throw new Error('Invalid environment configuration. See server/.env.example.');
}

export const env: Env = {
  NODE_ENV: nodeEnv,
  PORT: port,
  CLIENT_ORIGIN: clientOrigin,
  AI_FALLBACK: aiFallbackValue === 'true',
  AI_DAILY_LIMIT: aiDailyLimit,
  TRUST_PROXY: trustProxy,
};
