import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNotificationTarget as open, leadIdFromLink, toId } from '../src/utils/notificationTarget.ts';
import { describeLeadError } from '../src/utils/leadLoadError.ts';
import { pushHealth } from '../src/utils/pushHealth.ts';
import { savedToast } from '../src/utils/emailOutcome.ts';

const LINK_42 = '/leaddetails/2a0123456789#scrollspyFollowups'; // 0x2a = lead 42, then a 10-character signature
const route = (item, options) => open(item, options).route;

test('a reminder opens the lead, never the follow-up id', () => {
  const push = { type: 'FollowUpReminder', relatedEntityId: '981', relatedEntityType: 'FollowUp', notificationId: '7' };
  assert.equal(route({ ...push, link: LINK_42 }), '/admin/leads/42');
  assert.equal(route({ ...push, leadId: 42 }), '/admin/leads/42');
  assert.deepEqual(open(push), { kind: 'resolve', query: { notificationId: 7, followUpId: 981 }, fallback: '/admin/Tasks' });
});

test('a push without an entity type does not guess that its id is a lead', () => {
  assert.equal(route({ type: 'FollowUp', relatedEntityId: '981', notificationId: '7', link: LINK_42 }), '/admin/leads/42');
  assert.equal(open({ type: 'FollowUp', relatedEntityId: '981', notificationId: '7' }).kind, 'resolve');
  assert.equal(open({ type: 'LeadAssigned', relatedEntityId: '981', notificationId: '7' }).kind, 'resolve');
});

test('lead notifications', () => {
  assert.equal(route({ type: 'LeadAssigned', relatedEntityType: 'Lead', relatedEntityId: 5 }), '/admin/leads/5');
  assert.equal(route({ type: 'LeadAssigned', link: '/Leads/Details/5' }), '/admin/leads/5');
  assert.equal(route({ type: 'NewLead', link: '/Unassignedleads' }), '/admin/unassigned');
  assert.equal(route({ title: 'New lead', message: 'See leads' }), '/admin/leads');
});

test('sales records keep their own ids even when the text mentions a lead', () => {
  assert.equal(route({ type: 'Booking', message: 'Booking for lead Asha', relatedEntityType: 'Booking', relatedEntityId: 9, link: '/Bookings/Details/9' }), '/admin/SalesUnit/bookings/9');
  assert.equal(route({ type: 'Quotation', link: '/Quotations/Details/3' }), '/admin/SalesUnit/quotation/3');
  assert.equal(route({ type: 'Invoice', relatedEntityType: 'Invoice', relatedEntityId: '4' }), '/admin/SalesUnit/invoice/4');
  assert.equal(route({ type: 'Payment', relatedEntityType: 'Payment', relatedEntityId: 6, link: '/Payments/Details/6' }), '/admin/SalesUnit/payments');
  assert.equal(route({ type: 'UsageLimitWarning', link: '/Subscription/MyPlan' }), '/admin/subscriptions');
});

test('broken payloads never build a broken address', () => {
  for (const bad of ['0', '', 'abc', '-1', '1.5', null, '99999999999', '../x']) assert.equal(toId(bad), undefined);
  for (const item of [null, undefined, {}, { link: '#' }, { link: '/' }, { type: 'Whatever', relatedEntityId: '9' }]) assert.equal(open(item).kind, 'none');
  assert.equal(route({ type: 'Lead', relatedEntityType: 'Lead', relatedEntityId: '0' }), '/admin/leads');
  assert.equal(leadIdFromLink('/leaddetails/zz'), undefined);
  assert.equal(leadIdFromLink('/leaddetails/0000123456789'), undefined);
});

test('SuperAdmin stays out of company screens', () => {
  assert.equal(route({ type: 'PublicLead', link: '/publicleads/8' }, { isSuperAdmin: true }), '/superadmin/public-leads/8');
  assert.equal(open({ type: 'LeadAssigned', relatedEntityType: 'Lead', relatedEntityId: 5 }, { isSuperAdmin: true }).kind, 'none');
});

test('lead errors tell deleted / no access apart from connection problems', () => {
  assert.equal(describeLeadError({ response: { status: 404 } }).code, 'unavailable');
  assert.equal(describeLeadError({ response: { status: 404 } }).canRetry, false);
  assert.equal(describeLeadError({ response: { status: 403 } }).code, 'forbidden');
  assert.equal(describeLeadError({ response: { status: 503 } }).code, 'server');
  assert.equal(describeLeadError({ code: 'ERR_NETWORK' }).code, 'offline');
});

test('notification check gives the right next step', () => {
  const good = { permission: 'granted', canAskAgain: true, channels: [{ name: 'CRM Alerts', enabled: true }], hasToken: true, server: { storageReady: true, thisDeviceRegistered: true } };
  assert.equal(pushHealth(good).ok, true);
  assert.equal(pushHealth({ ...good, permission: 'denied', canAskAgain: false }).action, 'settings');
  assert.equal(pushHealth({ ...good, permission: 'undetermined' }).action, 'allow');
  assert.equal(pushHealth({ ...good, channels: [{ name: 'CRM Alerts', enabled: false }] }).action, 'settings');
  assert.equal(pushHealth({ ...good, server: { thisDeviceRegistered: false } }).action, 'register');
  assert.equal(pushHealth({ ...good, server: null }).action, 'retry');
});

test('an unsent email is never shown as sent', () => {
  assert.equal(savedToast({ data: { emailSent: true } }, 'Booking created').type, 'success');
  const failed = savedToast({ data: { emailSent: false } }, 'Booking created');
  assert.equal(failed.type, 'info');
  assert.match(failed.text2, /not sent/);
});
