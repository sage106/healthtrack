import mongoose from 'mongoose';

const symptomLogSchema = new mongoose.Schema(
  {
    patientId: {
      type: String,
      required: [true, 'Patient ID is required.'],
      trim: true,
      maxlength: [64, 'Patient ID must be 64 characters or fewer.'],
    },
    description: {
      type: String,
      required: [true, 'Symptom description is required.'],
      trim: true,
      minlength: [1, 'Symptom description cannot be empty.'],
      maxlength: [500, 'Symptom description must be 500 characters or fewer.'],
    },
    severity: {
      type: Number,
      required: [true, 'Severity is required.'],
      min: [1, 'Severity must be between 1 and 10.'],
      max: [10, 'Severity must be between 1 and 10.'],
      validate: {
        validator: Number.isInteger,
        message: 'Severity must be a whole number between 1 and 10.',
      },
    },
    timestamp: {
      type: Date,
      required: [true, 'Timestamp is required.'],
    },
  },
  {
    collection: 'symptom_logs',
    timestamps: true,
  }
);

// Enforce unique timestamps per patient and optimize ascending chronological queries.
symptomLogSchema.index({ patientId: 1, timestamp: 1 }, { unique: true });

export const SymptomLog =
  mongoose.models.SymptomLog || mongoose.model('SymptomLog', symptomLogSchema);
