export interface FaqSeed { question: string; answer: string; order: number }
export const defaultFaqs: FaqSeed[] = [
  { order: 1, question: 'What is the minimum booking?', answer: 'Our set packages are for a minimum of 200 guests. For smaller events, send us an inquiry and we will let you know what we can offer.' },
  { order: 2, question: 'How much does catering cost per person?', answer: 'Our packages start from Rs. 650 per person. Each package lists its price per head, and the calculator on every package shows an estimated total for your guest count. The final amount is confirmed by our team.' },
  { order: 3, question: 'Can I customise the menu?', answer: 'Yes. You can ask for changes to any package, or use the Custom Menu builder to choose your own dishes and request a quote.' },
  { order: 4, question: 'How do I check availability for my date?', answer: 'Send us your event date through the inquiry form or on WhatsApp, and our team will confirm whether the date is available.' },
  { order: 5, question: 'Do you cater across Karachi?', answer: 'Yes, we cater events at venues and homes across Karachi. Tell us your venue or area when you send your inquiry.' },
  { order: 6, question: 'How do I request a quotation?', answer: 'Fill in the quote form, or tap any WhatsApp button on the site. Your event details are added to the message for you, and our team replies with a quotation.' },
  { order: 7, question: "What's included in each package?", answer: 'Every package page lists the full menu as it will be served, with the price per head and the minimum guest count. If you need anything added, mention it in your inquiry.' },
];
