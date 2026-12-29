// Rules the app shares with the web CRM: promotions, campaign form, leads filters, activity monitor, durations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { phone } from './fakes.mjs';
import { canShow, isPromotionScreen, markClosed, nextPromotion, readShowState, safePromotionUrl, writeShowState } from '../src/promotions/promotionRules.ts';
import { campaignError, campaignFields, newCampaign, newSlide, toCampaignForm } from '../src/superadmin/advertisements/campaignForm.ts';
import { filtersMissingFromExport, quickFilterParams } from '../src/admin/utils/leadListParams.ts';
import { durationMinutes, withDisplayDurations, withDurationUnits } from '../src/admin/companySettings/validation.ts';
import { monitorParams } from '../src/Services/activityMonitorService.ts';

const HOUR = 3600000;
const NOW = Date.parse('2026-12-28T06:00:00Z');
const promo = (over = {}) => ({ id: 1, name: 'Offer', updatedAtUtc: 'v1', maxShowsPerUser: 2, cooldownHours: 24, slides: [{ id: 1, imageUrl: '/a.png', actionType: 'Empty' }], ...over });

test('a promotion respects its view limit and waiting time', () => {
  assert.equal(canShow(promo(), { viewCount: 0, lastShownAt: 0 }, NOW), true);
  assert.equal(canShow(promo(), { viewCount: 1, lastShownAt: NOW - 23 * HOUR }, NOW), false);
  assert.equal(canShow(promo(), { viewCount: 1, lastShownAt: NOW - 24 * HOUR }, NOW), true);
  assert.equal(canShow(promo(), { viewCount: 2, lastShownAt: NOW - 99 * HOUR }, NOW), false);
  assert.equal(canShow(promo({ slides: [] }), { viewCount: 0, lastShownAt: 0 }, NOW), false);
});

test('views are counted per user, restart after an edit, and closing does not add one', async () => {
  phone.plain.clear();
  const none = new Set();
  await writeShowState('7.1', promo(), { viewCount: 1, lastShownAt: NOW - HOUR });
  await markClosed('7.1', promo(), NOW);
  assert.deepEqual(await readShowState('7.1', promo()), { viewCount: 1, lastShownAt: NOW });
  assert.equal(await nextPromotion('7.1', [promo()], NOW, none), null);
  assert.equal((await nextPromotion('7.2', [promo()], NOW, none)).promotion.id, 1);
  assert.equal((await nextPromotion('7.1', [promo({ updatedAtUtc: 'v2' })], NOW, none)).state.viewCount, 0);
  assert.equal((await nextPromotion('7.2', [promo(), promo({ id: 2 })], NOW, new Set(['7.2.1']))).promotion.id, 2);
});

test('promotions open web links only', () => {
  const open = (url) => safePromotionUrl(url, 'https://crm.test/');
  assert.equal(open('/uploads/a.png'), 'https://crm.test/uploads/a.png');
  assert.equal(open(' https://x.example/p '), 'https://x.example/p');
  for (const bad of ['//evil.example', '/\\evil.example', 'javascript:alert(1)', 'intent://x', 'tel:1', '', null]) assert.equal(open(bad), null, String(bad));
});

test('promotions appear on landing screens only', () => {
  for (const path of ['/admin/dashboard', '/admin/leads', '/admin/PartnerDashboard']) assert.equal(isPromotionScreen(path), true, path);
  for (const path of ['/admin/leads/42', '/admin/settings', '/login', '/superadmin/dashboard']) assert.equal(isPromotionScreen(path), false, path);
});

const image = { uri: 'file:///a.jpg', name: 'slide.jpg', type: 'image/jpeg' };
const campaign = (over = {}) => ({ ...newCampaign('2026-12-28'), name: 'Offer', endDate: '2026-12-31', endTime: '16:30', slides: [{ ...newSlide(), image }], ...over });

test('campaign form shows the same problems as the server', () => {
  assert.equal(campaignError(campaign()), null);
  const slide = (over) => campaign({ slides: [{ ...newSlide(), image, ...over }] });
  assert.match(campaignError(campaign({ name: ' ' })), /name/);
  assert.match(campaignError(campaign({ endDate: '2026-12-28', endTime: '00:00' })), /after the start/);
  assert.match(campaignError(campaign({ maxShows: '0' })), /between 1 and 100/);
  assert.match(campaignError(campaign({ cooldownHours: '1.5' })), /0 and 8760/);
  assert.match(campaignError(slide({ image: null })), /picture/);
  assert.match(campaignError(slide({ actionType: 'Link' })), /enter the link/);
  assert.match(campaignError(slide({ actionType: 'Link', targetUrl: 'javascript:x' })), /must start/);
  assert.match(campaignError(slide({ actionType: 'Button', targetUrl: 'https://a.b' })), /button text/);
  assert.match(campaignError(slide({ actionType: 'Text' })), /text to show/);
});

test('campaign is sent with the web form names and 12-hour times, and comes back unchanged', () => {
  const sent = Object.fromEntries(campaignFields(campaign({ slides: [{ ...newSlide(), id: 5, image, actionType: 'Button', targetUrl: '/x', buttonText: 'Go', promotionalText: 'old' }] })));
  assert.equal(sent['Editor.StartTimeIst'] + sent['Editor.StartPeriodIst'], '12:00AM');
  assert.equal(sent['Editor.EndTimeIst'] + sent['Editor.EndPeriodIst'], '04:30PM');
  assert.equal(sent['Editor.Slides[0].Id'], '5');
  assert.equal(sent['Editor.Slides[0].ButtonText'], 'Go');
  assert.equal('Editor.Slides[0].PromotionalText' in sent, false);
  assert.equal(sent['Editor.Slides[0].ImageFile'], image);
  const form = toCampaignForm({ id: 3, name: 'A', startDateTimeIst: '2026-12-28T00:00:00', startTimeIst: '12:00', startPeriodIst: 'AM', endDateTimeIst: '2026-12-31T16:30:00', endTimeIst: '04:30', endPeriodIst: 'PM', slides: [{ id: 5, actionType: 'Empty', existingImageUrl: '/a.png' }] });
  assert.deepEqual([form.startTime, form.endDate, form.endTime], ['00:00', '2026-12-31', '16:30']);
  assert.equal(campaignError(form), null);
});

test('each lead quick filter uses its own parameter, and the export says what it cannot apply', () => {
  assert.deepEqual(quickFilterParams('new'), { quick: 'new' });
  assert.deepEqual(quickFilterParams('sitevisits'), { kpiFilter: 'sitevisits' });
  assert.deepEqual(quickFilterParams('duplicates'), { quickFilter: 'duplicates' });
  assert.deepEqual(quickFilterParams(''), {});
  assert.deepEqual(filtersMissingFromExport({ quick: 'new', ownership: '', registrations: [] }), []);
  assert.deepEqual(filtersMissingFromExport({ quick: 'duplicates', ownership: 'self', registrations: ['Yes'] }), ['Duplicates', 'Ownership', 'Registration']);
});

test('durations keep their unit', () => {
  assert.equal(durationMinutes('1.5', 'Hours'), 90);
  assert.equal(durationMinutes('abc', 'Hours'), null);
  const shown = withDisplayDurations({ values: { BrowserIdleTimeoutMinutes: '120' }, durations: { browserIdleTimeout: { value: 2, unit: 'Hours' } } });
  assert.equal(shown.values.BrowserIdleTimeoutMinutes, '2');
  assert.deepEqual(withDurationUnits({ BrowserIdleTimeoutMinutes: '3' }, { BrowserIdleTimeoutMinutes: '3', BrowserIdleTimeoutUnit: 'Hours' }), { BrowserIdleTimeoutMinutes: '3', BrowserIdleTimeoutUnit: 'Hours' });
  assert.deepEqual(withDurationUnits({ BrowserIdleTimeoutMinutes: '3' }, { BrowserIdleTimeoutMinutes: '3' }), { BrowserIdleTimeoutMinutes: '3' });
});

test('activity monitor sends only the filters that are set', () => {
  const base = { date: '2026-12-28', team: '', role: '', leaveStatus: 'all', attendanceStatus: 'all', tab: 'all', search: ' ' };
  assert.deepEqual(monitorParams(base, 1), { date: '2026-12-28', tab: 'all', page: 1 });
  assert.deepEqual(monitorParams({ ...base, team: '4', search: ' ravi ' }), { date: '2026-12-28', tab: 'all', team: 4, search: 'ravi' });
});
