import mongoose from 'mongoose';

const patientSchema = new mongoose.Schema(
  {
    patientId: {
      type: String,
      required: [true, 'Patient ID is required.'],
      unique: true,
      trim: true,
      maxlength: [64, 'Patient ID must be 64 characters or fewer.'],
    },
    name: {
      type: String,
      required: [true, 'Patient name is required.'],
      trim: true,
      minlength: [1, 'Patient name cannot be empty.'],
      maxlength: [100, 'Patient name must be 100 characters or fewer.'],
    },
  },
  {
    collection: 'patients',
    timestamps: true,
  }
);

export const Patient =
  mongoose.models.Patient || mongoose.model('Patient', patientSchema);
