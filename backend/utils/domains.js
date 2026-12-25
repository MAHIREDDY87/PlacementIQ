/** Endings that many colleges share, such as edu or ac.in. The college is the name in front of them. */
export const isSharedEnding = (domain) => /^([a-z]+|(ac|edu|res|org|gov|co)\.[a-z]{2})$/.test(domain);
