import { describe, it, expect } from 'vitest';
import {
  mergeScopedLogsWithPending,
  mergeScopedTicketsWithPending,
  PendingEarlyCheckoutTicketItem
} from './earlyCheckoutService';
import { EarlyCheckoutLog, EarlyCheckoutTicket } from '../types';

const makeTicket = (overrides: Partial<EarlyCheckoutTicket> = {}): EarlyCheckoutTicket => ({
  id: 'ticket_1',
  studentId: 's_1',
  studentName: 'Budi Santoso',
  studentClass: 'XI AKL 1',
  studentRfidUid: 'AA11BB22',
  date: '2026-12-19',
  reason: 'Sakit',
  issuedBy: 'Guru Piket',
  issuedByRole: 'guru_piket',
  createdAt: 1_700_000_000_000,
  expiresAt: 1_700_003_600_000,
  status: 'active',
  ...overrides
});

const makeLog = (overrides: Partial<EarlyCheckoutLog> = {}): EarlyCheckoutLog => ({
  id: 'ecl_s1_2026-12-19',
  studentId: 's_1',
  studentName: 'Budi Santoso',
  studentClass: 'XI AKL 1',
  date: '2026-12-19',
  monthKey: '2026-12',
  entryTime: '06:55:00',
  entryStatus: 'TEPAT_WAKTU',
  checkoutTimestamp: '2026-12-19T04:00:00.000Z',
  checkoutTime: '11:00:00',
  reason: 'Sakit',
  approvedByTeacher: 'Ibu Sari',
  method: 'pre_approval_ticket',
  ...overrides
});

describe('earlyCheckoutService scoped merge helpers (Phase 2)', () => {
  it('merges scoped today cloud tickets with pending offline actions without zombie tickets', () => {
    const cloudTickets: EarlyCheckoutTicket[] = [
      makeTicket({ id: 't_active', date: '2026-12-19', createdAt: 200 }),
      makeTicket({ id: 't_to_consume', date: '2026-12-19', createdAt: 100 }),
      makeTicket({ id: 't_old_day', date: '2026-12-18', createdAt: 50 })
    ];

    const pending: PendingEarlyCheckoutTicketItem[] = [
      { id: 't_to_consume', action: 'CONSUME', usedGate: 'Gerbang Depan', timestamp: 999 },
      {
        id: 't_offline_new',
        action: 'UPSERT',
        ticket: makeTicket({ id: 't_offline_new', date: '2026-12-19', createdAt: 300 }),
        timestamp: 300
      },
      {
        id: 't_offline_other_day',
        action: 'UPSERT',
        ticket: makeTicket({ id: 't_offline_other_day', date: '2026-12-18', createdAt: 400 }),
        timestamp: 400
      }
    ];

    const result = mergeScopedTicketsWithPending(cloudTickets, pending, '2026-12-19');
    expect(result.map(t => t.id)).toEqual(['t_offline_new', 't_active', 't_to_consume']);
    expect(result.find(t => t.id === 't_to_consume')?.status).toBe('used');
    expect(result.find(t => t.id === 't_to_consume')?.usedGate).toBe('Gerbang Depan');
  });

  it('merges scoped monthly cloud logs while preserving other months and uncommitted pending logs', () => {
    const prevMonthLog = makeLog({
      id: 'ecl_prev',
      date: '2026-11-10',
      monthKey: '2026-11',
      checkoutTimestamp: '2026-11-10T04:00:00.000Z'
    });
    const staleCurrentMonthLocal = makeLog({
      id: 'ecl_deleted_zombie',
      date: '2026-12-05',
      monthKey: '2026-12',
      checkoutTimestamp: '2026-12-05T04:00:00.000Z'
    });
    const cloudDecLog = makeLog({
      id: 'ecl_dec_cloud',
      date: '2026-12-19',
      monthKey: '2026-12',
      checkoutTimestamp: '2026-12-19T04:00:00.000Z'
    });
    const pendingOfflineLog = makeLog({
      id: 'ecl_dec_pending',
      date: '2026-12-19',
      monthKey: '2026-12',
      checkoutTimestamp: '2026-12-19T05:00:00.000Z'
    });

    const result = mergeScopedLogsWithPending(
      [cloudDecLog],
      [prevMonthLog, staleCurrentMonthLocal],
      [pendingOfflineLog],
      '2026-12'
    );

    expect(result.map(l => l.id)).toEqual(['ecl_dec_pending', 'ecl_dec_cloud', 'ecl_prev']);
    expect(result.some(l => l.id === 'ecl_deleted_zombie')).toBe(false);
  });
});
