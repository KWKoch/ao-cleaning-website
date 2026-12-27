import { test } from 'vitest';
import assert from 'node:assert/strict';
import { jobPosting } from '../src/lib/hiring/job-posting.ts';
import { jobs } from '../src/data/jobs.ts';

const job = { ...jobs[0], confirmed: true, open: true };

test('a confirmed open job gets Google job markup with its pay range', () => {
  const ld = jobPosting(job)!;
  assert.equal(ld['@type'], 'JobPosting');
  assert.equal(ld.baseSalary.value.minValue, job.pay.min);
  assert.equal(ld.baseSalary.value.unitText, 'HOUR');
  assert.equal(ld.jobLocation[0].address.addressCountry, 'US');
});

test('a job with unconfirmed details is never announced to Google', () => {
  assert.equal(jobPosting({ ...job, confirmed: false }), null);
});

test('a closed job gets no markup', () => {
  assert.equal(jobPosting({ ...job, open: false }), null);
});
