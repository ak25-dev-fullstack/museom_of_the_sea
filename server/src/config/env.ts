import { DEFAULT_VOICE_DAILY_CHARACTERS } from '../ai/aiVoice.js';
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
  /** True only when `AI_VOICE=true`: ElevenLabs speaks the replies that have no recording. */
  AI_VOICE: boolean;
  /** Empty when it is not set. Needed for AI_VOICE. */
  ELEVENLABS_API_KEY: string;
  /** Most characters spoken per UTC day. */
  AI_VOICE_DAILY_CHARACTERS: number;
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
const aiVoiceValue = process.env.AI_VOICE ?? 'false';
const elevenLabsKey = process.env.ELEVENLABS_API_KEY?.trim() ?? '';
const voiceDailyCharacters =
  process.env.AI_VOICE_DAILY_CHARACTERS === undefined
    ? DEFAULT_VOICE_DAILY_CHARACTERS
    : Number(process.env.AI_VOICE_DAILY_CHARACTERS);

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
if (aiVoiceValue !== 'true' && aiVoiceValue !== 'false') {
  errors.AI_VOICE = ['Expected "true" or "false"'];
}
if (aiVoiceValue === 'true' && elevenLabsKey === '') {
  errors.ELEVENLABS_API_KEY = ['Needed when AI_VOICE=true'];
}
if (!Number.isInteger(voiceDailyCharacters) || voiceDailyCharacters < 0) {
  errors.AI_VOICE_DAILY_CHARACTERS = ['Expected a whole number, 0 or more'];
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
  AI_VOICE: aiVoiceValue === 'true',
  ELEVENLABS_API_KEY: elevenLabsKey,
  AI_VOICE_DAILY_CHARACTERS: voiceDailyCharacters,
  TRUST_PROXY: trustProxy,
};
