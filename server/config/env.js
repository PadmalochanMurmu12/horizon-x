const path = require('path');
const dotenv = require('dotenv');

// Load server/.env reliably regardless of process cwd
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const REQUIRED_KEYS = [
  'JWT_SECRET',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'MOCK_OTP',
  'MOCK_EMAIL_OTP',
  'MOCK_PHONE_OTP',
  'DEFAULT_PASSENGER_PASSWORD'
];

const missingKeys = REQUIRED_KEYS.filter((key) => !process.env[key] || !String(process.env[key]).trim());
if (missingKeys.length > 0) {
  throw new Error(
    `Missing required environment variable(s) in server/.env: ${missingKeys.join(', ')}`
  );
}

const parseCorsOrigins = () => {
  const fromList = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const primary = (process.env.CLIENT_ORIGIN || '').trim().replace(/\/+$/, '');
  const merged = new Set([...fromList, ...(primary ? [primary] : [])]);

  if (merged.size === 0) {
    merged.add('http://localhost:5173');
  }
  return Array.from(merged);
};

module.exports = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET,
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  MOCK_OTP: String(process.env.MOCK_OTP).trim(),
  MOCK_EMAIL_OTP: String(process.env.MOCK_EMAIL_OTP).trim(),
  MOCK_PHONE_OTP: String(process.env.MOCK_PHONE_OTP).trim(),
  DEFAULT_PASSENGER_PASSWORD: process.env.DEFAULT_PASSENGER_PASSWORD,
  CLIENT_ORIGIN: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').trim().replace(/\/+$/, ''),
  CORS_ALLOWED_ORIGINS: parseCorsOrigins(),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
  DB_STORAGE: process.env.DB_STORAGE
    ? path.resolve(__dirname, '..', process.env.DB_STORAGE)
    : path.resolve(__dirname, '../database.sqlite'),
  SENTRY_DSN: process.env.SENTRY_DSN || ''
};
