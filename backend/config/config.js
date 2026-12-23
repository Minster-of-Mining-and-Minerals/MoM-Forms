const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const pool = {
  max: 10,
  min: 0,
  acquire: 30000,
  idle: 10000,
};

const utcDialect = {
  timezone: "+00:00",
  dialectOptions: {
    useUTC: true,
  },
};

module.exports = {
  development: {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    dialect: process.env.DB_DIALECT || "postgres",
    pool,
    ...utcDialect,
    seederStorage: "sequelize",
    seederStorageTableName: "SequelizeData",
  },
  test: {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    dialect: process.env.DB_DIALECT || "postgres",
    pool,
    ...utcDialect,
    seederStorage: "sequelize",
    seederStorageTableName: "SequelizeData",
  },
  production: {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    dialect: process.env.DB_DIALECT || "postgres",
    pool,
    ...utcDialect,
    seederStorage: "sequelize",
    seederStorageTableName: "SequelizeData",
  },
};
