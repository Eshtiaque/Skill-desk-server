const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Workshop = require('../models/Workshop');
const { sumPaidBookingAmounts } = require('../utils/bookingTotals');

const createBooking = async (req, res) => {
  try {
    const { workshopId } = req.body;

    if (!workshopId || !mongoose.Types.ObjectId.isValid(workshopId)) {
      return res.status(400).json({ success: false, message: 'Valid workshopId is required' });
    }

    const workshop = await Workshop.findById(workshopId);
    if (!workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    if (workshop.availableSeats <= 0) {
      return res.status(400).json({ success: false, message: 'No seats available for this workshop' });
    }

    const existingBooking = await Booking.findOne({
      workshop: workshop._id,
      student: req.user._id,
    });
    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message: 'You have already booked this workshop',
      });
    }

    const booking = await Booking.create({
      workshop: workshop._id,
      student: req.user._id,
      instructor: workshop.instructor,
      amount: workshop.price,
      status: 'Pending',
    });

    return res.status(201).json({ success: true, data: booking });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'You have already booked this workshop',
      });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ student: req.user._id })
      .populate('workshop', 'title category price date thumbnail availableSeats')
      .populate('instructor', 'name email')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: bookings,
      totalSpend: sumPaidBookingAmounts(bookings),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getInstructorBookings = async (req, res) => {
  try {
    let filter = {};
    if (req.user.role !== 'admin') {
      const ownedWorkshops = await Workshop.find({ instructor: req.user._id || req.user.id }).select('_id');
      filter = { workshop: { $in: ownedWorkshops.map((workshop) => workshop._id) } };
    }

    const bookings = await Booking.find(filter)
      .populate('workshop', 'title date price')
      .populate('student', 'name email')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: bookings,
      totalEarnings: sumPaidBookingAmounts(bookings),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body || {};
    const allowedStatuses = ['pending', 'paid', 'approved', 'completed', 'cancelled'];

    if (typeof status !== 'string' || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be one of: pending, paid, approved, completed, cancelled',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID' });
    }

    const booking = await Booking.findById(req.params.id).populate(
      'workshop',
      'instructor'
    );
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (!booking.workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    const loggedInUserId = req.user._id || req.user.id;
    const isInstructorOwner =
      loggedInUserId &&
      String(booking.workshop.instructor) === String(loggedInUserId);
    if (!isInstructorOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot update this booking',
      });
    }

    booking.status = `${status[0].toUpperCase()}${status.slice(1)}`;
    await booking.save();

    return res.status(200).json({ success: true, data: booking });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const deleteBooking = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID' });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const loggedInUserId = req.user._id || req.user.id;
    const bookingOwnerId = booking.student || booking.user;
    const isStudentOwner =
      loggedInUserId &&
      bookingOwnerId &&
      String(bookingOwnerId) === String(loggedInUserId);
    if (!isStudentOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only delete your own booking',
      });
    }

    if (req.user.role !== 'admin' && booking.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Only Pending bookings can be deleted',
      });
    }

    await booking.deleteOne();
    return res.status(200).json({ success: true, message: 'Booking deleted successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getInstructorBookings,
  updateBookingStatus,
  deleteBooking,
};