import newTires from '../assets/img/new-tires.jpg';
import usedTires from '../assets/img/used-tires.jpg';
import repair from '../assets/img/repair.jpg';
import mounting from '../assets/img/mounting.jpg';
import rims from '../assets/img/rims.jpg';
import type { ImageMetadata } from 'astro';

export interface Service {
  id: string;
  title: string;
  /** One or two sentences for the homepage selector. */
  short: string;
  /** Opening paragraph on the Services page. */
  body: string;
  /** Things a customer can ask the shop about. */
  ask: string[];
  /** Whether to call before driving over. */
  ahead: string;
  image: ImageMetadata;
  alt: string;
  focus: string;
  cta: { label: string; to: string };
}

const finder = '/tire-finder/';

/** Order here is the order on the site. Every entry is backed by SOURCES.md. */
export const services: Service[] = [
  {
    id: 'new-tires',
    title: 'New tires',
    short: "Tell the shop your size and how many you need. If it isn't on the rack, ask what they can order.",
    body: 'New tires for cars, SUVs and light trucks, sold and fitted in one stop. Bring the size from your sidewall or door jamb and the shop will tell you what it has and what it can get.',
    ask: ['What is in stock in your size', 'Ordering a size that is not on the rack', 'The price with mounting and balancing'],
    ahead: 'Call with your size first so nobody has to guess what is on the rack.',
    image: newTires, alt: 'Rows of new tires on a rack', focus: '50% 50%',
    cta: { label: 'Build your request', to: `${finder}?type=new` },
  },
  {
    id: 'used-tires',
    title: 'Used tires',
    short: 'A good used tire can get you moving for less. Ask what is on hand in your size and look it over before it goes on.',
    body: 'Used tires are a big part of what this shop does. It is a practical answer when one tire is gone, the other three are fine and the budget is tight. Look the tire over, ask about its age and tread, then decide.',
    ask: ['Used tires on hand in your size', 'Tread depth and the date code', 'A match for the tires already on the car'],
    ahead: 'Call first. Used tires are one-offs, so what was there last week may be gone.',
    image: usedTires, alt: 'Stacks of used tires beside a traffic cone', focus: '50% 60%',
    cta: { label: 'Ask about used tires', to: `${finder}?type=used` },
  },
  {
    id: 'tire-repair',
    title: 'Tire repair',
    short: 'Nails, screws and slow leaks. The shop checks whether the tire can be patched before you pay for another one.',
    body: 'Picked up a nail or losing air overnight? The shop finds the leak and tells you if the tire can be repaired. If it can, you keep the tire. If it cannot, you are already at a place that sells them.',
    ask: ['Finding a slow leak', 'Whether a puncture can be patched', 'Getting a flat seen today'],
    ahead: 'Reviewers describe driving up without an appointment. A quick call tells you how busy it is.',
    image: repair, alt: 'Gloved hand turning a wheel in a workshop', focus: '40% 60%',
    cta: { label: 'Call about a flat', to: 'tel' },
  },
  {
    id: 'mounting-balancing',
    title: 'Mounting and balancing',
    short: 'Tires fitted to your wheels, balanced and bolted on. Rotation too, and large wheels of 22 inches and up.',
    body: 'Mounting seats the tire on the wheel. Balancing evens out the weight so it runs smoothly at speed. The sign on the building lists installation, balance and rotation, and the shop takes on 22 inch wheels and larger.',
    ask: ['Fitting tires you already own', 'Balancing and rotation', 'Wheels of 22 inches and larger'],
    ahead: 'Call ahead for large wheels, full sets or tire pressure sensors.',
    image: mounting, alt: 'Technician in red gloves holding a tire on a mounting machine', focus: '45% 60%',
    cta: { label: 'Call the Shop', to: 'tel' },
  },
  {
    id: 'wheels-rims',
    title: 'Wheels and rims',
    short: 'New and used rims, plus repair for bent or cracked ones. Bring the wheel in so the shop can see the damage.',
    body: 'Baltimore potholes bend rims. The shop sells new and used rims and repairs damaged ones, cracks included. Whether a wheel can be saved depends on the damage, so it needs to be seen.',
    ask: ['Repairing a bent or cracked rim', 'New and used rims for sale', 'Matching a single wheel to your set'],
    ahead: 'Call first, then bring the wheel or the car.',
    image: rims, alt: 'Bare silver alloy wheel under a machine head', focus: '50% 70%',
    cta: { label: 'Call about a rim', to: 'tel' },
  },
];