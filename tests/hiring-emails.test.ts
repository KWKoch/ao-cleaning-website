import { test } from 'vitest';
import assert from 'node:assert/strict';
import { applicantReply, ownerAlert } from '../src/lib/hiring/emails.ts';

const a = {
  id: 'abc', job: 'cleaner', firstName: 'Maria', lastName: 'Lopez', phone: '5035550142', email: 'maria@example.com', town: 'Keizer',
  days: ['Monday'], times: ['Mornings'], experience: 'None yet', transportation: 'Bus', about: '', resumeName: null,
};

test('the owner alert names the applicant and links to their page', () => {
  const m = ownerAlert(a, 'https://example.com');
  assert.match(m.subject, /Maria Lopez/);
  assert.match(m.text, /https:\/\/example\.com\/admin\/hiring\/abc/);
  assert.match(m.text, /Keizer/);
});

test('the reply to the applicant contains nothing they typed except their first name', () => {
  // Anyone can enter someone else's address, so the reply must not carry a stranger's message.
  const m = applicantReply({ ...a, firstName: 'Visit http://spam.example now', town: 'SPAMTOWN', about: 'SPAMTEXT' });
  assert.doesNotMatch(m.text + m.subject, /SPAM|http:\/\/spam/);
});

test('an ordinary first name is used in the greeting', () => {
  assert.match(applicantReply(a).text, /^Hi Maria,/);
  assert.match(applicantReply({ ...a, firstName: 'Ana-María' }).text, /^Hi Ana-María,/);
});
