const Sentry = require('@sentry/node');

function initSentry() {
  const dsn = process.env.SENTRY_DSN;
  if (dsn) {
    Sentry.init({
      dsn,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: 1.0
    });
    console.info('[Sentry] Server monitoring initialized.');
  }
}

module.exports = { initSentry, Sentry };
