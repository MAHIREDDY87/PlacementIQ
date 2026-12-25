import { zodResolver } from '@hookform/resolvers/zod';
import { BadgeCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, NumberInput } from '../components/common/Field.jsx';
import { PageHeader, Panel } from '../components/common/Page.jsx';
import { Loadable } from '../components/common/States.jsx';
import { FileSection, RequiredNote } from '../components/files/FileSection.jsx';
import { SemesterResults } from '../components/files/SemesterResults.jsx';
import { useApi } from '../hooks/useApi.js';
import { api, applyServerErrors } from '../services/api.js';
import { date } from '../utils/format.js';
import { optionalCgpa, optionalCount, optionalPercent } from '../utils/schemas.js';

const schema = z.object({
  tenthPercent: optionalPercent, twelfthPercent: optionalPercent, cgpa: optionalCgpa, activeBacklogs: optionalCount,
  phone: z.string().trim().refine((v) => !v || /^\+?[\d\s-]{7,18}$/.test(v), 'Enter a phone number'),
});
const SECTIONS = [
  { kind: 'tenth', title: 'Class 10 marksheet', single: true, required: true },
  { kind: 'twelfth', title: 'Class 12 or diploma marksheet', single: true, required: true },
  { kind: 'btech', title: 'B.Tech grade sheets', max: 10, required: true, description: 'One combined grade sheet, or one file for each semester. After you upload it, your semester results appear below.' },
];
const removeNote = 'Your placement cell will need to check your marks again after you upload another.';

function MarksForm({ marks, onSaved }) {
  const [error, setError] = useState('');
  const { register, handleSubmit, setError: setFieldError, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { tenthPercent: marks.tenthPercent ?? '', twelfthPercent: marks.twelfthPercent ?? '', cgpa: marks.cgpa ?? '', activeBacklogs: marks.activeBacklogs ?? '', phone: marks.phone },
  });
  const fromSemesters = marks.semesters.length > 0;
  useEffect(() => { setValue('cgpa', marks.cgpa ?? ''); }, [marks.cgpa, setValue]);
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.put('/marks/mine', values);
      toast.success('Marks saved');
      onSaved();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  return (
    <Panel title="Marks" description="Compared with the cutoffs of every opening, so you can see where you may apply.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <NumberInput label="Class 10 (%)" error={errors.tenthPercent} {...register('tenthPercent')} />
          <NumberInput label="Class 12 or diploma (%)" error={errors.twelfthPercent} {...register('twelfthPercent')} />
          <NumberInput label="B.Tech CGPA" readOnly={fromSemesters} className={fromSemesters ? 'bg-canvas' : ''} hint={fromSemesters ? 'From your semester results' : 'Out of 10'} error={errors.cgpa} {...register('cgpa')} />
          <NumberInput label="Active backlogs" step="1" hint="Enter 0 if you have none" error={errors.activeBacklogs} {...register('activeBacklogs')} />
          <Input label="Phone" type="tel" optional hint="For the placement cell" error={errors.phone} {...register('phone')} />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting}>Save marks</Button>
      </form>
    </Panel>
  );
}

export default function Marks() {
  const marks = useApi('/marks/mine');
  const files = useApi('/documents/mine');
  const changed = () => { files.reload(); marks.reload(); };
  return (
    <>
      <PageHeader title="My Marks" description="Your marks and marksheets. Only you and your placement cell can see them." />
      <RequiredNote />
      <div className="space-y-5">
        <Loadable query={marks}>
          {(m) => (
            <div className="space-y-5">
              {m.hold && <p role="alert" className="rounded-lg bg-bad-soft px-4 py-3 text-bad"><strong>You cannot apply at the moment.</strong> {m.hold}</p>}
              <p className="flex items-center gap-2 text-ink-2">
                {m.verifiedAt ? <><BadgeCheck className="size-5 shrink-0 text-good" aria-hidden />Checked by the placement cell on {date(m.verifiedAt)}. Changing a mark or a marksheet asks them to check again.</> : 'Not checked by the placement cell yet. You can still apply.'}
              </p>
              <MarksForm marks={m} onSaved={marks.reload} />
            </div>
          )}
        </Loadable>
        <Loadable query={files}>
          {({ items }) => (
            <div className="grid items-start gap-5 lg:grid-cols-2">
              {SECTIONS.map((s) => <div key={s.kind} className={s.single ? '' : 'lg:col-span-2'}><FileSection {...s} removeNote={removeNote} files={items.filter((f) => f.kind === s.kind)} onChanged={changed} /></div>)}
              {marks.data && items.some((f) => f.kind === 'btech') && <div className="lg:col-span-2"><SemesterResults marks={marks.data} files={items.filter((f) => f.kind === 'btech')} onSaved={marks.reload} /></div>}
            </div>
          )}
        </Loadable>
      </div>
    </>
  );
}
