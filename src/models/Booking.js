const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    workshop: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workshop',
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    instructor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Approved', 'Completed', 'Cancelled'],
      default: 'Pending',
    },
    tranId: {
      type: String,
      default: '',
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent a student from booking the same workshop more than once.
bookingSchema.index({ workshop: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Booking', bookingSchema);