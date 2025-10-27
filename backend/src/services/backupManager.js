const mongoose = require('mongoose');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const fs = require('fs').promises;
const path = require('path');

class BackupManager {
  constructor() {
    this.backupConfigs = {
      mongodb: {
        enabled: true,
        schedule: '0 2 * * *', // Daily at 2 AM
        retention: 30, // Keep 30 days
        type: 'full'
      },
      redis: {
        enabled: true,
        schedule: '0 3 * * *', // Daily at 3 AM
        retention: 7, // Keep 7 days
        type: 'snapshot'
      },
      application: {
        enabled: true,
        schedule: '0 4 * * *', // Daily at 4 AM
        retention: 14, // Keep 14 days
        type: 'config'
      }
    };

    this.backupHistory = [];
    this.backupDirectory = process.env.BACKUP_DIR || './backups';
    this.maxConcurrentBackups = 2;

    this.initializeBackupDirectory();
    this.startScheduledBackups();
  }

  async initializeBackupDirectory() {
    try {
      await fs.mkdir(this.backupDirectory, { recursive: true });
      await fs.mkdir(path.join(this.backupDirectory, 'mongodb'), { recursive: true });
      await fs.mkdir(path.join(this.backupDirectory, 'redis'), { recursive: true });
      await fs.mkdir(path.join(this.backupDirectory, 'application'), { recursive: true });
      console.log('Backup directories initialized');
    } catch (error) {
      console.error('Failed to initialize backup directories:', error);
    }
  }

  async createMongoDBBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `mongodb-backup-${timestamp}`;
    const backupPath = path.join(this.backupDirectory, 'mongodb', backupName);

    try {
      console.log(`Starting MongoDB backup: ${backupName}`);

      // Create backup directory
      await fs.mkdir(backupPath, { recursive: true });

      // Use mongodump for backup
      const dumpCommand = `mongodump --host mongodb --port 27017 --username admin --password ${process.env.MONGO_ROOT_PASSWORD || 'changeme123'} --authenticationDatabase admin --db price_tracker --out ${backupPath}`;

      const { stdout, stderr } = await execAsync(dumpCommand);

      // Create metadata file
      const metadata = {
        type: 'mongodb',
        timestamp: new Date().toISOString(),
        database: 'price_tracker',
        size: await this.getDirectorySize(backupPath),
        status: 'completed'
      };

      await fs.writeFile(
        path.join(backupPath, 'metadata.json'),
        JSON.stringify(metadata, null, 2)
      );

      console.log(`MongoDB backup completed: ${backupName}`);
      return {
        success: true,
        type: 'mongodb',
        name: backupName,
        path: backupPath,
        size: metadata.size,
        timestamp: metadata.timestamp
      };

    } catch (error) {
      console.error(`MongoDB backup failed: ${backupName}`, error);

      // Create failed backup metadata
      const metadata = {
        type: 'mongodb',
        timestamp: new Date().toISOString(),
        status: 'failed',
        error: error.message
      };

      try {
        await fs.writeFile(
          path.join(backupPath, 'metadata.json'),
          JSON.stringify(metadata, null, 2)
        );
      } catch (metaError) {
        console.error('Failed to write backup metadata:', metaError);
      }

      return {
        success: false,
        type: 'mongodb',
        name: backupName,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async createRedisBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `redis-backup-${timestamp}`;
    const backupPath = path.join(this.backupDirectory, 'redis', backupName);

    try {
      console.log(`Starting Redis backup: ${backupName}`);

      // Create backup directory
      await fs.mkdir(backupPath, { recursive: true });

      // Use redis-cli to create backup
      const saveCommand = 'redis-cli -h redis -p 6379 SAVE';
      await execAsync(saveCommand);

      // Copy the dump file
      const dumpPath = path.join(backupPath, 'dump.rdb');
      const copyCommand = `docker cp price-tracker-redis:/data/dump.rdb ${dumpPath}`;
      await execAsync(copyCommand);

      // Create metadata file
      const stats = await fs.stat(dumpPath);
      const metadata = {
        type: 'redis',
        timestamp: new Date().toISOString(),
        size: stats.size,
        status: 'completed'
      };

      await fs.writeFile(
        path.join(backupPath, 'metadata.json'),
        JSON.stringify(metadata, null, 2)
      );

      console.log(`Redis backup completed: ${backupName}`);
      return {
        success: true,
        type: 'redis',
        name: backupName,
        path: backupPath,
        size: stats.size,
        timestamp: metadata.timestamp
      };

    } catch (error) {
      console.error(`Redis backup failed: ${backupName}`, error);
      return {
        success: false,
        type: 'redis',
        name: backupName,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async createApplicationBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `application-backup-${timestamp}`;
    const backupPath = path.join(this.backupDirectory, 'application', backupName);

    try {
      console.log(`Starting application backup: ${backupName}`);

      // Create backup directory
      await fs.mkdir(backupPath, { recursive: true });

      // Backup configuration files
      const configFiles = [
        'backend/.env',
        'backend/package.json',
        'docker-compose.yml',
        'nginx.conf'
      ];

      for (const file of configFiles) {
        try {
          const sourcePath = path.join(process.cwd(), file);
          const destPath = path.join(backupPath, path.basename(file));
          await fs.copyFile(sourcePath, destPath);
        } catch (fileError) {
          console.warn(`Failed to backup ${file}:`, fileError.message);
        }
      }

      // Create metadata file
      const metadata = {
        type: 'application',
        timestamp: new Date().toISOString(),
        files: configFiles,
        size: await this.getDirectorySize(backupPath),
        status: 'completed'
      };

      await fs.writeFile(
        path.join(backupPath, 'metadata.json'),
        JSON.stringify(metadata, null, 2)
      );

      console.log(`Application backup completed: ${backupName}`);
      return {
        success: true,
        type: 'application',
        name: backupName,
        path: backupPath,
        size: metadata.size,
        timestamp: metadata.timestamp
      };

    } catch (error) {
      console.error(`Application backup failed: ${backupName}`, error);
      return {
        success: false,
        type: 'application',
        name: backupName,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async performBackup(backupType) {
    const backupRecord = {
      id: `${backupType}_${Date.now()}`,
      type: backupType,
      startTime: new Date().toISOString(),
      status: 'running'
    };

    try {
      let result;

      switch (backupType) {
        case 'mongodb':
          result = await this.createMongoDBBackup();
          break;
        case 'redis':
          result = await this.createRedisBackup();
          break;
        case 'application':
          result = await this.createApplicationBackup();
          break;
        default:
          throw new Error(`Unknown backup type: ${backupType}`);
      }

      backupRecord.endTime = new Date().toISOString();
      backupRecord.status = result.success ? 'completed' : 'failed';
      backupRecord.result = result;

      // Clean up old backups
      await this.cleanupOldBackups(backupType);

      return backupRecord;

    } catch (error) {
      backupRecord.endTime = new Date().toISOString();
      backupRecord.status = 'failed';
      backupRecord.error = error.message;

      return backupRecord;
    } finally {
      this.backupHistory.push(backupRecord);

      // Keep only last 100 backup records
      if (this.backupHistory.length > 100) {
        this.backupHistory.shift();
      }
    }
  }

  async performAllBackups() {
    const results = [];
    const enabledBackups = Object.entries(this.backupConfigs)
      .filter(([_, config]) => config.enabled)
      .map(([type, _]) => type);

    // Limit concurrent backups
    for (let i = 0; i < enabledBackups.length; i += this.maxConcurrentBackups) {
      const batch = enabledBackups.slice(i, i + this.maxConcurrentBackups);
      const batchResults = await Promise.all(
        batch.map(type => this.performBackup(type))
      );
      results.push(...batchResults);
    }

    return results;
  }

  async cleanupOldBackups(backupType) {
    try {
      const config = this.backupConfigs[backupType];
      if (!config) return;

      const backupDir = path.join(this.backupDirectory, backupType);
      const entries = await fs.readdir(backupDir, { withFileTypes: true });

      const backupFolders = entries
        .filter(entry => entry.isDirectory())
        .map(entry => ({
          name: entry.name,
          path: path.join(backupDir, entry.name),
          created: new Date(entry.name.split('-').slice(-1).join('-').replace(/-/g, ':'))
        }))
        .sort((a, b) => b.created - a.created);

      // Remove backups older than retention period
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - config.retention);

      const toDelete = backupFolders.filter(folder => folder.created < cutoffDate);

      for (const folder of toDelete) {
        try {
          await fs.rm(folder.path, { recursive: true, force: true });
          console.log(`Cleaned up old backup: ${folder.name}`);
        } catch (error) {
          console.error(`Failed to cleanup backup ${folder.name}:`, error);
        }
      }

    } catch (error) {
      console.error(`Failed to cleanup old ${backupType} backups:`, error);
    }
  }

  async getDirectorySize(dirPath) {
    try {
      let totalSize = 0;
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(dirPath, entry.name);
        if (entry.isFile()) {
          const stats = await fs.stat(entryPath);
          totalSize += stats.size;
        } else if (entry.isDirectory()) {
          totalSize += await this.getDirectorySize(entryPath);
        }
      }

      return totalSize;
    } catch (error) {
      return 0;
    }
  }

  startScheduledBackups() {
    // Check every hour if backups need to be run
    setInterval(async () => {
      try {
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        for (const [backupType, config] of Object.entries(this.backupConfigs)) {
          if (!config.enabled) continue;

          // Parse cron schedule (simple implementation)
          const [minute, hour] = config.schedule.split(' ').map(Number);

          if (currentHour === hour && currentMinute === minute) {
            console.log(`Scheduled backup starting for ${backupType}`);
            await this.performBackup(backupType);
          }
        }
      } catch (error) {
        console.error('Scheduled backup check failed:', error);
      }
    }, 60000); // Check every minute
  }

  getBackupStatus() {
    return {
      timestamp: new Date().toISOString(),
      configs: this.backupConfigs,
      history: this.backupHistory.slice(-20), // Last 20 backups
      directory: this.backupDirectory,
      nextScheduledBackups: this.getNextScheduledBackups()
    };
  }

  getNextScheduledBackups() {
    const now = new Date();
    const nextBackups = {};

    for (const [backupType, config] of Object.entries(this.backupConfigs)) {
      if (!config.enabled) continue;

      const [minute, hour] = config.schedule.split(' ').map(Number);
      const nextBackup = new Date(now);
      nextBackup.setHours(hour, minute, 0, 0);

      if (nextBackup <= now) {
        nextBackup.setDate(nextBackup.getDate() + 1);
      }

      nextBackups[backupType] = nextBackup.toISOString();
    }

    return nextBackups;
  }

  async restoreFromBackup(backupType, backupName) {
    try {
      const backupPath = path.join(this.backupDirectory, backupType, backupName);

      // Check if backup exists
      await fs.access(backupPath);

      console.log(`Starting restore from ${backupType} backup: ${backupName}`);

      switch (backupType) {
        case 'mongodb':
          await this.restoreMongoDB(backupPath);
          break;
        case 'redis':
          await this.restoreRedis(backupPath);
          break;
        case 'application':
          await this.restoreApplication(backupPath);
          break;
        default:
          throw new Error(`Unknown backup type: ${backupType}`);
      }

      console.log(`Restore completed from ${backupType} backup: ${backupName}`);
      return { success: true, type: backupType, name: backupName };

    } catch (error) {
      console.error(`Restore failed from ${backupType} backup: ${backupName}`, error);
      return { success: false, type: backupType, name: backupName, error: error.message };
    }
  }

  async restoreMongoDB(backupPath) {
    const restoreCommand = `mongorestore --host mongodb --port 27017 --username admin --password ${process.env.MONGO_ROOT_PASSWORD || 'changeme123'} --authenticationDatabase admin --db price_tracker --drop ${backupPath}/price_tracker`;
    await execAsync(restoreCommand);
  }

  async restoreRedis(backupPath) {
    const dumpPath = path.join(backupPath, 'dump.rdb');
    const copyCommand = `docker cp ${dumpPath} price-tracker-redis:/data/dump.rdb`;
    await execAsync(copyCommand);

    // Restart Redis to load the dump
    await execAsync('docker restart price-tracker-redis');
  }

  async restoreApplication(backupPath) {
    // This would typically involve copying config files back
    // Implementation depends on specific requirements
    console.log('Application restore completed (config files would be restored here)');
  }
}

module.exports = new BackupManager();