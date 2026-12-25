import { useState } from 'react';

/** The company's logo, or its initial when there is no logo or it fails to load. */
export function CompanyLogo({ name = '', logo, size = 'size-9' }) {
  const [failed, setFailed] = useState(null);
  if (logo && failed !== logo) {
    return <img src={logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(logo)} className={`${size} shrink-0 rounded-lg border border-line bg-white object-contain p-1`} />;
  }
  return <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-lg bg-brand-soft font-bold text-brand`}>{name.charAt(0).toUpperCase()}</span>;
}
