import 'dotenv/config';

const isTest = process.env.NODE_ENV === 'test';
const list = (value) =>
  (value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-secret-that-is-at-least-32-characters' : ''),
  sessionHours: Number(process.env.SESSION_HOURS) || 12,
  clientOrigins: list(process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173'),
  allowedEmailDomains: list(process.env.ALLOWED_EMAIL_DOMAINS).map((d) => d.toLowerCase()),
  brevoApiKey: process.env.BREVO_API_KEY?.trim() || '',
  mailFrom: process.env.MAIL_FROM?.trim() || '',
  serveFrontend: process.env.SERVE_FRONTEND === 'true',
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};

export function assertEnv() {
  const problems = [];
  if (!env.mongoUri) problems.push('MONGODB_URI is not set');
  if (env.jwtSecret.length < 32) problems.push('JWT_SECRET must be at least 32 characters');
  if (env.jwtSecret.startsWith('replace-')) problems.push('JWT_SECRET still has its example value');
  if (problems.length) {
    throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}\nSee .env.example.`);
  }
}
