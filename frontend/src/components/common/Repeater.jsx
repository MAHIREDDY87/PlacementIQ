import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray } from 'react-hook-form';
import { Button, IconButton } from './Button.jsx';

/** A list of small forms inside a react-hook-form form. `children(prefix, index)` renders one entry. */
export function Repeater({ control, name, label, hint, noun, blank, max = 10, children }) {
  const { fields, append, remove } = useFieldArray({ control, name });
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="text-sm text-ink-2">{hint}</p>}
      <div className="mt-3 space-y-3">
        {fields.map((field, i) => (
          <div key={field.id} className="flex items-start gap-2 rounded-lg border border-line p-4">
            <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">{children(`${name}.${i}`, i)}</div>
            <IconButton label={`Remove ${noun} ${i + 1}`} icon={Trash2} onClick={() => remove(i)} />
          </div>
        ))}
        {fields.length < max && <Button variant="secondary" size="sm" icon={Plus} onClick={() => append(blank)}>Add {noun}</Button>}
      </div>
    </fieldset>
  );
}
