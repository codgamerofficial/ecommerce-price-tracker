import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  optOutOfNotifications
} from '../../store/notificationsSlice';

const NotificationSettings = () => {
  const dispatch = useDispatch();
  const { preferences, isLoading, error } = useSelector(state => state.notifications);
  const [localPreferences, setLocalPreferences] = useState({
    notifications: {
      email: true,
      push: false,
      sms: false
    },
    gdprConsent: {
      marketingEmails: false,
      dataProcessing: true
    }
  });
  const [showOptOutConfirm, setShowOptOutConfirm] = useState(false);

  useEffect(() => {
    dispatch(fetchNotificationPreferences());
  }, [dispatch]);

  useEffect(() => {
    if (preferences) {
      setLocalPreferences(preferences);
    }
  }, [preferences]);

  const handlePreferenceChange = (type, value) => {
    setLocalPreferences(prev => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        [type]: value
      }
    }));
  };

  const handleGDPRChange = (type, value) => {
    setLocalPreferences(prev => ({
      ...prev,
      gdprConsent: {
        ...prev.gdprConsent,
        [type]: value
      }
    }));
  };

  const handleSave = async () => {
    try {
      await dispatch(updateNotificationPreferences(localPreferences)).unwrap();
      // Show success message
      alert('Notification preferences updated successfully!');
    } catch (error) {
      console.error('Failed to update preferences:', error);
      alert('Failed to update preferences. Please try again.');
    }
  };

  const handleOptOut = async () => {
    try {
      await dispatch(optOutOfNotifications()).unwrap();
      setShowOptOutConfirm(false);
      alert('You have been opted out of all notifications.');
    } catch (error) {
      console.error('Failed to opt out:', error);
      alert('Failed to opt out. Please try again.');
    }
  };

  const notificationTypes = [
    {
      key: 'email',
      label: 'Email Notifications',
      description: 'Receive price alerts via email',
      icon: '📧'
    },
    {
      key: 'push',
      label: 'Push Notifications',
      description: 'Receive browser push notifications (coming soon)',
      icon: '🔔',
      disabled: true
    },
    {
      key: 'sms',
      label: 'SMS Notifications',
      description: 'Receive price alerts via text message (coming soon)',
      icon: '📱',
      disabled: true
    }
  ];

  if (isLoading && !preferences) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Notification Settings</h1>
        <p className="text-gray-600">Manage how you receive price alert notifications</p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
          {error.message || 'An error occurred while loading settings'}
        </div>
      )}

      <div className="space-y-8">
        {/* Notification Preferences */}
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Notification Preferences</h2>
          <div className="space-y-4">
            {notificationTypes.map((type) => (
              <div key={type.key} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="text-2xl">{type.icon}</div>
                  <div>
                    <h3 className="font-medium text-gray-900">{type.label}</h3>
                    <p className="text-sm text-gray-600">{type.description}</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={localPreferences.notifications[type.key]}
                    onChange={(e) => handlePreferenceChange(type.key, e.target.checked)}
                    disabled={type.disabled}
                  />
                  <div className={`w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[""] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 ${type.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}></div>
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* GDPR Compliance */}
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Privacy & Data Protection</h2>
          <div className="space-y-4">
            <div className="p-4 border border-gray-200 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium text-gray-900">Data Processing Consent</h3>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={localPreferences.gdprConsent.dataProcessing}
                    onChange={(e) => handleGDPRChange('dataProcessing', e.target.checked)}
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[""] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
              <p className="text-sm text-gray-600">
                Allow us to process your data to send personalized price alerts and improve our services.
                This is required for receiving notifications.
              </p>
            </div>

            <div className="p-4 border border-gray-200 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium text-gray-900">Marketing Emails</h3>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={localPreferences.gdprConsent.marketingEmails}
                    onChange={(e) => handleGDPRChange('marketingEmails', e.target.checked)}
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[""] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
              <p className="text-sm text-gray-600">
                Receive promotional emails about new features, special offers, and product recommendations.
                You can unsubscribe at any time.
              </p>
            </div>
          </div>

          {preferences?.gdprConsent?.consentDate && (
            <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded">
              <p className="text-sm text-blue-800">
                <strong>Last updated:</strong> {new Date(preferences.gdprConsent.consentDate).toLocaleDateString()}
                {preferences.gdprConsent.consentVersion && (
                  <span> (Version {preferences.gdprConsent.consentVersion})</span>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Opt-out Section */}
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <h2 className="text-xl font-semibold text-red-900 mb-4">Opt Out of All Notifications</h2>
          <p className="text-red-800 mb-4">
            If you wish to stop receiving all notifications and delete your notification preferences,
            you can opt out completely. This action will disable all notification methods and
            cannot be easily undone.
          </p>

          {!showOptOutConfirm ? (
            <button
              onClick={() => setShowOptOutConfirm(true)}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Opt Out of All Notifications
            </button>
          ) : (
            <div className="space-y-4">
              <p className="text-red-800 font-medium">
                Are you sure you want to opt out? This will:
              </p>
              <ul className="text-red-800 text-sm space-y-1 ml-4">
                <li>• Disable all email, push, and SMS notifications</li>
                <li>• Revoke data processing consent</li>
                <li>• Delete your notification history</li>
                <li>• Stop all price monitoring alerts</li>
              </ul>
              <div className="flex space-x-4">
                <button
                  onClick={handleOptOut}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  Yes, Opt Out Completely
                </button>
                <button
                  onClick={() => setShowOptOutConfirm(false)}
                  className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={isLoading}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotificationSettings;