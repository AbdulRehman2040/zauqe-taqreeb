import BookingForm, { emptyBooking, type PackageOption } from './BookingForm';
import { api, toast } from './lib';
import { PageHead } from './ui';

export default function NewBooking({ packages, eventTypes, statuses }: { packages: PackageOption[]; eventTypes: string[]; statuses: string[] }) {
  return (
    <div>
      <PageHead title="New booking" sub="For events agreed outside the website. To book a website inquiry, open the lead and use Convert to booking so its history stays linked." />
      <div className="adm-card adm-card-pad">
        <BookingForm initial={emptyBooking} packages={packages} eventTypes={eventTypes} statuses={statuses} submitLabel="Create booking" showSendConfirmation
          onCancel={() => history.back()}
          onSubmit={async (body) => {
            const r = await api<{ id: string; reference: string; email?: { sent: boolean } }>('/api/admin/bookings', { body });
            toast(`Booking ${r.reference} created.`);
            location.href = `/admin/bookings/${r.id}`;
          }} />
      </div>
    </div>
  );
}
