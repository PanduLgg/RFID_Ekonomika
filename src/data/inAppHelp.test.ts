import { describe, expect, it } from 'vitest';
import { SIDEBAR_MENU_ITEMS } from '../config/sidebarMenu';
import {
  TAB_HELP_GUIDES,
  getFilteredFaqItems,
  getHelpForTab,
  getRoleHelpGuide
} from './inAppHelp';

describe('inAppHelp', () => {
  it('covers every sidebar menu item with a dedicated tab help guide', () => {
    for (const item of SIDEBAR_MENU_ITEMS) {
      const guide = TAB_HELP_GUIDES[item.id];
      expect(guide, `Missing in-app help guide for tab "${item.id}"`).toBeDefined();
      expect(guide.steps.length).toBeGreaterThan(0);
    }
  });

  it('returns the matching tab guide and falls back to overview for unknown tabs', () => {
    expect(getHelpForTab('early_checkout').id).toBe('early_checkout');
    expect(getHelpForTab('non_existent_tab').id).toBe('overview');
    expect(getHelpForTab(undefined).id).toBe('overview');
  });

  it('resolves role help guides accurately for all roles', () => {
    expect(getRoleHelpGuide('admin').role).toBe('admin');
    expect(getRoleHelpGuide('super_admin').role).toBe('admin');
    expect(getRoleHelpGuide('kesiswaan').role).toBe('kesiswaan');
    expect(getRoleHelpGuide('kiosk').role).toBe('kiosk');
    expect(getRoleHelpGuide('guru_piket').role).toBe('guru_piket');
  });

  it('filters FAQ items strictly by role and search query', () => {
    const adminFaqs = getFilteredFaqItems('admin');
    const piketFaqs = getFilteredFaqItems('guru_piket');
    const kioskFaqs = getFilteredFaqItems('kiosk');

    expect(adminFaqs.some((item) => item.id === 'faq-print-assets')).toBe(true);
    expect(piketFaqs.some((item) => item.id === 'faq-print-assets')).toBe(false);
    expect(kioskFaqs.every((item) => item.roles.includes('kiosk'))).toBe(true);

    const offlineSearch = getFilteredFaqItems('guru_piket', 'internet');
    expect(offlineSearch.some((item) => item.id === 'faq-offline')).toBe(true);
  });
});
