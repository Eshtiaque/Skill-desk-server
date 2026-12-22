const express = require('express');
const {
  createBooking,
  getMyBookings,
  getInstructorBookings,
  updateBookingStatus,
  deleteBooking,
} = require('../controllers/bookingController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', verifyJWT, verifyRole('student'), createBooking);
router.get('/mine', verifyJWT, verifyRole('student'), getMyBookings);
router.get('/instructor', verifyJWT, verifyRole('instructor', 'admin'), getInstructorBookings);
router.patch('/:id/status', verifyJWT, verifyRole('instructor', 'admin'), updateBookingStatus);
router.delete('/:id', verifyJWT, deleteBooking);

module.exports = router;