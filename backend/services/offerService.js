import { Company, CompanyRole, StudentOffer, User } from '../models/index.js';
import { ROLES } from '../config/constants.js';
import { withTransaction } from '../config/db.js';
import { currentCollege } from '../config/tenant.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, parseSort } from '../utils/pagination.js';
import { searchRegex } from '../utils/text.js';
import { audit } from './auditService.js';
import { lockCompany } from './locks.js';

const COMPANY_AND_ROLE = [
  { path: 'companyId', select: 'name placementYear' },
  { path: 'roleId', select: 'roleName' },
];

async function assertRoleOffered(companyId, roleId, session) {
  if (!(await CompanyRole.exists({ companyId, roleId }).session(session))) {
    throw badRequest('This company does not offer that role');
  }
}

export async function listOffers({ page, limit, sort, search, ...filters }) {
  const filter = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined));
  if (search) {
    const rx = searchRegex(search);
    const [students, companies] = await Promise.all([
      User.distinct('_id', { collegeId: currentCollege(), $or: [{ name: rx }, { email: rx }] }),
      Company.distinct('_id', { name: rx }),
    ]);
    filter.$or = [{ studentId: { $in: students } }, { companyId: { $in: companies } }];
  }
  return paginate(StudentOffer, filter, {
    page, limit, sort: parseSort(sort), select: '-__v',
    populate: [{ path: 'studentId', select: 'name email department graduationYear' }, ...COMPANY_AND_ROLE],
  });
}

/** A student's own offers, for the profile page. */
export const listOwnOffers = (studentId) =>
  StudentOffer.find({ studentId }).select('-__v -studentId').populate(COMPANY_AND_ROLE).sort({ selectionDate: -1 }).lean();

/** A student accepts or declines an offer the placement cell has verified. The first answer stands. */
export function replyToOffer(id, { offerStatus }, student) {
  return withTransaction(async (session) => {
    const offer = await StudentOffer.findOne({ _id: id, studentId: student._id }).session(session);
    if (!offer) throw notFound('Offer');
    if (offer.verificationStatus !== 'Verified') throw conflict('The placement cell has not verified this offer yet');
    if (!['Selected', 'Offer Received'].includes(offer.offerStatus)) throw conflict('This offer has already been answered. Ask the placement cell to change it.');
    const previous = offer.toObject();
    offer.offerStatus = offerStatus;
    await offer.save({ session });
    await audit({ session, actor: student, action: 'offer.reply', entityType: 'StudentOffer', entity: offer, previous, updated: offer });
    return { _id: offer._id, offerStatus };
  });
}

export const createOffer = (data, actor) => withTransaction((session) => createOfferIn(data, actor, session));

/** For use inside a transaction that is already open. */
export async function createOfferIn(data, actor, session) {
  const company = await lockCompany(data.companyId, session);
  if (['Upcoming', 'Cancelled'].includes(company.recruitmentStatus)) {
    throw conflict(`Offers cannot be added while the drive is ${company.recruitmentStatus}`);
  }
  // Bumping the student's version stops the account being deleted at the same moment.
  const student = await User.findOneAndUpdate(
    { _id: data.studentId, role: ROLES.STUDENT, collegeId: currentCollege() },
    { $inc: { __v: 1 } },
    { session, timestamps: false },
  );
  if (!student) throw notFound('Student');
  await assertRoleOffered(data.companyId, data.roleId, session);
  if (await StudentOffer.exists({ studentId: data.studentId, companyId: data.companyId }).session(session)) {
    throw conflict('This student already has an offer from this company. Edit that offer instead.');
  }
  // The season always comes from the company, so the two can never disagree.
  const [offer] = await StudentOffer.create([{ ...data, placementYear: company.placementYear }], { session });
  await audit({ session, actor, action: 'offer.create', entityType: 'StudentOffer', entity: offer, updated: offer });
  return offer;
}

export function updateOffer(id, data, actor) {
  return withTransaction(async (session) => {
    const offer = await StudentOffer.findById(id).session(session);
    if (!offer) throw notFound('Offer');
    const previous = offer.toObject();
    if (data.roleId) {
      await lockCompany(offer.companyId, session);
      await assertRoleOffered(offer.companyId, data.roleId, session);
    }
    offer.set(data);
    await offer.save({ session });
    await audit({ session, actor, action: 'offer.update', entityType: 'StudentOffer', entity: offer, previous, updated: offer });
    return offer;
  });
}

export function deleteOffer(id, actor) {
  return withTransaction(async (session) => {
    const offer = await StudentOffer.findByIdAndDelete(id, { session });
    if (!offer) throw notFound('Offer');
    await audit({ session, actor, action: 'offer.delete', entityType: 'StudentOffer', entity: offer, previous: offer });
  });
}
