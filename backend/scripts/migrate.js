#!/usr/bin/env node

const mongoose = require('mongoose');
const fs = require('fs').promises;
const path = require('path');

require('dotenv').config();

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

class MigrationManager {
  constructor() {
    this.migrations = [];
    this.migrationCollection = 'migrations';
  }

  async connect() {
    try {
      await mongoose.connect(process.env.MONGODB_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });
      console.log('Connected to MongoDB for migrations');
    } catch (error) {
      console.error('Migration database connection failed:', error);
      process.exit(1);
    }
  }

  async disconnect() {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }

  async loadMigrations() {
    try {
      const files = await fs.readdir(MIGRATIONS_DIR);
      const migrationFiles = files
        .filter(file => file.endsWith('.js'))
        .sort();

      for (const file of migrationFiles) {
        const migrationPath = path.join(MIGRATIONS_DIR, file);
        const migration = require(migrationPath);
        this.migrations.push({
          name: file.replace('.js', ''),
          up: migration.up,
          down: migration.down
        });
      }
    } catch (error) {
      console.error('Error loading migrations:', error);
      process.exit(1);
    }
  }

  async getAppliedMigrations() {
    try {
      const MigrationModel = mongoose.model('Migration',
        new mongoose.Schema({
          name: String,
          appliedAt: { type: Date, default: Date.now }
        }), this.migrationCollection);

      const applied = await MigrationModel.find({}, 'name').sort({ appliedAt: 1 });
      return applied.map(m => m.name);
    } catch (error) {
      console.error('Error getting applied migrations:', error);
      return [];
    }
  }

  async applyMigration(migration) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      console.log(`Applying migration: ${migration.name}`);
      await migration.up(session);
      await this.recordMigration(migration.name);
      await session.commitTransaction();
      console.log(`Migration ${migration.name} applied successfully`);
    } catch (error) {
      await session.abortTransaction();
      console.error(`Failed to apply migration ${migration.name}:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  async rollbackMigration(migration) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      console.log(`Rolling back migration: ${migration.name}`);
      await migration.down(session);
      await this.removeMigrationRecord(migration.name);
      await session.commitTransaction();
      console.log(`Migration ${migration.name} rolled back successfully`);
    } catch (error) {
      await session.abortTransaction();
      console.error(`Failed to rollback migration ${migration.name}:`, error);
      throw error;
    } finally {
      session.endSession();
    }
  }

  async recordMigration(name) {
    const MigrationModel = mongoose.model('Migration',
      new mongoose.Schema({
        name: String,
        appliedAt: { type: Date, default: Date.now }
      }), this.migrationCollection);

    await MigrationModel.create({ name });
  }

  async removeMigrationRecord(name) {
    const MigrationModel = mongoose.model('Migration',
      new mongoose.Schema({
        name: String,
        appliedAt: Date
      }), this.migrationCollection);

    await MigrationModel.deleteOne({ name });
  }

  async migrate() {
    const appliedMigrations = await this.getAppliedMigrations();
    const pendingMigrations = this.migrations.filter(m => !appliedMigrations.includes(m.name));

    if (pendingMigrations.length === 0) {
      console.log('No pending migrations');
      return;
    }

    console.log(`Found ${pendingMigrations.length} pending migrations`);

    for (const migration of pendingMigrations) {
      await this.applyMigration(migration);
    }

    console.log('All migrations applied successfully');
  }

  async rollback(steps = 1) {
    const appliedMigrations = await this.getAppliedMigrations();

    if (appliedMigrations.length === 0) {
      console.log('No migrations to rollback');
      return;
    }

    const migrationsToRollback = appliedMigrations
      .slice(-steps)
      .reverse()
      .map(name => this.migrations.find(m => m.name === name))
      .filter(Boolean);

    console.log(`Rolling back ${migrationsToRollback.length} migrations`);

    for (const migration of migrationsToRollback) {
      await this.rollbackMigration(migration);
    }

    console.log('Rollback completed successfully');
  }

  async status() {
    const appliedMigrations = await this.getAppliedMigrations();
    const pendingMigrations = this.migrations.filter(m => !appliedMigrations.includes(m.name));

    console.log('\nMigration Status:');
    console.log('================');

    console.log('\nApplied migrations:');
    appliedMigrations.forEach(name => console.log(`  ✓ ${name}`));

    console.log('\nPending migrations:');
    pendingMigrations.forEach(migration => console.log(`  - ${migration.name}`));

    console.log(`\nTotal: ${this.migrations.length} migrations (${appliedMigrations.length} applied, ${pendingMigrations.length} pending)`);
  }
}

async function main() {
  const command = process.argv[2];
  const steps = parseInt(process.argv[3]) || 1;

  const manager = new MigrationManager();

  try {
    await manager.connect();
    await manager.loadMigrations();

    switch (command) {
      case 'up':
      case 'migrate':
        await manager.migrate();
        break;
      case 'down':
      case 'rollback':
        await manager.rollback(steps);
        break;
      case 'status':
        await manager.status();
        break;
      default:
        console.log('Usage: node migrate.js <command> [steps]');
        console.log('Commands:');
        console.log('  up|migrate  - Apply pending migrations');
        console.log('  down|rollback [steps] - Rollback migrations (default: 1)');
        console.log('  status - Show migration status');
        break;
    }
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await manager.disconnect();
  }
}

if (require.main === module) {
  main();
}

module.exports = MigrationManager;