import { OfficialReport } from '../models/index.js';

export const listOfficialReports = () =>
  OfficialReport.find().select('-__v -createdAt -updatedAt').sort({ placementYear: -1 }).lean();
