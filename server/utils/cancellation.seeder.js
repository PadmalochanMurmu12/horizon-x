const { CancellationReason, FeeConfig } = require('../models');

const DEFAULT_CANCELLATION_REASONS = [
  {
    reasonCode: 'CHANGE_OF_PLANS',
    reasonText: 'Change of travel plans or schedule',
    description: 'Passenger is no longer able to travel on the scheduled date'
  },
  {
    reasonCode: 'MEDICAL_EMERGENCY',
    reasonText: 'Medical emergency / health condition',
    description: 'Passenger or immediate family member experienced a medical emergency'
  },
  {
    reasonCode: 'FLIGHT_TIMING_INCONVENIENT',
    reasonText: 'Flight schedule inconvenient or rescheduled',
    description: 'Flight departure or arrival time does not suit the passenger itinerary'
  },
  {
    reasonCode: 'FOUND_BETTER_FARE',
    reasonText: 'Found alternate flight or preferred airline',
    description: 'Booked another flight sector or airline provider'
  },
  {
    reasonCode: 'PERSONAL_EMERGENCY',
    reasonText: 'Urgent personal or family emergency',
    description: 'Unforeseen personal circumstances requiring journey cancellation'
  },
  {
    reasonCode: 'WEATHER_OR_TRAVEL_ADVISORY',
    reasonText: 'Adverse weather or travel advisory',
    description: 'Weather disruption or advisory at origin or destination airport'
  },
  {
    reasonCode: 'OTHER',
    reasonText: 'Other reasons',
    description: 'Reason not covered in standard cancellation options'
  }
];

async function seedCancellationDefaults() {
  try {
    // 1. Seed Fee Configuration if empty
    const feeCount = await FeeConfig.count();
    if (feeCount === 0) {
      await FeeConfig.create({
        configKey: 'GLOBAL_FLIGHT_FEES',
        cancellationFee: 1500.00,
        platformFee: 250.00,
        currency: 'INR',
        lastUpdatedBy: 'system_admin'
      });
      console.log('✅ Default Aviation Fee Configuration initialized: Cancellation Fee ₹1,500 | Platform Fee ₹250');
    }

    // 2. Seed Standard Cancellation Reasons if empty
    const reasonCount = await CancellationReason.count();
    if (reasonCount === 0) {
      await CancellationReason.bulkCreate(DEFAULT_CANCELLATION_REASONS);
      console.log(`✅ Seeded ${DEFAULT_CANCELLATION_REASONS.length} standard aviation cancellation reasons.`);
    }

    // 3. Ensure walletRedeemed column exists in Bookings table
    try {
      const { sequelize } = require('../models');
      const tableInfo = await sequelize.getQueryInterface().describeTable('Bookings');
      if (!tableInfo.walletRedeemed) {
        await sequelize.query('ALTER TABLE Bookings ADD COLUMN walletRedeemed DECIMAL(10, 2) DEFAULT 0.00;');
        console.log('✅ Added walletRedeemed column to Bookings table.');
      }
      const userTableInfo = await sequelize.getQueryInterface().describeTable('Users');
      if (!userTableInfo.avatarMime) {
        await sequelize.query('ALTER TABLE Users ADD COLUMN avatarMime VARCHAR(64);');
        console.log('✅ Added avatarMime column to Users table.');
      }
      // SQLite cannot DROP NOT NULL via ALTER TABLE; safely rebuild Users table if password is still NOT NULL
      if (userTableInfo.password && userTableInfo.password.allowNull === false) {
        await sequelize.query('PRAGMA foreign_keys = OFF;');
        try {
          await sequelize.query(`
            CREATE TABLE IF NOT EXISTS Users_new (
              id CHAR(36) PRIMARY KEY,
              firstName VARCHAR(255) NOT NULL,
              lastName VARCHAR(255) NOT NULL,
              email VARCHAR(255) NOT NULL UNIQUE,
              phone VARCHAR(255) NOT NULL UNIQUE,
              password VARCHAR(255),
              gender VARCHAR(255) NOT NULL,
              dob DATE NOT NULL,
              nationality VARCHAR(255) NOT NULL,
              avatar BLOB,
              avatarMime VARCHAR(64),
              walletBalance DECIMAL(10, 2) NOT NULL DEFAULT 0,
              createdAt DATETIME NOT NULL,
              updatedAt DATETIME NOT NULL
            );
          `);
          await sequelize.query(`
            INSERT INTO Users_new (id, firstName, lastName, email, phone, password, gender, dob, nationality, avatar, avatarMime, walletBalance, createdAt, updatedAt)
            SELECT id, firstName, lastName, email, phone, password, gender, dob, nationality, avatar, avatarMime, walletBalance, createdAt, updatedAt FROM Users;
          `);
          await sequelize.query('DROP TABLE Users;');
          await sequelize.query('ALTER TABLE Users_new RENAME TO Users;');
          console.log('✅ Migrated Users table: password is now nullable and avatar is binary BLOB.');
        } finally {
          await sequelize.query('PRAGMA foreign_keys = ON;');
        }
      }
    } catch (_) {
      // Handled gracefully if already present or in memory tests
    }
  } catch (error) {
    console.error('⚠️ Cancellation defaults seeding error:', error.message);
  }
}

module.exports = { seedCancellationDefaults, DEFAULT_CANCELLATION_REASONS };
