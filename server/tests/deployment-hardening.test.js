const fs = require('fs');
const path = require('path');
const request = require('supertest');

// Load env defaults before requiring server modules
const app = require('../index');
const { sequelize } = require('../models');
const { handleStripeWebhook } = require('../controllers/checkout.controller');
const {
  generateTicketPdfBuffer,
  generateBoardingPassPdfBuffer
} = require('../services/pdfRenderer.service');

describe('Pre-Deployment Hardening & Zero-Browser PDF Engine', () => {
  it('removes playwright from server/package.json and installs pdfkit', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')
    );
    expect(pkg.dependencies.playwright).toBeUndefined();
    expect(pkg.dependencies.pdfkit).toBeDefined();
  });

  it('enables trust proxy and disables x-powered-by', () => {
    expect(app.get('trust proxy')).toBe(1);
    expect(app.get('x-powered-by')).toBe(false);
  });

  it('removes hardcoded test-email wallet credit from cancellation seeder', () => {
    const seederSrc = fs.readFileSync(
      path.join(__dirname, '../utils/cancellation.seeder.js'),
      'utf8'
    );
    expect(seederSrc).not.toContain('papunmurmu2@outlook.com');
  });

  it('configures SQLite busy_timeout and WAL journal mode safely', async () => {
    await sequelize.configureSqlitePragmas();
    const [timeoutRows] = await sequelize.query('PRAGMA busy_timeout;');
    const timeoutVal = timeoutRows[0]?.timeout ?? timeoutRows[0]?.busy_timeout;
    expect(Number(timeoutVal)).toBeGreaterThanOrEqual(5000);

    const [journalRows] = await sequelize.query('PRAGMA journal_mode;');
    const mode = String(journalRows[0]?.journal_mode || '').toLowerCase();
    // File-backed DB must be WAL; in-memory DB stays 'memory'
    expect(['wal', 'memory']).toContain(mode);
  });

  it('rejects unauthenticated Stripe webhook in production when secret is missing', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const prevKey = process.env.STRIPE_SECRET_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.STRIPE_WEBHOOK_SECRET;
      delete process.env.STRIPE_SECRET_KEY;

      const req = {
        headers: {},
        body: Buffer.from(JSON.stringify({ type: 'checkout.session.completed' }))
      };
      const res = {
        statusCode: 200,
        payload: null,
        status(code) { this.statusCode = code; return this; },
        json(obj) { this.payload = obj; return this; }
      };

      await handleStripeWebhook(req, res);
      expect(res.statusCode).toBe(503);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevSecret;
      if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = prevKey;
    }
  });

  it('rejects Stripe webhook missing stripe-signature header when webhook secret is configured', async () => {
    const prevSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const prevKey = process.env.STRIPE_SECRET_KEY;
    try {
      process.env.STRIPE_SECRET_KEY = 'sk_test_fake_unit_test_key_00000000';
      process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake_unit_test_secret_00000000';

      const req = {
        headers: {},
        body: Buffer.from(JSON.stringify({
          type: 'checkout.session.completed',
          data: { object: { metadata: { pnr: 'SPOOF1' } } }
        }))
      };
      const res = {
        statusCode: 200,
        payload: null,
        status(code) { this.statusCode = code; return this; },
        json(obj) { this.payload = obj; return this; }
      };

      await handleStripeWebhook(req, res);
      expect(res.statusCode).toBe(400);
      expect(res.payload.error).toMatch(/stripe-signature/i);
    } finally {
      if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevSecret;
      if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = prevKey;
    }
  });

  it('generates valid E-Ticket PDF buffers for One-Way and Round-Trip (including SVG carrier fallback)', async () => {
    const oneWayBuf = await generateTicketPdfBuffer({
      pnr: 'TEST12',
      cabinClass: 'ECONOMY',
      currency: 'INR',
      totalAmount: 5499,
      fareBreakdown: { baseFare: 5249, platformFee: 250 },
      contactInfo: { email: 'flyer@example.com', phone: '+919876543210' },
      passengers: [{ firstName: 'Asha', lastName: 'Rao', gender: 'FEMALE', seatNumber: '12A', mealPreference: 'Vegetarian' }],
      sectors: [{
        origin: 'DEL',
        destination: 'BOM',
        originCity: 'Delhi',
        destinationCity: 'Mumbai',
        originTerminal: 'Terminal 1',
        destinationTerminal: 'Terminal 2',
        airline: 'IndiGo',
        airlineCode: '6E',
        flightNumber: '6E-204',
        departureTime: '15 Dec 2026, 08:30',
        arrivalTime: '15 Dec 2026, 10:45',
        durationMinutes: 135
      }]
    });

    expect(Buffer.isBuffer(oneWayBuf)).toBe(true);
    expect(oneWayBuf.length).toBeGreaterThan(1000);
    expect(oneWayBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(oneWayBuf.subarray(oneWayBuf.length - 10).toString('ascii')).toContain('%%EOF');

    const roundTripSvgBuf = await generateTicketPdfBuffer({
      pnr: 'RT9988',
      cabinClass: 'BUSINESS',
      currency: 'INR',
      totalAmount: 18500,
      sectors: [
        { origin: 'DEL', destination: 'IXZ', airline: 'IndiaOne Air', airlineCode: 'I7', flightNumber: 'I7-101', legLabel: 'Departure' },
        { origin: 'IXZ', destination: 'DEL', airline: 'Air India', airlineCode: 'AI', flightNumber: 'AI-402', legLabel: 'Return' }
      ],
      passengers: [{ firstName: 'Ravi', lastName: 'Kumar', gender: 'MALE' }]
    });

    expect(Buffer.isBuffer(roundTripSvgBuf)).toBe(true);
    expect(roundTripSvgBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(roundTripSvgBuf.length).toBeGreaterThan(1000);
  });

  it('generates valid Boarding Pass PDF buffers for One-Way and Round-Trip without Chromium', async () => {
    const bpBuf = await generateBoardingPassPdfBuffer({
      pnr: 'BP7788',
      passengerName: 'RAO / ASHA MS',
      cabinClass: 'ECONOMY',
      ticketNumber: '6E-1234567890',
      seqNumber: '0015',
      legs: [
        {
          legLabel: 'Departure',
          carrier: 'IndiGo',
          carrierCode: '6E',
          flightNumber: '6E-204',
          origin: 'DEL',
          destination: 'BOM',
          terminal: 'Terminal 1',
          destinationTerminal: 'Terminal 2',
          gate: '14A',
          seatNumber: '12A',
          departureDate: '15 Dec 2026',
          departureTime: '08:30',
          durationMinutes: 135
        },
        {
          legLabel: 'Return',
          carrier: 'Air India',
          carrierCode: 'AI',
          flightNumber: 'AI-805',
          origin: 'BOM',
          destination: 'DEL',
          terminal: 'Terminal 2',
          destinationTerminal: 'Terminal 3',
          gate: '42B',
          seatNumber: '18C',
          departureDate: '20 Dec 2026',
          departureTime: '19:15',
          durationMinutes: 140
        }
      ]
    });

    expect(Buffer.isBuffer(bpBuf)).toBe(true);
    expect(bpBuf.length).toBeGreaterThan(1000);
    expect(bpBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(bpBuf.subarray(bpBuf.length - 10).toString('ascii')).toContain('%%EOF');
  });

  it('returns JSON 404 from /api/test-seed and /api-docs in production mode', async () => {
    let prodApp;
    const prevEnv = process.env.NODE_ENV;
    try {
      jest.isolateModules(() => {
        process.env.NODE_ENV = 'production';
        prodApp = require('../index');
      });
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    const seedRes = await request(prodApp).get('/api/test-seed');
    expect(seedRes.statusCode).toBe(404);

    const docsRes = await request(prodApp).get('/api-docs');
    expect(docsRes.statusCode).toBe(404);
  });

  afterAll(async () => {
    await sequelize.close();
  });
});
