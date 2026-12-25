import mongoose from 'mongoose';
import { SEASON_PATTERN } from '../config/constants.js';
import { collegeOwned } from '../config/tenant.js';

const count = { type: Number, min: 0, default: null };
const placed = { placed: { type: Number, min: 0, required: true }, participated: { type: Number, min: 0, required: true }, percentage: { type: Number, min: 0, max: 100, required: true } };

/**
 * One season's figures exactly as the college published them. These are totals from a report, not
 * student records, so they are kept apart from the statistics this app calculates itself.
 */
const officialReportSchema = new mongoose.Schema(
  {
    placementYear: { type: String, required: true, match: SEASON_PATTERN },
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
    courses: [{ _id: false, programme: { type: String, required: true }, name: { type: String, required: true }, ...placed }],
    sectors: [{ _id: false, name: { type: String, required: true }, placed: { type: Number, min: 0, required: true } }],
    notes: { type: [String], default: [] },
  },
  { timestamps: true },
);

officialReportSchema.plugin(collegeOwned);
officialReportSchema.index({ collegeId: 1, placementYear: 1 }, { unique: true });

export const OfficialReport = mongoose.model('OfficialReport', officialReportSchema);
