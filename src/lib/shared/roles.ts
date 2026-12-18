/**
 * Who can do what in the admin panel. The server checks these on every request;
 * the panel only uses them to hide what a person cannot use.
 */
export const ROLES = ['owner', 'admin', 'manager', 'staff'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; summary: string }> = {
  owner: { label: 'Owner', summary: 'Everything, including every account, settings and deleting payments.' },
  admin: { label: 'Admin', summary: 'Everything except Owner and Admin accounts. Can add Managers and Staff.' },
  manager: { label: 'Manager', summary: 'Requests, bookings, payments, customers, menus, gallery, reviews and reports. No website text, settings or accounts.' },
  staff: { label: 'Staff', summary: 'Works requests: calls, notes, status and follow-ups. Can see bookings and customers. No money, menus, website or settings.' },
};

export const PERMISSIONS = {
  'leads.view': 'See requests',
  'leads.edit': 'Update requests, add notes and follow-ups',
  'leads.create': 'Add requests by hand',
  'leads.export': 'Download requests as CSV',
  'leads.quote': 'Send quotations',
  'bookings.view': 'See bookings and the calendar',
  'bookings.edit': 'Create and change bookings',
  'payments.record': 'Record payments and send receipts',
  'payments.delete': 'Delete payments',
  'customers.view': 'See customers',
  'customers.edit': 'Edit customers',
  'catalog.edit': 'Edit packages, dishes, the custom menu, services, gallery and reviews',
  'content.edit': 'Edit website text and images',
  'analytics.view': 'See visitor reports',
  'money.view': 'See booking value, payments and revenue',
  'email.view': 'See the email log',
  'email.manage': 'Retry and test emails',
  'settings.edit': 'Change settings',
  'staff.manage': 'Add, edit and turn off accounts',
  'activity.view': 'See the activity log',
} as const;
export type Permission = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as Permission[];
const MANAGER: Permission[] = [
  'leads.view', 'leads.edit', 'leads.create', 'leads.export', 'leads.quote',
  'bookings.view', 'bookings.edit', 'payments.record',
  'customers.view', 'customers.edit', 'catalog.edit', 'analytics.view', 'money.view', 'email.view',
];
const STAFF: Permission[] = ['leads.view', 'leads.edit', 'leads.create', 'bookings.view', 'customers.view'];

const GRANTS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set(ALL),
  admin: new Set(ALL),
  manager: new Set(MANAGER),
  staff: new Set(STAFF),
};

export function isRole(v: unknown): v is Role { return typeof v === 'string' && (ROLES as readonly string[]).includes(v); }

export function can(role: string | undefined | null, perm: Permission): boolean {
  return !!role && isRole(role) && GRANTS[role].has(perm);
}

/** Roles this person may give to, or change on, another account. */
export function assignableRoles(role: string | undefined | null): Role[] {
  if (role === 'owner') return [...ROLES];
  if (role === 'admin') return ['manager', 'staff'];
  return [];
}

export const permissionsFor = (role: string | undefined | null) => ALL.filter((p) => can(role, p));

/** Admin pages and the permission each needs. Longest matching prefix wins; pages not listed only need a sign-in. */
export const PAGE_PERMISSIONS: [string, Permission][] = [
  ['/admin/leads', 'leads.view'],
  ['/admin/bookings/new', 'bookings.edit'],
  ['/admin/bookings', 'bookings.view'],
  ['/admin/customers', 'customers.view'],
  ['/admin/packages', 'catalog.edit'], ['/admin/dishes', 'catalog.edit'], ['/admin/custom-menu', 'catalog.edit'],
  ['/admin/services', 'catalog.edit'], ['/admin/gallery', 'catalog.edit'], ['/admin/testimonials', 'catalog.edit'],
  ['/admin/content', 'content.edit'],
  ['/admin/email', 'email.view'],
  ['/admin/analytics', 'analytics.view'],
  ['/admin/team', 'staff.manage'],
];

export function pagePermission(pathname: string): Permission | null {
  let best: [string, Permission] | null = null;
  for (const entry of PAGE_PERMISSIONS) {
    const [prefix] = entry;
    if ((pathname === prefix || pathname.startsWith(`${prefix}/`)) && (!best || prefix.length > best[0].length)) best = entry;
  }
  return best ? best[1] : null;
}
