const { Sequelize } = require('sequelize');
const { DB_STORAGE } = require('./env');

// Same SQLite sandbox database for both DEV and PROD sandbox deployments
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: DB_STORAGE,
  logging: false
});

module.exports = sequelize;