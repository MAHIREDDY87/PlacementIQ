import { lpa, number } from '../../utils/format.js';

/** rows: [{ roleId, roleName, selectedCount, package, highestPackage, averagePackage }] */
export function RoleResultsTable({ rows }) {
  const cells = 'py-2 pr-4 text-right tabular-nums whitespace-nowrap';
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Selections by role</caption>
        <thead>
          <tr className="border-b border-line text-sm text-ink-2">
            <th scope="col" className="py-2 pr-4 font-semibold">Role</th>
            {['Selected', 'Package', 'Highest', 'Average'].map((h) => <th key={h} scope="col" className="py-2 pr-4 text-right font-semibold">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.roleId} className="border-b border-line last:border-0">
              <td className="min-w-40 py-2 pr-4">{r.roleName}</td>
              <td className={`${cells} font-semibold`}>{number(r.selectedCount)}</td>
              <td className={cells}>{lpa(r.package, 'Not given')}</td>
              <td className={cells}>{lpa(r.highestPackage, 'Not given')}</td>
              <td className={cells}>{lpa(r.averagePackage, 'Not given')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
