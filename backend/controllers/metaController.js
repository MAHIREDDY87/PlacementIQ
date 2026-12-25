import * as constants from '../config/constants.js';
import { PlacementSeason } from '../models/index.js';
import { getAllowedEmailDomains } from '../services/settingsService.js';

/** Option lists shared with the frontend, so forms and validation never drift apart. */
export async function meta(req, res) {
  const [allowedEmailDomains, demo] = await Promise.all([
    getAllowedEmailDomains(),
    PlacementSeason.exists({ isDemo: true }),
  ]);
  res.json({
    departments: constants.DEPARTMENTS,
    companyTypes: constants.COMPANY_TYPES,
    driveTypes: constants.DRIVE_TYPES,
    recruitmentStatuses: constants.RECRUITMENT_STATUSES,
    offerStatuses: constants.OFFER_STATUSES,
    verificationStatuses: constants.VERIFICATION_STATUSES,
    allowedEmailDomains,
    hasDemoData: Boolean(demo),
  });
}
