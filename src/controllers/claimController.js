'use strict';

const db = require('../config/db');
const claimRepository = require('../repositories/claimRepository');
const itemRepository = require('../repositories/itemRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isUuid, readString, assertValid } = require('../utils/validators');
const { CLAIM_STATUSES } = require('../constants');

function assertClaimId(id) {
  if (!isUuid(id)) throw ApiError.badRequest('Invalid claim id');
  return id;
}

/**
 * POST /api/items/:id/claims
 * A user asserts that a found item is theirs.
 */
const createClaim = asyncHandler(async (req, res) => {
  const itemId = req.params.id;
  if (!isUuid(itemId)) throw ApiError.badRequest('Invalid item id');

  const item = await itemRepository.findById(itemId);
  if (!item) throw ApiError.notFound('Item not found');

  if (item.owner.id === req.user.id) {
    throw ApiError.badRequest('You cannot claim your own listing');
  }
  if (item.type !== 'found') {
    throw ApiError.badRequest('Only found items can be claimed. If you found the item, post it as a found listing.');
  }
  if (item.status === 'closed' || item.status === 'returned') {
    throw ApiError.badRequest('This listing is no longer accepting claims');
  }

  const errors = {};
  const body = req.body || {};
  const message = readString(body, 'message', { required: true, max: 500, label: 'Message' });
  const proof = readString(body, 'proof', { max: 300, label: 'Proof' });
  if (message !== undefined && message.length < 10) {
    errors.message = 'Please describe why this item is yours (at least 10 characters)';
  }
  assertValid(errors);

  const existing = await claimRepository.findExisting(itemId, req.user.id);
  if (existing) throw ApiError.conflict('You have already submitted a claim for this item');

  const claim = await claimRepository.create({
    itemId,
    claimantId: req.user.id,
    message,
    proof,
  });

  res.status(201).json({ success: true, message: 'Claim submitted', data: { claim } });
});

/** GET /api/claims/mine - claims this user raised. */
const listMyClaims = asyncHandler(async (req, res) => {
  const claims = await claimRepository.listByClaimant(req.user.id);
  res.json({ success: true, data: { claims, total: claims.length } });
});

/** GET /api/claims/received - claims raised against this user's listings. */
const listReceivedClaims = asyncHandler(async (req, res) => {
  const claims = await claimRepository.listForOwner(req.user.id);
  res.json({ success: true, data: { claims, total: claims.length } });
});

/**
 * PATCH /api/claims/:id
 * The owner of the listing (or an admin) approves or rejects a claim.
 * Approving marks the item as claimed and rejects the other pending claims.
 */
const reviewClaim = asyncHandler(async (req, res) => {
  const id = assertClaimId(req.params.id);

  const claim = await claimRepository.findById(id);
  if (!claim) throw ApiError.notFound('Claim not found');

  const isItemOwner = claim.itemOwnerId === req.user.id;
  if (!isItemOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('Only the person who posted this item can review its claims');
  }

  const body = req.body || {};
  const status = readString(body, 'status', { required: true, max: 20, label: 'Status' });
  if (!CLAIM_STATUSES.includes(status)) {
    throw ApiError.badRequest('Validation failed', {
      status: `Status must be one of: ${CLAIM_STATUSES.join(', ')}`,
    });
  }
  if (status === 'pending') {
    throw ApiError.badRequest('Choose approved or rejected');
  }
  if (claim.status !== 'pending') {
    throw ApiError.badRequest(`This claim has already been ${claim.status}`);
  }

  const reviewNote = readString(body, 'reviewNote', { max: 300, label: 'Review note' });

  const updated = await db.withTransaction(async (tx) => {
    const reviewed = await claimRepository.setStatus(
      id,
      { status, reviewedBy: req.user.id, reviewNote },
      tx
    );

    if (status === 'approved') {
      // The item is no longer available, and the other claimants lose.
      await itemRepository.update(claim.itemId, { status: 'claimed' }, tx);
      await claimRepository.rejectOtherPending(
        claim.itemId,
        id,
        req.user.id,
        'Another claim for this item was approved',
        tx
      );
    }

    return reviewed;
  });

  res.json({
    success: true,
    message: status === 'approved' ? 'Claim approved' : 'Claim rejected',
    data: { claim: updated },
  });
});

module.exports = { createClaim, listMyClaims, listReceivedClaims, reviewClaim };
