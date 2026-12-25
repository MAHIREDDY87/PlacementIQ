import { ArrowLeft, Check, CircleHelp, ExternalLink, Pencil, Printer, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/common/Button.jsx';
import { CompanyLogo } from '../components/common/CompanyLogo.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { DefinitionList, Panel } from '../components/common/Page.jsx';
import { ErrorState, Skeleton } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { AssociationForm } from '../components/companies/AssociationForm.jsx';
import { ApplyDialog } from '../components/openings/ApplyDialog.jsx';
import { RoundTimeline } from '../components/openings/RoundTimeline.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { api } from '../services/api.js';
import { date, lpa, money, number } from '../utils/format.js';

const STATE = { pass: [Check, 'text-good', 'Met'], fail: [X, 'text-bad', 'Not met'], unknown: [CircleHelp, 'text-warn', 'Not known'] };

function FitPanel({ opening, onApply, onWithdraw }) {
  const { fit, application } = opening;
  const applied = application && application.stage !== 'Withdrawn';
  const missing = opening.missingFiles ?? [];
  const needsCard = fit.checks.some((c) => c.state === 'unknown');
  return (
    <Panel title={applied ? 'Your application' : 'Can I apply?'} actions={<StatusBadge status={applied ? application.stage : fit.result} />}>
      <ul className="space-y-2.5">
        {fit.checks.map((c) => {
          const [Icon, colour, word] = STATE[c.state];
          return (
            <li key={c.label} className="flex gap-2.5">
              <Icon className={`mt-0.5 size-4 shrink-0 ${colour}`} aria-label={word} />
              <span className="min-w-0"><span className="font-medium">{c.label}</span><span className="block text-sm text-ink-2">Needs: {c.need}<br />You: {c.have}</span></span>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 space-y-3 print:hidden">
        {!applied && needsCard && <Button to="/marks" variant="secondary" className="w-full">Fill in your marks</Button>}
        {!applied && opening.open && fit.result === 'Eligible' && missing.length > 0 && (
          <>
            <p className="text-sm"><strong>Upload before you can apply:</strong> {missing.map((f) => f.label).join(', ')}.</p>
            {missing.some((f) => f.kind === 'resume') && <Button to="/documents" variant="secondary" className="w-full">Upload your resume</Button>}
            {missing.some((f) => f.kind !== 'resume') && <Button to="/marks" variant="secondary" className="w-full">Upload your marksheets</Button>}
          </>
        )}
        {!applied && opening.open && fit.result === 'Eligible' && !missing.length && <Button className="w-full" onClick={onApply}>Apply</Button>}
        {application?.stage === 'Applied' && <Button variant="secondary" className="w-full" onClick={onWithdraw}>Withdraw application</Button>}
        {!applied && opening.closedBecause && <p className="text-sm text-ink-2">{opening.closedBecause}.</p>}
      </div>
    </Panel>
  );
}

export default function OpeningDetail() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { seasons } = useSeason();
  const { data: o, error, reload } = useApi(`/openings/${id}`);
  const [dialog, setDialog] = useState('');
  usePageTitle(o ? `${o.originalJobTitle}, ${o.company.name}` : 'Opening');
  if (error) return <div className="panel"><ErrorState message={error} onRetry={reload} /></div>;
  if (!o) return <div className="space-y-5"><Skeleton className="h-24" /><Skeleton className="h-80" /></div>;
  const rules = seasons.find((s) => s.name === o.company.placementYear)?.offerRules?.note;
  const close = () => setDialog('');

  return (
    <div className="space-y-5">
      <Link to="/openings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink print:hidden"><ArrowLeft className="size-4" aria-hidden />Openings</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <CompanyLogo name={o.company.name} logo={o.company.logo} size="size-14 text-xl" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{o.originalJobTitle}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
              <Link to={`/companies/${o.company._id}`} className="font-semibold text-brand hover:underline">{o.company.name}</Link>
              <span>{o.jobType}</span><span>{o.company.placementYear}</span><StatusBadge status={o.company.recruitmentStatus} />
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {isAdmin && <><Button icon={Users} to={`/openings/${id}/board`}>Round Board ({number(o.applicants)})</Button><Button variant="secondary" icon={Pencil} onClick={() => setDialog('edit')}>Edit</Button></>}
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <Panel title="Who can apply">
            <p className="text-sm text-ink-3">Eligible branches</p>
            <ul className="mt-1.5 mb-5 flex flex-wrap gap-1.5">
              {(o.eligibleBranches.length ? o.eligibleBranches : ['All departments']).map((b) => <li key={b} className="rounded-md bg-brand-soft px-2.5 py-1 text-sm font-medium text-brand">{b}</li>)}
            </ul>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ['CGPA cutoff', o.minimumCGPA ?? 'None'], ['Class 10 cutoff', o.minimumTenth === null ? 'None' : `${o.minimumTenth}%`],
                ['Class 12 cutoff', o.minimumTwelfth === null ? 'None' : `${o.minimumTwelfth}%`], ['Active backlogs', o.activeBacklogsAllowed ? `Up to ${o.activeBacklogsAllowed}` : 'None allowed'],
              ].map(([k, v]) => <div key={k}><dt className="text-sm text-ink-3">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}
            </dl>
            {o.graduationYears.length > 0 && <p className="mt-4 text-ink-2">For students graduating in {o.graduationYears.join(', ')}.</p>}
          </Panel>
          <Panel title="Job description">
            {o.description ? <p className="max-w-prose whitespace-pre-line">{o.description}</p> : <p className="text-ink-2">{isAdmin ? 'No description yet. Add one with Edit.' : 'The placement cell has not added a description yet.'}</p>}
            {o.requiredSkills.length > 0 && <p className="mt-4"><span className="text-sm text-ink-3">Skills: </span>{o.requiredSkills.join(', ')}</p>}
            {o.attachments.length > 0 && <ul className="mt-4 space-y-1.5">{o.attachments.map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">{f.label}<ExternalLink className="size-3.5" aria-hidden /></a></li>)}</ul>}
          </Panel>
          <Panel title="Pay and details">
            <DefinitionList items={[
              ['Package', lpa(o.package, 'Not disclosed')], ...(o.fixedPay === null ? [] : [['Fixed part', lpa(o.fixedPay)]]),
              ...(o.stipend === null ? [] : [['Internship stipend', `${money(o.stipend)} a month`]]), ['Bond', o.bond || 'None mentioned'],
              ['Location', o.jobLocation || o.company.location || 'Not set'], ...(o.vacancies === null ? [] : [['Positions', number(o.vacancies)]]),
              ['Last day to apply', date(o.applicationDeadline)], ['Company visits', date(o.company.visitDate)],
            ]} />
          </Panel>
          <Panel title="Rounds">
            {o.rounds.length ? <RoundTimeline rounds={o.rounds} application={o.application} /> : <p className="text-ink-2">The rounds have not been announced yet.</p>}
          </Panel>
        </div>
        <div className="min-w-0 space-y-5">
          {o.fit && <FitPanel opening={o} onApply={() => setDialog('apply')} onWithdraw={() => setDialog('withdraw')} />}
          {isAdmin && <Panel title="Applications"><p className="text-ink-2">{o.open ? 'Eligible students can apply now.' : `${o.closedBecause}.`}</p></Panel>}
          {rules && <Panel title="Offer rules"><p className="whitespace-pre-line text-ink-2">{rules}</p></Panel>}
          {o.company.description && <Panel title={`About ${o.company.name}`}><p className="line-clamp-6 whitespace-pre-line text-ink-2">{o.company.description}</p></Panel>}
          {o.others.length > 0 && (
            <Panel title={`More from ${o.company.name}`} className="print:hidden">
              <ul className="space-y-2">{o.others.map((x) => <li key={x._id} className="flex justify-between gap-3"><Link to={`/openings/${x._id}`} className="font-medium hover:text-brand hover:underline">{x.originalJobTitle}</Link><span className="whitespace-nowrap text-ink-2">{lpa(x.package, '')}</span></li>)}</ul>
            </Panel>
          )}
          <Link to={`/diaries?search=${encodeURIComponent(o.company.name)}`} className="block font-semibold text-brand hover:underline print:hidden">Read Round Diaries about {o.company.name}</Link>
        </div>
      </div>

      {dialog === 'edit' && <AssociationForm companyId={o.company._id} association={o} onClose={close} onSaved={reload} />}
      {dialog === 'apply' && <ApplyDialog opening={o} onClose={close} onDone={reload} />}
      {dialog === 'withdraw' && (
        <ConfirmDialog title="Withdraw your application?" confirmLabel="Withdraw" onClose={close} onConfirm={async () => { await api.post(`/openings/${id}/withdraw`); toast.success('Application withdrawn'); reload(); }}>
          You can apply again until the deadline.
        </ConfirmDialog>
      )}
    </div>
  );
}
