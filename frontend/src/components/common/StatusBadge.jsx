import { Ban, BadgeCheck, CalendarClock, CircleCheck, CircleDot, CircleX, ClipboardList, Hourglass, PencilLine, UserCheck, UserPlus } from 'lucide-react';

const good = 'bg-good-soft text-good';
const warn = 'bg-warn-soft text-warn';
const bad = 'bg-bad-soft text-bad';
const info = 'bg-info-soft text-info';
const brand = 'bg-brand-soft text-brand';
const muted = 'bg-canvas text-ink-2 ring-1 ring-inset ring-line-strong';

const STATUS = {
  Upcoming: [muted, CalendarClock],
  'Registration Open': [info, UserPlus],
  'In Progress': [brand, CircleDot],
  'Results Pending': [warn, Hourglass],
  Completed: [good, CircleCheck],
  Cancelled: [bad, Ban],
  Draft: [muted, PencilLine],
  Verified: [info, BadgeCheck],
  Published: [good, CircleCheck],
  Pending: [warn, Hourglass],
  'Pending verification': [warn, Hourglass],
  Unverified: [muted, CircleDot],
  Rejected: [bad, CircleX],
  Approved: [good, CircleCheck],
  Selected: [info, ClipboardList],
  'Offer Received': [brand, BadgeCheck],
  Accepted: [good, CircleCheck],
  Joined: [good, UserCheck],
  Declined: [muted, CircleX],
  Withdrawn: [bad, Ban],
  Applied: [info, ClipboardList],
  'In rounds': [brand, CircleDot],
  'Not selected': [muted, CircleX],
  Eligible: [good, CircleCheck],
  'Not eligible': [bad, CircleX],
  'Details needed': [warn, PencilLine],
};

export function StatusBadge({ status }) {
  const [style, Icon] = STATUS[status] ?? [muted, CircleDot];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${style}`}>
      <Icon className="size-3.5" aria-hidden />
      {status}
    </span>
  );
}
