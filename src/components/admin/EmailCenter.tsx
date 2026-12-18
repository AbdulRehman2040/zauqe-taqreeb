import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Play, RotateCw, Send, PlugZap } from 'lucide-react';
import { api, errText, toast, formatDate } from './lib';
import { Badge, Empty, Field, Modal, PageHead, Pager, Spinner } from './ui';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEMPLATE_NAMES: Record<string, string> = {
  'admin-notification': 'New inquiry (to your team)', 'customer-confirmation': 'Inquiry received (to customer)', quotation: 'Quotation',
  confirmation: 'Booking confirmation', invoice: 'Invoice', 'payment-receipt': 'Payment receipt', 'event-reminder': 'Event reminder',
  'password-reset': 'Password reset', test: 'Test email',
};
const STATUS_TONE: Record<string, string> = { sent: 'bg-emerald-100 text-emerald-900', pending: 'bg-amber-100 text-amber-900', sending: 'bg-sky-100 text-sky-900', failed: 'bg-red-100 text-red-900' };

export default function EmailCenter({ canSettings, canManage, recipients, adminNotificationEmail, sendCustomerConfirmation }: { canSettings: boolean; canManage: boolean; recipients: string[]; adminNotificationEmail: string | null; sendCustomerConfirmation: boolean }) {
  const [tab, setTab] = useState<'history' | 'templates'>('history');
  const [data, setData] = useState<Any>(null);
  const [f, setF] = useState({ status: '', template: '', q: '', page: 1 });
  const [busy, setBusy] = useState('');
  const [testTo, setTestTo] = useState('');
  const [view, setView] = useState<Any | null>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1).map(([k, v]) => [k, String(v)]));
    try { setData(await api(`/api/admin/email?${p}`)); } catch (e) { toast(errText(e), 'error'); }
  }, [f]);
  useEffect(() => { void load(); }, [load]);

  async function run(name: string, fn: () => Promise<void>) { setBusy(name); try { await fn(); } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); } }
  const verify = () => run('verify', async () => {
    const r = await api<{ ok: boolean; error?: string }>('/api/admin/email/test', { body: { action: 'verify' } });
    toast(r.ok ? 'Connected to the mail server. Sign-in worked.' : `Could not connect: ${r.error}`, r.ok ? 'ok' : 'error');
  });
  const sendTest = () => run('test', async () => {
    const r = await api<{ ok: boolean; error?: string }>('/api/admin/email/test', { body: { action: 'send', to: testTo } });
    toast(r.ok ? `Test email sent to ${testTo}.` : `It did not send: ${r.error}`, r.ok ? 'ok' : 'error'); await load();
  });
  const processQueue = () => run('process', async () => {
    const r = await api<{ sent?: number; failed?: number; skipped?: string; reminders?: unknown }>('/api/admin/email/process', { method: 'POST' });
    toast(r.skipped ? 'Email is not set up yet, so nothing was sent. The emails stay in the queue.' : `Queue run: ${r.sent ?? 0} sent, ${r.failed ?? 0} not sent.`, r.skipped ? 'error' : 'ok'); await load();
  });
  const retry = (id: string) => run(`retry-${id}`, async () => {
    const r = await api<{ ok: boolean; error?: string }>(`/api/admin/email/${id}/retry`, { method: 'POST' });
    toast(r.ok ? 'Sent.' : `Still not sent: ${r.error ?? 'it will be tried again later'}`, r.ok ? 'ok' : 'error'); await load();
  });
  async function open(id: string) { try { setView(await api(`/api/admin/email/${id}`)); } catch (e) { toast(errText(e), 'error'); } }

  const smtp = data?.smtp;
  const counts = data?.counts ?? {};
  return (
    <div>
      <PageHead title="Email settings" sub="Who gets notified, whether mail is working, and every email the site has sent." />
      <div className="mb-6 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="adm-card adm-card-pad">
          <h2 className="adm-h2 mb-3">Sending</h2>
          {!data ? <Spinner /> : smtp?.configured ? (
            <p className="flex items-start gap-2 text-sm"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" />
              <span>Set up to send from <strong>{smtp.from}</strong> through {smtp.provider === 'resend' ? 'Resend' : `Gmail (${smtp.host})`}. The key is stored only in the server settings and is never shown here.</span></p>
          ) : (
            <p className="flex items-start gap-2 text-sm"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" />
              <span>Email is not set up yet. Inquiries are still saved, and their emails wait in the queue. Add RESEND_API_KEY and EMAIL_FROM to the server settings, then press Run queue.</span></p>
          )}
          {canManage && <div className="mt-4 flex flex-wrap items-end gap-2">
            <button type="button" className="adm-btn" disabled={!!busy || !smtp?.configured} onClick={() => void verify()}><PlugZap size={14} />{busy === 'verify' ? 'Checking…' : 'Check connection'}</button>
            <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); void sendTest(); }}>
              <input className="adm-input min-w-0" type="email" required placeholder="Send a test to…" value={testTo} onChange={(e) => setTestTo(e.target.value)} aria-label="Test email address" />
              <button className="adm-btn" disabled={!!busy || !smtp?.configured}><Send size={14} />{busy === 'test' ? 'Sending…' : 'Send test'}</button>
            </form>
          </div>}
        </section>
        <section className="adm-card adm-card-pad text-sm">
          <h2 className="adm-h2 mb-3">Who gets emails</h2>
          <p className="adm-label">New inquiry alerts go to</p>
          <p>{[...new Set([...(adminNotificationEmail ? [adminNotificationEmail] : []), ...recipients])].join(', ') || <span className="text-red-800">Nobody yet</span>}</p>
          <p className="adm-label mt-3">Customer confirmation</p>
          <p>{sendCustomerConfirmation ? 'Sent when the customer gives an email address.' : 'Turned off.'}</p>
          <p className="mt-3 text-xs text-stone">{canSettings ? <>Change these in <a className="underline" href="/admin/settings">Website settings</a>.</> : 'The owner or an admin can change these in Settings.'}</p>
        </section>
      </div>

      <div className="mb-4 flex gap-1 border-b border-[#ece6da]" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'history'} className="adm-tab" onClick={() => setTab('history')}>History</button>
        <button type="button" role="tab" aria-selected={tab === 'templates'} className="adm-tab" onClick={() => setTab('templates')}>Templates</button>
      </div>

      {tab === 'templates' ? <Templates /> : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(['', 'failed', 'pending', 'sent'] as const).map((st) => (
              <button key={st} type="button" className={`adm-btn ${f.status === st ? 'border-ink bg-ink text-ivory' : ''}`} onClick={() => setF({ ...f, status: st, page: 1 })}>
                {st ? `${st[0].toUpperCase()}${st.slice(1)}` : 'All'}{st && counts[st] ? ` (${counts[st]})` : ''}
              </button>
            ))}
            <select className="adm-input w-auto" value={f.template} onChange={(e) => setF({ ...f, template: e.target.value, page: 1 })} aria-label="Template">
              <option value="">All emails</option>{Object.entries(TEMPLATE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input className="adm-input w-56" type="search" placeholder="Address, subject or reference" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} aria-label="Search emails" />
            <span className="flex-1" />
            {canManage && <button type="button" className="adm-btn" disabled={!!busy} onClick={() => void processQueue()}><Play size={14} />{busy === 'process' ? 'Running…' : 'Run queue now'}</button>}
          </div>
          {!data ? <Spinner /> : data.items.length === 0 ? <div className="adm-card"><Empty title="No emails here">Emails appear when inquiries arrive and when you send quotations, confirmations or receipts.</Empty></div> : (
            <div className="adm-card overflow-x-auto">
              <table className="adm-table">
                <thead><tr><th>Email</th><th>To</th><th>Status</th><th>Tries</th><th>Created</th><th /></tr></thead>
                <tbody>{data.items.map((m: Any) => (
                  <tr key={m.id}>
                    <td><button type="button" className="text-left font-medium hover:text-gold-deep" onClick={() => void open(m.id)}>{m.subject}</button>
                      <div className="text-xs text-stone">{TEMPLATE_NAMES[m.template] ?? m.template}{m.related?.reference ? ` · ${m.related.reference}` : ''}</div></td>
                    <td className="max-w-[220px] truncate">{m.to.join(', ')}</td>
                    <td><Badge value={m.status === 'failed' && !m.exhausted ? 'Retrying' : m.status} className={STATUS_TONE[m.status === 'failed' && !m.exhausted ? 'pending' : m.status]} />
                      {m.lastError && m.status !== 'sent' && <div className="mt-1 max-w-[260px] text-xs text-red-800">{m.lastError}</div>}
                      {m.status !== 'sent' && m.nextAttemptAt && !m.exhausted && <div className="text-xs text-stone">Next try {formatDate(m.nextAttemptAt)}</div>}</td>
                    <td>{m.attempts}/{m.maxAttempts}</td>
                    <td className="whitespace-nowrap">{formatDate(m.sentAt ?? m.createdAt)}</td>
                    <td>{canManage && m.status !== 'sent' && m.status !== 'sending' && <button type="button" className="adm-btn" disabled={!!busy} onClick={() => void retry(m.id)}><RotateCw size={13} />Retry</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
              <div className="px-3"><Pager page={data.page} size={data.size} total={data.total} onPage={(p) => setF({ ...f, page: p })} /></div>
            </div>
          )}
        </>
      )}
      <Modal open={!!view} onClose={() => setView(null)} title={view?.subject ?? ''} wide>
        {view && <div className="space-y-3 text-sm">
          <p><span className="text-stone">To:</span> {view.to.join(', ')} · <span className="text-stone">Status:</span> {view.status}{view.sentAt ? ` on ${formatDate(view.sentAt)}` : ''}</p>
          {view.attachments?.length > 0 && <p><span className="text-stone">Attachments:</span> {view.attachments.map((a: Any) => a.filename).join(', ')}</p>}
          {view.lastError && <p className="rounded bg-red-50 p-2 text-red-900">{view.lastError}</p>}
          {view.html ? <iframe title="Email content" sandbox="" srcDoc={view.html} className="h-[60vh] w-full rounded border border-[#ece6da] bg-white" />
            : <p className="text-stone">This email holds a private sign-in link, so its content is not shown here.</p>}
        </div>}
      </Modal>
    </div>
  );
}

function Templates() {
  const [list, setList] = useState<string[]>([]);
  const [name, setName] = useState('admin-notification');
  const [m, setM] = useState<{ subject: string; html: string } | null>(null);
  useEffect(() => {
    setM(null);
    api<{ templates: string[]; subject: string; html: string }>(`/api/admin/email/preview?template=${name}`).then((r) => { setList(r.templates); setM(r); }).catch((e) => toast(errText(e), 'error'));
  }, [name]);
  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <ul className="adm-card h-fit p-1">{(list.length ? list : [name]).map((t) => (
        <li key={t}><button type="button" className={`w-full rounded px-3 py-2 text-left text-sm ${t === name ? 'bg-ink text-ivory' : 'hover:bg-[#f5f1e8]'}`} onClick={() => setName(t)}>{TEMPLATE_NAMES[t] ?? t}</button></li>
      ))}</ul>
      <div className="adm-card adm-card-pad">
        {!m ? <Spinner /> : <>
          <Field label="Subject"><p className="font-medium">{m.subject}</p></Field>
          <p className="mt-2 mb-3 text-xs text-stone">Shown with sample details. Real emails use the customer's information and your live website content.</p>
          <iframe title="Email preview" sandbox="" srcDoc={m.html} className="h-[70vh] w-full rounded border border-[#ece6da] bg-white" />
        </>}
      </div>
    </div>
  );
}
