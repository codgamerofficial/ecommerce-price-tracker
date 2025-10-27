import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchNotificationHistory,
  fetchNotificationStats,
  deleteNotificationHistory,
  clearHistory
} from '../../store/notificationsSlice';
import { format } from 'date-fns';

const NotificationHistory = () => {
  const dispatch = useDispatch();
  const { history, stats, pagination, isLoading, error } = useSelector(state => state.notifications);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    dispatch(fetchNotificationHistory({ page: currentPage }));
    dispatch(fetchNotificationStats());
  }, [dispatch, currentPage]);

  const handleDeleteHistory = async () => {
    if (window.confirm('Are you sure you want to delete all notification history? This action cannot be undone.')) {
      try {
        await dispatch(deleteNotificationHistory()).unwrap();
        dispatch(clearHistory());
      } catch (error) {
        console.error('Failed to delete history:', error);
      }
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'sent': return 'text-green-600 bg-green-100';
      case 'failed': return 'text-red-600 bg-red-100';
      case 'pending': return 'text-yellow-600 bg-yellow-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'email': return '📧';
      case 'push': return '🔔';
      case 'sms': return '📱';
      default: return '📬';
    }
  };

  if (isLoading && history.length === 0) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Notification History</h1>
        <p className="text-gray-600">View and manage your price alert notifications</p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-blue-600">{stats.total}</div>
            <div className="text-sm text-gray-600">Total Notifications</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-green-600">{stats.byStatus.sent || 0}</div>
            <div className="text-sm text-gray-600">Sent</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-red-600">{stats.byStatus.failed || 0}</div>
            <div className="text-sm text-gray-600">Failed</div>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <div className="text-2xl font-bold text-yellow-600">{stats.byStatus.pending || 0}</div>
            <div className="text-sm text-gray-600">Pending</div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="mb-6 flex justify-between items-center">
        <div className="text-sm text-gray-600">
          Showing {history.length} of {pagination.total} notifications
        </div>
        <button
          onClick={handleDeleteHistory}
          className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
        >
          Delete All History
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
          {error.message || 'An error occurred while loading notifications'}
        </div>
      )}

      {/* Notifications List */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        {history.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <div className="text-4xl mb-4">📭</div>
            <p>No notifications found</p>
            <p className="text-sm">Notifications will appear here when price alerts are triggered</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {history.map((notification) => (
              <div key={notification._id} className="p-6 hover:bg-gray-50">
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-3">
                    <div className="text-2xl">{getTypeIcon(notification.notificationType)}</div>
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <h3 className="text-lg font-medium text-gray-900">
                          {notification.productInfo.productName}
                        </h3>
                        <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(notification.status)}`}>
                          {notification.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-600 mb-3">
                        <div>
                          <span className="font-medium">Site:</span> {notification.site}
                        </div>
                        <div>
                          <span className="font-medium">Current Price:</span> ${notification.priceData.currentPrice}
                        </div>
                        <div>
                          <span className="font-medium">Target:</span> ${notification.priceData.targetPrice}
                        </div>
                        <div>
                          <span className="font-medium">Change:</span>
                          <span className={notification.priceData.changePercent >= 0 ? 'text-green-600' : 'text-red-600'}>
                            {notification.priceData.changePercent}%
                          </span>
                        </div>
                      </div>

                      <div className="text-sm text-gray-500">
                        Condition: Price {notification.priceData.condition} ${notification.priceData.targetPrice}
                      </div>
                    </div>
                  </div>

                  <div className="text-right text-sm text-gray-500">
                    {format(new Date(notification.createdAt), 'MMM dd, yyyy HH:mm')}
                  </div>
                </div>

                {notification.errorMessage && (
                  <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
                    <strong>Error:</strong> {notification.errorMessage}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="mt-6 flex justify-center space-x-2">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Previous
          </button>

          {Array.from({ length: pagination.pages }, (_, i) => i + 1).map(page => (
            <button
              key={page}
              onClick={() => setCurrentPage(page)}
              className={`px-3 py-2 border rounded-md text-sm ${
                page === currentPage
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-gray-300 hover:bg-gray-50'
              }`}
            >
              {page}
            </button>
          ))}

          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, pagination.pages))}
            disabled={currentPage === pagination.pages}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

export default NotificationHistory;