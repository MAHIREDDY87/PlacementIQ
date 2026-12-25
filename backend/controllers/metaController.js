import * as constants from '../config/constants.js';
import { getAllowedEmailDomains } from '../services/settingsService.js';

/** Option lists shared with the frontend, so forms and validation never drift apart. */
export async function meta(req, res) {
  res.json({
    departments: constants.DEPARTMENTS,
    companyTypes: constants.COMPANY_TYPES,
    driveTypes: constants.DRIVE_TYPES,
    recruitmentStatuses: constants.RECRUITMENT_STATUSES,
    offerStatuses: constants.OFFER_STATUSES,
    sourceTypes: constants.SOURCE_TYPES,
    recordVerification: constants.RECORD_VERIFICATION,
    jobTypes: constants.JOB_TYPES,
    roundKinds: constants.ROUND_KINDS,
    applicationStages: constants.APPLICATION_STAGES,
    difficulties: constants.DIFFICULTIES,
    verificationStatuses: constants.VERIFICATION_STATUSES,
    allowedEmailDomains: await getAllowedEmailDomains(),
  });
}
