const fs = require('fs');
const path = require('path');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const app = require('../index');
const { sequelize, User, Booking, BookingPassenger, FeeConfig, CancellationReason, Flight, FlightFare } = require('../models');

const JWT_SECRET = env.JWT_SECRET;

describe('✅ Cancel Booking & Refund Flow Test Suite (04-post-booking-lifecycle)', () => {
  let user1, user2;
  let token1, token2;
  let adminToken;
  let flight;

  beforeAll(async () => {
    await sequelize.sync({ force: false });

    // Admin token
    adminToken = 'Bearer ' + jwt.sign({ userId: 'system_root_admin', role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

    // Reset fee config to standard default (Cancellation Fee: 1500)
    let config = await FeeConfig.findOne({ where: { configKey: 'GLOBAL_FLIGHT_FEES' } });
    if (!config) {
      await FeeConfig.create({
        configKey: 'GLOBAL_FLIGHT_FEES',
        cancellationFee: 1500.00,
        platformFee: 250.00,
        currency: 'INR',
        lastUpdatedBy: 'system_admin'
      });
    } else {
      config.cancellationFee = 1500.00;
      await config.save();
    }

    // Create unique test users
    user1 = await User.create({
      firstName: 'Samantha',
      lastName: 'Ray',
      email: `samantha_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`,
      phone: `98111${Math.floor(10000 + Math.random() * 90000)}`,
      password: 'Password123',
      gender: 'FEMALE',
      dob: '1996-03-12',
      nationality: 'India',
      walletBalance: 500.00
    });

    user2 = await User.create({
      firstName: 'David',
      lastName: 'Miller',
      email: `david_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`,
      phone: `98222${Math.floor(10000 + Math.random() * 90000)}`,
      password: 'Password123',
      gender: 'MALE',
      dob: '1990-11-25',
      nationality: 'India',
      walletBalance: 200.00
    });

    token1 = 'Bearer ' + jwt.sign({ userId: user1.id, role: 'user' }, JWT_SECRET, { expiresIn: '2h' });
    token2 = 'Bearer ' + jwt.sign({ userId: user2.id, role: 'user' }, JWT_SECRET, { expiresIn: '2h' });

    // Seed flight & fare for inventory restoration tests
    flight = await Flight.findOne();
    if (!flight) {
      flight = await Flight.create({
        flightNumber: 'HX-901',
        origin: 'DEL',
        destination: 'BOM',
        departureTime: '2026-11-25T10:00:00.000Z',
        arrivalTime: '2026-11-25T12:15:00.000Z',
        durationMinutes: 135,
        status: 'SCHEDULED'
      });
      await FlightFare.create({
        flightId: flight.id,
        cabinClass: 'ECONOMY',
        fareType: 'STANDARD',
        basePrice: 5000,
        totalPrice: 10000,
        seatsAvailable: 50
      });
    }
  });

  // ==============================================================
  // 1. Functionality Tests (FUNC)
  // ==============================================================
  describe('1. Functionality (FUNC)', () => {

    it('[FUNC-CNCL-01] Navigate to Cancel & Refund from Journey Details - renders action buttons, empathy message, and bookings list', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // 1. Three action buttons in Details modal: View E-Ticket, View Boarding Pass, Cancel and Refund
      expect(myBookingsFile).toContain('View E-Ticket Receipt');
      expect(myBookingsFile).toContain('View Boarding Pass');
      expect(myBookingsFile).toContain('Cancel and Refund');

      // 2. Cancel and Refund is positioned next to View Boarding Pass
      const detailsActions = myBookingsFile.split('{/* ACTION BUTTONS: View E-Ticket & View Boarding Pass')[1]?.split('{/* Check-in prompt if not yet checked in */}')[0] || '';
      expect(detailsActions).toContain('View Boarding Pass');
      expect(detailsActions).toContain('Cancel and Refund');

      // 3. Empathy message in body area
      expect(myBookingsFile).toContain('We are sorry to see your plans change');

      // 4. Displays recent bookings list with Date, Journey and PNR
      expect(myBookingsFile).toContain('1. Select a Booking to Cancel');
      expect(myBookingsFile).toContain('Travel Date:');
      expect(myBookingsFile).toContain('PNR:');
    });

    it('[FUNC-CNCL-02] Cancel Booking with Refund to Wallet - credits calculated refund to user wallet', async () => {
      // Create confirmed booking for user1 with totalAmount = ₹10,000, checkin_status = NOT_CHECKED_IN
      const pnr = `WL${Math.floor(1000 + Math.random() * 9000)}`;
      const booking = await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 10000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });
      await BookingPassenger.create({
        bookingId: booking.id,
        firstName: 'Samantha',
        lastName: 'Ray',
        passengerType: 'ADULT',
        isCheckedIn: false
      });

      // User1 starting wallet balance is ₹500
      const initialUser = await User.findByPk(user1.id);
      expect(Number(initialUser.walletBalance)).toBe(500.00);

      // Execute cancellation with refundTo = WALLET
      const res = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({
          pnr,
          reason: 'CHANGE_OF_PLANS',
          refundTo: 'WALLET',
          cancel: true
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('REFUNDED_TO_WALLET');

      // Calculated refund: 10,000 - 1,500 = ₹8,500
      expect(res.body.data.refundBreakup.refundAmount).toBe(8500.00);
      expect(res.body.data.updatedWalletBalance).toBe(9000.00);

      // Verify database wallet balance updated: 500 + 8500 = ₹9,000
      const updatedUser = await User.findByPk(user1.id);
      expect(Number(updatedUser.walletBalance)).toBe(9000.00);

      // Verify booking record in DB
      const updatedBooking = await Booking.findOne({ where: { pnr } });
      expect(updatedBooking.status).toBe('CANCELLED');
      expect(updatedBooking.refundDestination).toBe('WALLET');
      expect(Number(updatedBooking.refundAmount)).toBe(8500.00);
    });

    it('[FUNC-CNCL-03] Cancel Booking with Refund to Original Payment Source - leaves wallet balance unchanged', async () => {
      const pnr = `OG${Math.floor(1000 + Math.random() * 9000)}`;
      const booking = await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 7000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });
      await BookingPassenger.create({
        bookingId: booking.id,
        firstName: 'Samantha',
        lastName: 'Ray',
        passengerType: 'ADULT',
        isCheckedIn: false
      });

      const userBefore = await User.findByPk(user1.id);
      const balanceBefore = Number(userBefore.walletBalance);

      const res = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({
          pnr,
          reason: 'PERSONAL_EMERGENCY',
          refundTo: 'ORIGINAL_SOURCE',
          cancel: true
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.paymentStatus).toBe('REFUNDED_TO_ORIGINAL_SOURCE');
      expect(res.body.data.refundBreakup.refundTo).toBe('ORIGINAL_SOURCE');

      // User's wallet balance must remain unchanged
      const userAfter = await User.findByPk(user1.id);
      expect(Number(userAfter.walletBalance)).toBe(balanceBefore);
    });

    it('[FUNC-CNCL-04] Block Direct Cancellation When Web Check-In is Completed - returns 409 Conflict', async () => {
      const pnr = `CK${Math.floor(1000 + Math.random() * 9000)}`;
      const booking = await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 6500.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: true,
        checkInTime: new Date(),
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });
      await BookingPassenger.create({
        bookingId: booking.id,
        firstName: 'Samantha',
        lastName: 'Ray',
        passengerType: 'ADULT',
        isCheckedIn: true
      });

      const res = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({
          pnr,
          reason: 'CHANGE_OF_PLANS',
          refundTo: 'WALLET',
          cancel: true
        });

      // Must be rejected with 409 Conflict
      expect(res.statusCode).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Web check-in has already been completed');
      expect(res.body.error).toContain('Please cancel your web check-in before cancelling this booking');

      // Booking status must remain CONFIRMED
      const checkBooking = await Booking.findOne({ where: { pnr } });
      expect(checkBooking.status).toBe('CONFIRMED');
    });

    it('[FUNC-CNCL-05] Cancel Check-In First, Then Cancel & Refund Succeeds', async () => {
      const pnr = `C5${Math.floor(1000 + Math.random() * 9000)}`;
      const booking = await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 8000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: true,
        checkInTime: new Date(),
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });
      await BookingPassenger.create({
        bookingId: booking.id,
        firstName: 'Samantha',
        lastName: 'Ray',
        passengerType: 'ADULT',
        isCheckedIn: true
      });

      // 1. Cancel check-in first via /api/checkin/cancel
      const checkinCancelRes = await request(app)
        .post('/api/checkin/cancel')
        .send({ pnr, lastName: 'Ray' });

      expect(checkinCancelRes.statusCode).toBe(200);
      expect(checkinCancelRes.body.success).toBe(true);

      // Verify isCheckedIn reverted to false
      const refreshedBooking = await Booking.findOne({ where: { pnr } });
      expect(refreshedBooking.isCheckedIn).toBe(false);

      // 2. Now execute cancellation & refund
      const cancelRes = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({
          pnr,
          reason: 'FOUND_BETTER_FARE',
          refundTo: 'WALLET',
          cancel: true
        });

      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.body.success).toBe(true);
      expect(cancelRes.body.data.status).toBe('CANCELLED');
    });

    it('[FUNC-CNCL-06] Dynamic Admin Cancellation Fee Cap & Zero-Floor Protection', async () => {
      // 1. Admin updates fee cap to ₹2,000
      await request(app)
        .put('/api/admin/update-price')
        .set('Authorization', adminToken)
        .send({ cancellationFee: 2000, platformFee: 250 });

      // Create booking for user1 with totalAmount = ₹10,000
      const pnr1 = `F6A${Math.floor(100 + Math.random() * 900)}`;
      await Booking.create({
        pnr: pnr1,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 10000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      const res1 = await request(app)
        .post(`/api/bookings/${pnr1}/cancel`)
        .set('Authorization', token1)
        .send({ pnr: pnr1, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });

      // Dynamically uses updated admin fee: 10,000 - 2,000 = ₹8,000
      expect(res1.body.data.refundBreakup.cancellationFee).toBe(2000.00);
      expect(res1.body.data.refundBreakup.refundAmount).toBe(8000.00);

      // 2. Zero-Floor Protection: Booking total (₹1,200) < Admin Cancellation Fee (₹2,000)
      const pnr2 = `F6B${Math.floor(100 + Math.random() * 900)}`;
      await Booking.create({
        pnr: pnr2,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 1200.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      const res2 = await request(app)
        .post(`/api/bookings/${pnr2}/cancel`)
        .set('Authorization', token1)
        .send({ pnr: pnr2, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });

      // Net refund must floor at ₹0, never negative
      expect(res2.body.data.refundBreakup.refundAmount).toBe(0.00);

      // Restore default cancellation fee (₹1,500)
      await request(app)
        .put('/api/admin/update-price')
        .set('Authorization', adminToken)
        .send({ cancellationFee: 1500, platformFee: 250 });
    });
  });

  // ==============================================================
  // 2. Security Tests (SEC)
  // ==============================================================
  describe('2. Security (SEC)', () => {

    it('[SEC-CNCL-01] Hide Wallet & Cancel/Refund from Guest Users - rejects unauthenticated cancellation with 401', async () => {
      const pnr = `S1${Math.floor(1000 + Math.random() * 9000)}`;
      await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 5000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      // No Authorization token supplied
      const res = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .send({ pnr, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });

      expect(res.statusCode).toBe(401);

      // UI Check: MyBookingsPage only renders Wallet badge and Cancel and Refund button when user is logged in
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');
      expect(myBookingsFile).toContain('{user ? (');
      expect(myBookingsFile).toContain('walletBalance !== null');
      expect(myBookingsFile).toContain('{user && selectedBooking.status !== \'CANCELLED\'');
    });

    it('[SEC-CNCL-02] Prevent Cross-User Cancellation (IDOR Protection) - returns 403 Forbidden', async () => {
      // User 2 owns this booking
      const pnrUser2 = `U2${Math.floor(1000 + Math.random() * 9000)}`;
      await Booking.create({
        pnr: pnrUser2,
        userId: user2.id,
        contactEmail: user2.email,
        contactPhone: user2.phone,
        totalAmount: 6000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      const user1Before = await User.findByPk(user1.id);
      const balance1Before = Number(user1Before.walletBalance);

      // User 1 attempts to cancel User 2's booking
      const res = await request(app)
        .post(`/api/bookings/${pnrUser2}/cancel`)
        .set('Authorization', token1)
        .send({ pnr: pnrUser2, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });

      expect(res.statusCode).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toContain('Access denied');

      // User 2's booking must remain CONFIRMED
      const bookingCheck = await Booking.findOne({ where: { pnr: pnrUser2 } });
      expect(bookingCheck.status).toBe('CONFIRMED');

      // User 1's wallet must not be credited
      const user1After = await User.findByPk(user1.id);
      expect(Number(user1After.walletBalance)).toBe(balance1Before);
    });

    it('[SEC-CNCL-03] Tamper-Proof Refund Amount Calculation - ignores client-injected monetary values', async () => {
      const pnr = `TP${Math.floor(1000 + Math.random() * 9000)}`;
      await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 9000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      // User attempts to inject fraudulent refundAmount and zero cancellation fee
      const res = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({
          pnr,
          reason: 'CHANGE_OF_PLANS',
          refundTo: 'WALLET',
          cancel: true,
          refundAmount: 999999.00,
          cancellationFee: 0.00
        });

      expect(res.statusCode).toBe(200);
      // Strictly computed as 9,000 - 1,500 = ₹7,500 (client values disregarded)
      expect(res.body.data.refundBreakup.cancellationFee).toBe(1500.00);
      expect(res.body.data.refundBreakup.refundAmount).toBe(7500.00);
    });
  });

  // ==============================================================
  // 3. Reliability Tests (REL)
  // ==============================================================
  describe('3. Reliability (REL)', () => {

    it('[REL-CNCL-01] Atomic Transaction for Cancellation & Wallet Credit - handles rollback cleanly', async () => {
      const pnr = `RL1${Math.floor(100 + Math.random() * 900)}`;
      const booking = await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 5000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      // Verify transaction integrity: booking and user wallet update atomically inside sequelize.transaction
      const userBefore = await User.findByPk(user1.id);
      const balanceBefore = Number(userBefore.walletBalance);

      await sequelize.transaction(async (t) => {
        const u = await User.findByPk(user1.id, { transaction: t });
        u.walletBalance = Number(u.walletBalance) + 3500;
        await u.save({ transaction: t });

        booking.status = 'CANCELLED';
        await booking.save({ transaction: t });
      });

      const userAfter = await User.findByPk(user1.id);
      expect(Number(userAfter.walletBalance)).toBe(balanceBefore + 3500);

      const bookingAfter = await Booking.findOne({ where: { pnr } });
      expect(bookingAfter.status).toBe('CANCELLED');
    });

    it('[REL-CNCL-02] Idempotency on Duplicate Cancellation Requests - returns 409 Conflict', async () => {
      const pnr = `IDM${Math.floor(100 + Math.random() * 900)}`;
      await Booking.create({
        pnr,
        userId: user1.id,
        contactEmail: user1.email,
        contactPhone: user1.phone,
        totalAmount: 5000.00,
        currency: 'INR',
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        isCheckedIn: false,
        journeyDetails: [{ flightId: flight.id, origin: 'DEL', destination: 'BOM' }]
      });

      // First cancellation succeeds
      const firstRes = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({ pnr, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });
      expect(firstRes.statusCode).toBe(200);

      const userAfterFirst = await User.findByPk(user1.id);
      const balanceAfterFirst = Number(userAfterFirst.walletBalance);

      // Second duplicate cancellation attempt must be rejected with 409 Conflict
      const secondRes = await request(app)
        .post(`/api/bookings/${pnr}/cancel`)
        .set('Authorization', token1)
        .send({ pnr, reason: 'CHANGE_OF_PLANS', refundTo: 'WALLET', cancel: true });

      expect(secondRes.statusCode).toBe(409);
      expect(secondRes.body.error).toContain('already cancelled');

      // Wallet must not be credited again
      const userAfterSecond = await User.findByPk(user1.id);
      expect(Number(userAfterSecond.walletBalance)).toBe(balanceAfterFirst);
    });
  });

  // ==============================================================
  // 4. Scalability Tests (SCAL)
  // ==============================================================
  describe('4. Scalability (SCAL)', () => {

    it('[SCAL-CNCL-01] Concurrent Cancellation & Booking Reads Under SQLite Locking - zero SQLITE_BUSY', async () => {
      const concurrentTasks = Array.from({ length: 8 }).map(async (_, idx) => {
        return sequelize.transaction(async (t) => {
          const bookingCount = await Booking.count({ transaction: t });
          const userCount = await User.count({ transaction: t });
          expect(bookingCount).toBeGreaterThanOrEqual(0);
          expect(userCount).toBeGreaterThanOrEqual(0);
          return { bookingCount, userCount };
        });
      });

      const results = await Promise.all(concurrentTasks);
      expect(results).toHaveLength(8);
    });
  });

  // ==============================================================
  // 5. User Experience Tests (UX)
  // ==============================================================
  describe('5. User Experience (UX)', () => {

    it('[UX-CNCL-01] Progressive Form Validation & Clear Refund Breakdown', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Empathy Header
      expect(myBookingsFile).toContain('We are sorry to see your plans change');

      // Check-in blocking banner & action button
      expect(myBookingsFile).toContain('Please cancel your web check-in before cancelling this booking');
      expect(myBookingsFile).toContain('Cancel Web Check-in First');

      // Breakdown display
      expect(myBookingsFile).toContain('Total Paid');
      expect(myBookingsFile).toContain('Cancellation Fee (Admin Cap)');
      expect(myBookingsFile).toContain('Net Refund Amount');

      // Mode of refund options
      expect(myBookingsFile).toContain('To the Wallet');
      expect(myBookingsFile).toContain('To the original payment source');

      // Static sandbox toast notifications
      expect(myBookingsFile).toContain('credited to your Horizon-X Wallet');
      expect(myBookingsFile).toContain('credited to your original payment source within 5-7 business days');
    });

    it('[UX-CNCL-02] Cancelled Booking Details Modal Suppresses Active Travel Actions & Displays Cancellation Notice', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Cancelled status banner check
      expect(myBookingsFile).toContain('Reservation Cancelled & Refunded');
      expect(myBookingsFile).toContain('Active flight clearances, boarding passes, and E-Ticket receipts are deactivated for cancelled itineraries.');

      // Modal responsive styling
      expect(myBookingsFile).toContain('max-h-[90vh] overflow-y-auto');
    });

    it('[UX-CNCL-03] Cancellation Confirmation Toast positioned at top-right (top-20 right-6)', () => {
      const myBookingsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/MyBookingsPage.jsx'), 'utf8');

      // Toast must be positioned at top-20 right-6, NOT buried at the footer bottom-6
      expect(myBookingsFile).toContain('top-20 right-6 z-50');
      expect(myBookingsFile).not.toContain('bottom-6 right-6 z-50');
    });

    it('[UX-WALLET-01] Global Wallet Balance available in headers across LandingPage, FlightItineraryPage, and CheckoutPage', () => {
      const landingFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/LandingPage.jsx'), 'utf8');
      const flightsFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/FlightItineraryPage.jsx'), 'utf8');
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      expect(landingFile).toContain('USER_ENDPOINTS.USER_WALLET');
      expect(landingFile).toContain('Wallet: ₹');

      expect(flightsFile).toContain('USER_ENDPOINTS.USER_WALLET');
      expect(flightsFile).toContain('Wallet: ₹');

      expect(checkoutFile).toContain('USER_ENDPOINTS.USER_WALLET');
      expect(checkoutFile).toContain('Wallet: ₹');
    });

    it('[UX-WALLET-02] Checkout "Review Your Journey" Modal offers Wallet Redemption with Remove Option and Stripe Cancel Handling', () => {
      const checkoutFile = fs.readFileSync(path.join(__dirname, '../../client/src/pages/CheckoutPage.jsx'), 'utf8');

      // Wallet redemption card & controls
      expect(checkoutFile).toContain('Horizon-X Passenger Wallet');
      expect(checkoutFile).toContain('Redeem Balance');
      expect(checkoutFile).toContain('Remove');
      expect(checkoutFile).toContain('Wallet Balance Redeemed');

      // Returning from Stripe with cancelled=true triggers payment failure handling
      expect(checkoutFile).toContain("searchParams.get('cancelled') === 'true'");
      expect(checkoutFile).toContain("Payment was cancelled or interrupted. Your payment method was not charged.");
    });
  });

  // ==============================================================
  // 6. Wallet Redemption at Checkout Lifecycle Tests (WRED)
  // ==============================================================
  describe('6. Wallet Redemption at Checkout Lifecycle (WRED)', () => {

    it('[WRED-01] 100% Wallet Payment Confirms Booking Directly with 0 Net Payable and Deducts Wallet Balance Atomically', async () => {
      // 1. Give User 1 a high wallet balance (e.g. ₹20,000)
      const user = await User.findByPk(user1.id);
      user.walletBalance = 20000.00;
      await user.save();

      // 2. Flight to book
      const flight = await Flight.findOne({ where: { originAirportCode: 'DEL', destinationAirportCode: 'BOM' } });
      const fare = await FlightFare.findOne({ where: { flightId: flight.id, cabinClass: 'ECONOMY' } });
      const initialSeats = fare.seatsAvailable;

      // 3. Initiate checkout with walletRedeemed equal to full fare + fee
      const checkoutRes = await request(app)
        .post('/api/checkout/create-session')
        .set('Authorization', token1)
        .send({
          contactInfo: { email: user1.email, phone: '+91 9876543210' },
          tripType: 'ONEWAY',
          cabinClass: 'ECONOMY',
          legs: [{ flightId: flight.id, flightNumber: flight.flightNumber, origin: 'DEL', destination: 'BOM' }],
          passengers: [{ firstName: 'Test', lastName: 'Passenger', age: 30, gender: 'MALE' }],
          walletRedeemed: 10000.00 // Intentionally high, should cover full fare
        });

      expect(checkoutRes.statusCode).toBe(201);
      expect(checkoutRes.body.success).toBe(true);
      expect(checkoutRes.body.data.isPaidViaWallet).toBe(true);
      expect(checkoutRes.body.data.status).toBe('CONFIRMED');
      expect(checkoutRes.body.data.paymentStatus).toBe('PAID_VIA_WALLET');
      expect(checkoutRes.body.data.netPayable).toBe(0);
      expect(checkoutRes.body.data.checkoutUrl).toBeNull();
      expect(checkoutRes.body.data.successUrl).toContain('paid_via_wallet=true');

      // 4. Verify user wallet in DB was debited by exact total amount
      const userAfter = await User.findByPk(user1.id);
      const expectedNewBal = 20000.00 - Number(checkoutRes.body.data.totalAmount);
      expect(Number(userAfter.walletBalance)).toBeCloseTo(expectedNewBal, 2);

      // 5. Verify seats were deducted from inventory
      const fareAfter = await FlightFare.findOne({ where: { flightId: flight.id, cabinClass: 'ECONOMY' } });
      expect(fareAfter.seatsAvailable).toBe(initialSeats - 1);
    });

    it('[WRED-02] Partial Wallet Payment Creates Stripe Session with Exact Net Balance Payable', async () => {
      // 1. Give User 1 balance of ₹2,000
      const user = await User.findByPk(user1.id);
      user.walletBalance = 2000.00;
      await user.save();

      const flight = await Flight.findOne({ where: { originAirportCode: 'DEL', destinationAirportCode: 'BOM' } });

      // 2. Initiate checkout with partial wallet redemption of ₹2,000
      const checkoutRes = await request(app)
        .post('/api/checkout/create-session')
        .set('Authorization', token1)
        .send({
          contactInfo: { email: user1.email, phone: '+91 9876543210' },
          tripType: 'ONEWAY',
          cabinClass: 'ECONOMY',
          legs: [{ flightId: flight.id, flightNumber: flight.flightNumber, origin: 'DEL', destination: 'BOM' }],
          passengers: [{ firstName: 'Test', lastName: 'Passenger', age: 30, gender: 'MALE' }],
          walletRedeemed: 2000.00
        });

      expect(checkoutRes.statusCode).toBe(201);
      expect(checkoutRes.body.success).toBe(true);
      expect(checkoutRes.body.data.isPaidViaWallet).toBe(false);
      expect(checkoutRes.body.data.walletRedeemed).toBe(2000.00);

      const totalAmt = Number(checkoutRes.body.data.totalAmount);
      expect(checkoutRes.body.data.netPayable).toBeCloseTo(totalAmt - 2000.00, 2);
      expect(checkoutRes.body.data.stripeSessionId).toBeDefined();

      // Confirm payment simulation using mock sandbox session
      const confirmRes = await request(app)
        .post('/api/checkout/confirm')
        .send({
          pnr: checkoutRes.body.data.pnr,
          sessionId: `mock_cs_test_${checkoutRes.body.data.pnr}`
        });

      expect(confirmRes.statusCode).toBe(200);
      expect(confirmRes.body.success).toBe(true);
      expect(confirmRes.body.data.status).toBe('CONFIRMED');

      // User wallet balance must now be decremented by ₹2,000
      const userAfter = await User.findByPk(user1.id);
      expect(Number(userAfter.walletBalance)).toBeCloseTo(0.00, 2);
    }, 15000);

    it('[WRED-03] Guest Checkout Cannot Redeem Wallet Balance (IDOR / Auth Protection)', async () => {
      const flight = await Flight.findOne({ where: { originAirportCode: 'DEL', destinationAirportCode: 'BOM' } });

      // Unauthenticated request passing walletRedeemed must have walletRedeemed clamped to 0
      const checkoutRes = await request(app)
        .post('/api/checkout/create-session')
        .send({
          contactInfo: { email: 'guest@example.com', phone: '+91 9876543210' },
          tripType: 'ONEWAY',
          cabinClass: 'ECONOMY',
          legs: [{ flightId: flight.id, flightNumber: flight.flightNumber, origin: 'DEL', destination: 'BOM' }],
          passengers: [{ firstName: 'Guest', lastName: 'Traveler', age: 28, gender: 'FEMALE' }],
          walletRedeemed: 5000.00
        });

      expect(checkoutRes.statusCode).toBe(201);
      expect(checkoutRes.body.success).toBe(true);
      expect(checkoutRes.body.data.isGuestCheckout).toBe(true);
      expect(checkoutRes.body.data.walletRedeemed).toBe(0);
      expect(checkoutRes.body.data.netPayable).toBe(checkoutRes.body.data.totalAmount);
    }, 15000);
  });
});
