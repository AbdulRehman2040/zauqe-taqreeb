import { z } from 'zod';
import { normalizePkPhone } from './phone';
import { CONTACT_METHODS } from './constants';

const str = (max: number) => z.string().trim().max(max);
const optStr = (max: number) => str(max).optional().transform((v) => (v ? v : undefined));

/** Shared between the browser form and the server endpoint. The server is the source of truth. */
export const FORM_TYPES = ['quote', 'contact', 'quick'] as const;

export const inquirySchema = z.object({
  /** quote: the Get a quote form. contact: the short contact form. quick: the home page step-by-step quote. */
  formType: z.enum(FORM_TYPES).optional().default('quote'),
  name: str(120).min(2, 'Please enter your full name.'),
  phone: str(30).refine((v) => !!normalizePkPhone(v), 'Please enter a valid Pakistani number, e.g. 0323-8234457.'),
  eventType: str(60).min(2, 'Please choose the type of event.'),
  guests: z.coerce.number({ message: 'Please enter the number of guests.' }).int('Please enter a whole number.').min(1, 'Please enter the number of guests.').max(20000, 'Please check the number of guests.'),
  email: z.union([z.literal(''), z.email('Please enter a valid email address.').max(200)]).optional().transform((v) => v || undefined),
  eventDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date.')]).optional().transform((v) => v || undefined),
  eventTime: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/, 'Please choose a valid time.')]).optional().transform((v) => v || undefined),
  venue: optStr(160),
  area: optStr(120),
  city: str(60).optional().transform((v) => v || 'Karachi'),
  packageSlug: optStr(80),
  budgetPerPerson: z.coerce.number().min(0).max(100000).optional().catch(undefined),
  totalBudget: z.coerce.number().min(0).max(1_000_000_000).optional().catch(undefined),
  customDishes: z.array(str(80)).max(80).optional().default([]),
  message: optStr(2000),
  preferredContact: z.enum(CONTACT_METHODS).optional().catch(undefined),
  // tracking (never shown to the customer)
  utmSource: optStr(120), utmMedium: optStr(120), utmCampaign: optStr(160), utmTerm: optStr(160), utmContent: optStr(160),
  referrer: optStr(500), landingPage: optStr(500), formPage: optStr(300),
  /** The quick quote's private token from step 1: finishing it completes that saved lead instead of making a new one. */
  leadToken: z.string().regex(/^[A-Za-z0-9_-]{20,80}$/).optional().catch(undefined),
  // anti-spam & duplicate protection
  idempotencyKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/, 'Invalid request.'),
  website: z.string().max(200).optional(), // honeypot: must stay empty
  startedAt: z.coerce.number().optional(),
});

const tracking = {
  utmSource: optStr(120), utmMedium: optStr(120), utmCampaign: optStr(160), utmTerm: optStr(160), utmContent: optStr(160),
  referrer: optStr(500), landingPage: optStr(500), formPage: optStr(300),
};

/** Quick quote step 1: who to call. Saved straight away as an unfinished lead. */
export const startSchema = z.object({
  name: str(120).min(2, 'Please enter your full name.'),
  phone: str(30).refine((v) => !!normalizePkPhone(v), 'Please enter a valid Pakistani number, e.g. 0323-8234457.'),
  email: z.union([z.literal(''), z.email('Please enter a valid email address.').max(200)]).optional().transform((v) => v || undefined),
  ...tracking,
  idempotencyKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/, 'Invalid request.'),
  website: z.string().max(200).optional(),
  startedAt: z.coerce.number().optional(),
});

/** Quick quote step 2: the event, added to the same lead. */
export const progressSchema = z.object({
  leadToken: z.string().regex(/^[A-Za-z0-9_-]{20,80}$/, 'Please start again.'),
  eventType: str(60).min(2, 'Please choose the type of event.'),
  guests: z.coerce.number({ message: 'Please enter the number of guests.' }).int('Please enter a whole number.').min(1, 'Please enter the number of guests.').max(20000, 'Please check the number of guests.'),
  eventDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date.')]).optional().transform((v) => v || undefined),
  area: optStr(120),
});

export type StartData = z.output<typeof startSchema>;
export type ProgressData = z.output<typeof progressSchema>;
export type InquiryInput = z.input<typeof inquirySchema>;
export type InquiryData = z.output<typeof inquirySchema>;
