import { AttendanceStorage } from '../lib/storage';

/**
 * Offline Sync Service
 * Manages local queue inspection and syncing when reconnected to the network.
 */
export const offlineSyncService = {
  getPendingQueue() {
    return AttendanceStorage.getPendingSyncQueue();
  },

  getPendingCount(): number {
    return AttendanceStorage.getPendingSyncQueue().length;
  },

  async syncPendingRecords(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    const res = await AttendanceStorage.processOfflineSyncQueue();
    return {
      success: res.success,
      syncedCount: res.syncedCount,
      message: res.message
    };
  },

  isOnline(): boolean {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }
};
