import { LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

const STYLES = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-canvas',
  ghost: 'text-ink-2 hover:bg-line/60 hover:text-ink',
  danger: 'bg-bad text-white hover:bg-bad/90',
};
const SIZES = { md: 'h-10 px-4', sm: 'h-8 px-3 text-sm', icon: 'size-9' };

export function Button({ variant = 'primary', size = 'md', icon: Icon, loading = false, to, className = '', children, disabled, ...props }) {
  const classes = `inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:opacity-55 ${STYLES[variant]} ${SIZES[size]} ${className}`;
  const content = (
    <>
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </>
  );
  if (to) return <Link to={to} className={classes} {...props}>{content}</Link>;
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {content}
    </button>
  );
}

export function IconButton({ label, ...props }) {
  return <Button variant="ghost" size="icon" aria-label={label} title={label} {...props} />;
}
