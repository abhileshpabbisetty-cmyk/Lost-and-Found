'use strict';

const mongoose = require('mongoose');
const { CLAIM_STATUSES } = require('./constants');

/**
 * A claim is raised by a user who believes a *found* item belongs to them
 * (or who found an item someone else reported lost).
 * The claim workflow itself is wired up in Phase 2; the schema is defined
 * here so the data model is complete from the start.
 */
const claimSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
      index: true,
    },
    claimant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: [true, 'Please describe why this item is yours'],
      trim: true,
      minlength: [10, 'Message must be at least 10 characters long'],
      maxlength: [500, 'Message cannot exceed 500 characters'],
    },
    proof: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: CLAIM_STATUSES,
      default: 'pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: Date,
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
  },
  { timestamps: true }
);

// One user can raise only one claim per item.
claimSchema.index({ item: 1, claimant: 1 }, { unique: true });

claimSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Claim', claimSchema);
