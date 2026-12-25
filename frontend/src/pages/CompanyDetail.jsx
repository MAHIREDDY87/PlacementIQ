import { ArrowLeft, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, IconButton } from '../components/common/Button.jsx';
import { CompanyLogo } from '../components/common/CompanyLogo.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { DefinitionList, Panel, StatGroup } from '../components/common/Page.jsx';
import { EmptyState, ErrorState, Skeleton } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { AssociationForm } from '../components/companies/AssociationForm.jsx';
import { CompanyForm } from '../components/companies/CompanyForm.jsx';
import { StatusForm } from '../components/companies/StatusForm.jsx';
import { RoleResultsTable } from '../components/placement/RoleResultsTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { api } from '../services/api.js';
import { branches, cutoffs, date, dateTime, lpa, number } from '../utils/format.js';

export default function CompanyDetail() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data: company, error, reload } = useApi(`/companies/${id}`);
  // Only published results are shown here, for admins too.
  const { data: result } = useApi(company?.recruitmentStatus === 'Completed' ? `/placement-results/${id}` : null);
  const [dialog, setDialog] = useState(null);
  usePageTitle(company?.name ?? 'Company');
  const close = () => setDialog(null);

  if (error) return <div className="panel"><ErrorState message={error} onRetry={reload} /></div>;
  if (!company) return <div className="space-y-5"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  return (
    <div className="space-y-5">
      <Link to="/companies" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Companies</Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <CompanyLogo name={company.name} logo={company.logo} size="size-14 text-xl" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{company.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
              <StatusBadge status={company.recruitmentStatus} />
              <span>{company.placementYear}</span>
              {company.website && <a href={company.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">Website<ExternalLink className="size-3.5" aria-hidden /></a>}
            </div>
          </div>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            {['Results Pending', 'Completed'].includes(company.recruitmentStatus) && <Button to={`/admin/results/${id}`}>{company.recruitmentStatus === 'Completed' ? 'Manage results' : 'Enter results'}</Button>}
            <Button variant="secondary" onClick={() => setDialog({ type: 'status' })}>Update status</Button>
            <Button variant="secondary" icon={Pencil} onClick={() => setDialog({ type: 'edit' })}>Edit</Button>
            <IconButton label="Delete company" icon={Trash2} className="size-10" onClick={() => setDialog({ type: 'delete' })} />
          </div>
        )}
      </header>

      <StatGroup
        columns="sm:grid-cols-4"
        items={[
          { label: 'Roles offered', value: number(company.rolesOffered) },
          { label: 'Registered', value: number(company.registered), unavailable: company.registered === null },
          { label: 'Participated', value: number(company.participated), unavailable: company.participated === null },
          { label: 'Selected', value: number(company.selected), unavailable: company.selected === null, hint: company.selected === null ? 'Shown once results are published' : undefined },
        ]}
      />

      <Panel title="Openings" actions={isAdmin && <Button size="sm" variant="secondary" icon={Plus} onClick={() => setDialog({ type: 'role' })}>Add opening</Button>}>
        {company.associations.length ? (
          <ul className="divide-y divide-line">
            {company.associations.map((a) => (
              <li key={a._id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold"><Link className="hover:text-brand hover:underline" to={`/openings/${a._id}`}>{a.originalJobTitle}</Link></h3>
                    <Link className="text-sm font-medium text-brand hover:underline" to={`/openings/${a._id}`}>Full description</Link>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="mr-2 text-lg font-bold whitespace-nowrap">{lpa(a.package, '')}</span>
                    {isAdmin && <>
                      <IconButton label={`Edit ${a.originalJobTitle}`} icon={Pencil} onClick={() => setDialog({ type: 'role', association: a })} />
                      <IconButton label={`Remove ${a.originalJobTitle}`} icon={Trash2} onClick={() => setDialog({ type: 'removeRole', association: a })} />
                    </>}
                  </div>
                </div>
                {a.description && <p className="mt-2 line-clamp-3 max-w-3xl whitespace-pre-line text-ink-2">{a.description}</p>}
                <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['Eligible departments', branches(a.eligibleBranches)],
                    ['Cutoffs', cutoffs(a)],
                    ['Job type', a.jobType],
                    ['Location', a.jobLocation || company.location || 'Not set'],
                    ['Apply by', date(a.applicationDeadline)],
                    ['Skills', a.requiredSkills.join(', ') || 'Not listed'],
                  ].map(([k, v]) => <div key={k}><dt className="text-ink-3">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                </dl>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No openings announced yet">{isAdmin ? 'Add the jobs this company is hiring for.' : 'Openings appear here once they are announced.'}</EmptyState>}
      </Panel>

      {result?.status === 'Published' && (
        <Panel title="Final results" description={`Verified and published on ${date(result.resultsPublishedAt)}`}>
          <RoleResultsTable rows={result.roleResults.map((r) => ({ ...r, roleId: r.roleId?._id, roleName: r.roleId?.roleName }))} />
          <p className="mt-3 text-sm text-ink-2">Highest package {lpa(result.highestPackage, 'not given')}, average {lpa(result.averagePackage, 'not given')}. Recruitment completed on {date(result.recruitmentCompletedAt)}.</p>
        </Panel>
      )}

      <Panel title="About this drive">
        {company.description && <p className="mb-5 max-w-3xl whitespace-pre-line text-ink-2">{company.description}</p>}
        <DefinitionList items={[
          ['Company type', company.companyType], ['Drive type', company.driveType], ['Visit date', date(company.visitDate)],
          ['Job location', company.location || 'Not set'], ['Last updated', dateTime(company.updatedAt)],
          ['Record', <StatusBadge key="v" status={company.verification ?? 'Unverified'} />],
          ['Source', <span key="s">{company.sourceType ?? 'Not recorded'}{company.sourceName && `: ${company.sourceName}`}{/^https?:\/\//.test(company.sourceUrl ?? '') && <> <a href={company.sourceUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline">Open</a></>}</span>],
          ['Other seasons', company.otherSeasons.length ? company.otherSeasons.map((s, i) => <span key={s._id}>{i > 0 && ', '}<Link className="text-brand hover:underline" to={`/companies/${s._id}`}>{s.placementYear}</Link></span>) : 'None'],
          ...(isAdmin && company.notes ? [['Notes (admins only)', company.notes]] : []),
        ]} />
      </Panel>

      {dialog?.type === 'edit' && <CompanyForm company={company} onClose={close} onSaved={reload} />}
      {dialog?.type === 'status' && <StatusForm company={company} onClose={close} onSaved={reload} />}
      {dialog?.type === 'role' && <AssociationForm companyId={id} association={dialog.association} onClose={close} onSaved={reload} />}
      {dialog?.type === 'removeRole' && (
        <ConfirmDialog title="Remove this opening?" confirmLabel="Remove opening" onClose={close} onConfirm={async () => { await api.delete(`/company-roles/${dialog.association._id}`); toast.success('Opening removed'); reload(); }}>
          {dialog.association.originalJobTitle} will no longer be listed for {company.name}.
        </ConfirmDialog>
      )}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${company.name}?`} confirmLabel="Delete company" onClose={close} onConfirm={async () => { await api.delete(`/companies/${id}`); toast.success('Company deleted'); navigate('/companies'); }}>
          This removes the {company.placementYear} drive, its job roles and any draft results. Companies with offers or verified results cannot be deleted.
        </ConfirmDialog>
      )}
    </div>
  );
}
