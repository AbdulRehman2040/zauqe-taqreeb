import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, AlertTriangle, KeyRound, UserCog } from 'lucide-react';
import { can, ROLE_INFO, type Role } from '../../lib/shared/roles';
import { api, errText, toast, formatDate } from './lib';
import { Field, PageHead, Pager, Spinner } from './ui';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Me { id: string; name: string; email: string; role: Role }

export default function Settings({ me }: { me: Me }) {
  const owner = can(me.role, 'settings.edit');
  const seeLog = can(me.role, 'activity.view');
  const [tab, setTab] = useState<'site' | 'account' | 'activity'>(owner ? 'site' : 'account');
  const tabs = [...(owner ? [['site', 'Website']] : []), ['account', 'My account'], ...(seeLog ? [['activity', 'Activity log']] : [])] as [typeof tab, string][];
  return (
    <div>
      <PageHead title={owner ? 'Settings' : 'My account'} sub={owner ? 'Notifications, tracking codes, search engines and your own password.' : 'Your sign-in details and password.'} />
      {can(me.role, 'staff.manage') && <a href="/admin/team" className="mb-4 flex items-center gap-2 rounded border border-[#e7e1d4] bg-white px-3 py-2 text-sm hover:border-gold-deep"><UserCog size={16} className="text-gold-deep" />Team accounts and roles have moved to <span className="font-semibold">Team and roles</span>.</a>}
      {tabs.length > 1 && <div className="mb-5 flex gap-1 overflow-x-auto border-b border-[#ece6da]" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="adm-tab whitespace-nowrap" onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>}
      {tab === 'site' && owner && <SiteSettings owner={owner} />}
      {tab === 'account' && <MyAccount me={me} />}
      {tab === 'activity' && seeLog && <Activity />}
    </div>
  );
}

function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <li className="flex items-start gap-2">{ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-700" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" />}<span>{children}</span></li>;
}

function SiteSettings({ owner }: { owner: boolean }) {
  const [d, setD] = useState<Any>(null);
  const [c, setC] = useState<Any>(null);
  const [recipients, setRecipients] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const r = await api('/api/admin/settings'); setD(r); setC(r.config); setRecipients(r.config.email.recipients.join('\n')); } catch (e) { toast(errText(e), 'error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!d || !c) return <Spinner />;
  const s = d.services;
  const set = (group: string, key: string, v: unknown) => setC((x: Any) => ({ ...x, [group]: { ...(x[group] ?? {}), [key]: v } }));

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({});
    const body = { ...c, email: { ...c.email, recipients: recipients.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean), reminderDaysBefore: Number(c.email.reminderDaysBefore) } };
    try { await api('/api/admin/settings', { method: 'PUT', body }); toast('Settings saved.'); await load(); }
    catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  const recErr = Object.entries(errors).find(([k]) => k.startsWith('email.recipients'))?.[1];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <form onSubmit={save} className="adm-card adm-card-pad space-y-5">
        {!owner && <p className="rounded bg-[#f5f1e8] px-3 py-2 text-sm">Only an owner can change these settings.</p>}
        <fieldset disabled={!owner} className="space-y-5">
          <div>
            <h2 className="adm-h2 mb-3">Emails</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Send new inquiry alerts to" error={recErr} hint={`One address per line.${s.adminNotificationEmail ? ` ${s.adminNotificationEmail} from the server settings always gets them too.` : ''}`} className="sm:col-span-2">
                <textarea className="adm-input" rows={3} value={recipients} onChange={(e) => setRecipients(e.target.value)} aria-invalid={!!recErr} />
              </Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={c.email.sendCustomerConfirmation} onChange={(e) => set('email', 'sendCustomerConfirmation', e.target.checked)} />Email customers a confirmation when they give an email address</label>
              <Field label="Event reminder, days before the event" error={errors['email.reminderDaysBefore']} hint="0 turns reminders off.">
                <input className="adm-input" type="number" min={0} max={30} value={c.email.reminderDaysBefore} onChange={(e) => set('email', 'reminderDaysBefore', e.target.value)} />
              </Field>
            </div>
          </div>
          <div>
            <h2 className="adm-h2 mb-3">Tracking</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Google Analytics 4 ID" error={errors['analytics.ga4Id']} hint="Looks like G-XXXXXXXXXX. Leave empty to turn it off.">
                <input className="adm-input" value={c.analytics.ga4Id} onChange={(e) => set('analytics', 'ga4Id', e.target.value.trim())} placeholder="G-" />
              </Field>
              <Field label="Google Tag Manager ID" error={errors['analytics.gtmId']} hint="Looks like GTM-XXXXXXX. Leave empty to turn it off.">
                <input className="adm-input" value={c.analytics.gtmId} onChange={(e) => set('analytics', 'gtmId', e.target.value.trim())} placeholder="GTM-" />
              </Field>
              <Field label="Meta Pixel ID" error={errors['analytics.metaPixelId']} hint="Numbers only. Leave empty to turn it off.">
                <input className="adm-input" inputMode="numeric" value={c.analytics.metaPixelId} onChange={(e) => set('analytics', 'metaPixelId', e.target.value.trim())} />
              </Field>
            </div>
          </div>
          <div>
            <h2 className="adm-h2 mb-3">Search engines</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Google Search Console code" error={errors['search.googleVerification']} hint="In Search Console, add the site, choose the HTML tag method and paste the tag or its code here.">
                <input className="adm-input" value={c.search?.googleVerification ?? ''} onChange={(e) => set('search', 'googleVerification', e.target.value)} placeholder="google-site-verification code" />
              </Field>
              <Field label="Bing Webmaster Tools code" error={errors['search.bingVerification']} hint="Optional. Bing also feeds Copilot and ChatGPT search.">
                <input className="adm-input" value={c.search?.bingVerification ?? ''} onChange={(e) => set('search', 'bingVerification', e.target.value)} placeholder="msvalidate.01 code" />
              </Field>
            </div>
          </div>
          <div>
            <h2 className="adm-h2 mb-3">Website</h2>
            <div className="grid gap-4">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.site.quickQuoteEnabled} onChange={(e) => set('site', 'quickQuoteEnabled', e.target.checked)} />Show the quick quote form on the home page</label>
              <Field label="Notice at the top of every page" error={errors['site.maintenanceNote']} hint="For example holiday closing dates. Leave empty to hide it.">
                <input className="adm-input" value={c.site.maintenanceNote} onChange={(e) => set('site', 'maintenanceNote', e.target.value)} />
              </Field>
            </div>
          </div>
          {owner && <div className="flex justify-end border-t border-[#f0ebe1] pt-4"><button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>}
        </fieldset>
      </form>
      <section className="adm-card adm-card-pad h-fit">
        <h2 className="adm-h2 mb-3">Connected services</h2>
        <ul className="space-y-2.5 text-sm">
          <Status ok>Database connected</Status>
          <Status ok={s.smtp}>{s.smtp ? <>Email sends from {s.emailFrom} through {s.emailProvider === 'resend' ? 'Resend' : 'Gmail'}</> : 'Email not set up. Add RESEND_API_KEY and EMAIL_FROM.'}</Status>
          <Status ok={s.cloudinary}>{s.cloudinary ? 'Photo uploads go to Cloudinary' : 'Photo uploads are off. Add the three CLOUDINARY_ settings. Image addresses still work.'}</Status>
          <Status ok={s.cron}>{s.cron ? 'Daily email retries and reminders are scheduled' : 'Scheduled jobs are off. Add CRON_SECRET.'}</Status>
          <Status ok={!!s.siteUrl && !/localhost|127\.0\.0\.1/.test(s.siteUrl)}>Website address: {s.siteUrl}</Status>
        </ul>
        <p className="mt-4 text-xs text-stone">These come from the server settings (environment variables). Passwords and keys are never shown here.</p>
      </section>
    </div>
  );
}

function MyAccount({ me }: { me: Me }) {
  const [v, setV] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (v.next !== v.confirm) { setErrors({ confirm: 'The two new passwords are different.' }); return; }
    setBusy(true); setErrors({});
    try {
      await api('/api/admin/auth/password', { body: { current: v.current, next: v.next } });
      toast('Password changed. Other devices have been signed out.'); setV({ current: '', next: '', confirm: '' });
    } catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="adm-card adm-card-pad text-sm">
        <h2 className="adm-h2 mb-3">Signed in as</h2>
        <p className="font-medium">{me.name}</p><p className="text-stone">{me.email} · {ROLE_INFO[me.role]?.label ?? me.role}</p>
        <p className="mt-4 text-xs text-stone">You are signed out after 2 hours without activity, and after 12 hours in any case.</p>
      </section>
      <form onSubmit={submit} className="adm-card adm-card-pad grid gap-3" noValidate>
        <h2 className="adm-h2 flex items-center gap-2"><KeyRound size={17} />Change password</h2>
        <Field label="Current password" error={errors.current}><input className="adm-input" type="password" autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} /></Field>
        <Field label="New password" error={errors.next} hint="At least 10 characters, with letters and numbers."><input className="adm-input" type="password" autoComplete="new-password" value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} /></Field>
        <Field label="New password again" error={errors.confirm}><input className="adm-input" type="password" autoComplete="new-password" value={v.confirm} onChange={(e) => setV({ ...v, confirm: e.target.value })} /></Field>
        <div className="flex justify-end"><button className="adm-btn-dark" disabled={busy || !v.current || !v.next}>{busy ? 'Saving…' : 'Change password'}</button></div>
      </form>
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in', password_changed: 'Changed password', password_reset: 'Reset password',
  lead_created: 'Added a lead', lead_updated: 'Updated a lead', lead_note: 'Added a note', lead_converted: 'Converted a lead', export: 'Exported data',
  booking_created: 'Made a booking', booking_updated: 'Updated a booking', payment_added: 'Recorded a payment', payment_deleted: 'Deleted a payment',
  content_draft_saved: 'Saved website draft', content_publish: 'Published website content', content_discard: 'Discarded website draft',
  settings_updated: 'Changed settings', staff_created: 'Added a team member', staff_updated: 'Changed a team member', email_retried: 'Retried an email',
  smtp_tested: 'Checked email connection', test_email_sent: 'Sent a test email',
};
function Activity() {
  const [page, setPage] = useState(1);
  const [d, setD] = useState<Any>(null);
  useEffect(() => { api(`/api/admin/activity?page=${page}`).then(setD).catch((e) => toast(errText(e), 'error')); }, [page]);
  if (!d) return <Spinner />;
  return (
    <div className="adm-card overflow-x-auto">
      <table className="adm-table">
        <thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
        <tbody>{d.items.map((a: Any) => (
          <tr key={a.id}><td className="whitespace-nowrap">{formatDate(a.createdAt)}</td><td>{a.adminName ?? 'System'}</td>
            <td>{ACTION_LABELS[a.action] ?? a.action.replace(/_/g, ' ')}</td>
            <td className="max-w-[360px] truncate text-stone">{[a.entity?.label, a.summary].filter(Boolean).join(' · ')}</td></tr>
        ))}</tbody>
      </table>
      <div className="px-3"><Pager page={d.page} size={d.size} total={d.total} onPage={setPage} /></div>
    </div>
  );
}
