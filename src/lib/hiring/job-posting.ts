import type { Job } from '../../data/jobs.ts';
import { site } from '../../data/site.ts';

/** Google's job search markup, or null while a job is closed or unconfirmed. */
export function jobPosting(job: Job) {
  if (!job.open || !job.confirmed) return null;
  const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: `<p>${job.summary}</p><p>${job.hours}.</p>${list(job.duties)}${list(job.needs)}`,
    datePosted: job.datePosted,
    employmentType: job.employment.google,
    directApply: true,
    identifier: { '@type': 'PropertyValue', name: site.name, value: job.slug },
    hiringOrganization: { '@type': 'Organization', name: site.name, sameAs: 'https://www.aocleaningco.com' },
    jobLocation: job.towns.map((town) => ({
      '@type': 'Place',
      address: { '@type': 'PostalAddress', addressLocality: town, addressRegion: 'OR', addressCountry: 'US' },
    })),
    baseSalary: {
      '@type': 'MonetaryAmount',
      currency: 'USD',
      value: { '@type': 'QuantitativeValue', minValue: job.pay.min, maxValue: job.pay.max, unitText: 'HOUR' },
    },
  };
}
