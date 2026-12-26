const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const app = require('../index');
const env = require('../config/env');
const { sequelize, User } = require('../models');
const { buildClientResponse } = require('../utils/itinerary.mapper');
const { generateTicketPdfBuffer } = require('../services/pdfRenderer.service');

// Minimal valid 1x1 lossless PNG binary buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('Production Bug Fixes: Passwordless Users, Flights Redirect, Stripe Replace, 2-Stop Layovers & Binary Avatar', () => {
  let testUser;
  let authHeader;

  beforeAll(async () => {
    await sequelize.sync();
    // Ensure avatarMime column exists in local SQLite schema if table predates migration
    const tableInfo = await sequelize.getQueryInterface().describeTable('Users');
    if (!tableInfo.avatarMime) {
      await sequelize.query('ALTER TABLE Users ADD COLUMN avatarMime VARCHAR(64);');
    }
    testUser = await User.create({
      firstName: 'Aarav',
      lastName: 'Sen',
      email: `avatar_test_${Date.now()}@example.com`,
      phone: `99${Math.floor(10000000 + Math.random() * 90000000)}`,
      password: null,
      gender: 'MALE',
      dob: '1994-06-15',
      nationality: 'India'
    });
    authHeader = `Bearer ${jwt.sign({ userId: testUser.id, role: 'user' }, env.JWT_SECRET, { expiresIn: '1h' })}`;
  });

  afterAll(async () => {
    if (testUser) {
      await User.destroy({ where: { id: testUser.id } });
    }
    await sequelize.close();
  });

  it('allows null password for OTP passenger accounts and safely rejects password login with 401', async () => {
    expect(testUser.password).toBeNull();

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: testUser.email, password: 'AnyPassword1' });
    expect(loginRes.statusCode).toBe(401);
  });

  it('validates profile firstName (alphabets only, max 15) and enforces OTP for email/phone changes', async () => {
    const badNameRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', authHeader)
      .send({ firstName: 'Aarav123', dob: '1994-06-15', nationality: 'India' });
    expect(badNameRes.statusCode).toBe(400);

    const tooLongRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', authHeader)
      .send({ firstName: 'ABCDEFGHIJKLMNOP', dob: '1994-06-15', nationality: 'India' });
    expect(tooLongRes.statusCode).toBe(400);

    const noOtpEmailRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', authHeader)
      .send({
        firstName: 'Aarav',
        dob: '1994-06-15',
        nationality: 'India',
        email: `changed_${Date.now()}@example.com`
      });
    expect(noOtpEmailRes.statusCode).toBe(401);

    const okUpdateRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', authHeader)
      .send({
        firstName: 'Papun',
        dob: '1995-02-20',
        nationality: 'India',
        email: testUser.email,
        phone: testUser.phone
      });
    expect(okUpdateRes.statusCode).toBe(200);
    expect(okUpdateRes.body.user.firstName).toBe('Papun');
  });

  it('stores and streams lossless binary BLOB avatar, rejects fake/invalid images, and supports removal', async () => {
    // Reject non-image content type
    const badTypeRes = await request(app)
      .put('/api/users/profile/avatar')
      .set('Authorization', authHeader)
      .set('Content-Type', 'text/plain')
      .send('not an image');
    expect(badTypeRes.statusCode).toBe(400);

    // Reject spoofed magic bytes claiming image/png
    const fakePngRes = await request(app)
      .put('/api/users/profile/avatar')
      .set('Authorization', authHeader)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('fake png bytes here 123456'));
    expect(fakePngRes.statusCode).toBe(400);

    // Upload valid PNG binary buffer
    const uploadRes = await request(app)
      .put('/api/users/profile/avatar')
      .set('Authorization', authHeader)
      .set('Content-Type', 'image/png')
      .send(TINY_PNG);
    expect(uploadRes.statusCode).toBe(200);
    expect(uploadRes.body.data.hasAvatar).toBe(true);
    expect(uploadRes.body.data.avatarMime).toBe('image/png');

    // Profile JSON excludes raw BLOB buffer and password
    const profileRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', authHeader);
    expect(profileRes.statusCode).toBe(200);
    expect(profileRes.body.password).toBeUndefined();
    expect(profileRes.body.avatar).toBeUndefined();
    expect(profileRes.body.hasAvatar).toBe(true);

    // Binary GET streams exact byte-for-byte PNG
    const getAvatarRes = await request(app)
      .get(`/api/users/${testUser.id}/avatar`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(getAvatarRes.statusCode).toBe(200);
    expect(getAvatarRes.headers['content-type']).toBe('image/png');
    expect(getAvatarRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(getAvatarRes.body, TINY_PNG)).toBe(0);

    // Delete removes BLOB cleanly
    const delRes = await request(app)
      .delete('/api/users/profile/avatar')
      .set('Authorization', authHeader);
    expect(delRes.statusCode).toBe(200);

    const missingRes = await request(app).get(`/api/users/${testUser.id}/avatar`);
    expect(missingRes.statusCode).toBe(404);
  });

  it('maps 2-stop layover itineraries with 3 segments, 2 layovers, and generates 3-leg E-Ticket PDF', async () => {
    const mkLeg = (id, fn, code, name, orig, dest, dep, arr, fare) => ({
      id,
      flightNumber: fn,
      airlineCode: code,
      airlineData: { name },
      originAirportCode: orig,
      destinationAirportCode: dest,
      scheduledDeparture: new Date(dep),
      scheduledArrival: new Date(arr),
      fares: [{ baseFare: fare, taxPercentage: 18, cabinClass: 'ECONOMY', baggageAllowance: '15 KG' }]
    });

    const threeLeg = [
      mkLeg('id1', 'AI-101', 'AI', 'Air India', 'DEL', 'BOM', '2027-01-10T06:00:00Z', '2027-01-10T08:00:00Z', 3000),
      mkLeg('id2', '6E-202', '6E', 'IndiGo', 'BOM', 'HYD', '2027-01-10T09:30:00Z', '2027-01-10T11:00:00Z', 2500),
      mkLeg('id3', 'SG-303', 'SG', 'SpiceJet', 'HYD', 'MAA', '2027-01-10T12:30:00Z', '2027-01-10T13:45:00Z', 2200)
    ];

    const mapped = buildClientResponse([], [threeLeg], { adults: 1, children: 0, infants: 0 });
    expect(mapped).toHaveLength(1);
    expect(mapped[0].stops).toBe(2);
    expect(mapped[0].layovers).toHaveLength(2);
    expect(mapped[0].layovers[0].airport).toBe('BOM');
    expect(mapped[0].layovers[1].airport).toBe('HYD');
    expect(mapped[0].pricing.baseFare).toBe(7700);

    const pdfBuf = await generateTicketPdfBuffer({
      pnr: 'TWO2ST',
      cabinClass: 'ECONOMY',
      currency: 'INR',
      totalAmount: 9336,
      fareBreakdown: { baseFare: 9086, platformFee: 250 },
      passengers: [{ firstName: 'Aarav', lastName: 'Sen', gender: 'MALE' }],
      sectors: mapped[0].segments.map((s) => ({
        origin: s.origin,
        destination: s.destination,
        airline: s.airline.name,
        airlineCode: s.airline.code,
        flightNumber: s.flightNumber,
        aircraft: s.aircraft,
        departureTime: s.departureTime.toISOString(),
        arrivalTime: s.arrivalTime.toISOString(),
        durationMinutes: s.durationMinutes
      }))
    });
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuf.subarray(pdfBuf.length - 10).toString('ascii')).toContain('%%EOF');
  });

  it('wires Flights redirect, Stripe replace(), 2-stop accordion, and ProfileModal across all 4 headers', () => {
    const myBookings = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');
    const itinerary = fs.readFileSync(path.join(__dirname, '../../client/src/pages/FlightItineraryPage.jsx'), 'utf8');
    const checkout = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');
    const landing = fs.readFileSync(path.join(__dirname, '../../client/src/pages/LandingPage.jsx'), 'utf8');

    expect(myBookings).toContain('<Link to="/"');
    expect(itinerary).toContain("navigate('/', { replace: true })");
    expect(itinerary).toContain('Total Base Fare');
    expect(itinerary).toContain('hx_itinerary_return_url');
    expect(checkout).toContain('hx_stripe_hist_len');
    expect(checkout).toContain('window.history.go(-delta)');
    expect(checkout).toContain('Leg {segIdx + 1}');

    const appFile = fs.readFileSync(path.join(__dirname, '../../client/src/App.jsx'), 'utf8');
    expect(appFile).toContain('path="/profile"');

    for (const src of [landing, itinerary, myBookings, checkout]) {
      expect(src).toContain('<UserProfileMenuButton');
    }
  });
});
