import express from 'express';
import mongoose from 'mongoose';
import { Application, statuses } from '../models/application.js';
import { validateApplication } from '../validation/application.js';

const sortOrders = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  updated: { updatedAt: -1, _id: -1 },
};

const router = express.Router();

router.get('/', async (request, response) => {
  const { q = '', status = 'all', sort = 'newest' } = request.query;
  const errors = {};

  if (typeof q !== 'string' || q.trim().length > 120) {
    errors.q = 'Enter one search term of up to 120 characters.';
  }
  if (status !== 'all' && !statuses.includes(status)) {
    errors.status = 'Choose a valid application status.';
  }
  if (typeof sort !== 'string' || !Object.hasOwn(sortOrders, sort)) {
    errors.sort = 'Choose newest, oldest, or updated.';
  }
  if (Object.keys(errors).length) {
    return response.status(400).json({ message: 'Check the filters and try again.', errors });
  }

  const ownerId = request.user._id;
  const filters = status === 'all' ? { ownerId } : { ownerId, status };
  const term = q.trim();
  if (term) {
    const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchesTerm = new RegExp(escapedTerm, 'i');
    filters.$or = ['company', 'role', 'location'].map((field) => ({ [field]: matchesTerm }));
  }

  const [applications, counts] = await Promise.all([
    Application.find(filters).sort(sortOrders[sort]).lean(),
    Application.aggregate([
      { $match: { ownerId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);
  const summary = { total: 0, saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0 };

  for (const { _id: statusName, count } of counts) {
    summary.total += count;
    if (statuses.includes(statusName)) summary[statusName] = count;
  }

  return response.json({ applications, summary });
});

router.post('/', async (request, response) => {
  const { values, errors } = validateApplication(request.body);
  if (Object.keys(errors).length) {
    return response.status(400).json({ message: 'Check the application fields and try again.', errors });
  }

  const application = await Application.create({ ...values, ownerId: request.user._id });
  return response.status(201).json({ application });
});

router.param('id', (_request, response, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return response.status(400).json({ message: 'Invalid application ID.' });
  }

  return next();
});

router.patch('/:id', async (request, response) => {
  const { values, errors } = validateApplication(request.body, { partial: true });
  if (Object.keys(errors).length) {
    return response.status(400).json({ message: 'Check the application fields and try again.', errors });
  }

  const application = await Application.findOneAndUpdate(
    { _id: request.params.id, ownerId: request.user._id },
    { $set: values },
    { returnDocument: 'after', runValidators: true },
  );
  if (!application) return response.status(404).json({ message: 'Application not found.' });

  return response.json({ application });
});

router.delete('/:id', async (request, response) => {
  const application = await Application.findOneAndDelete({ _id: request.params.id, ownerId: request.user._id });
  if (!application) return response.status(404).json({ message: 'Application not found.' });

  return response.status(204).end();
});

export default router;
