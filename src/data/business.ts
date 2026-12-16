import type { Week } from '../lib/hours.ts';

/** Single source for every business fact on the site. */
export const business = {
  name: "Rob's Tires",
  phone: '(410) 752-0101',
  tel: 'tel:+14107520101',
  street: '407 N Exeter Street',
  city: 'Baltimore',
  region: 'MD',
  zip: '21202',
  geo: { lat: 39.2949214, lng: -76.6064418 },

  // Checked on Google Maps on December 15, 2026. Update or remove when it goes stale.
  rating: { value: '4.8', count: 157, checked: 'December 15, 2026' },

  links: {
    maps: 'https://www.google.com/maps/search/?api=1&query=Robs+Tires+407+N+Exeter+St+Baltimore+MD',
    directions: 'https://www.google.com/maps/dir/?api=1&destination=Robs+Tires+407+N+Exeter+St+Baltimore+MD+21202',
    apple: 'https://maps.apple.com/?daddr=407+N+Exeter+St,+Baltimore,+MD+21202&dirflg=d',
    embed: 'https://www.google.com/maps?q=Robs+Tires,+407+N+Exeter+St,+Baltimore,+MD+21202&z=16&output=embed',
  },

  // Add a verified inbox or form endpoint here to switch on an online inquiry form.
  inquiryEndpoint: null as string | null,
  // Set to true only once the shop confirms this number receives texts.
  acceptsTexts: false,
} as const;

export const fullAddress = `${business.street}, ${business.city}, ${business.region} ${business.zip}`;

/** Minutes after midnight, Sunday first. null means closed. */
export const week: Week = [
  null,
  [540, 1080],
  [540, 1080],
  [540, 1080],
  [540, 1080],
  [540, 1080],
  [600, 1080],
];

/**
 * Confirmed one-off changes, by local date. Empty until the shop provides them.
 * Example: { '2026-12-25': null, '2026-12-24': [540, 840] }
 */
export const exceptions: Record<string, [number, number] | null> = {};

export const studio = {
  name: 'OneMalachite Studios',
  url: 'https://nagweeb.github.io/onemalachite-studios/web-design/',
};