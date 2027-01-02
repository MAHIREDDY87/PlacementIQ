import { useState } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../services/api.js';
import { FormError, Select, Textarea } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';

export function ApplyDialog({ opening, onClose, onDone }) {
  const [resumeId, setResumeId] = useState(opening.resumes[0]?._id ?? null);
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post(`/openings/${opening._id}/apply`, { resumeId, answers: Object.entries(answers).map(([questionId, answer]) => ({ questionId, answer })) });
      toast.success(`Applied to ${opening.company.name}`);
      onDone();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };
  return (
    <Modal title={`Apply for ${opening.originalJobTitle}`} description={opening.company.name} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Select label="Resume" options={opening.resumes.map((r) => ({ value: r._id, label: r.title }))} value={resumeId} onChange={(e) => setResumeId(e.target.value)} />
        {opening.questions.map((q) => (
          <Textarea key={q._id} label={q.text} placeholder="Enter your answer" optional={!q.required} required={q.required} maxLength={2000} value={answers[q._id] ?? ''} onChange={(e) => setAnswers({ ...answers, [q._id]: e.target.value })} />
        ))}
        <p className="text-sm text-ink-3">The placement cell will see your marks and documents. You can withdraw until the rounds start.</p>
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Apply" loading={busy} />
      </form>
    </Modal>
  );
}
