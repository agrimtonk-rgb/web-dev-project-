const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    villageName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    contactNumber: {
      type: String,
      default: null,
      trim: true
    },
    outageDate: {
      type: String,
      required: true,
      trim: true
    },
    startTime: {
      type: String,
      required: true,
      trim: true
    },
    endTime: {
      type: String,
      required: true,
      trim: true
    },
    durationMinutes: {
      type: Number,
      required: true
    },
    impactType: {
      type: String,
      required: true,
      enum: ['farming', 'education', 'healthcare', 'household', 'business']
    },
    priority: {
      type: String,
      required: true,
      enum: ['low', 'medium', 'high']
    },
    description: {
      type: String,
      default: '',
      trim: true
    },
    evidenceFile: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: ['Reported', 'Resolved'],
      default: 'Reported'
    },
    createdAt: {
      type: String,
      default: () => new Date().toISOString()
    },
    updatedAt: {
      type: String
    }
  },
  {
    versionKey: false,
    toJSON: {
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      }
    }
  }
);

const Report = mongoose.model('Report', reportSchema);

module.exports = Report;
