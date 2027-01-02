import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { api, applyServerErrors } from '../../services/api.js';
import { commaList, joinList, optionalText, required } from '../../utils/schemas.js';
import { FormError, Input, Textarea } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';

const schema = z.object({
  roleName: required('Role name', 100),
  category: required('Standardized category', 100),
  aliases: commaList,
  requiredSkills: commaList,
  description: optionalText,
});

export function RoleForm({ role, categories, onClose, onSaved }) {
  const [error, setError] = useState('');
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      roleName: role?.roleName ?? '', category: role?.category ?? '', aliases: joinList(role?.aliases),
      requiredSkills: joinList(role?.requiredSkills), description: role?.description ?? '',
    },
  });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      if (role) await api.put(`/roles/${role._id}`, values);
      else await api.post('/roles', values);
      toast.success(role ? 'Role updated' : 'Role added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  return (
    <Modal title={role ? `Edit ${role.roleName}` : 'Add a job role'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input label="Role name" placeholder="Enter role name" error={errors.roleName} {...register('roleName')} />
        <Input label="Standardized category" placeholder="Enter category, such as Software" list="role-categories" error={errors.category} hint="Roles in one category can be counted together. Only group roles that are the same kind of job." {...register('category')} />
        <datalist id="role-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        <Input label="Aliases" placeholder="SDE, Software Engineer" optional wrapperClass="sm:col-span-2" hint="Other titles for this role, separated by commas. They are suggested when a company uses them." error={errors.aliases} {...register('aliases')} />
        <Input label="Required skills" placeholder="Java, SQL, Communication" optional wrapperClass="sm:col-span-2" hint="Separate with commas" error={errors.requiredSkills} {...register('requiredSkills')} />
        <Textarea label="Description" placeholder="Enter what the role involves" optional wrapperClass="sm:col-span-2" error={errors.description} {...register('description')} />
        <div className="space-y-3 sm:col-span-2">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={role ? 'Save changes' : 'Add role'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
