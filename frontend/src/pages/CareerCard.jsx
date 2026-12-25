import { zodResolver } from '@hookform/resolvers/zod';
import { BadgeCheck, Printer } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, NumberInput, Textarea } from '../components/common/Field.jsx';
import { PageHeader, Panel } from '../components/common/Page.jsx';
import { Repeater } from '../components/common/Repeater.jsx';
import { Loadable } from '../components/common/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { api, applyServerErrors } from '../services/api.js';
import { date } from '../utils/format.js';
import { commaList, joinList, optionalCgpa, optionalCount, optionalPercent, optionalText, optionalUrl, required } from '../utils/schemas.js';

const schema = z.object({
  cgpa: optionalCgpa, activeBacklogs: optionalCount, tenthPercent: optionalPercent, twelfthPercent: optionalPercent,
  phone: z.string().trim().refine((v) => !v || /^\+?[\d\s-]{7,18}$/.test(v), 'Enter a phone number'), about: optionalText, skills: commaList,
  links: z.object({ linkedin: optionalUrl, github: optionalUrl, portfolio: optionalUrl }),
  resumes: z.array(z.object({ label: required('Resume name', 80), url: optionalUrl.refine(Boolean, 'Enter a link') })),
  projects: z.array(z.object({ title: required('Project title', 120), detail: optionalText, url: optionalUrl })),
  experience: z.array(z.object({ organisation: required('Organisation', 120), role: optionalText, period: optionalText, detail: optionalText })),
});
const at = (errors, path) => path.split('.').reduce((value, k) => value?.[k], errors);

/** What still helps the student, most important first. */
const missing = (c) => [
  c.cgpa === null && 'CGPA', c.activeBacklogs === null && 'active backlogs', c.tenthPercent === null && 'Class 10 marks', c.twelfthPercent === null && 'Class 12 marks',
  !c.resumes.length && 'a resume', !c.skills.length && 'skills', !c.phone && 'phone number', !c.projects.length && !c.experience.length && 'a project or internship',
].filter(Boolean);

function CardForm({ card, onSaved }) {
  const [error, setError] = useState('');
  const { register, control, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      cgpa: card.cgpa ?? '', activeBacklogs: card.activeBacklogs ?? '', tenthPercent: card.tenthPercent ?? '', twelfthPercent: card.twelfthPercent ?? '',
      phone: card.phone, about: card.about, skills: joinList(card.skills), links: { linkedin: card.links?.linkedin ?? '', github: card.links?.github ?? '', portfolio: card.links?.portfolio ?? '' },
      resumes: card.resumes, projects: card.projects, experience: card.experience,
    },
  });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.put('/career-cards/mine', values);
      toast.success('Career Card saved');
      onSaved();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  }, () => setError('Some boxes need attention. They are marked in red above.'));
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Panel title="Marks" description="Compared with the cutoffs of every opening. Changing one asks the placement cell to check again.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberInput label="CGPA" error={errors.cgpa} {...register('cgpa')} />
          <NumberInput label="Active backlogs" step="1" error={errors.activeBacklogs} hint="Enter 0 if you have none" {...register('activeBacklogs')} />
          <NumberInput label="Class 10 (%)" error={errors.tenthPercent} {...register('tenthPercent')} />
          <NumberInput label="Class 12 or diploma (%)" error={errors.twelfthPercent} {...register('twelfthPercent')} />
        </div>
      </Panel>
      <Panel title="About you">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Phone" type="tel" optional error={errors.phone} {...register('phone')} />
          <Input label="Skills" optional hint="Separate with commas" error={errors.skills} {...register('skills')} />
          <Textarea label="Short introduction" optional wrapperClass="sm:col-span-2" error={errors.about} {...register('about')} />
          <Input label="LinkedIn" optional error={errors.links?.linkedin} {...register('links.linkedin')} />
          <Input label="GitHub" optional error={errors.links?.github} {...register('links.github')} />
          <Input label="Portfolio" optional error={errors.links?.portfolio} {...register('links.portfolio')} />
        </div>
      </Panel>
      <Panel>
        <Repeater control={control} name="resumes" label="Resumes" noun="resume" max={5} hint="Links to files anyone with the link can open, such as Google Drive. Choose one each time you apply." blank={{ label: '', url: '' }}>
          {(p) => <><Input label="Name" placeholder="Software roles" error={at(errors, p)?.label} {...register(`${p}.label`)} /><Input label="Link" error={at(errors, p)?.url} {...register(`${p}.url`)} /></>}
        </Repeater>
      </Panel>
      <Panel>
        <Repeater control={control} name="experience" label="Internships and work" noun="experience" blank={{ organisation: '', role: '', period: '', detail: '' }}>
          {(p) => <>
            <Input label="Organisation" error={at(errors, p)?.organisation} {...register(`${p}.organisation`)} /><Input label="Role" optional {...register(`${p}.role`)} />
            <Input label="When" optional placeholder="May to July 2025" {...register(`${p}.period`)} /><Input label="What you did" optional {...register(`${p}.detail`)} />
          </>}
        </Repeater>
      </Panel>
      <Panel>
        <Repeater control={control} name="projects" label="Projects" noun="project" blank={{ title: '', detail: '', url: '' }}>
          {(p) => <><Input label="Title" error={at(errors, p)?.title} {...register(`${p}.title`)} /><Input label="Link" optional error={at(errors, p)?.url} {...register(`${p}.url`)} /><Textarea label="What it does" optional wrapperClass="sm:col-span-2" {...register(`${p}.detail`)} /></>}
        </Repeater>
      </Panel>
      <FormError>{error}</FormError>
      <Button type="submit" loading={isSubmitting}>Save Career Card</Button>
    </form>
  );
}

/** Only seen on paper: a one-page resume made from the card. */
function PrintedCard({ card, user }) {
  const Section = ({ title, children }) => <section className="mt-5"><h2 className="border-b border-line-strong pb-1 font-bold">{title}</h2><div className="mt-2 space-y-2">{children}</div></section>;
  return (
    <article className="hidden print:block">
      <h1 className="text-2xl font-bold">{user.name}</h1>
      <p>{[user.email, card.phone, ...Object.values(card.links ?? {})].filter(Boolean).join(' | ')}</p>
      {card.about && <p className="mt-3">{card.about}</p>}
      <Section title="Education">
        <p><strong>{user.college.name}</strong>, {user.department}{user.graduationYear && `, ${user.graduationYear}`}{card.cgpa !== null && `. CGPA ${card.cgpa}`}</p>
        <p>{[card.twelfthPercent !== null && `Class 12: ${card.twelfthPercent}%`, card.tenthPercent !== null && `Class 10: ${card.tenthPercent}%`].filter(Boolean).join(', ')}</p>
      </Section>
      {card.experience.length > 0 && <Section title="Experience">{card.experience.map((e) => <p key={e.organisation + e.period}><strong>{[e.role, e.organisation].filter(Boolean).join(', ')}</strong> {e.period}<br />{e.detail}</p>)}</Section>}
      {card.projects.length > 0 && <Section title="Projects">{card.projects.map((p) => <p key={p.title}><strong>{p.title}</strong> {p.url}<br />{p.detail}</p>)}</Section>}
      {card.skills.length > 0 && <Section title="Skills"><p>{card.skills.join(', ')}</p></Section>}
    </article>
  );
}

export default function CareerCard() {
  const { user } = useAuth();
  const query = useApi('/career-cards/mine');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title="Career Card" description="Your marks, resumes and work in one place. Only you and the placement cell can see it.">
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print as a resume</Button>
        </PageHeader>
      </div>
      <Loadable query={query}>
        {(card) => (
          <>
            <div className="space-y-5 print:hidden">
              {card.hold && <p role="alert" className="rounded-lg bg-bad-soft px-4 py-3 text-bad"><strong>You cannot apply at the moment.</strong> {card.hold}</p>}
              <p className="flex items-center gap-2 text-ink-2">
                {card.verifiedAt ? <><BadgeCheck className="size-5 text-good" aria-hidden />Marks checked by the placement cell on {date(card.verifiedAt)}.</> : 'Marks not checked by the placement cell yet. You can still apply.'}
              </p>
              {missing(card).length > 0 && <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Still to add: {missing(card).join(', ')}.</p>}
              <CardForm card={card} onSaved={query.reload} />
            </div>
            <PrintedCard card={card} user={user} />
          </>
        )}
      </Loadable>
    </>
  );
}
