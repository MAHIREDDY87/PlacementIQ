/** A person's photo, or the first letter of their name. photoAt changes with every new photo. */
export function Avatar({ id, name, photoAt, size = 'size-9' }) {
  if (photoAt) return <img src={`/api/profile/photo/${id}?v=${new Date(photoAt).getTime()}`} alt="" className={`shrink-0 rounded-full bg-line object-cover ${size}`} />;
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-brand font-bold text-white ${size}`}>{name.charAt(0).toUpperCase()}</span>;
}
