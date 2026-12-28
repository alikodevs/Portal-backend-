import path from 'path';
import { fileURLToPath } from 'url';
import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const {
  DB_HOST = '127.0.0.1',
  DB_PORT = 3306,
  DB_USER = 'root',
  DB_PASSWORD = '',
  DB_NAME = 'serawitlaw_db',
  DB_LOGGING = 'false',
} = process.env;

/**
 * Ensures the target MySQL database exists before Sequelize attempts to connect.
 */
export async function ensureDatabaseExists() {
  try {
    const connection = await mysql.createConnection({
      host: DB_HOST,
      port: Number(DB_PORT),
      user: DB_USER,
      password: DB_PASSWORD,
    });

    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await connection.end();
    console.log(`[Database] Verified database "${DB_NAME}" exists.`);
  } catch (err) {
    console.warn(`[Database Warning] Could not pre-verify/create database: ${err.message}`);
  }
}

/**
 * Sequelize database instance configured for MySQL
 */
export const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
  host: DB_HOST,
  port: Number(DB_PORT),
  dialect: 'mysql',
  logging: DB_LOGGING === 'true' ? console.log : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    timestamps: false, // Matches Supabase custom created_at/updated_at handling
    underscored: true, // snake_case column names matching Supabase schema
    freezeTableName: true, // Preserve exact table names (tenants, clients, etc.)
  },
});

export default sequelize;
