import { business } from './business';

export const faqs = {
  services: [
    { q: 'Do I need an appointment?', a: 'Reviewers describe driving up and getting seen. For a specific size, a full set, a large wheel or a rim repair, call first so you do not make the trip for nothing.' },
    { q: 'Can you fit tires I bought somewhere else?', a: 'The shop does mounting and balancing. Call with the tire size and wheel size and ask for the price.' },
    { q: 'Do you handle 22 inch wheels and larger?', a: 'Yes. Large tire mounting, 22 inches and up, is listed as one of the things the shop specializes in.' },
    { q: 'Can my flat be repaired?', a: 'It depends on where the damage is and how bad it is. The shop needs to see the tire before anyone can say.' },
    { q: 'What about tire pressure sensors?', a: 'Ask when you call. Have the year, make and model of the vehicle ready.' },
  ],
  contact: [
    { q: 'How do I get a price?', a: 'Call with your tire size, how many you need, and whether you want new or used. The Tire Finder puts that into one sentence you can read out.' },
    { q: 'What if I do not know my size?', a: "Read it off the tire's sidewall, or from the label on the driver's door jamb. You can also pull in and ask." },
    { q: 'How can I pay?', a: 'The Google listing shows debit cards and contactless phone payments. Call to check anything else.' },
    { q: 'Is the shop wheelchair accessible?', a: 'The Google listing shows a wheelchair accessible entrance and parking.' },
    { q: 'Is it open on holidays?', a: `Holiday hours are not published. Call ${business.phone} before you drive over.` },
  ],
};