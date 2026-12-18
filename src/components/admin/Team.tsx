import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, ShieldCheck, Check, Minus, KeyRound, Phone } from 'lucide-react';
import { api, errText, toast, formatDate } from './lib';
import { Badge, Field, Modal, PageHead, Spinner } from './ui';
import { ROLES, ROLE_INFO, PERMISSIONS, can, type Role, type Permission } from '../../lib/shared/roles';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Me { id: string; name: string; email: string; role: Role }

export const ROLE_TONE: Record<Role, string> = {
  owner: 'bg-[#1a1a1a] text-[#e7cb8b]',
  admin: 'bg-[#f3e7c8] text-[#6b4f12]',
  manager: 'bg-sky-100 text-sky-900',
  staff: 'bg-stone-200 text-stone-800',
};

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
}

export default function Team({ me }: { me: Me }) {
  const [d, setD] = useState<{ items: Any[]; assignable: Role[] } | null>(null);
  const [edit, setEdit] = useState<Any | null>(null);
  const load = useCallback(async () => { try { setD(await api('/api/admin/staff')); } catch (e) { toast(errText(e), 'error'); } }, []);
  useEffect(() => { void load(); }, [load]);

  const canTouch = (a: Any) => a.id === me.id || d?.assignable.includes(a.role);
  async function toggle(a: Any) {
    if (a.active && !confirm(`Turn off ${a.name}'s account? They are signed out at once and cannot sign in until you turn it back on.`)) return;
    try { await api(`/api/admin/staff/${a.id}`, { method: 'PATCH', body: { active: !a.active } }); toast(a.active ? `${a.name} is turned off.` : `${a.name} can sign in again.`); await load(); }
    catch (e) { toast(errText(e), 'error'); }
  }

  const active = d?.items.filter((a) => a.active).length ?? 0;
  const counts = Object.fromEntries(ROLES.map((r) => [r, d?.items.filter((a) => a.active && a.role === r).length ?? 0])) as Record<Role, number>;

  return (
    <div>
      <PageHead
        title="Team and roles"
        sub="Give each person their own sign-in and a role. The role decides what they can see and change, and the server checks it on every action."
        actions={d && d.assignable.length > 0 ? <button type="button" className="adm-btn-dark" onClick={() => setEdit({ name: '', email: '', phone: '', title: '', role: d.assignable.includes('staff') ? 'staff' : d.assignable[0], password: '' })}><Plus size={15} />Add team member</button> : undefined}
      />
      {!d ? <Spinner /> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="adm-card adm-card-pad col-span-2 !py-4 sm:col-span-1"><p className="adm-label">Active accounts</p><p className="font-display text-3xl font-semibold text-ink">{active}</p></div>
            {ROLES.map((r) => (
              <div key={r} className="adm-card adm-card-pad !py-4"><p className="adm-label">{PLURAL[r]}</p><p className="font-display text-3xl font-semibold text-ink">{counts[r]}</p></div>
            ))}
          </div>

          <div className="adm-card hidden overflow-x-auto md:block">
            <table className="adm-table">
              <thead><tr><th>Person</th><th>Role</th><th>Phone</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
              <tbody>{d.items.map((a) => (
                <tr key={a.id} className={a.active ? '' : 'opacity-60'}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#1a1a1a] text-xs font-semibold text-[#e7cb8b]">{initials(a.name)}</span>
                      <div><p className="font-medium text-ink">{a.name}{a.id === me.id && <span className="ml-1 text-xs text-stone">(you)</span>}</p><p className="text-xs text-stone">{a.title ? `${a.title} · ` : ''}{a.email}</p></div>
                    </div>
                  </td>
                  <td><Badge value={ROLE_INFO[a.role as Role]?.label ?? a.role} className={ROLE_TONE[a.role as Role]} /></td>
                  <td className="whitespace-nowrap">{a.phone || <span className="text-stone">Not given</span>}</td>
                  <td className="whitespace-nowrap">{a.lastLoginAt ? formatDate(a.lastLoginAt) : <span className="text-stone">Never</span>}</td>
                  <td><Badge value={a.active ? 'Active' : 'Turned off'} className={a.active ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-700'} /></td>
                  <td className="whitespace-nowrap text-right">
                    {canTouch(a) && <button type="button" className="adm-btn-ghost" onClick={() => setEdit({ ...a, password: '' })}>Edit</button>}
                    {canTouch(a) && a.id !== me.id && <button type="button" className="adm-btn-ghost" onClick={() => void toggle(a)}>{a.active ? 'Turn off' : 'Turn on'}</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          <ul className="grid gap-3 md:hidden">
            {d.items.map((a) => (
              <li key={a.id} className={`adm-card adm-card-pad !p-4 ${a.active ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1a1a1a] text-xs font-semibold text-[#e7cb8b]">{initials(a.name)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{a.name}{a.id === me.id && <span className="ml-1 text-xs text-stone">(you)</span>}</p>
                    <p className="truncate text-xs text-stone">{a.title ? `${a.title} · ` : ''}{a.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge value={ROLE_INFO[a.role as Role]?.label ?? a.role} className={ROLE_TONE[a.role as Role]} />
                      <Badge value={a.active ? 'Active' : 'Turned off'} className={a.active ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-700'} />
                    </div>
                    <p className="mt-2 text-xs text-stone">{a.phone && <><Phone size={11} className="mr-1 inline" />{a.phone} · </>}Last sign-in {a.lastLoginAt ? formatDate(a.lastLoginAt) : 'never'}</p>
                  </div>
                </div>
                {canTouch(a) && <div className="mt-3 flex gap-2 border-t border-[#f0ebe1] pt-3">
                  <button type="button" className="adm-btn flex-1" onClick={() => setEdit({ ...a, password: '' })}>Edit</button>
                  {a.id !== me.id && <button type="button" className="adm-btn flex-1" onClick={() => void toggle(a)}>{a.active ? 'Turn off' : 'Turn on'}</button>}
                </div>}
              </li>
            ))}
          </ul>

          <RoleTable />
        </>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : 'Add team member'}>
        {edit && d && <StaffForm a={edit} self={edit.id === me.id} assignable={d.assignable} onDone={() => { setEdit(null); void load(); }} onCancel={() => setEdit(null)} />}
      </Modal>
    </div>
  );
}

const GROUPS: [string, Permission[]][] = [
  ['Requests', ['leads.view', 'leads.edit', 'leads.create', 'leads.quote', 'leads.export']],
  ['Bookings and money', ['bookings.view', 'bookings.edit', 'money.view', 'payments.record', 'payments.delete']],
  ['Customers', ['customers.view', 'customers.edit']],
  ['Menus and website', ['catalog.edit', 'content.edit']],
  ['Reports and setup', ['analytics.view', 'email.view', 'email.manage', 'settings.edit', 'staff.manage', 'activity.view']],
];

function RoleTable() {
  return (
    <section className="mt-8">
      <h2 className="adm-h2 mb-1 flex items-center gap-2"><ShieldCheck size={17} className="text-gold-deep" />What each role can do</h2>
      <p className="adm-muted mb-3">Only the Owner can add or change Owner and Admin accounts. Nobody can turn off the last Owner.</p>
      <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r} className="adm-card adm-card-pad !p-4">
            <Badge value={ROLE_INFO[r].label} className={ROLE_TONE[r]} />
            <p className="mt-2 text-sm text-umber">{ROLE_INFO[r].summary}</p>
          </div>
        ))}
      </div>
      <p className="mb-2 text-xs text-stone sm:hidden">Own = Owner, Adm = Admin, Mgr = Manager, Stf = Staff</p>
      <div className="adm-card overflow-x-auto">
        <table className="adm-table">
          <thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r} className="!px-1.5 text-center sm:!px-4"><span className="sm:hidden" title={ROLE_INFO[r].label}>{SHORT[r]}</span><span className="hidden sm:inline">{ROLE_INFO[r].label}</span></th>)}</tr></thead>
          <tbody>{GROUPS.map(([g, perms]) => [
            <tr key={g}><td colSpan={5} className="!bg-[#faf8f3] text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-stone">{g}</td></tr>,
            ...perms.map((p) => (
              <tr key={p}><td>{PERMISSIONS[p]}</td>{ROLES.map((r) => (
                <td key={r} className="!px-1.5 text-center sm:!px-4">{can(r, p) ? <Check size={16} className="mx-auto text-emerald-700" aria-label="Yes" /> : <Minus size={16} className="mx-auto text-stone/40" aria-label="No" />}</td>
              ))}</tr>
            )),
          ])}</tbody>
        </table>
      </div>
    </section>
  );
}

const PLURAL: Record<Role, string> = { owner: 'Owners', admin: 'Admins', manager: 'Managers', staff: 'Staff' };
const SHORT: Record<Role, string> = { owner: 'Own', admin: 'Adm', manager: 'Mgr', staff: 'Stf' };

function StaffForm({ a, self, assignable, onDone, onCancel }: { a: Any; self: boolean; assignable: Role[]; onDone: () => void; onCancel: () => void }) {
  const [v, setV] = useState({ name: a.name ?? '', email: a.email ?? '', phone: a.phone ?? '', title: a.title ?? '', role: a.role as Role, password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const roleChoices = self ? [a.role as Role] : assignable;
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({});
    try {
      const base = { name: v.name, phone: v.phone, title: v.title };
      if (a.id) await api(`/api/admin/staff/${a.id}`, { method: 'PATCH', body: { ...base, ...(self ? {} : { role: v.role }), ...(v.password ? { password: v.password } : {}) } });
      else await api('/api/admin/staff', { body: { ...base, email: v.email, role: v.role, password: v.password } });
      toast(a.id ? 'Account updated.' : `Account made for ${v.name}. Give them the password in person and ask them to change it after signing in.`);
      onDone();
    } catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
      <Field label="Name" error={errors.name}><input className="adm-input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label="Job title" error={errors.title} hint="Optional, for example Events manager."><input className="adm-input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Email (used to sign in)" error={errors.email}><input className="adm-input" type="email" value={v.email} disabled={!!a.id} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
      <Field label="Phone" error={errors.phone} hint="Optional."><input className="adm-input" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
      <fieldset className="sm:col-span-2" disabled={self}>
        <legend className="adm-label">Role{self && ' (you cannot change your own role)'}</legend>
        <div className="grid gap-2">
          {roleChoices.map((r) => (
            <label key={r} className={`flex cursor-pointer items-start gap-3 rounded border p-3 text-sm ${v.role === r ? 'border-gold-deep bg-[#fbf7ec]' : 'border-[#e7e1d4]'}`}>
              <input type="radio" name="role" className="mt-1" checked={v.role === r} onChange={() => setV({ ...v, role: r })} />
              <span><span className="font-semibold text-ink">{ROLE_INFO[r].label}</span><span className="block text-stone">{ROLE_INFO[r].summary}</span></span>
            </label>
          ))}
        </div>
        {errors.role && <p className="mt-1 text-sm text-red-800">{errors.role}</p>}
      </fieldset>
      <Field className="sm:col-span-2" label={a.id ? 'New password (leave empty to keep the current one)' : 'Starting password'} error={errors.password} hint="At least 10 characters, with letters and numbers. It is stored scrambled, so nobody can read it later.">
        <div className="relative"><KeyRound size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone" />
          <input className="adm-input !pl-9" type="password" autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></div>
      </Field>
      <div className="sticky bottom-0 -mb-1 flex justify-end gap-2 border-t border-[#efe9dc] bg-white py-3 sm:col-span-2"><button type="button" className="adm-btn" onClick={onCancel}>Cancel</button><button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : a.id ? 'Save changes' : 'Add account'}</button></div>
    </form>
  );
}
