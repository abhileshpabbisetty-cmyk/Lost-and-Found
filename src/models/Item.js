'use strict';

const mongoose = require('mongoose');
const { CATEGORIES, LOCATIONS, LISTING_TYPES, ITEM_STATUSES } = require('./constants');

const itemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
      minlength: [3, 'Item name must be at least 3 characters long'],
      maxlength: [100, 'Item name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters long'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: 'Unknown category' },
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      enum: { values: LOCATIONS, message: 'Unknown campus location' },
    },
    // Where exactly it was lost/found, e.g. "2nd floor, near the lift".
    locationDetail: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    type: {
      type: String,
      required: [true, 'Listing type is required'],
      enum: { values: LISTING_TYPES, message: 'Listing type must be lost or found' },
    },
    dateLostOrFound: {
      type: Date,
      required: [true, 'Date is required'],
      validate: {
        validator(value) {
          return value <= new Date();
        },
        message: 'Date cannot be in the future',
      },
    },
    status: {
      type: String,
      enum: { values: ITEM_STATUSES, message: 'Unknown item status' },
      default: 'open',
    },
    imageUrl: {
      type: String,
      default: '',
    },
    // Free-text contact preference shown on the item page.
    contactInfo: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    views: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Text index powers keyword search on title + description.
itemSchema.index({ title: 'text', description: 'text' });
// Supporting indexes for the filter dropdowns and default ordering.
itemSchema.index({ type: 1, status: 1, createdAt: -1 });
itemSchema.index({ category: 1 });
itemSchema.index({ location: 1 });

itemSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Item', itemSchema);
