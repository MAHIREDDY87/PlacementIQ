/**
 * Checks one student against one opening and the college's offer rules. Every check gives what is
 * needed, what the student has, and pass, fail or unknown, so the page can explain the answer.
 */
export function checkFit({ opening, student, card, rules, offers = [], activeApplications = 0 }) {
  const checks = [];
  const add = (label, need, have, ok) => checks.push({ label, need, have, state: ok === null ? 'unknown' : ok ? 'pass' : 'fail' });
  const atLeast = (label, need, have, unit = '') => {
    if (need === null || need === undefined) return;
    const missing = have === null || have === undefined;
    add(label, `${need}${unit} or more`, missing ? 'Not filled in' : `${have}${unit}`, missing ? null : have >= need);
  };

  const { eligibleBranches = [], graduationYears = [], activeBacklogsAllowed: backlogs = 0 } = opening;
  if (eligibleBranches.length) add('Department', eligibleBranches.join(', '), student.department ?? 'Not set', eligibleBranches.includes(student.department));
  if (graduationYears.length) {
    add('Graduation year', graduationYears.join(', '), student.graduationYear ? String(student.graduationYear) : 'Not set', student.graduationYear ? graduationYears.includes(student.graduationYear) : null);
  }
  atLeast('CGPA', opening.minimumCGPA, card?.cgpa);
  atLeast('Class 10', opening.minimumTenth, card?.tenthPercent, '%');
  atLeast('Class 12', opening.minimumTwelfth, card?.twelfthPercent, '%');
  const held = card?.activeBacklogs ?? null;
  add('Active backlogs', backlogs ? `Up to ${backlogs}` : 'None', held === null ? 'Not filled in' : String(held), held === null ? null : held <= backlogs);

  if (rules?.maxOffers && offers.length) add('Offers held', `Fewer than ${rules.maxOffers}`, String(offers.length), offers.length < rules.maxOffers);
  if (rules?.upliftPercent && offers.length) {
    const best = Math.max(...offers.map((o) => o.package));
    const need = Math.round(best * (100 + rules.upliftPercent)) / 100;
    add('Better package', `${need} LPA or more`, opening.package === null ? 'Not disclosed' : `${opening.package} LPA`, opening.package === null ? null : opening.package >= need);
  }
  if (rules?.maxActiveApplications && activeApplications >= rules.maxActiveApplications) {
    add('Applications in progress', `Fewer than ${rules.maxActiveApplications}`, String(activeApplications), false);
  }
  if (card?.hold) add('Placement cell', 'No hold on your account', card.hold, false);

  const has = (state) => checks.some((c) => c.state === state);
  return { result: has('fail') ? 'Not eligible' : has('unknown') ? 'Details needed' : 'Eligible', checks };
}

/** Deadlines are stored as days. An opening stays open until that day ends in India. */
export const deadlinePassed = (deadline, now = Date.now()) => Boolean(deadline) && now >= new Date(deadline).getTime() + (24 - 5.5) * 36e5;
