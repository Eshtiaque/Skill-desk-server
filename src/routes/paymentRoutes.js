const express = require('express');
const {
  createCheckoutSession,
  verifyPayment,
} = require('../controllers/paymentController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/create-checkout-session',
  verifyJWT,
  verifyRole('student'),
  createCheckoutSession
);
router.post('/verify', verifyJWT, verifyRole('student'), verifyPayment);

module.exports = router;
