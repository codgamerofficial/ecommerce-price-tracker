const mongoose = require('mongoose');

module.exports = {
  async up(session) {
    // Create indexes for better performance
    const db = mongoose.connection.db;

    // Price collection indexes
    await db.collection('prices').createIndex(
      { productId: 1, timestamp: -1 },
      { session }
    );
    await db.collection('prices').createIndex(
      { timestamp: -1 },
      { session }
    );

    // Alert collection indexes
    await db.collection('alerts').createIndex(
      { userId: 1, isActive: 1 },
      { session }
    );
    await db.collection('alerts').createIndex(
      { productId: 1 },
      { session }
    );

    // User collection indexes
    await db.collection('users').createIndex(
      { email: 1 },
      { unique: true, session }
    );
    await db.collection('users').createIndex(
      { username: 1 },
      { unique: true, session }
    );

    // Scraping log indexes
    await db.collection('scrapinglogs').createIndex(
      { scraperName: 1, timestamp: -1 },
      { session }
    );
    await db.collection('scrapinglogs').createIndex(
      { timestamp: -1 },
      { session }
    );

    // Notification history indexes
    await db.collection('notificationhistories').createIndex(
      { userId: 1, sentAt: -1 },
      { session }
    );

    console.log('Initial schema indexes created');
  },

  async down(session) {
    const db = mongoose.connection.db;

    // Drop all indexes created in up migration
    try {
      await db.collection('prices').dropIndex('productId_1_timestamp_-1', { session });
      await db.collection('prices').dropIndex('timestamp_-1', { session });
    } catch (error) {
      console.log('Price indexes already dropped or not found');
    }

    try {
      await db.collection('alerts').dropIndex('userId_1_isActive_1', { session });
      await db.collection('alerts').dropIndex('productId_1', { session });
    } catch (error) {
      console.log('Alert indexes already dropped or not found');
    }

    try {
      await db.collection('users').dropIndex('email_1', { session });
      await db.collection('users').dropIndex('username_1', { session });
    } catch (error) {
      console.log('User indexes already dropped or not found');
    }

    try {
      await db.collection('scrapinglogs').dropIndex('scraperName_1_timestamp_-1', { session });
      await db.collection('scrapinglogs').dropIndex('timestamp_-1', { session });
    } catch (error) {
      console.log('Scraping log indexes already dropped or not found');
    }

    try {
      await db.collection('notificationhistories').dropIndex('userId_1_sentAt_-1', { session });
    } catch (error) {
      console.log('Notification history indexes already dropped or not found');
    }

    console.log('Initial schema indexes dropped');
  }
};