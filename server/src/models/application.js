import mongoose from 'mongoose';

export const statuses = ['saved', 'applied', 'interview', 'offer', 'rejected'];
export const workModes = ['', 'Remote', 'Hybrid', 'On-site'];
export const fieldLimits = {
  company: 100,
  role: 120,
  location: 120,
  jobUrl: 2048,
  notes: 2000,
};

const applicationSchema = new mongoose.Schema(
  {
    company: { type: String, required: true, trim: true, maxlength: fieldLimits.company },
    role: { type: String, required: true, trim: true, maxlength: fieldLimits.role },
    location: { type: String, default: '', trim: true, maxlength: fieldLimits.location },
    workMode: { type: String, enum: workModes, default: '' },
    status: { type: String, enum: statuses, default: 'saved' },
    // A date-only string keeps the calendar day stable across time zones.
    appliedDate: { type: String, default: '' },
    jobUrl: { type: String, default: '', trim: true, maxlength: fieldLimits.jobUrl },
    notes: { type: String, default: '', trim: true, maxlength: fieldLimits.notes },
  },
  { timestamps: true, versionKey: false },
);

applicationSchema.index({ createdAt: -1, _id: -1 });
applicationSchema.index({ status: 1, createdAt: -1, _id: -1 });
applicationSchema.index({ updatedAt: -1, _id: -1 });

export const Application = mongoose.model('Application', applicationSchema);
