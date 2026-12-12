import { fieldLimits, statuses, workModes } from '../models/application.js';

const requiredFields = ['company', 'role'];
const applicationFields = [...Object.keys(fieldLimits), 'workMode', 'status', 'appliedDate'];

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isWebUrl(value) {
  if (!/^https?:\/\//i.test(value)) return false;

  try {
    return Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}

export function validateApplication(body, { partial = false } = {}) {
  const values = {};
  const errors = {};

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { values, errors: { body: 'Send an application as a JSON object.' } };
  }

  if (partial && !applicationFields.some((field) => Object.hasOwn(body, field))) {
    return { values, errors: { body: 'Provide at least one application field to update.' } };
  }

  for (const field of applicationFields) {
    if (!Object.hasOwn(body, field)) {
      if (!partial && requiredFields.includes(field)) errors[field] = 'This field is required.';
      continue;
    }

    if (typeof body[field] !== 'string') {
      errors[field] = 'Enter a text value.';
      continue;
    }

    const value = body[field].trim();
    const limit = fieldLimits[field];
    if (requiredFields.includes(field) && !value) {
      errors[field] = 'This field is required.';
    } else if (limit && value.length > limit) {
      errors[field] = `Use ${limit} characters or fewer.`;
    } else if (field === 'status' && !statuses.includes(value)) {
      errors[field] = 'Choose a valid application status.';
    } else if (field === 'workMode' && !workModes.includes(value)) {
      errors[field] = 'Choose Remote, Hybrid, or On-site.';
    } else if (field === 'appliedDate' && value && !isCalendarDate(value)) {
      errors[field] = 'Enter a valid date in YYYY-MM-DD format.';
    } else if (field === 'jobUrl' && value && !isWebUrl(value)) {
      errors[field] = 'Enter a full link starting with http:// or https://.';
    } else {
      values[field] = value;
    }
  }

  return { values, errors };
}
