import { test } from 'vitest';
import assert from 'node:assert/strict';
import { applicantReply, ownerAlert } from '../src/lib/hiring/emails.ts';

const a = {
  id: 'abc', job: 'cleaner', firstName: 'Maria', lastName: 'Lopez', phone: '5035550142', email: 'maria@example.com', town: 'Keizer',
  days: ['Monday'], times: ['Mornings'], experience: 'None yet', transportation: 'Bus', about: '', resumeName: null,
  availableBy: '2027-01-15',
  references: [{ name: 'Jo Park', relation: 'Past supervisor', phone: '5035550150' }, { name: 'Ana Ruiz', relation: 'Customer', phone: '5035550151' }],
};

test('the owner alert names the applicant and links to their page', () => {
  const m = ownerAlert(a, 'https://example.com');
  assert.match(m.subject, /Maria Lopez/);
  assert.match(m.text, /https:\/\/example\.com\/admin\/hiring\/abc/);
  assert.match(m.text, /Keizer/);
  assert.match(m.text, /Available by: January 15, 2027/);
  assert.match(m.text, /Jo Park, Past supervisor, 5035550150/);
  assert.match(m.text, /Ana Ruiz/);
});

test('the reply to the applicant contains nothing they typed except their first name', () => {
  // Anyone can enter someone else's address, so the reply must not carry a stranger's message.
  const m = applicantReply({ ...a, firstName: 'Visit http://spam.example now', town: 'SPAMTOWN', about: 'SPAMTEXT', references: [{ name: 'SPAMREF', relation: 'SPAM', phone: '1' }] });
  assert.doesNotMatch(m.text + m.subject, /SPAM|http:\/\/spam/);
});

test('an ordinary first name is used in the greeting', () => {
  assert.match(applicantReply(a).text, /^Hi Maria,/);
  assert.match(applicantReply({ ...a, firstName: 'Ana-María' }).text, /^Hi Ana-María,/);
});
