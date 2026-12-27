import type { ImageMetadata } from 'astro';
import commercial from '../assets/commercial.webp';
import construction from '../assets/construction.webp';
import livingRoom from '../assets/living-room.webp';
import moveOuts from '../assets/move-outs.jpg';
import residential from '../assets/residential.jpg';

// Everything here comes from the wording on the original site. Checklists,
// prices, insurance and the towns served wait for the owner to confirm them.
export interface Service {
  slug: string;
  title: string; // short name, as on the original site
  heading: string; // main heading of the service's own page
  metaTitle: string;
  description: string; // shown under the title in search results
  summary: string; // the services page
  intro: string[];
  points: { title: string; items: string[] };
  faq: { q: string; a: string };
  image: ImageMetadata;
  alt: string;
  focus: string;
}

export const services: Service[] = [
  {
    slug: 'commercial-cleaning',
    title: 'Commercial',
    heading: 'Commercial cleaning in Salem, Oregon',
    metaTitle: 'Commercial & Office Cleaning in Salem, OR',
    description: 'Consistent, discreet cleaning for offices, studios and shared spaces in Salem, Oregon, with non-toxic products and a satisfaction guarantee. Ask for a quote.',
    summary: 'We provide thorough and reliable cleaning for offices and businesses of all sizes, creating a clean, healthy environment for employees and clients. We take care of the cleaning—so you can take care of business.',
    intro: [
      'We provide thorough and reliable cleaning for offices and businesses of all sizes, creating a clean, healthy environment for employees and clients.',
      'Our work is consistent and discreet, so your space stays polished and your day keeps running. We take care of the cleaning—so you can take care of business.',
    ],
    points: { title: 'Spaces we clean', items: ['Offices', 'Studios', 'Shared spaces', 'Businesses of all sizes'] },
    faq: { q: 'Is my business too small?', a: 'No. We clean for businesses of all sizes. Tell us about your space and how often you need us.' },
    image: commercial,
    alt: 'Modern conference room with a long wooden table, black office chairs, and glass walls in an office building.',
    focus: '50% 50%',
  },
  {
    slug: 'construction-cleaning',
    title: 'Construction',
    heading: 'Construction cleaning in Salem, Oregon',
    metaTitle: 'Post-Construction Cleaning in Salem, OR',
    description: 'Rough to final construction cleaning in Salem, Oregon. We clear debris, dust and residue so your finished project looks as good as it was built. Ask for a quote.',
    summary: 'From rough to final clean, we handle debris, dust, and fine detailing. We make sure your finished project looks as good as it was built.',
    intro: [
      'From rough to final clean, we remove dust, debris, and residue with precision.',
      'Every detail is handled with care, so your finished project looks as good as it was built.',
    ],
    points: { title: 'What we handle', items: ['Rough cleans', 'Final cleans', 'Debris, dust and residue', 'Fine detailing'] },
    faq: { q: 'Do you do both the rough and the final clean?', a: 'Yes. We clean from the rough stage through to the final clean. Tell us which stage your project is at.' },
    image: construction,
    alt: 'Bright kitchen with white cabinets, tiled floor, and a large counter with a sink. Large windows and glass doors lead to a backyard.',
    focus: '51.6% 78.4%',
  },
  {
    slug: 'house-cleaning',
    title: 'Residential House Cleaning',
    heading: 'House cleaning in Salem, Oregon',
    metaTitle: 'House Cleaning in Salem, OR',
    description: 'Detail-oriented house cleaning in Salem, Oregon, customized to your home. Recurring or one-time cleans with non-toxic products. Ask for a quote.',
    summary: 'We offer reliable, detail-oriented cleaning customized to your home, available as a recurring service or a one-time clean. Let us take care of the details so you can enjoy your home to the fullest!',
    intro: [
      'We offer reliable, detail-oriented cleaning customized to your home, available as a recurring service or a one-time clean.',
      'Let us take care of the details so you can enjoy your home to the fullest!',
    ],
    points: { title: 'How it works for you', items: ['A recurring service or a one-time clean', 'Customized to your home', 'Products that are safe for you and your family'] },
    faq: { q: 'Can I book just one clean?', a: 'Yes. House cleaning is available as a one-time clean or as a recurring service.' },
    image: residential,
    alt: 'Modern kitchen with white cabinets, black bar stools, a large island, stainless steel refrigerator, and pendant lighting.',
    focus: '48.8% 24%',
  },
  {
    slug: 'move-out-cleaning',
    title: 'Move Outs',
    heading: 'Move-out cleaning in Salem, Oregon',
    metaTitle: 'Move-Out & Move-In Cleaning in Salem, OR',
    description: 'Move-out and move-in cleaning in Salem, Oregon for tenants, landlords and property managers. Every surface cleaned with care. Ask for a quote.',
    summary: 'Whether you’re moving in or moving out, we ensure every surface is cleaned with care—ideal for tenants, landlords, and property managers.',
    intro: [
      'Whether you’re moving in or moving out, we ensure every surface is cleaned with care.',
      'If you manage a rental, we leave it ready for new tenants to call home.',
    ],
    points: { title: 'Who it’s for', items: ['Tenants moving in or out', 'Landlords', 'Property managers'] },
    faq: { q: 'Do you clean before a move-in too?', a: 'Yes. We clean for people moving in as well as people moving out.' },
    image: moveOuts,
    alt: 'Bright white kitchen with marble backsplash and countertops, island with sink and black barstools, modern lighting fixtures, and open shelving with dishes and decor.',
    focus: '50% 50%',
  },
  {
    slug: 'real-estate-cleaning',
    title: 'Real Estate Listings',
    heading: 'Real estate listing cleaning in Salem, Oregon',
    metaTitle: 'Real Estate Listing Cleaning in Salem, OR',
    description: 'Pre-listing cleaning in Salem, Oregon that gets homes ready for photography, showings and open houses, so your listing stands out. Ask for a quote.',
    summary: 'Pre-listing cleanings designed to highlight a property’s best features. We prepare homes for photography, showings, and open houses—ensuring a fresh, move-in ready impression.',
    intro: [
      'Our pre-listing cleanings are designed to highlight a property’s best features.',
      'We prepare homes for photography, showings, and open houses—ensuring a fresh, move-in ready impression that helps listings stand out.',
    ],
    points: { title: 'We get homes ready for', items: ['Listing photography', 'Showings', 'Open houses'] },
    faq: { q: 'When should I get in touch?', a: 'Before your photos are booked, if you can. Tell us your photo or showing date so we know what you are working toward.' },
    image: livingRoom,
    alt: 'Bright, modern living room with white walls, a high vaulted ceiling, a white sofa, two white armchairs and potted plants.',
    focus: '50% 60%',
  },
];

export const servicePath = (slug: string) => `/services/${slug}`;

// Where every "Get a quote" button goes. Point this at the booking page once
// it is ready.
export const bookingHref = (_slug?: string) => '/contact';
