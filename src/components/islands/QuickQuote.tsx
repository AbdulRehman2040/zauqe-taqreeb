import { useEffect, useState } from 'react';
import GuestPicker from './GuestPicker';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';

interface Props { eventTypes: readonly string[]; tone?: 'light' | 'dark' }

export default function QuickQuote({ eventTypes, tone = 'dark' }: Props) {
  const [eventType, setEventType] = useState('');
  const [guests, setGuests] = useState<number | undefined>(undefined);
  const [eventDate, setEventDate] = useState('');
  const [area, setArea] = useState('');
  const [error, setError] = useState('');
  const dark = tone === 'dark';

  useEffect(() => {
    const e = loadEvent();
    setEventType(e.eventType ?? ''); setGuests(e.guests); setEventDate(e.eventDate ?? ''); setArea(e.area ?? '');
  }, []);

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!guests) { setError('Choose or enter the number of guests.'); return; }
    saveEvent({ eventType: eventType || undefined, guests, eventDate: eventDate || undefined, area: area || undefined });
    track('calculator_used', { guests, target: 'quick-quote' });
    window.location.href = `/packages?guests=${guests}#results`;
  };
  const today = new Date().toISOString().slice(0, 10);
  const field = `field ${dark ? 'field-dark' : ''}`;
  const lab = `field-label ${dark ? '!text-ivory/60' : ''}`;

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Quick quote">
      <div>
        <label htmlFor="qq-type" className={lab}>Event type</label>
        <select id="qq-type" className={field} value={eventType} onChange={(e) => setEventType(e.target.value)}>
          <option value="">Select event</option>
          {eventTypes.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <GuestPicker value={guests} onChange={(n) => { setGuests(n); setError(''); }} tone={tone} />
      {error && <p className={`text-sm ${dark ? 'text-gold-soft' : 'text-red-800'}`} role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="qq-date" className={lab}>Event date</label>
          <input id="qq-date" type="date" min={today} className={field} value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="qq-area" className={lab}>Area</label>
          <input id="qq-area" type="text" placeholder="e.g. DHA, Gulshan" className={field} value={area} onChange={(e) => setArea(e.target.value)} maxLength={120} />
        </div>
      </div>
      <button type="submit" className="btn-gold w-full">Find My Package</button>
    </form>
  );
}
