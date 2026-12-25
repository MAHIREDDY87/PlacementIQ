import mongoose from 'mongoose';
import { SEASON_PATTERN } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const count = { type: Number, min: 0, default: null };
const share = { type: Number, min: 0, max: 100, required: true };
const required = { type: Number, min: 0, required: true };
/** Percentages are of students who took part in placement, or of graduates, depending on the kind of report. */
const placed = { placed: required, participated: count, graduated: count, higherStudies: count, percentage: share };

/**
 * One year's figures exactly as the college published them. These are totals from a report, not
 * student records, so they are kept apart from the statistics this app calculates itself.
 *
 * kind "placement-office": the placement cell's own report, with departments and sectors.
 * kind "nirf": the form a college files for the government's NIRF ranking, by programme only.
 */
const officialReportSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['placement-office', 'nirf'], default: 'placement-office' },
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
    scope: { type: String, default: '' },
    publisher: { type: String, required: true },
    sourceUrl: { type: String, required: true },
    listUrl: { type: String, default: '' },
    retrievedOn: { type: Date, required: true },
    highlights: {
      registered: count, participated: count, ppoReceived: count, ppoAccepted: count, jobOffers: count, studentsPlaced: count,
      nationalOffers: count, internationalOffers: count, psuOffers: count, companiesOfferingPpo: count, companiesOfferingJobs: count,
      offersAbove20: count, offers10to20: count, offers6to10: count, offersUndisclosed: count, averageCtc: count, medianCtc: count,
    },
    totals: placed,
    programmes: [{ _id: false, name: { type: String, required: true }, ...placed, averageCtc: count, medianCtc: count, female: count, male: count }],
    courses: [{ _id: false, programme: { type: String, required: true }, name: { type: String, required: true }, placed: required, participated: required, percentage: share }],
    sectors: [{ _id: false, name: { type: String, required: true }, placed: required }],
    notes: { type: [String], default: [] },
  },
  { timestamps: true },
);

officialReportSchema.plugin(collegeOwned);
officialReportSchema.index({ collegeId: 1, placementYear: 1 }, { unique: true });

export const OfficialReport = mongoose.model('OfficialReport', officialReportSchema);
