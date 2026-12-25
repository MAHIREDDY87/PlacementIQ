import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';

/*
 * Every college's records live in the same collections. The college being worked on is held for
 * the duration of a request (or script), and the plugin below adds it to every read and write.
 * Code that runs without a college fails instead of seeing everybody's data.
 */
const storage = new AsyncLocalStorage();

export const runInCollege = (collegeId, fn) =>
  storage.run({ collegeId: new mongoose.Types.ObjectId(String(collegeId)) }, fn);

export function currentCollege() {
  const collegeId = storage.getStore()?.collegeId;
  if (!collegeId) throw new Error('College data was used without choosing a college');
  return collegeId;
}

const QUERIES = [
  'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'countDocuments', 'distinct',
  'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
];

export function collegeOwned(schema) {
  schema.add({
    collegeId: {
      type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true, immutable: true,
      default: () => storage.getStore()?.collegeId,
    },
  });
  schema.pre(QUERIES, { query: true, document: false }, function scopeQuery() {
    this.where({ collegeId: currentCollege() });
  });
  schema.pre('aggregate', function scopeAggregate() {
    this.pipeline().unshift({ $match: { collegeId: currentCollege() } });
  });
  schema.pre('validate', function checkOwner() {
    if (!currentCollege().equals(this.collegeId)) throw new Error('This record belongs to another college');
  });
  // These bypass query middleware, so they are not available on college data.
  schema.pre(['bulkWrite', 'estimatedDocumentCount'], () => {
    throw new Error('Use a scoped query for college data');
  });
}
