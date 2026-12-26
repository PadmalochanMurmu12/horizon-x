const env = require('./config/env');
const { initSentry, Sentry } = require('./config/sentry');
initSentry();

const express = require('express');
const cors    = require('cors');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { Op }  = require('sequelize');
const swaggerUi   = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

// Models & Config
const { sequelize, Flight, User, Location, Airline } = require('./models');
const { seedDatabase } = require('./utils/seeder');
const { seedCancellationDefaults } = require('./utils/cancellation.seeder');

// Middleware — single source of truth
const { authMiddleware, adminAuthMiddleware } = require('./middleware/auth');
const noCache = require('./middleware/noCache');

// Router Imports
const itineraryRoutes = require('./routes/itinerary.routes');
const airlineRoutes   = require('./routes/airlineRoutes');
const checkoutRoutes  = require('./routes/checkout.routes');
const cancellationRoutes = require('./routes/cancellation.routes');
const bookingRoutes   = require('./routes/booking.routes');
const checkinRoutes   = require('./routes/checkin.routes');
const cancellationController = require('./controllers/cancellation.controller');
const bookingController = require('./controllers/booking.controller');
const checkoutController = require('./controllers/checkout.controller');
const flightStatusController = require('./controllers/flightStatus.controller');

const app = express();
const {
  PORT,
  NODE_ENV,
  JWT_SECRET,
  ADMIN_USERNAME,
  ADMIN_PASSWORD,
  MOCK_EMAIL_OTP,
  MOCK_PHONE_OTP,
  MOCK_OTP,
  DEFAULT_PASSENGER_PASSWORD,
  CORS_ALLOWED_ORIGINS,
  SENTRY_DSN
} = env;

// ─── Admin password hash caching ─────────────────────────────────────────────
let _adminPwHash = null;
const getAdminPwHash = async () => {
  if (!_adminPwHash) _adminPwHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  return _adminPwHash;
};

// ==========================================
// SWAGGER CONFIGURATION
// ==========================================
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Horizon-X API Documentation',
      version: '1.0.0',
      description: 'RESTful aviation endpoints for the Horizon-X flight booking and fleet management system.',
    },
    servers: [{ url: `http://localhost:${PORT}`, description: 'Local Ground Control Server' }],
    tags: [
      { name: 'Itinerary Engine',       description: 'Flight search, sector pairing, and connection logic' },
      { name: 'Checkout & Bookings',    description: 'Stripe payments, PNR reservation, and boarding pass retrieval' },
      { name: 'Cancellation & Refunds', description: 'Flight cancellation, refund calculations, passenger wallet, and fee configs' },
      { name: 'Admin Panel',            description: 'Ground control and fleet operations administration' },
      { name: 'User Panel',             description: 'Passenger onboarding, authentication, and profile management' },
      { name: 'Utility APIs',           description: 'Avionics diagnostics, database seeder, and public airport lookups' }
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter your passenger session token (format: Bearer <token>)',
        },
      },
    },
  },
  apis: ['./index.js', './routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
if (NODE_ENV !== 'production') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// ==========================================
// GLOBAL MIDDLEWARE STACK
// ==========================================
app.set('trust proxy', 1);
app.disable('etag');
app.disable('x-powered-by');

// Restrict CORS strictly to origins listed in server/.env (CORS_ALLOWED_ORIGINS / CLIENT_ORIGIN)
app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests with no Origin header (curl, server-to-server, webhooks, Jest/Supertest)
    if (!origin) {
      return callback(null, true);
    }
    const normalizedOrigin = String(origin).trim().replace(/\/+$/, '');
    if (CORS_ALLOWED_ORIGINS.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    const corsError = new Error('Origin is not permitted by CORS policy.');
    corsError.statusCode = 403;
    return callback(corsError);
  },
  credentials: true
}));

// ==========================================
// STRIPE ASYNCHRONOUS WEBHOOK DISPATCH
// Must be mounted before express.json() to preserve raw Buffer for cryptographic signature verification
// ==========================================
app.post(
  '/api/checkout/webhook',
  express.raw({ type: 'application/json' }),
  checkoutController.handleStripeWebhook
);

// Raw binary avatar upload (MUST be mounted before express.json() to preserve exact binary BLOB bytes)
const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB strict max

const detectImageMime = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // WEBP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
};

app.put(
  '/api/users/profile/avatar',
  authMiddleware,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' }),
  async (req, res) => {
    try {
      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AVATAR_MIMES.has(contentType)) {
        return res.status(400).json({ error: 'Only JPG, JPEG, PNG, and WEBP images are allowed.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Image file payload is empty.' });
      }
      if (req.body.length > MAX_AVATAR_BYTES) {
        return res.status(413).json({ error: 'Avatar image must not exceed 2 MB.' });
      }
      const detectedMime = detectImageMime(req.body);
      if (!detectedMime || !ALLOWED_AVATAR_MIMES.has(detectedMime)) {
        return res.status(400).json({ error: 'Invalid image binary content. Upload a valid JPG, PNG, or WEBP file.' });
      }

      const user = await User.findByPk(req.user.userId);
      if (!user) return res.status(404).json({ error: 'Passenger profile not found.' });

      user.avatar = req.body;
      user.avatarMime = detectedMime;
      await user.save();

      return res.status(200).json({
        success: true,
        message: 'Profile photo updated successfully.',
        data: {
          hasAvatar: true,
          avatarMime: detectedMime,
          avatarUrl: `/api/users/${user.id}/avatar?v=${Date.now()}`
        }
      });
    } catch (error) {
      console.error('Avatar upload error:', error.message);
      return res.status(500).json({ error: 'Unable to save profile photo.' });
    }
  }
);

app.delete('/api/users/profile/avatar', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId);
    if (!user) return res.status(404).json({ error: 'Passenger profile not found.' });
    user.avatar = null;
    user.avatarMime = null;
    await user.save();
    return res.status(200).json({ success: true, message: 'Profile photo removed.' });
  } catch {
    return res.status(500).json({ error: 'Unable to remove profile photo.' });
  }
});

// Payload limit for JSON routes
app.use(express.json({ limit: '10mb' }));

// Anti-cache header enforcement
app.use(noCache);

// Defensive Request Guard Middleware
app.use((req, res, next) => {
  if (req.path.includes('/complete') || req.path.includes('/webhook') || req.path.includes('/avatar')) {
    return next();
  }
  if (
    (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') &&
    (!req.body || Object.keys(req.body).length === 0)
  ) {
    return res.status(400).json({ error: 'Malformed flight dispatch payload. Please verify your Content-Type headers and request body.' });
  }
  next();
});

// ==========================================
// MODULE ROUTE MOUNTS
// ==========================================
app.use('/api/airlines',     airlineRoutes);
app.use('/api/itinerary',    itineraryRoutes);
app.use('/api/checkout',     checkoutRoutes);
app.use('/api/cancellation', cancellationRoutes);
app.use('/api/bookings',     bookingRoutes);
app.use('/api/checkin',      checkinRoutes);

// ==========================================
// UTILITY APIs
// ==========================================

/**
 * @openapi
 * /api/health:
 *   get:
 *     summary: System avionics health check
 *     tags:
 *       - Utility APIs
 *     responses:
 *       200:
 *         description: Avionics operational
 */
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'UP', message: 'All avionics systems nominal. Horizon-X is airborne and operational!' });
});

/**
 * @openapi
 * /api/flight-status:
 *   get:
 *     summary: Public Flight Status Radar (Departures & Arrivals)
 *     description: Real-time public radar tracking flight status, scheduled departure, arrival, terminals, and gates. Requires NO user or admin authentication.
 *     tags:
 *       - Utility APIs
 *     parameters:
 *       - in: query
 *         name: flightNumber
 *         schema:
 *           type: string
 *         example: QP-1102
 *       - in: query
 *         name: origin
 *         schema:
 *           type: string
 *         example: DEL
 *       - in: query
 *         name: destination
 *         schema:
 *           type: string
 *         example: BOM
 *       - in: query
 *         name: date
 *         schema:
 *           type: string
 *         example: "2026-11-14"
 *     responses:
 *       200:
 *         description: Real-time flight status manifest
 */
app.get('/api/flight-status', flightStatusController.getPublicFlightStatus);
app.get('/api/flights/status', flightStatusController.getPublicFlightStatus);

/**
 * @openapi
 * /api/test-seed:
 *   get:
 *     summary: Trigger manual database seeding
 *     tags:
 *       - Utility APIs
 *     responses:
 *       200:
 *         description: Flight database seeded successfully
 *       500:
 *         description: Seeding error details
 */
app.get('/api/test-seed', async (req, res) => {
  if (NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found.' });
  }
  try {
    await seedDatabase();
    res.json({ message: 'Flight schedules and navigational routes synchronized successfully.' });
  } catch (error) {
    console.error('Manual seed error:', error.message);
    res.status(500).json({ error: 'Failed to synchronize flight schedules.' });
  }
});

/**
 * @openapi
 * /api/airports:
 *   get:
 *     summary: Retrieve operational airports (public)
 *     description: Returns accessible airports for departure and arrival selections on flight booking forms.
 *     tags:
 *       - Utility APIs
 *     responses:
 *       200:
 *         description: List of accessible airports
 *       500:
 *         description: Airport retrieval error
 */
app.get('/api/airports', async (req, res) => {
  try {
    const airports = await Location.findAll({ where: { isAccessible: true } });
    res.status(200).json(airports);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve operational airport directory at this time. Please try again shortly.' });
  }
});

// ==========================================
// ADMIN PANEL (GROUND CONTROL)
// ==========================================

/**
 * @openapi
 * /api/admin/login:
 *   post:
 *     summary: Ground Control Admin authentication
 *     tags:
 *       - Admin Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *                 description: Configured administrator email (ADMIN_USERNAME)
 *               password:
 *                 type: string
 *                 description: Configured administrator password (ADMIN_PASSWORD)
 *     responses:
 *       200:
 *         description: Ground Control access granted
 *       401:
 *         description: Ground Control clearance denied
 */
app.post('/api/admin/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const isUsernameMatch = username === ADMIN_USERNAME;
    const isPasswordMatch = isUsernameMatch && (await bcrypt.compare(password, await getAdminPwHash()));

    if (!isUsernameMatch || !isPasswordMatch) {
      return res.status(401).json({ error: 'Ground Control clearance denied: Invalid administrative credentials.' });
    }

    const token = jwt.sign({ userId: 'system_root_admin', role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
    return res.status(200).json({
      message: 'Ground Control clearance granted. Welcome to Horizon-X Operations.',
      token: `Bearer ${token}`
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected ground control turbulence. Please try again shortly.' });
  }
});

/**
 * @openapi
 * /api/admin/forgot-password:
 *   post:
 *     summary: Request Ground Control Admin password reset
 *     tags:
 *       - Admin Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *             properties:
 *               email:
 *                 type: string
 *                 description: Registered administrator email (ADMIN_USERNAME)
 *     responses:
 *       200:
 *         description: Reset code dispatched
 *       404:
 *         description: Admin record not found
 */
app.post('/api/admin/forgot-password', async (req, res) => {
  try {
    const email = req.body.email || req.body.username || req.body.identifier;
    if (!email || email.trim().toLowerCase() !== ADMIN_USERNAME.toLowerCase()) {
      return res.status(404).json({
        error: 'Ground Control verification failed: No administrator account found with this email.'
      });
    }

    res.status(200).json({
      message: 'Admin password reset code dispatched successfully.',
      info: 'Ground Control clearance: Enter the 4-digit security code defined in your environment.'
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected ground control turbulence while processing password reset.' });
  }
});

/**
 * @openapi
 * /api/admin/reset-password:
 *   post:
 *     summary: Reset Ground Control Admin password using 4-digit OTP
 *     tags:
 *       - Admin Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - otp
 *               - newPassword
 *             properties:
 *               email:
 *                 type: string
 *                 description: Registered administrator email (ADMIN_USERNAME)
 *               otp:
 *                 type: string
 *                 description: 4-digit security code configured via MOCK_OTP
 *               newPassword:
 *                 type: string
 *                 description: New administrator password (min 8 chars with a number)
 *     responses:
 *       200:
 *         description: Password updated
 *       401:
 *         description: OTP mismatch
 *       400:
 *         description: Invalid password format
 */
app.post('/api/admin/reset-password', async (req, res) => {
  try {
    const { email, username, identifier, otp, newPassword } = req.body;
    const targetEmail = email || username || identifier;

    if (!targetEmail || targetEmail.trim().toLowerCase() !== ADMIN_USERNAME.toLowerCase()) {
      return res.status(404).json({
        error: 'Ground Control verification failed: No administrator account found with this email.'
      });
    }

    if (!otp || String(otp).trim() !== String(MOCK_OTP).trim()) {
      return res.status(401).json({
        error: 'Invalid or incorrect 4-digit OTP. Ground Control verification code mismatch.'
      });
    }

    if (!newPassword || newPassword.length < 8 || !/\d/.test(newPassword)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters long and contain at least one number.'
      });
    }

    const isSameAsOld = await bcrypt.compare(newPassword, await getAdminPwHash());
    if (isSameAsOld) {
      return res.status(400).json({
        error: 'New password cannot be the same as your current password. Please choose a different password.'
      });
    }

    _adminPwHash = await bcrypt.hash(newPassword, 10);

    res.status(200).json({
      message: 'Ground Control credentials updated successfully. You may now sign in with your new password.'
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected ground control turbulence while updating password.' });
  }
});

/**
 * @openapi
 * /api/cities:
 *   get:
 *     summary: Retrieve operational cities (Admin view)
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Operational cities list
 */
app.get('/api/cities', adminAuthMiddleware, async (req, res) => {
  try {
    const operationalCities = await Location.findAll({ where: { isAccessible: true } });
    res.status(200).json(operationalCities);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve operational city directory.' });
  }
});

/**
 * @openapi
 * /api/flights:
 *   get:
 *     summary: Retrieve scheduled flights manifest (Admin view)
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Scheduled flight schedules
 */
app.get('/api/flights', adminAuthMiddleware, async (req, res) => {
  try {
    const flights = await Flight.findAll({
      include: ['airlineData', 'originData', 'destinationData']
    });
    res.json(flights);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve scheduled flight manifests.' });
  }
});

const updateFlightStatusHandler = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const validStatuses = ['SCHEDULED', 'DELAYED', 'CANCELLED', 'COMPLETED'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid flight status: ${status}. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const flight = await Flight.findByPk(id);
    if (!flight) {
      return res.status(404).json({ success: false, error: 'Flight record not found.' });
    }

    flight.status = status;
    await flight.save();

    return res.status(200).json({
      success: true,
      message: `Flight ${flight.flightNumber} status has been updated to ${status}.`,
      data: flight
    });
  } catch (error) {
    console.error('Update Flight Status Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to update flight status.' });
  }
};

app.put('/api/admin/flights/:id/status', adminAuthMiddleware, updateFlightStatusHandler);
app.put('/api/flights/:id/status', adminAuthMiddleware, updateFlightStatusHandler);

/**
 * @openapi
 * /api/users:
 *   get:
 *     summary: Retrieve registered passenger accounts (Admin view)
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Passenger manifest registry
 */
app.get('/api/users', adminAuthMiddleware, async (req, res) => {
  try {
    const users = await User.findAll({ attributes: { exclude: ['password'] } });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Unable to retrieve passenger manifest records.' });
  }
});

/**
 * @openapi
 * /api/admin/fee-config:
 *   get:
 *     summary: Retrieve current fee configuration (Admin only)
 *     description: Returns current cancellation and platform fees. Requires Ground Control Admin authorization.
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Current fee configuration
 *       401:
 *         description: Admin authorization required
 */
app.get('/api/admin/fee-config', adminAuthMiddleware, cancellationController.getFeeConfig);
app.get('/api/fee-config', cancellationController.getFeeConfig);

/**
 * @openapi
 * /api/admin/update-price:
 *   put:
 *     summary: Update global cancellation and platform fees (Admin only)
 *     description: Ground Control Admin can set global cancellationFee and platformFee rendered across all users.
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - cancellationFee
 *               - platformFee
 *             properties:
 *               cancellationFee:
 *                 type: number
 *                 example: 1200.00
 *               platformFee:
 *                 type: number
 *                 example: 200.00
 *     responses:
 *       200:
 *         description: Fee configuration updated successfully
 *       401:
 *         description: Admin authorization required
 */
app.put('/api/admin/update-price', adminAuthMiddleware, cancellationController.updateFeeConfig);
app.post('/api/admin/update-price', adminAuthMiddleware, cancellationController.updateFeeConfig);

/**
 * @openapi
 * /api/admin/bookings/{pnr}/complete:
 *   put:
 *     summary: Manually mark a booking/journey as completed (Admin only)
 *     tags:
 *       - Admin Panel
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: pnr
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking marked as completed
 *       400:
 *         description: Cannot mark cancelled booking
 *       401:
 *       403:
 *         description: Admin authorization required
 */
app.put('/api/admin/bookings/:pnr/complete', adminAuthMiddleware, bookingController.markBookingCompleted);
app.post('/api/admin/bookings/:pnr/complete', adminAuthMiddleware, bookingController.markBookingCompleted);
app.delete('/api/admin/bookings/:pnr', adminAuthMiddleware, bookingController.deleteBooking);

// ==========================================
// USER PANEL (PASSENGER ONBOARDING & PROFILE)
// ==========================================

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     summary: Register a new passenger profile
 *     tags:
 *       - User Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - email
 *               - phone
 *               - password
 *               - gender
 *               - dob
 *               - nationality
 *               - emailOtp
 *               - phoneOtp
 *             properties:
 *               firstName:
 *                 type: string
 *                 example: John
 *               lastName:
 *                 type: string
 *                 example: Doe
 *               email:
 *                 type: string
 *                 example: john@example.com
 *               phone:
 *                 type: string
 *                 example: "+919876543210"
 *               password:
 *                 type: string
 *                 example: Password@123
 *               gender:
 *                 type: string
 *                 example: MALE
 *               dob:
 *                 type: string
 *                 example: "1995-05-15"
 *               nationality:
 *                 type: string
 *                 example: Indian
 *               emailOtp:
 *                 type: string
 *                 description: "4-digit email verification code configured via MOCK_EMAIL_OTP"
 *               phoneOtp:
 *                 type: string
 *                 description: "4-digit phone verification code configured via MOCK_PHONE_OTP"
 *     responses:
 *       201:
 *         description: Passenger onboarded successfully
 *       400:
 *         description: Security code verification error
 *       409:
 *         description: Passenger already registered
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const {
      firstName, lastName, email, phone,
      password, gender, dob, nationality, avatar,
      emailOtp, phoneOtp
    } = req.body;

    // Positive & Negative Input Validation
    if (!firstName || !lastName || !email || !phone || !password) {
      return res.status(400).json({
        error: 'Passenger profile requirement: First name, last name, email, phone number, and password are required.'
      });
    }

    if (password.length < 8 || !/\d/.test(password)) {
      return res.status(400).json({
        error: 'Password security requirement: Minimum 8 characters with at least one numeric digit.'
      });
    }

    // Environment-configured OTP verification (MOCK_EMAIL_OTP, MOCK_PHONE_OTP)
    if (!emailOtp || !phoneOtp || emailOtp.length !== 4 || phoneOtp.length !== 4) {
      return res.status(400).json({
        error: 'Security clearance failed: Both your Email and Phone verification codes must be exactly 4 digits.'
      });
    }
    if (emailOtp === phoneOtp) {
      return res.status(400).json({
        error: 'Security protocol: Email and Phone verification codes must be distinct from each other.'
      });
    }
    if (emailOtp !== MOCK_EMAIL_OTP || phoneOtp !== MOCK_PHONE_OTP) {
      return res.status(401).json({
        error: 'Security clearance failed: Incorrect Email or Phone verification code.'
      });
    }

    const existingUser = await User.findOne({
      where: { [Op.or]: [{ email }, { phone }] }
    });
    if (existingUser) {
      return res.status(409).json({
        error: 'Passenger manifest conflict: An account is already registered with this email address or contact number.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create({
      firstName, lastName, email, phone,
      password: hashedPassword, gender, dob, nationality, avatar
    });

    res.status(201).json({
      message: 'Welcome aboard! Your Horizon-X passenger profile is officially registered and cleared for takeoff.',
      userId: newUser.id
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while creating your passenger profile. Please try again shortly.' });
  }
});

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Passenger login check-in
 *     tags:
 *       - User Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - identifier
 *               - password
 *             properties:
 *               identifier:
 *                 type: string
 *                 example: john@example.com
 *               password:
 *                 type: string
 *                 example: Password@123
 *     responses:
 *       200:
 *         description: Check-in authorization successful
 *       401:
 *         description: Credentials verification failed
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Boarding verification required: Please provide your email/phone and password to proceed.' });
    }

    const user = await User.findOne({
      where: { [Op.or]: [{ email: identifier }, { phone: identifier }] }
    });
    if (!user || !user.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        error: 'Boarding authorization denied: Invalid credentials. Please verify your registered email/phone and password.'
      });
    }

    const token = jwt.sign({ userId: user.id, role: 'user' }, JWT_SECRET, { expiresIn: '2h' });
    res.json({
      message: 'Identity verified. You are cleared for departure! Welcome back.',
      token: `Bearer ${token}`
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence during check-in. Please try again shortly.' });
  }
});

/**
 * @openapi
 * /api/auth/forgot-password:
 *   post:
 *     summary: Request passenger password reset
 *     tags:
 *       - User Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - identifier
 *             properties:
 *               identifier:
 *                 type: string
 *                 example: john@example.com
 *     responses:
 *       200:
 *         description: Reset dispatch dispatched
 *       404:
 *         description: Passenger not found
 */
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { identifier } = req.body;
    const user = await User.findOne({
      where: { [Op.or]: [{ email: identifier }, { phone: identifier }] }
    });
    if (!user) {
      return res.status(404).json({
        error: 'Flight manifest check: No passenger record found matching that email address or phone number.'
      });
    }

    res.status(200).json({
      message: 'Password reset dispatch transmitted successfully. Please verify your security code.',
      info: 'Ground Control clearance: Enter the 4-digit security code defined in your environment.'
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while processing your password reset.' });
  }
});

/**
 * @openapi
 * /api/auth/reset-password:
 *   post:
 *     summary: Confirm password update with security verification codes
 *     tags:
 *       - User Panel
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - identifier
 *               - emailOtp
 *               - phoneOtp
 *               - newPassword
 *             properties:
 *               identifier:
 *                 type: string
 *                 example: john@example.com
 *               emailOtp:
 *                 type: string
 *                 description: "4-digit email verification code configured via MOCK_EMAIL_OTP"
 *               phoneOtp:
 *                 type: string
 *                 description: "4-digit phone verification code configured via MOCK_PHONE_OTP"
 *               newPassword:
 *                 type: string
 *                 example: NewPassword@123
 *     responses:
 *       200:
 *         description: Password updated
 *       401:
 *         description: Security code mismatch
 */
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { identifier, otp, emailOtp, phoneOtp, newPassword } = req.body;

    const isSingleOtpValid = otp && String(otp).trim() === String(MOCK_OTP).trim();
    const isDualOtpValid = emailOtp === MOCK_EMAIL_OTP && phoneOtp === MOCK_PHONE_OTP;

    if (!isSingleOtpValid && !isDualOtpValid) {
      return res.status(401).json({
        error: 'Invalid or incorrect 4-digit OTP. Verification code mismatch.'
      });
    }

    if (!newPassword || newPassword.length < 8 || !/\d/.test(newPassword)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters long and contain at least one number.'
      });
    }

    const user = await User.findOne({
      where: { [Op.or]: [{ email: identifier }, { phone: identifier }] }
    });
    if (!user) {
      return res.status(404).json({ error: 'Flight manifest check: No passenger record found matching that identifier.' });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      message: 'Security credentials updated successfully. You may now proceed to check in with your new password.'
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while updating your security credentials.' });
  }
});

const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_RESENDS = 2;
const OTP_SESSION_TTL_MS = 15 * 60 * 1000;
const otpRateLimitStore = new Map();

const getOtpRateKey = ({ identifier, email, phone }) => {
  const mailPart = email ? String(email).trim().toLowerCase() : '';
  const phonePart = phone ? String(phone).trim().replace(/\D/g, '') : '';
  if (mailPart || phonePart) {
    return `guest:${mailPart}|${phonePart}`;
  }
  return `id:${String(identifier || '').trim().toLowerCase()}`;
};

/**
 * @openapi
 * /api/auth/send-otp:
 *   post:
 *     summary: Dispatch 4-digit verification code to email or phone for guest onboarding
 *     tags:
 *       - User Panel
 */
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const { identifier, email, phone, countryCode } = req.body;
    const target = identifier || email || phone;
    if (!target || !String(target).trim()) {
      return res.status(400).json({ error: 'Please enter your email or phone number to receive a verification code.' });
    }

    const now = Date.now();
    const rateKey = getOtpRateKey({ identifier, email, phone });
    let entry = otpRateLimitStore.get(rateKey);
    if (entry && now - entry.createdAt > OTP_SESSION_TTL_MS) {
      otpRateLimitStore.delete(rateKey);
      entry = null;
    }

    if (entry) {
      const elapsedMs = now - entry.lastSentAt;
      if (entry.resendsUsed >= OTP_MAX_RESENDS) {
        const retryAfterSeconds = elapsedMs < OTP_RESEND_COOLDOWN_MS
          ? Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000))
          : 60;
        return res.status(429).json({
          error: 'Maximum OTP resend limit reached (2/2). Please wait 1 minute before requesting a new OTP.',
          retryAfterSeconds,
          resendsUsed: entry.resendsUsed,
          maxResends: OTP_MAX_RESENDS,
          resendsRemaining: 0
        });
      }

      if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
        return res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting a new OTP.`,
          retryAfterSeconds,
          resendsUsed: entry.resendsUsed,
          maxResends: OTP_MAX_RESENDS,
          resendsRemaining: Math.max(0, OTP_MAX_RESENDS - entry.resendsUsed)
        });
      }
    }

    const nextEntry = entry
      ? { createdAt: entry.createdAt, lastSentAt: now, resendsUsed: entry.resendsUsed + 1 }
      : { createdAt: now, lastSentAt: now, resendsUsed: 0 };
    otpRateLimitStore.set(rateKey, nextEntry);

    const cleanId = String(target).trim();
    const dial = countryCode ? String(countryCode).trim() : '+91';
    const destination = (email && phone) ? `${email} and ${dial} ${phone}` : cleanId;
    const responsePayload = {
      message: `4-digit verification codes sent successfully to ${destination}.`,
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      resendsUsed: nextEntry.resendsUsed,
      maxResends: OTP_MAX_RESENDS,
      resendsRemaining: Math.max(0, OTP_MAX_RESENDS - nextEntry.resendsUsed)
    };
    if (NODE_ENV === 'test') {
      responsePayload.mockOtp = MOCK_OTP;
    }
    return res.status(200).json(responsePayload);
  } catch (error) {
    res.status(500).json({ error: 'Failed to dispatch verification code. Please try again.' });
  }
});

/**
 * @openapi
 * /api/auth/otp-login:
 *   post:
 *     summary: Verify 4-digit OTP and complete instant passenger sign-in/onboarding
 *     tags:
 *       - User Panel
 */
app.post('/api/auth/otp-login', async (req, res) => {
  try {
    let { identifier, email, phone, otp, emailOtp, phoneOtp, firstName, lastName } = req.body;

    if (!identifier && (email || phone)) {
      identifier = email || phone;
    }

    if (!identifier && !email && !phone) {
      return res.status(400).json({ error: 'Email or phone number is required.' });
    }

    const isDualOtpFlow = emailOtp !== undefined || phoneOtp !== undefined;
    if (isDualOtpFlow) {
      const cleanEmailOtp = String(emailOtp || '').trim();
      const cleanPhoneOtp = String(phoneOtp || '').trim();
      if (!/^\d{4}$/.test(cleanEmailOtp) || !/^\d{4}$/.test(cleanPhoneOtp)) {
        return res.status(400).json({ error: 'Please enter both the 4-digit phone OTP and 4-digit email OTP.' });
      }
      const expectedDualOtp = MOCK_OTP;
      if (cleanEmailOtp !== expectedDualOtp || cleanPhoneOtp !== expectedDualOtp) {
        return res.status(401).json({ error: 'Invalid or incorrect 4-digit phone or email OTP. Please verify both codes and try again.' });
      }
    } else {
      if (!otp) {
        return res.status(400).json({ error: '4-digit OTP is required.' });
      }

      const cleanOtp = String(otp).trim();
      const validCodes = [MOCK_OTP, MOCK_EMAIL_OTP, MOCK_PHONE_OTP].filter(Boolean);

      if (!validCodes.includes(cleanOtp)) {
        return res.status(401).json({ error: 'Invalid or incorrect 4-digit OTP. Please verify the code and try again.' });
      }
    }

    // Clear OTP rate limit bucket on successful verification
    otpRateLimitStore.delete(getOtpRateKey({ identifier, email, phone }));

    let targetEmail = email ? String(email).trim().toLowerCase() : null;
    let targetPhone = phone ? String(phone).trim().replace(/\D/g, '').slice(-10) : null;

    if (!targetEmail && identifier && String(identifier).includes('@')) {
      targetEmail = String(identifier).trim().toLowerCase();
    }
    if (!targetPhone && identifier && !String(identifier).includes('@')) {
      targetPhone = String(identifier).trim().replace(/\D/g, '').slice(-10);
    }

    const orConditions = [];
    if (targetEmail) orConditions.push({ email: targetEmail });
    if (targetPhone) orConditions.push({ phone: targetPhone });

    let user = null;
    if (orConditions.length > 0) {
      user = await User.findOne({
        where: { [Op.or]: orConditions }
      });
    }

    if (!user) {
      const safeEmail = targetEmail || `pax_${targetPhone || Date.now()}@horizonx.com`;
      const safePhone = targetPhone || `98${Math.floor(10000000 + Math.random() * 90000000)}`;
      const safeFirstName = firstName || (targetEmail ? targetEmail.split('@')[0] : 'Passenger');
      const safeLastName = lastName || 'Traveler';

      // End-user OTP accounts store password as NULL (Admin password remains hashed separately)
      user = await User.create({
        firstName: safeFirstName,
        lastName: safeLastName,
        email: safeEmail,
        phone: safePhone,
        password: null,
        gender: 'UNSPECIFIED',
        dob: '1995-01-01',
        nationality: 'India',
        walletBalance: 0.00
      });
    } else {
      let updated = false;
      if (targetEmail && user.email !== targetEmail) {
        const emailTaken = await User.findOne({ where: { email: targetEmail } });
        if (!emailTaken) {
          user.email = targetEmail;
          updated = true;
        }
      }
      if (targetPhone && user.phone !== targetPhone) {
        const phoneTaken = await User.findOne({ where: { phone: targetPhone } });
        if (!phoneTaken) {
          user.phone = targetPhone;
          updated = true;
        }
      }
      if (firstName && (!user.firstName || user.firstName === 'Passenger')) {
        user.firstName = firstName;
        updated = true;
      }
      if (lastName && (!user.lastName || user.lastName === 'Traveler')) {
        user.lastName = lastName;
        updated = true;
      }
      if (updated) {
        await user.save();
      }
    }

    const token = jwt.sign({ userId: user.id, role: 'user' }, JWT_SECRET, { expiresIn: '7d' });
    const hasAvatar = Boolean(user.avatar && user.avatar.length > 0);
    return res.status(200).json({
      message: 'Onboarding complete! You are signed in. Please complete your booking.',
      token: `Bearer ${token}`,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        gender: user.gender,
        dob: user.dob,
        nationality: user.nationality,
        hasAvatar,
        avatarUrl: hasAvatar ? `/api/users/${user.id}/avatar?v=${Date.now()}` : null,
        walletBalance: Number(user.walletBalance || 0)
      }
    });
  } catch (error) {
    console.error('OTP login error:', error);
    res.status(500).json({ error: 'Authentication failed. Please try again.' });
  }
});

/**
 * @openapi
 * /api/users/profile:
 *   get:
 *     summary: Retrieve passenger profile details
 *     tags:
 *       - User Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Passenger profile
 *       404:
 *         description: Profile not found
 */
app.get('/api/users/:id/avatar', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: ['id', 'avatar', 'avatarMime']
    });
    if (!user || !user.avatar || user.avatar.length === 0) {
      return res.status(404).json({ error: 'Avatar not found.' });
    }
    const buf = Buffer.isBuffer(user.avatar) ? user.avatar : Buffer.from(user.avatar);
    const mime = user.avatarMime || detectImageMime(buf) || 'image/png';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', buf.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(buf);
  } catch {
    return res.status(500).json({ error: 'Unable to load profile photo.' });
  }
});

app.get('/api/users/profile', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId, {
      attributes: { exclude: ['password', 'avatar'] }
    });
    if (!user) return res.status(404).json({ error: 'Passenger profile not found in flight manifest.' });

    const avatarRow = await User.findByPk(req.user.userId, {
      attributes: ['id', 'avatarMime', [sequelize.fn('LENGTH', sequelize.col('avatar')), 'avatarSize']]
    });
    const hasAvatar = Number(avatarRow?.get('avatarSize') || 0) > 0;
    const json = user.toJSON();
    res.json({
      ...json,
      hasAvatar,
      avatarMime: avatarRow?.avatarMime || null,
      avatarUrl: hasAvatar ? `/api/users/${user.id}/avatar?v=${new Date(user.updatedAt || Date.now()).getTime()}` : null
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while loading your passenger profile.' });
  }
});

/**
 * @openapi
 * /api/users/wallet:
 *   get:
 *     summary: Retrieve passenger wallet balance (Horizon-X credits)
 *     tags:
 *       - User Panel
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Current wallet balance
 *       404:
 *         description: Passenger not found
 */
app.get('/api/users/wallet', authMiddleware, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userId, {
      attributes: ['id', 'firstName', 'lastName', 'email', 'walletBalance']
    });
    if (!user) return res.status(404).json({ error: 'Passenger profile not found in flight manifest.' });
    res.status(200).json({
      success: true,
      data: {
        userId: user.id,
        passengerName: `${user.firstName} ${user.lastName}`,
        walletBalance: Number(user.walletBalance || 0),
        currency: 'INR'
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while loading your passenger wallet.' });
  }
});

/**
 * @openapi
 * /api/users/profile:
 *   put:
 *     summary: Update passenger profile details
 *     tags:
 *       - User Panel
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *               phone:
 *                 type: string
 *               oldPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *               confirmNewPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: Profile updated
 */
app.put('/api/users/profile', authMiddleware, async (req, res) => {
  try {
    const {
      firstName, lastName, email, phone, otp,
      oldPassword, newPassword, confirmNewPassword,
      gender, dob, nationality
    } = req.body;

    const user = await User.findByPk(req.user.userId);
    if (!user) return res.status(404).json({ error: 'Passenger profile not found in flight manifest.' });

    // Validate mandatory First Name: alphabets only, max 15 chars
    if (firstName !== undefined) {
      const cleanFirst = String(firstName || '').trim();
      if (!cleanFirst || !/^[A-Za-z]{1,15}$/.test(cleanFirst)) {
        return res.status(400).json({ error: 'First name is required and must contain only alphabets (max 15 characters).' });
      }
      user.firstName = cleanFirst;
    }

    if (lastName !== undefined) {
      user.lastName = String(lastName || '').trim();
    }

    // Validate mandatory DOB
    if (dob !== undefined) {
      const cleanDob = String(dob || '').trim();
      if (!cleanDob || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob) || isNaN(new Date(cleanDob).getTime()) || new Date(cleanDob) > new Date()) {
        return res.status(400).json({ error: 'Please provide a valid date of birth.' });
      }
      user.dob = cleanDob;
    }

    // Validate mandatory Nationality
    if (nationality !== undefined) {
      const cleanNat = String(nationality || '').trim();
      if (!cleanNat) {
        return res.status(400).json({ error: 'Nationality is required.' });
      }
      user.nationality = cleanNat;
    }

    if (gender !== undefined && String(gender || '').trim()) {
      user.gender = String(gender).trim();
    }

    // Email / Phone changes require standard format + OTP verification
    const normalizedEmail = email !== undefined ? String(email || '').trim().toLowerCase() : user.email;
    const normalizedPhone = phone !== undefined ? String(phone || '').trim().replace(/[\s-]/g, '') : user.phone;

    if (!normalizedEmail && !normalizedPhone) {
      return res.status(400).json({ error: 'Email or phone number is required.' });
    }

    const emailChanged = email !== undefined && normalizedEmail !== String(user.email || '').toLowerCase();
    const phoneChanged = phone !== undefined && normalizedPhone !== String(user.phone || '').replace(/[\s-]/g, '');

    if (emailChanged) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
    }
    if (phoneChanged) {
      if (!/^\+?\d{7,15}$/.test(normalizedPhone)) {
        return res.status(400).json({ error: 'Please enter a valid phone number (7 to 15 digits).' });
      }
    }

    if (emailChanged || phoneChanged) {
      if (!otp || String(otp).trim() !== String(MOCK_OTP).trim()) {
        return res.status(401).json({
          error: 'Valid 4-digit OTP verification is required to update your email or phone number.'
        });
      }
    }

    if (emailChanged) {
      const duplicate = await User.findOne({ where: { email: normalizedEmail } });
      if (duplicate) return res.status(409).json({ error: 'Passenger manifest conflict: That email address is already allocated to another passenger.' });
      user.email = normalizedEmail;
    }
    if (phoneChanged) {
      const duplicate = await User.findOne({ where: { phone: normalizedPhone } });
      if (duplicate) return res.status(409).json({ error: 'Passenger manifest conflict: That phone number is already allocated to another passenger.' });
      user.phone = normalizedPhone;
    }

    if (newPassword) {
      if (!oldPassword || !confirmNewPassword) {
        return res.status(400).json({
          error: 'Security update required: To update your password, please provide your current password, new password, and confirmation.'
        });
      }
      if (newPassword !== confirmNewPassword) {
        return res.status(400).json({ error: 'Password confirmation mismatch: New password entries do not match.' });
      }
      if (!user.password || !(await bcrypt.compare(oldPassword, user.password))) {
        return res.status(401).json({ error: 'Security verification failed: Current password does not match our flight records.' });
      }
      user.password = await bcrypt.hash(newPassword, 10);
    }

    await user.save();
    const hasAvatar = Boolean(user.avatar && user.avatar.length > 0);
    res.status(200).json({
      success: true,
      message: 'Passenger profile details updated successfully.',
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        gender: user.gender,
        dob: user.dob,
        nationality: user.nationality,
        hasAvatar,
        avatarUrl: hasAvatar ? `/api/users/${user.id}/avatar?v=${Date.now()}` : null,
        walletBalance: Number(user.walletBalance || 0)
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Encountered unexpected turbulence while updating your passenger profile.' });
  }
});

/**
 * @openapi
 * /api/users:
 *   delete:
 *     summary: Permanently decommission passenger account
 *     tags:
 *       - User Panel
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - password
 *               - delete
 *             properties:
 *               password:
 *                 type: string
 *               delete:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Account closed
 */
app.delete('/api/users', authMiddleware, async (req, res) => {
  try {
    const { password, delete: confirmDelete } = req.body;

    if (confirmDelete !== true) {
      return res.status(400).json({
        error: 'De-registration safety check: Confirmation toggle must evaluate to true to decommission your passenger profile.'
      });
    }

    const user = await User.findByPk(req.user.userId);
    if (!user) return res.status(404).json({ error: 'Passenger profile not found in flight manifest.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        error: 'Security verification failed: Incorrect password. Account decommissioning halted.'
      });
    }

    await user.destroy();
    res.status(200).json({
      message: 'Your Horizon-X passenger account has been decommissioned. We hope to welcome you aboard again in the future.'
    });
  } catch (error) {
    if (process.env.SENTRY_DSN) Sentry.captureException(error);
    res.status(500).json({ error: 'Encountered unexpected turbulence while decommissioning your account.' });
  }
});

// Sentry Global Error Handler middleware if initialized
if (SENTRY_DSN && typeof Sentry.setupExpressErrorHandler === 'function') {
  Sentry.setupExpressErrorHandler(app);
}

// Serve static frontend assets from client/dist if built
const path = require('path');
const fs = require('fs');
const clientDist = path.join(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/api-docs')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Centralized JSON Error Handler (prevents HTML stack traces / internal path leaks)
app.use((err, _req, res, _next) => {
  if (res.headersSent) {
    return;
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON request payload.'
    });
  }
  const statusCode = err && Number.isInteger(err.statusCode)
    ? err.statusCode
    : (err && Number.isInteger(err.status) ? err.status : 500);
  const safeMessage = statusCode >= 500
    ? 'An unexpected internal error occurred. Please try again shortly.'
    : (err.message || 'Request could not be processed.');
  return res.status(statusCode).json({
    success: false,
    error: safeMessage
  });
});

// ==========================================
// ENGINE BOOTSTRAPPER
// ==========================================
if (NODE_ENV !== 'test' && require.main === module) {
  const initPragmas = typeof sequelize.configureSqlitePragmas === 'function'
    ? sequelize.configureSqlitePragmas()
    : Promise.resolve();

  initPragmas
    .then(() => sequelize.sync({ force: false }))
    .then(async () => {
      console.log('✅ Aviation database structures synchronised.');

      const cityCount = await Location.count();
      if (cityCount === 0) {
        console.log('🌱 Flight database empty — running automatic flight schedule seeder...');
        await seedDatabase();
        console.log('✅ Flight database loaded. All boarding gates are open.');
      } else {
        console.log(`ℹ️  Horizon-X operational with ${cityCount} airports loaded.`);
      }

      await seedCancellationDefaults();

      app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Horizon-X Engine airborne on http://0.0.0.0:${PORT}`);
      });
    })
    .catch(err => console.error('❌ Database bootstrap failed:', err));
}

module.exports = app;
