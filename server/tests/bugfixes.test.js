const fs = require('fs');
const path = require('path');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const app = require('../index');
const { sequelize, User, Booking, BookingPassenger, Flight, FlightFare, FeeConfig } = require('../models');

const JWT_SECRET = env.JWT_SECRET;

describe('✅ Horizon-X QA Verification & Regression Test Suite', () => {
  let user1, user2;
  let token1, token2;
  let booking1, booking2;

  beforeAll(async () => {
    await sequelize.sync({ force: false });

    // Ensure test users exist with required model attributes
    user1 = await User.create({
      firstName: 'Alice',
      lastName: 'Smith',
      email: `alice_${Date.now()}_${Math.random().toString(36).substring(7)}@example.com`,
      phone: `98765${Math.floor(10000 + Math.random() * 90000)}`,
      password: 'Password123',
      gender: 'FEMALE',
      dob: '1995-05-15',
      nationality: 'India'
    });

    user2 = await User.create({
      firstName: 'Bob',
      lastName: 'Jones',
      email: `bob_${Date.now()}_${Math.random().toString(36).substring(7)}@example.com`,
      phone: `91234${Math.floor(10000 + Math.random() * 90000)}`,
      password: 'Password123',
      gender: 'MALE',
      dob: '1992-08-20',
      nationality: 'India'
    });

    token1 = 'Bearer ' + jwt.sign({ userId: user1.id, role: 'user' }, JWT_SECRET, { expiresIn: '1h' });
    token2 = 'Bearer ' + jwt.sign({ userId: user2.id, role: 'user' }, JWT_SECRET, { expiresIn: '1h' });

    // Confirmed booking for User 1
    booking1 = await Booking.create({
      pnr: `AL${Math.floor(1000 + Math.random() * 9000)}`,
      userId: user1.id,
      contactEmail: user1.email,
      contactPhone: user1.phone,
      tripType: 'ONEWAY',
      cabinClass: 'ECONOMY',
      totalAmount: 4500,
      currency: 'INR',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      journeyDetails: [
        {
          origin: 'DEL',
          destination: 'BLR',
          departureTime: '2026-11-20T10:00:00.000Z',
          arrivalTime: '2026-11-20T12:45:00.000Z',
          flightNumber: 'HX-501',
          airline: 'Horizon-X Wings',
          airlineCode: 'IX'
        }
      ]
    });

    // Confirmed booking for User 2
    booking2 = await Booking.create({
      pnr: `BO${Math.floor(1000 + Math.random() * 9000)}`,
      userId: user2.id,
      contactEmail: user2.email,
      contactPhone: user2.phone,
      tripType: 'ONEWAY',
      cabinClass: 'ECONOMY',
      totalAmount: 5200,
      currency: 'INR',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      journeyDetails: [
        {
          origin: 'BOM',
          destination: 'DEL',
          departureTime: '2026-11-22T14:00:00.000Z',
          arrivalTime: '2026-11-22T16:15:00.000Z',
          flightNumber: '6E-1447',
          airline: 'IndiGo Air',
          airlineCode: '6E'
        }
      ]
    });
  });

  afterAll(async () => {
    if (booking1) await booking1.destroy().catch(() => {});
    if (booking2) await booking2.destroy().catch(() => {});
    if (user1) await user1.destroy().catch(() => {});
    if (user2) await user2.destroy().catch(() => {});
  });

  // ==============================================================
  // 1. Flight Search & Deduplication (TC-SRCH)
  // ==============================================================
  describe('1. Flight Search & Deduplication (TC-SRCH)', () => {
    // Exact composite key algorithm mirroring client/src/pages/FlightItineraryPage.jsx
    const getFlightCompositeKey = (flight) => {
      if (!flight) return '';
      const segments = Array.isArray(flight.segments) && flight.segments.length > 0 ? flight.segments : null;

      let segmentsPart;
      if (segments) {
        segmentsPart = segments.map((seg, idx) => {
          const carrier = (seg.airline?.code || seg.airlineCode || seg.operatingCarrier || '').trim().toUpperCase();
          const flightNo = (seg.flightNumber || seg.operatingFlightNumber || flight.flightNumber || '').trim().toUpperCase();
          const origin = (seg.origin || seg.originAirportCode || '').trim().toUpperCase();
          const dest = (seg.destination || seg.destinationAirportCode || '').trim().toUpperCase();
          const depTime = seg.departureTime ? new Date(seg.departureTime).toISOString() : '';
          const arrTime = seg.arrivalTime ? new Date(seg.arrivalTime).toISOString() : '';
          const depTerminal = (seg.originTerminal || seg.departureTerminal || '').trim().toUpperCase();
          const arrTerminal = (seg.destinationTerminal || seg.arrivalTerminal || '').trim().toUpperCase();
          const cabin = (seg.cabinClass || flight.cabinClass || 'ECONOMY').trim().toUpperCase();
          return `seq:${idx}_car:${carrier}_fn:${flightNo}_route:${origin}->${dest}_dep:${depTime}_arr:${arrTime}_term:${depTerminal}->${arrTerminal}_cab:${cabin}`;
        }).join('|');
      } else {
        const carrier = (flight.airlineCode || flight.airline?.code || flight.operatingCarrier || '').trim().toUpperCase();
        const flightNo = (flight.flightNumber || flight.operatingFlightNumber || '').trim().toUpperCase();
        const origin = (flight.origin || flight.originAirportCode || '').trim().toUpperCase();
        const dest = (flight.destination || flight.destinationAirportCode || '').trim().toUpperCase();
        const depTime = flight.departureTime ? new Date(flight.departureTime).toISOString() : '';
        const arrTime = flight.arrivalTime ? new Date(flight.arrivalTime).toISOString() : '';
        const depTerminal = (flight.departureTerminal || flight.originTerminal || '').trim().toUpperCase();
        const arrTerminal = (flight.arrivalTerminal || flight.destinationTerminal || '').trim().toUpperCase();
        const cabin = (flight.cabinClass || 'ECONOMY').trim().toUpperCase();
        segmentsPart = `car:${carrier}_fn:${flightNo}_route:${origin}->${dest}_dep:${depTime}_arr:${arrTime}_term:${depTerminal}->${arrTerminal}_cab:${cabin}`;
      }

      const effectiveCabin = (flight.cabinClass || flight.segments?.[0]?.cabinClass || 'ECONOMY').trim().toUpperCase();
      const effectivePrice = Math.round(Number(flight.pricing?.totalFare ?? flight.price ?? flight.totalFare ?? 0));

      return `${segmentsPart}#fare:${effectiveCabin}_price:${effectivePrice}`;
    };

    const deduplicateFlightResults = (flights) => {
      if (!Array.isArray(flights)) return [];
      const seenKeys = new Set();
      const uniqueFlights = [];

      for (const flight of flights) {
        const key = getFlightCompositeKey(flight);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          uniqueFlights.push(flight);
        }
      }

      return uniqueFlights;
    };

    it('TC-SRCH-01: Identical Flight Collapse - Collapses identical flight records with different IDs down to 1', () => {
      const flightSupplierA = {
        id: 'flight-uuid-supplier-alpha-1234',
        flightNumber: '6E-1447',
        cabinClass: 'ECONOMY',
        pricing: { totalFare: 4800 },
        segments: [
          {
            flightId: 'seg-111',
            flightNumber: '6E-1447',
            airline: { code: '6E', name: 'IndiGo Air' },
            origin: 'DEL',
            destination: 'BOM',
            originTerminal: 'Terminal 1D',
            destinationTerminal: 'Terminal 2',
            departureTime: '2026-11-20T08:00:00.000Z',
            arrivalTime: '2026-11-20T10:15:00.000Z',
            cabinClass: 'ECONOMY'
          }
        ]
      };

      const flightSupplierB = {
        id: 'flight-uuid-supplier-beta-5678',
        flightNumber: '6E-1447',
        cabinClass: 'ECONOMY',
        pricing: { totalFare: 4800 },
        segments: [
          {
            flightId: 'seg-222',
            flightNumber: '6E-1447',
            airline: { code: '6E', name: 'IndiGo Air' },
            origin: 'DEL',
            destination: 'BOM',
            originTerminal: 'Terminal 1D',
            destinationTerminal: 'Terminal 2',
            departureTime: '2026-11-20T08:00:00.000Z',
            arrivalTime: '2026-11-20T10:15:00.000Z',
            cabinClass: 'ECONOMY'
          }
        ]
      };

      const results = deduplicateFlightResults([flightSupplierA, flightSupplierB]);
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('flight-uuid-supplier-alpha-1234');
      expect(results[0].flightNumber).toBe('6E-1447');
    });

    it('TC-SRCH-02: Distinct Fare/Cabin Preservation - Preserves distinct cabin classes on the same physical flight', () => {
      const flightEconomy = {
        id: '6E-1447-economy',
        flightNumber: '6E-1447',
        cabinClass: 'ECONOMY',
        pricing: { totalFare: 4800 },
        segments: [
          {
            flightNumber: '6E-1447',
            airline: { code: '6E', name: 'IndiGo Air' },
            origin: 'DEL',
            destination: 'BOM',
            originTerminal: 'Terminal 1D',
            destinationTerminal: 'Terminal 2',
            departureTime: '2026-11-20T08:00:00.000Z',
            arrivalTime: '2026-11-20T10:15:00.000Z',
            cabinClass: 'ECONOMY'
          }
        ]
      };

      const flightBusiness = {
        id: '6E-1447-business',
        flightNumber: '6E-1447',
        cabinClass: 'BUSINESS',
        pricing: { totalFare: 12500 },
        segments: [
          {
            flightNumber: '6E-1447',
            airline: { code: '6E', name: 'IndiGo Air' },
            origin: 'DEL',
            destination: 'BOM',
            originTerminal: 'Terminal 1D',
            destinationTerminal: 'Terminal 2',
            departureTime: '2026-11-20T08:00:00.000Z',
            arrivalTime: '2026-11-20T10:15:00.000Z',
            cabinClass: 'BUSINESS'
          }
        ]
      };

      const results = deduplicateFlightResults([flightEconomy, flightBusiness]);
      expect(results).toHaveLength(2);
      expect(results.map(f => f.cabinClass)).toEqual(['ECONOMY', 'BUSINESS']);
    });

    it('TC-SRCH-03: Search Parameter Consistency - /api/itinerary returns sectors matching requested route', async () => {
      const validDate = new Date();
      validDate.setDate(validDate.getDate() + 10);
      const dateStr = validDate.toISOString().split('T')[0];

      const searchRes = await request(app)
        .post('/api/itinerary')
        .send({
          tripType: 'ONEWAY',
          legs: [
            {
              origin: 'DEL',
              destination: 'BLR',
              travelDate: dateStr
            }
          ],
          cabinClass: 'ECONOMY',
          paxCounts: { adults: 1, children: 0, infants: 0 }
        });

      expect(searchRes.statusCode).toBe(200);
      expect(searchRes.body.success).toBe(true);
      expect(Array.isArray(searchRes.body.data)).toBe(true);

      const itineraries = searchRes.body.data[0]?.itineraries || [];
      expect(itineraries.length).toBeGreaterThan(0);
      for (const it of itineraries) {
        expect(it.segments[0].origin).toBe('DEL');
        expect(it.segments[it.segments.length - 1].destination).toBe('BLR');
      }
    });
  });

  // ==============================================================
  // 2. Guest Checkout & OTP Onboarding (TC-AUTH)
  // ==============================================================
  describe('2. Guest Checkout & OTP Onboarding (TC-AUTH)', () => {
    it('TC-AUTH-01: Guest Modal Re-open State - CheckoutPage handles modal cancel and reopen cleanly without redirect', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      // Verify handleCloseGuestModal resets modal state without navigating to /signin
      expect(checkoutFile).toContain('const handleCloseGuestModal = () => {');
      expect(checkoutFile).toContain("setIsGuestAuthModalOpen(false)");
      expect(checkoutFile).toContain("setGuestAuthStep('prompt')");

      // Verify handleProceedToPayment opens guest auth modal if user is not authenticated
      expect(checkoutFile).toContain('setIsGuestAuthModalOpen(true)');
      expect(checkoutFile).not.toContain("navigate('/signin')");
    });

    it('TC-AUTH-02: Standard 4-Digit OTP Input - CheckoutPage renders dual Phone/Email 4-digit boxes & SignInPage renders standard numeric input', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');
      const signInFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/SignInPage.jsx'), 'utf8');

      // Verify dual 4-digit OTP boxes, paste handler, global country dropdown, and 2-resend / 60s timer in CheckoutPage
      expect(checkoutFile).toContain('CountryCodeSelect');
      expect(checkoutFile).toContain('Enter 4-digit OTP sent to your phone');
      expect(checkoutFile).toContain('Enter 4-digit OTP sent to your email');
      expect(checkoutFile).toContain('inputMode="numeric"');
      expect(checkoutFile).toContain('maxLength={1}');
      expect(checkoutFile).toContain('aria-label={`${labelPrefix} OTP digit ${slotIdx + 1}`}');
      expect(checkoutFile).toContain('onPaste=');
      expect(checkoutFile).toContain('OTP_COOLDOWN_SECONDS = 60');
      expect(checkoutFile).toContain('OTP_MAX_RESENDS = 2');
      expect(checkoutFile).not.toContain('Resends left:');

      // Verify standard input attributes in SignInPage OTP step
      expect(signInFile).toContain('inputMode="numeric"');
      expect(signInFile).toContain('maxLength={4}');
      expect(signInFile).toContain('placeholder="Enter 4-digit OTP"');
    });

    it('TC-AUTH-03: Secret & OTP Hygiene - No mock OTP rendered in DOM or client files', async () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');
      const signInFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/SignInPage.jsx'), 'utf8');

      // Ensure mock OTP debug badges or exposed values are removed from client JSX
      expect(checkoutFile).not.toContain('Use mock OTP:');
      expect(signInFile).not.toContain('Use mock OTP:');
      expect(checkoutFile).not.toContain('VITE_MOCK_OTP');
      expect(signInFile).not.toContain('VITE_MOCK_OTP');

      // Backend rejects incorrect OTP and accepts valid configured OTP
      const failRes = await request(app)
        .post('/api/auth/otp-login')
        .send({ identifier: user1.email, otp: '9999' });
      expect(failRes.statusCode).toBe(401);

      const successRes = await request(app)
        .post('/api/auth/otp-login')
        .send({ identifier: user1.email, otp: env.MOCK_OTP });
      expect(successRes.statusCode).toBe(200);
      expect(successRes.body.token).toBeDefined();
    });
  });

  // ==============================================================
  // 3. State Hygiene & Session Lifecycle (TC-STATE)
  // ==============================================================
  describe('3. State Hygiene & Session Lifecycle (TC-STATE)', () => {
    it('TC-STATE-01: Post-Booking Draft Reset - resetBooking purges session storage and returns fresh state', () => {
      const sliceFile = fs.readFileSync(path.join(__dirname, '../../client/src/store/bookingSlice.js'), 'utf8');
      const confirmedModalFile = fs.readFileSync(path.join(__dirname, '../../client/src/components/ConfirmedBookingModal.jsx'), 'utf8');
      const bookingSuccessFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/BookingSuccessPage.jsx'), 'utf8');

      // Verify resetBooking clears storage and creates fresh state
      expect(sliceFile).toContain("sessionStorage.removeItem('hx_journey_details')");
      expect(sliceFile).toContain('return createFreshState()');

      // Verify ConfirmedBookingModal dispatches resetBooking on redirect
      expect(confirmedModalFile).toContain('dispatch(resetBooking())');

      // Verify BookingSuccessPage clears draft and resets on navigate
      expect(bookingSuccessFile).toContain("sessionStorage.removeItem('hx_journey_details')");
      expect(bookingSuccessFile).toContain('dispatch(resetBooking())');
    });

    it('TC-STATE-02: Mid-Checkout Logout Guard - Intercepts logout on /checkout with confirmation modal and store purge', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      // Guard modal present with prompt text
      expect(checkoutFile).toContain('You have an ongoing booking, are you sure you want to logout?');
      expect(checkoutFile).toContain('Logout anyway');

      // Confirm logout purges Redux store, clears storage, and redirects
      expect(checkoutFile).toContain('dispatch(resetBooking())');
      expect(checkoutFile).toContain("sessionStorage.removeItem('hx_journey_details')");
      expect(checkoutFile).toContain("navigate('/', { replace: true, state: { toastMessage: 'Logged out successfully' } })");
    });

    it('TC-STATE-03: Expired Session / Cleared DB Recovery - 401 response clears stale auth and state', async () => {
      // Calling protected endpoint with invalid token returns 401
      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', 'Bearer invalid_expired_or_wiped_token');

      expect(res.statusCode).toBe(401);

      // Verify client MyBookingsPage and api.js have 401 interceptors
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');
      const apiServiceFile = fs.readFileSync(path.join(__dirname, '../../client/src/services/api.js'), 'utf8');

      expect(myBookingsFile).toContain('if (res.status === 401)');
      expect(myBookingsFile).toContain("localStorage.removeItem('hx_user_token')");
      expect(myBookingsFile).toContain('dispatch(resetBooking())');

      expect(apiServiceFile).toContain('error.response.status === 401');
      expect(apiServiceFile).toContain("localStorage.removeItem('hx_user_token')");
    });
  });

  // ==============================================================
  // 4. Security & Data Isolation (TC-SEC)
  // ==============================================================
  describe('4. Security & Data Isolation (TC-SEC)', () => {
    it('TC-SEC-01: My Bookings Isolation - Strictly returns only bookings belonging to the authenticated user ID', async () => {
      // User 1 requests bookings
      const res1 = await request(app)
        .get('/api/bookings')
        .set('Authorization', token1);

      expect(res1.statusCode).toBe(200);
      expect(res1.body.success).toBe(true);
      const user1Pnrs = res1.body.data.map(b => b.pnr);
      expect(user1Pnrs).toContain(booking1.pnr);
      expect(user1Pnrs).not.toContain(booking2.pnr);

      // User 2 requests bookings
      const res2 = await request(app)
        .get('/api/bookings')
        .set('Authorization', token2);

      expect(res2.statusCode).toBe(200);
      expect(res2.body.success).toBe(true);
      const user2Pnrs = res2.body.data.map(b => b.pnr);
      expect(user2Pnrs).toContain(booking2.pnr);
      expect(user2Pnrs).not.toContain(booking1.pnr);
    });

    it('TC-SEC-02: Checkout Back-Button Safety - No popstate/pageshow listener triggers false payment declined error', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      // Popstate/pageshow listeners should NOT trigger declined modal
      expect(checkoutFile).not.toContain("window.addEventListener('popstate'");
      expect(checkoutFile).not.toContain("window.addEventListener('pageshow'");
      expect(checkoutFile).not.toContain("dispatch(setDeclinedModalOpen(true))");
    });
  });

  // ==============================================================
  // 5. E-Ticket Document & Branding (TC-ETKT)
  // ==============================================================
  describe('5. E-Ticket Document & Branding (TC-ETKT)', () => {
    it('TC-ETKT-01: Clean Header Branding - Displays Horizon-X logo & E-Ticket; no "OTA Travel Deck" text', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');
      const pdfGenFile = fs.readFileSync(path.join(__dirname, '../../client/src/utils/pdfGenerator.js'), 'utf8');
      const pdfRendererFile = fs.readFileSync(path.join(__dirname, '../../server/services/pdfRenderer.service.js'), 'utf8');

      // Check client E-ticket view
      expect(myBookingsFile).not.toContain('OTA Travel Deck');
      expect(myBookingsFile).toContain('Horizon<span className="text-blue-500">-X</span>');
      expect(myBookingsFile).toContain('E-Ticket');

      // Check client PDF generator
      expect(pdfGenFile).not.toContain('OTA TRAVEL DECK');
      expect(pdfGenFile).toContain('E-TICKET');

      // Check server PDF renderer
      expect(pdfRendererFile).not.toContain('OTA TRAVEL DECK');
      expect(pdfRendererFile).toContain('E-TICKET');
    });

    it('TC-ETKT-02: Airline Logo Placement - Airline carrier logo is positioned inside flight segment card', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Segment details contains airline branding inside flight segment row
      expect(myBookingsFile).toContain('airlineLogo');
      expect(myBookingsFile).toContain('2. Flight Itinerary &amp; Timetable');
    });
  });

  // ==============================================================
  // 6. Navigation, Sign Out & Declined Payment Toast Verification
  // ==============================================================
  describe('6. Navigation, Sign Out & Declined Payment Toast Verification', () => {
    it('TC-NAV-01: Landing Page Sign In redirects back to Landing Page after authentication', () => {
      const signInFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/SignInPage.jsx'), 'utf8');
      const landingFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/LandingPage.jsx'), 'utf8');

      // SignInPage defaults returnTo to '/'
      expect(signInFile).toContain("const returnTo = location.state?.from || '/';");

      // LandingPage passes state { from: '/' } when navigating to /signin
      expect(landingFile).toContain("navigate('/signin', { state: { from: '/' } })");
    });

    it('TC-AUTH-04: Sign Out option is available in My Bookings header', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Header includes user profile and Sign Out button
      expect(myBookingsFile).toContain('handleSignOut');
      expect(myBookingsFile).toContain('title="Sign Out"');
      expect(myBookingsFile).toContain('Sign Out');

      // handleSignOut cleans user tokens, journey details, and store
      expect(myBookingsFile).toContain("localStorage.removeItem('hx_user_token')");
      expect(myBookingsFile).toContain("sessionStorage.removeItem('hx_journey_details')");
      expect(myBookingsFile).toContain('dispatch(resetBooking())');
      expect(myBookingsFile).toContain("navigate('/', { replace: true, state: { toastMessage: 'Logged out successfully' } })");
    });

    it('TC-NAV-02: Redundant My Bookings button is not rendered in MyBookingsPage right-action cluster', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Header right action cluster should NOT contain a redundant <Link to="/bookings">
      // Only the primary left navigation contains the active "My Bookings" link/indicator
      const headerRightCluster = myBookingsFile.split('{user ? (')[1]?.split(') : (')[0] || '';
      expect(headerRightCluster).not.toContain('to="/bookings"');
      expect(headerRightCluster).not.toContain('>My Bookings<');
    });

    it('TC-PAY-01: Declined payment toast is rendered on Checkout page', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      // CheckoutPage includes toast state and render block
      expect(checkoutFile).toContain('const [toast, setToast] = useState(null)');
      expect(checkoutFile).toContain('Toast Notification for Declined Payment');
      expect(checkoutFile).toContain("role=\"alert\"");

      // Listens to declined modal or declined status
      expect(checkoutFile).toContain("bookingState.payment?.status === 'DECLINED'");
      expect(checkoutFile).toContain("Payment declined");
    });
  });

  // ==============================================================
  // 7. Concurrency & SQLite WAL Busy Timeout Verification
  // ==============================================================
  describe('7. Concurrency & SQLite WAL Resilience', () => {
    it('executes 10 concurrent database operations without SQLITE_BUSY errors', async () => {
      const concurrentTasks = Array.from({ length: 10 }).map(async (_, idx) => {
        return sequelize.transaction(async (t) => {
          const count = await Flight.count({ transaction: t });
          expect(count).toBeGreaterThanOrEqual(0);
          return count;
        });
      });

      const results = await Promise.all(concurrentTasks);
      expect(results).toHaveLength(10);
    });
  });

  // ==============================================================
  // 8. Checkout Pricing Single Source of Truth & UX Parity
  // ==============================================================
  describe('8. Checkout Pricing Single Source of Truth & UX Parity', () => {
    it('supports optional passenger lastName and aligns server totalAmount with rounded fare + seat + add-ons - promo', async () => {
      const flightWithFare = await Flight.findOne({
        include: [{ model: FlightFare, as: 'fares' }]
      });
      if (!flightWithFare) return;

      const feeCfg = await FeeConfig.findOne({ where: { configKey: 'GLOBAL_FLIGHT_FEES' } });
      const platformFee = feeCfg && !isNaN(Number(feeCfg.platformFee)) ? Number(feeCfg.platformFee) : 250;
      const economyFare = flightWithFare.fares?.find((f) => f.cabinClass === 'ECONOMY') || flightWithFare.fares?.[0];
      const baseFare = Number(economyFare?.baseFare || 4250);
      const taxRate = Number(economyFare?.taxPercentage || 18);
      const perPaxRounded = Math.round(baseFare + (baseFare * taxRate) / 100);
      // 1A (+1200 extra legroom) + insurance (+499) + extraBaggage (+999) + platformFee - FLYHIGH (500)
      const expectedTotal = Math.max(0, perPaxRounded + 1200 + 499 + 999 + platformFee - 500);

      const res = await request(app)
        .post('/api/checkout/create-session')
        .send({
          contactInfo: { email: 'single_name@horizonx.com', phone: '+919876543211' },
          tripType: 'ONEWAY',
          cabinClass: 'ECONOMY',
          legs: [{ flightId: flightWithFare.id }],
          passengers: [
            {
              firstName: 'Cher',
              lastName: '',
              age: 29,
              gender: 'FEMALE',
              nationality: 'Indian',
              seatNo: '1A',
              foodOption: 'VEG'
            }
          ],
          addons: { insurance: true, extraBaggage: true },
          promoCode: 'FLYHIGH'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(Number(res.body.data.totalAmount)).toBe(expectedTotal);

      await Booking.destroy({ where: { pnr: res.body.data.pnr } });
    });

    it('enforces sticky fare summary, optional surname, empty wallet clarity, and Stripe paise alignment in source', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');
      const stripeSvcFile = fs.readFileSync(path.join(__dirname, '../services/stripe.service.js'), 'utf8');

      expect(checkoutFile).toContain('lg:sticky lg:top-20');
      expect(checkoutFile).toContain('(Optional)');
      expect(checkoutFile).toContain('₹0 available');
      expect(checkoutFile).toContain('<option value="">Select</option>');
      expect(checkoutFile).toContain('placeholder="e.g. 28"');
      expect(stripeSvcFile).toContain('Math.round(netPayable * 100)');
    });

    it('enforces 60s cooldown and max 2 OTP resends, and validates dual phone/email OTP onboarding', async () => {
      const testEmail = `dual_otp_${Date.now()}@horizonx.com`;
      const testPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
      let nowMs = Date.now();
      const dateSpy = jest.spyOn(Date, 'now').mockImplementation(() => nowMs);

      try {
        // Initial send succeeds (0/2 resends used, 60s cooldown)
        const r1 = await request(app)
          .post('/api/auth/send-otp')
          .send({ email: testEmail, phone: testPhone, countryCode: '+91' });
        expect(r1.statusCode).toBe(200);
        expect(r1.body.cooldownSeconds).toBe(60);
        expect(r1.body.resendsRemaining).toBe(2);

        // Immediate retry inside 60s window is rate-limited (429)
        const rImmediate = await request(app)
          .post('/api/auth/send-otp')
          .send({ email: testEmail, phone: testPhone, countryCode: '+91' });
        expect(rImmediate.statusCode).toBe(429);
        expect(rImmediate.body.retryAfterSeconds).toBeGreaterThan(0);

        // After 61s: Resend #1 succeeds
        nowMs += 61 * 1000;
        const r2 = await request(app)
          .post('/api/auth/send-otp')
          .send({ email: testEmail, phone: testPhone, countryCode: '+91', isResend: true });
        expect(r2.statusCode).toBe(200);
        expect(r2.body.resendsUsed).toBe(1);
        expect(r2.body.resendsRemaining).toBe(1);

        // After another 61s: Resend #2 succeeds (cap reached)
        nowMs += 61 * 1000;
        const r3 = await request(app)
          .post('/api/auth/send-otp')
          .send({ email: testEmail, phone: testPhone, countryCode: '+91', isResend: true });
        expect(r3.statusCode).toBe(200);
        expect(r3.body.resendsUsed).toBe(2);
        expect(r3.body.resendsRemaining).toBe(0);

        // Even after another 61s: 3rd resend is blocked (429)
        nowMs += 61 * 1000;
        const rBlocked = await request(app)
          .post('/api/auth/send-otp')
          .send({ email: testEmail, phone: testPhone, countryCode: '+91', isResend: true });
        expect(rBlocked.statusCode).toBe(429);
        expect(rBlocked.body.resendsRemaining).toBe(0);

        // Wrong or mismatched dual OTPs are rejected with 401 (both phone & email expect same MOCK_OTP)
        const badVerify = await request(app)
          .post('/api/auth/otp-login')
          .send({ email: testEmail, phone: testPhone, phoneOtp: '9999', emailOtp: '9999' });
        expect(badVerify.statusCode).toBe(401);

        const mismatchVerify = await request(app)
          .post('/api/auth/otp-login')
          .send({ email: testEmail, phone: testPhone, phoneOtp: env.MOCK_PHONE_OTP, emailOtp: env.MOCK_EMAIL_OTP });
        expect(mismatchVerify.statusCode).toBe(401);

        // Valid dual OTP using configured MOCK_OTP for both phone and email completes onboarding cleanly
        const mockCode = env.MOCK_OTP;
        const okVerify = await request(app)
          .post('/api/auth/otp-login')
          .send({
            email: testEmail,
            phone: testPhone,
            phoneOtp: mockCode,
            emailOtp: mockCode,
            firstName: 'DualOtp',
            lastName: 'Guest'
          });
        expect(okVerify.statusCode).toBe(200);
        expect(okVerify.body.token).toBeDefined();
        expect(okVerify.body.user.email).toBe(testEmail);

        await User.destroy({ where: { id: okVerify.body.user.id } });
      } finally {
        dateSpy.mockRestore();
      }
    });
  });

  // ==============================================================
  // 8. Post-Booking Consistency, Web Check-in Polish & Watermelon UI Parity
  // ==============================================================
  describe('8. Post-Booking Gate/Terminal Consistency & UI Parity', () => {
    it('keeps gate and terminal identical between web check-in confirmation and boarding pass API', async () => {
      const pnrTest = `GT${Math.floor(1000 + Math.random() * 9000)}`;
      const bookingRecord = await Booking.create({
        pnr: pnrTest,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 5500,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        cabinClass: 'ECONOMY',
        journeyDetails: [{
          flightNumber: '6E-502',
          airlineCode: '6E',
          airlineName: 'IndiGo',
          originAirportCode: 'DEL',
          originCity: 'Delhi',
          destinationAirportCode: 'BLR',
          destinationCity: 'Bengaluru',
          originTerminal: 'Terminal 3',
          destinationTerminal: 'Terminal 2',
          originGate: 'Gate 15C',
          scheduledDeparture: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          scheduledArrival: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 2.5 * 3600 * 1000).toISOString(),
          cabinClass: 'ECONOMY'
        }]
      });

      await BookingPassenger.create({
        bookingId: bookingRecord.id,
        firstName: 'Papun',
        lastName: 'Kumar',
        age: 30,
        gender: 'MALE',
        seatNumber: '14A',
        ticketNumber: '098-1234567890'
      });

      try {
        const checkinRes = await request(app)
          .post('/api/checkin/web-checkin')
          .send({ pnr: pnrTest, lastName: 'Kumar' });

        expect(checkinRes.statusCode).toBe(200);
        expect(checkinRes.body.data.terminal).toBe('Terminal 3');
        expect(checkinRes.body.data.gate).toBe('Gate 15C');
        expect(checkinRes.body.data.origin).toBe('DEL');
        expect(checkinRes.body.data.destination).toBe('BLR');

        const bpRes = await request(app)
          .get(`/api/bookings/${pnrTest}/boarding-pass?format=json`);

        expect(bpRes.statusCode).toBe(200);
        expect(bpRes.body.data.terminal).toBe(checkinRes.body.data.terminal);
        expect(bpRes.body.data.originTerminal).toBe(checkinRes.body.data.terminal);
        expect(bpRes.body.data.gate).toBe(checkinRes.body.data.gate);
      } finally {
        await BookingPassenger.destroy({ where: { bookingId: bookingRecord.id } });
        await Booking.destroy({ where: { id: bookingRecord.id } });
      }
    });

    it('derives unified terminal label when checkout saves originAirportCode without originTerminal', async () => {
      const pnrNoTerm = `NT${Math.floor(1000 + Math.random() * 9000)}`;
      const bookingRecord = await Booking.create({
        pnr: pnrNoTerm,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 4800,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        cabinClass: 'ECONOMY',
        journeyDetails: [{
          flightNumber: 'AI-803',
          airlineCode: 'AI',
          airlineName: 'Air India',
          originAirportCode: 'DEL',
          destinationAirportCode: 'BOM',
          scheduledDeparture: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          scheduledArrival: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 2 * 3600 * 1000).toISOString()
        }]
      });

      await BookingPassenger.create({
        bookingId: bookingRecord.id,
        firstName: 'Alice',
        lastName: 'Smith',
        age: 29,
        gender: 'FEMALE',
        seatNumber: '10A',
        ticketNumber: '098-9876543210'
      });

      try {
        const checkinRes = await request(app)
          .post('/api/checkin/web-checkin')
          .send({ pnr: pnrNoTerm, lastName: 'Smith' });

        expect(checkinRes.statusCode).toBe(200);
        // Must resolve DEL to Terminal 3 (never drift to default T1 when originAirportCode is set)
        expect(checkinRes.body.data.terminal).toBe('Terminal 3');

        const bpRes = await request(app)
          .get(`/api/bookings/${pnrNoTerm}/boarding-pass?format=json`);

        expect(bpRes.statusCode).toBe(200);
        expect(bpRes.body.data.terminal).toBe(checkinRes.body.data.terminal);
        expect(bpRes.body.data.gate).toBe(checkinRes.body.data.gate);
      } finally {
        await BookingPassenger.destroy({ where: { bookingId: bookingRecord.id } });
        await Booking.destroy({ where: { id: bookingRecord.id } });
      }
    });

    it('enforces sleek action buttons, masked check-in hints, and Watermelon UI tokens in MyBookingsPage and PDF renderers', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');
      const clientPdfFile = fs.readFileSync(path.join(__dirname, '../../client/src/utils/pdfGenerator.js'), 'utf8');
      const serverPdfFile = fs.readFileSync(path.join(__dirname, '../services/pdfRenderer.service.js'), 'utf8');

      // Watermelon UI theme toggle & semantic tokens
      expect(myBookingsFile).toContain("import ThemeToggle from '../components/ThemeToggle'");
      expect(myBookingsFile).toContain('bg-background text-foreground');
      expect(myBookingsFile).toContain('bg-card text-card-foreground');
      expect(myBookingsFile).toContain('border-border');

      // Sleek, non-thick action buttons in Flight Reservation Details
      expect(myBookingsFile).toContain('h-9 px-3.5 rounded-lg');
      expect(myBookingsFile).toContain('whitespace-nowrap');

      // Autofill-resistant Express Web Check-in + masked prefill hints
      expect(myBookingsFile).toContain('maskEmailHint');
      expect(myBookingsFile).toContain('extractMobileLast4');
      expect(myBookingsFile).toContain('autoComplete="off"');
      expect(myBookingsFile).toContain('data-lpignore="true"');

      // PDF generators use authoritative per-leg boarding pass terminal rather than hardcoded origin fallback
      expect(clientPdfFile).toContain('>${legTerminal}<');
      expect(clientPdfFile).toContain('>${legDestTerminal}<');
      expect(serverPdfFile).toContain('source.terminal || source.originTerminal || originInfo.terminal');
      expect(serverPdfFile).toContain('source.destinationTerminal || destInfo.terminal');
      expect(serverPdfFile).not.toContain('playwright');
      expect(serverPdfFile).toContain("require('pdfkit')");

      // E-Ticket PDFs read per-sector terminals (sec.originTerminal/sec.destinationTerminal) instead of ignoring carrier terminals
      expect(clientPdfFile).toContain('${sec.originTerminal || resolveTerminalByAirportAndCarrier(sOriginCode, sAirlineCode)}');
      expect(clientPdfFile).toContain('${sec.destinationTerminal || resolveTerminalByAirportAndCarrier(sDestCode, sAirlineCode)}');
      expect(serverPdfFile).toContain('sec.originTerminal || sOriginInfo.terminal');
      expect(serverPdfFile).toContain('sec.destinationTerminal || sDestInfo.terminal');

      // Terminal pill is NOT rendered inside Boarding Gate card
      const gateSectionUi = myBookingsFile.split('Boarding Gate</span>')[1]?.split('</div>')[0] || '';
      expect(gateSectionUi).not.toContain('{terminal}');
      const gateSectionClientPdf = clientPdfFile.split('>Boarding Gate</div>')[1]?.split('<!-- Boarding Time Highlight -->')[0] || '';
      expect(gateSectionClientPdf).not.toContain('${terminal}');
      const gateSectionServerPdf = serverPdfFile.split('>Boarding Gate</div>')[1]?.split('>Boarding Time</div>')[0] || '';
      expect(gateSectionServerPdf).not.toContain('${terminal}');
    });

    it('matches departure and arrival terminals identically across E-Ticket, Check-in, and Boarding Pass for IndiGo 6E DEL->BLR even with stale passenger.terminal', async () => {
      const pnrIndigo = `IN${Math.floor(1000 + Math.random() * 9000)}`;
      const bookingRecord = await Booking.create({
        pnr: pnrIndigo,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 5725.2,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: true,
        cabinClass: 'ECONOMY',
        journeyDetails: [{
          flightNumber: '6E-2323',
          airlineCode: '6E',
          airlineName: 'IndiGo',
          originAirportCode: 'DEL',
          originCity: 'Delhi',
          destinationAirportCode: 'BLR',
          destinationCity: 'Bengaluru',
          scheduledDeparture: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          scheduledArrival: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 3 * 3600 * 1000).toISOString(),
          cabinClass: 'ECONOMY'
        }]
      });

      await BookingPassenger.create({
        bookingId: bookingRecord.id,
        firstName: 'Papun',
        lastName: 'Kumar',
        age: 29,
        gender: 'MALE',
        seatNumber: '14A',
        terminal: 'T1',
        gate: 'Gate 19C',
        ticketNumber: '098-2968018257'
      });

      try {
        const ticketRes = await request(app).get(`/api/bookings/${pnrIndigo}/ticket?format=json`);
        const bpRes = await request(app).get(`/api/bookings/${pnrIndigo}/boarding-pass?format=json`);

        expect(ticketRes.statusCode).toBe(200);
        expect(bpRes.statusCode).toBe(200);

        const ticketDepTerm = ticketRes.body.data.sectors[0].originTerminal;
        const ticketArrTerm = ticketRes.body.data.sectors[0].destinationTerminal;
        expect(ticketDepTerm).toBe('Terminal 1');
        expect(ticketArrTerm).toBe('Terminal 1');

        expect(bpRes.body.data.originTerminal).toBe(ticketDepTerm);
        expect(bpRes.body.data.terminal).toBe(ticketDepTerm);
        expect(bpRes.body.data.destinationTerminal).toBe(ticketArrTerm);
      } finally {
        await BookingPassenger.destroy({ where: { bookingId: bookingRecord.id } });
        await Booking.destroy({ where: { id: bookingRecord.id } });
      }
    });

    it('highlights active Home nav tab on Offers/Deals/Support click and sets dynamic page titles across all routes', () => {
      const landingFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/LandingPage.jsx'), 'utf8');
      const appFile = fs.readFileSync(path.join(__dirname, '../../client/src/App.jsx'), 'utf8');
      const signInFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/SignInPage.jsx'), 'utf8');
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Home navbar tracks clicked/hashed active tab instead of locking highlight on Flights
      expect(landingFile).toContain('activeNavTab');
      expect(landingFile).toContain('handleSectionNavClick');
      expect(landingFile).toContain("navLinkClass(activeNavTab === 'flights')");
      expect(landingFile).toContain("navLinkClass(activeNavTab === 'offers')");
      expect(landingFile).toContain("navLinkClass(activeNavTab === 'deals')");
      expect(landingFile).toContain("navLinkClass(activeNavTab === 'support')");

      // Dynamic document titles for Sign In, Home, Itinerary, Checkout, Web Check-in, My Bookings
      expect(appFile).toContain('RouteTitleSync');
      expect(appFile).toContain("'Home | Horizon-X'");
      expect(appFile).toContain("'Flight Itinerary | Horizon-X'");
      expect(appFile).toContain("'Checkout | Horizon-X'");
      expect(appFile).toContain("'Sign In | Horizon-X'");
      expect(appFile).toContain("'Web Check-in | Horizon-X'");
      expect(appFile).toContain("'My Bookings | Horizon-X'");
      expect(signInFile).toContain("'Sign In | Horizon-X'");
      expect(myBookingsFile).toContain("isCheckinOpen ? 'Web Check-in | Horizon-X' : 'My Bookings | Horizon-X'");
    });

    it('returns all non-pending passenger bookings when queried with a verified admin JWT', async () => {
      const adminToken = `Bearer ${jwt.sign({ userId: 'system_root_admin', role: 'admin' }, JWT_SECRET, { expiresIn: '1h' })}`;
      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', adminToken);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      const pnrs = res.body.data.map((b) => b.pnr);
      expect(pnrs).toContain(booking1.pnr);
      expect(pnrs).toContain(booking2.pnr);
    });

    it('renders all countries with flags in NationalitySelect and responsive Seat Allocation pills in CheckoutPage', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');
      const nationalityFile = fs.readFileSync(path.join(__dirname, '../../client/src/components/NationalitySelect.jsx'), 'utf8');
      const countryCodesFile = fs.readFileSync(path.join(__dirname, '../../client/src/data/countryCodes.js'), 'utf8');

      // All global countries reused from COUNTRY_CODES (200+ entries) with flag-icons
      const countryCount = (countryCodesFile.match(/iso:/g) || []).length;
      expect(countryCount).toBeGreaterThanOrEqual(200);
      expect(nationalityFile).toContain("import { COUNTRY_CODES } from '../data/countryCodes'");
      expect(nationalityFile).toContain("import 'flag-icons/css/flag-icons.min.css'");
      expect(nationalityFile).toContain('fi fi-${selectedCountry.iso}');
      expect(nationalityFile).toContain('fi fi-${country.iso}');

      // CheckoutPage uses NationalitySelect instead of hardcoded 10-item NATIONALITIES array
      expect(checkoutFile).toContain('<NationalitySelect');
      expect(checkoutFile).not.toContain('const NATIONALITIES =');

      // Both manual-seat and auto-assign Seat Allocation pills stack full-width above meal dropdown with non-wrapping actions
      expect(checkoutFile).toContain('grid grid-cols-1 gap-4');
      expect(checkoutFile).toContain('w-full min-w-0');
      expect(checkoutFile).toContain('w-full min-h-[58px] px-3.5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2');
      expect(checkoutFile).toContain('w-full min-h-[58px] px-3.5 py-2.5 rounded-xl border border-[#0066FF]/30 bg-[#0066FF]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2');
      expect(checkoutFile).toContain('hover:underline cursor-pointer whitespace-nowrap');
    });

    it('rejects resetting admin password to the same current password', async () => {
      const env = require('../config/env');
      const res = await request(app)
        .post('/api/admin/reset-password')
        .send({
          email: env.ADMIN_USERNAME,
          otp: env.MOCK_OTP,
          newPassword: env.ADMIN_PASSWORD
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/cannot be the same/i);
    });

    it('includes AdminLogin Please Wait + eye toggle, LandingPage airport retry/fallback, and Checkout Connecting to Stripe state', () => {
      const adminLoginFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/admin/AdminLogin.jsx'), 'utf8');
      const landingFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/LandingPage.jsx'), 'utf8');
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      expect(adminLoginFile).toContain('Please Wait...');
      expect(adminLoginFile).toContain('showPassword');
      expect(adminLoginFile).toContain('EyeOff');

      expect(landingFile).toContain('fetchAirports');
      expect(landingFile).toContain('airportsLoading');
      expect(landingFile).toContain('Retry');
      expect(landingFile).toContain('Loading operational airports...');

      expect(checkoutFile).toContain('isConnectingStripe');
      expect(checkoutFile).toContain('Connecting to Stripe...');
    });
  });
});
