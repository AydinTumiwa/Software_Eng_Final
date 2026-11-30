// Server settings read from environment variables (or a .env file in the
// project root). See .env.example for the full list.

import path from 'node:path';

try {
  process.loadEnvFile();
} catch {
  // No .env file: use the defaults below.
}

const isProduction = process.env.NODE_ENV === 'production';

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes'].includes(value.toLowerCase());
}

const jwtSecret = process.env.JWT_SECRET ?? '';
if (isProduction && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
}

export const env = {
  isProduction,
  port: Number(process.env.PORT ?? 3001),
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  databaseFile: path.resolve(process.env.DATABASE_FILE ?? 'server/data/lab-booking.db'),
  jwtSecret: jwtSecret || 'dev-only-secret-change-me-before-deploying-0000',
  sessionHours: Number(process.env.SESSION_HOURS ?? 8),

  // HTTPS: either let the host (Render, Railway, a reverse proxy) terminate
  // TLS and set FORCE_HTTPS=true, or point these at a certificate and key.
  httpsKeyFile: process.env.HTTPS_KEY_FILE,
  httpsCertFile: process.env.HTTPS_CERT_FILE,
  forceHttps: bool(process.env.FORCE_HTTPS, isProduction),

  // Email. With no SMTP_HOST, emails are only written to the email log.
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM ?? 'AI Lab Booking <no-reply@lab.local>',
  },
  // Optional comma-separated list. When empty, every active lab assistant
  // account receives lab emails.
  labAssistantEmails: (process.env.LAB_ASSISTANT_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean),

  // AI password-help assistant on the Forgot password page. It turns on when
  // an Anthropic API key is set (ANTHROPIC_API_KEY); AI_PASSWORD_HELP=false
  // turns it off again.
  aiHelp: {
    enabled: !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) && bool(process.env.AI_PASSWORD_HELP, true),
    model: process.env.AI_MODEL || 'claude-opus-5-5',
  },

  // Demo mode shows the seeded test accounts on the sign-in page.
  demoMode: bool(process.env.DEMO_MODE, !isProduction),
  // Which accounts get a demo button, in this order (comma-separated emails;
  // an email listed twice gets one button). When empty, there is one button
  // per role: the first active account of that role by name.
  demoAccounts: [
    ...new Set(
      (process.env.DEMO_ACCOUNTS ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ],
  seedPassword: process.env.SEED_PASSWORD ?? 'Password123',
};
