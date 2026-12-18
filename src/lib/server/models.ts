import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { LEAD_STATUSES, BOOKING_STATUSES, PAYMENT_STATUSES, PAYMENT_METHODS, LEAD_SOURCES, GALLERY_CATEGORIES } from '../shared/constants';

const opts = { timestamps: true, versionKey: false } as const;
const { ObjectId } = Schema.Types;

function model<T extends Schema>(name: string, schema: T, collection: string) {
  return (mongoose.models[name] as Model<InferSchemaType<T>>) || mongoose.model(name, schema, collection);
}

/* ---------- admins & sessions ---------- */
const AdminSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner', 'admin', 'manager', 'staff'], default: 'staff' },
  phone: { type: String, trim: true, maxlength: 30 },
  title: { type: String, trim: true, maxlength: 80 },
  active: { type: Boolean, default: true },
  lastLoginAt: Date,
  passwordChangedAt: Date,
  resetTokenHash: { type: String, index: true, sparse: true },
  resetTokenExpires: Date,
}, opts);
export const Admin = model('Admin', AdminSchema, 'admins');

const SessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  admin: { type: ObjectId, ref: 'Admin', required: true, index: true },
  csrfToken: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  lastSeenAt: Date,
  ip: String,
  userAgent: String,
}, opts);
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model('Session', SessionSchema, 'sessions');

/* ---------- leads ---------- */
const TimelineSchema = new Schema({
  type: { type: String, required: true }, // created, status, note, assigned, follow_up, quotation, email, converted, whatsapp, call, archived
  text: { type: String, maxlength: 2000 },
  by: String,
  at: { type: Date, default: Date.now },
}, { _id: true });

const UtmSchema = new Schema({ source: String, medium: String, campaign: String, term: String, content: String }, { _id: false });

const LeadSchema = new Schema({
  reference: { type: String, required: true, unique: true },
  idempotencyKey: { type: String, unique: true, sparse: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, index: true }, // normalised 92XXXXXXXXXX
  phoneRaw: String,
  email: { type: String, lowercase: true, trim: true, maxlength: 200 },
  eventType: { type: String, required: true, index: true },
  eventDate: { type: Date, index: true },
  eventTime: String,
  venue: String,
  area: String,
  city: { type: String, default: 'Karachi' },
  guests: { type: Number, min: 0, default: 0 }, // 0 until a quick-quote visitor reaches the event step
  package: { type: ObjectId, ref: 'Package', index: true },
  packageSnapshot: { slug: String, name: String, pricePerHead: Number, minGuests: Number, items: [String] },
  budgetPerPerson: Number,
  totalBudget: Number,
  customDishes: [String],
  isCustomMenu: { type: Boolean, default: false },
  estimatedAmount: Number,
  message: { type: String, maxlength: 3000 },
  preferredContact: String,
  formType: { type: String, enum: ['quote', 'contact', 'quick'], default: 'quote', index: true },
  // Home page quick quote: the lead is saved after step 1 so the team can call people who stop part-way.
  completed: { type: Boolean, default: true, index: true },
  stage: { type: String, enum: ['contact', 'event', 'complete'] },
  progressTokenHash: { type: String, select: false, index: true, sparse: true },
  partialNotifiedAt: Date,
  status: { type: String, enum: LEAD_STATUSES, default: 'New', index: true },
  source: { type: String, enum: LEAD_SOURCES, default: 'Direct', index: true },
  utm: UtmSchema,
  referrer: String,
  landingPage: String,
  formPage: String,
  assignedTo: { type: ObjectId, ref: 'Admin' },
  followUpAt: { type: Date, index: true },
  notes: [{ text: String, by: String, at: { type: Date, default: Date.now } }],
  timeline: [TimelineSchema],
  archived: { type: Boolean, default: false, index: true },
  customer: { type: ObjectId, ref: 'Customer', index: true },
  booking: { type: ObjectId, ref: 'Booking' },
  whatsappContinued: { type: Boolean, default: false },
  quotation: {
    pricePerHead: Number,
    items: [String],
    additionalCharges: [{ _id: false, label: String, amount: Number }],
    discount: Number,
    notes: String,
    total: Number,
    updatedAt: Date,
    sentAt: Date,
  },
  ipHash: String,
}, opts);
LeadSchema.index({ createdAt: -1 });
LeadSchema.index({ name: 'text', phone: 'text', email: 'text', reference: 'text' });
export const Lead = model('Lead', LeadSchema, 'leads');

/* ---------- customers ---------- */
const CustomerSchema = new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true },
  email: { type: String, lowercase: true, trim: true },
  area: String,
  city: { type: String, default: 'Karachi' },
  notes: { type: String, maxlength: 3000 },
  lastLeadAt: Date,
  leadCount: { type: Number, default: 0 },
}, opts);
export const Customer = model('Customer', CustomerSchema, 'customers');

/* ---------- bookings & payments ---------- */
const BookingSchema = new Schema({
  reference: { type: String, required: true, unique: true },
  lead: { type: ObjectId, ref: 'Lead', index: true },
  customer: { type: ObjectId, ref: 'Customer', index: true },
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  email: String,
  eventType: String,
  eventDate: { type: Date, required: true, index: true },
  eventTime: String,
  venue: String,
  address: String,
  guests: { type: Number, required: true, min: 1 },
  menu: { packageSlug: String, packageName: String, items: [String] }, // snapshot: never changes when packages change
  pricePerHead: { type: Number, required: true, min: 0 },
  additionalCharges: [{ label: String, amount: Number }],
  discount: { type: Number, default: 0, min: 0 },
  subtotal: Number,
  total: Number,
  amountPaid: { type: Number, default: 0 },
  balance: Number,
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'Unpaid' },
  status: { type: String, enum: BOOKING_STATUSES, default: 'Confirmed', index: true },
  notes: { type: String, maxlength: 5000 },
  createdBy: String,
}, opts);
export const Booking = model('Booking', BookingSchema, 'bookings');

const PaymentSchema = new Schema({
  booking: { type: ObjectId, ref: 'Booking', required: true, index: true },
  reference: { type: String, required: true, unique: true },
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, enum: PAYMENT_METHODS, default: 'Cash' },
  kind: { type: String, enum: ['Advance', 'Instalment', 'Final', 'Refund'], default: 'Advance' },
  receivedAt: { type: Date, default: Date.now, index: true },
  note: String,
  recordedBy: String,
}, opts);
export const Payment = model('Payment', PaymentSchema, 'payments');

/* ---------- catalogue ---------- */
const PackageSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  number: String,
  name: { type: String, required: true, trim: true },
  pricePerHead: { type: Number, required: true, min: 0 },
  minGuests: { type: Number, default: 200, min: 1 },
  items: [String],
  highlights: [String],
  summary: String,
  description: String,
  image: String,
  menuCard: String,
  featured: { type: Boolean, default: false },
  published: { type: Boolean, default: true, index: true },
  archived: { type: Boolean, default: false, index: true },
  order: { type: Number, default: 0 },
  priceHistory: [{ price: Number, changedAt: { type: Date, default: Date.now }, by: String }],
}, opts);
export const Package = model('Package', PackageSchema, 'packages');

const CategorySchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  order: { type: Number, default: 0 },
  published: { type: Boolean, default: true },
}, opts);
export const Category = model('Category', CategorySchema, 'categories');

const DishSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  description: String,
  category: { type: String, required: true, index: true },
  image: String,
  pricePerPerson: { type: Number, min: 0 },
  available: { type: Boolean, default: true },
  featured: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
}, opts);
export const Dish = model('Dish', DishSchema, 'dishes');

const ServiceSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  summary: String,
  body: String,
  image: String,
  order: { type: Number, default: 0 },
  published: { type: Boolean, default: true },
}, opts);
export const Service = model('Service', ServiceSchema, 'services');

const GallerySchema = new Schema({
  url: { type: String, required: true },
  publicId: String,
  width: Number,
  height: Number,
  bytes: Number,
  format: String,
  caption: String,
  alt: { type: String, required: true },
  category: { type: String, enum: GALLERY_CATEGORIES, default: 'Food Presentation' },
  featured: { type: Boolean, default: false },
  published: { type: Boolean, default: true, index: true },
  order: { type: Number, default: 0 },
}, opts);
export const GalleryImage = model('GalleryImage', GallerySchema, 'gallery');

const TestimonialSchema = new Schema({
  name: { type: String, required: true },
  eventType: String,
  text: { type: String, required: true, maxlength: 1500 },
  rating: { type: Number, min: 1, max: 5 },
  eventDate: Date,
  published: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
}, opts);
export const Testimonial = model('Testimonial', TestimonialSchema, 'testimonials');

/* ---------- email jobs ---------- */
const EmailLogSchema = new Schema({
  to: { type: [String], required: true },
  subject: { type: String, required: true },
  template: { type: String, required: true },
  html: String,
  text: String,
  attachments: [{ filename: String, kind: String, refId: String }], // regenerated at send time
  related: { kind: String, id: String, reference: String },
  status: { type: String, enum: ['pending', 'sending', 'sent', 'failed'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 5 },
  lastError: String,
  nextAttemptAt: { type: Date, default: Date.now, index: true },
  lockedUntil: Date,
  sentAt: Date,
  messageId: String,
}, opts);
export const EmailLog = model('EmailLog', EmailLogSchema, 'emailLogs');

/* ---------- settings, logs, analytics ---------- */
const WebsiteSettingsSchema = new Schema({
  key: { type: String, required: true, unique: true }, // 'site'
  published: { type: Schema.Types.Mixed, default: {} },
  draft: { type: Schema.Types.Mixed, default: {} },
  previewToken: String,
  publishedAt: Date,
  updatedBy: String,
}, { ...opts, minimize: false });
export const WebsiteSettings = model('WebsiteSettings', WebsiteSettingsSchema, 'websiteSettings');

const ActivityLogSchema = new Schema({
  admin: { type: ObjectId, ref: 'Admin' },
  adminName: String,
  action: { type: String, required: true },
  entity: { kind: String, id: String, label: String },
  summary: String,
  ip: String,
}, opts);
ActivityLogSchema.index({ createdAt: -1 });
export const ActivityLog = model('ActivityLog', ActivityLogSchema, 'activityLogs');

const AnalyticsEventSchema = new Schema({
  name: { type: String, required: true, index: true },
  page: String,
  packageSlug: String,
  guests: Number,
  value: Number,
  sessionId: String,
  source: String,
  utm: UtmSchema,
  referrer: String,
  leadReference: String,
  meta: Schema.Types.Mixed,
}, opts);
AnalyticsEventSchema.index({ createdAt: -1 });
export const AnalyticsEvent = model('AnalyticsEvent', AnalyticsEventSchema, 'analyticsEvents');

/* ---------- helpers (counters, rate limits) ---------- */
const CounterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
export const Counter = model('Counter', CounterSchema, 'counters');

const RateLimitSchema = new Schema({ _id: String, count: Number, expiresAt: Date }, { versionKey: false });
RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RateLimit = model('RateLimit', RateLimitSchema, 'rateLimits');

export async function nextSequence(name: string): Promise<number> {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return doc!.seq;
}

export async function nextReference(prefix: 'ZET' | 'ZET-BK' | 'ZET-PAY', date = new Date()) {
  const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric' }).format(date));
  const seq = await nextSequence(`${prefix}-${year}`);
  return `${prefix}-${year}-${String(seq).padStart(5, '0')}`;
}
