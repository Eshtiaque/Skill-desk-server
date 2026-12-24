const mongoose = require('mongoose');
const User = require('../models/User');
const Workshop = require('../models/Workshop');
const Booking = require('../models/Booking');
const { sumPaidBookingAmounts } = require('../utils/bookingTotals');

const getAllUsers = async (req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, data: users });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body || {};
    if (!['student', 'instructor', 'admin'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'role must be one of: student, instructor, admin',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const toggleBlockUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.isBlocked = !user.isBlocked;
    await user.save();

    return res.status(200).json({
      success: true,
      message: `User ${user.isBlocked ? 'blocked' : 'unblocked'} successfully`,
      data: user,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getAllPayments = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate('workshop', 'title category')
      .populate('student', 'name email')
      .populate('instructor', 'name email')
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, data: bookings });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getAdminStats = async (req, res) => {
  try {
    const [totalUsers, totalWorkshops, totalBookings, paidBookings] = await Promise.all([
      User.countDocuments(),
      Workshop.countDocuments(),
      Booking.countDocuments(),
      Booking.find({ status: /^(paid|approved|completed)$/i })
        .select('amount workshop status')
        .populate('workshop', 'price'),
    ]);

    const totalRevenue = sumPaidBookingAmounts(paidBookings);

    return res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalWorkshops,
        totalBookings,
        totalPaidBookings: paidBookings.length,
        totalRevenue,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAllUsers,
  updateUserRole,
  toggleBlockUser,
  getAllPayments,
  getAdminStats,
};