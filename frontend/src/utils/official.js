/** The programme to lead with: the four-year degree where there is one, otherwise the largest. */
export const mainProgramme = (programmes) =>
  programmes.find((p) => p.name === 'Undergraduate, 4 years') ?? [...programmes].sort((a, b) => b.graduated - a.graduated)[0];
