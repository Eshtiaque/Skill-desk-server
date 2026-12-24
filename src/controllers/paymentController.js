const mongoose = require('mongoose');
const Stripe = require('stripe');
const Booking = require('../models/Booking');
const Workshop = require('../models/Workshop');

let stripe;

const getStripe = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    const error = new Error('Stripe payments are not configured');
    error.statusCode = 503;
    throw error;
  }

  if (!stripe) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  }

  return stripe;
};

const isPaid = (status) => ['Paid', 'Approved', 'Completed'].includes(status);

const isBookingOwner = (booking, user) =>
  String(booking.student) === String(user._id);

const createCheckoutSession = async (req, res) => {
  try {
    const { bookingId } = req.body;
    if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Valid bookingId is required' });
    }

    const booking = await Booking.findById(bookingId).populate('workshop');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (!isBookingOwner(booking, req.user)) {
      return res.status(403).json({ success: false, message: 'Unauthorized booking access' });
    }

    if (isPaid(booking.status)) {
      return res.status(400).json({ success: false, message: 'Booking is already paid' });
    }

    if (booking.status !== 'Pending') {
      return res.status(400).json({ success: false, message: 'Booking is not eligible for payment' });
    }

    const workshop = booking.workshop;
    if (!workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    const amount = Number(booking.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ success: false, message: 'Booking amount is invalid' });
    }

    if (amount === 0) {
      const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, status: 'Pending' },
        { $set: { status: 'Paid', tranId: 'free', paidAt: new Date() } },
        { new: true, runValidators: true }
      );

      if (!updatedBooking) {
        return res.status(409).json({ success: false, message: 'Booking status has changed' });
      }

      await Workshop.findByIdAndUpdate(workshop._id, { $inc: { availableSeats: -1 } });
      return res.json({
        success: true,
        free: true,
        message: 'Enrolled successfully for free!',
        data: updatedBooking,
      });
    }

    const unitAmount = Math.round(amount * 100);
    if (!Number.isSafeInteger(unitAmount) || unitAmount < 1) {
      return res.status(400).json({ success: false, message: 'Booking amount is invalid' });
    }

    const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      ...(req.user.email ? { customer_email: req.user.email } : {}),
      line_items: [
        {
          price_data: {
            currency: 'bdt',
            product_data: {
              name: workshop.title,
              description: workshop.category || 'SkillDesk Workshop',
            },
            unit_amount: unitAmount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        bookingId: String(booking._id),
        workshopId: String(workshop._id),
      },
      success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&bookingId=${booking._id}`,
      cancel_url: `${clientUrl}/payment/cancel?bookingId=${booking._id}`,
    });

    return res.json({ success: true, url: session.url, sessionId: session.id });
  } catch (error) {
    console.error('Stripe session error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Payment initiation failed',
    });
  }
};

const verifyPayment = async (req, res) => {
  try {
    const { sessionId, bookingId } = req.body;
    if (
      typeof sessionId !== 'string' ||
      !sessionId ||
      !bookingId ||
      !mongoose.Types.ObjectId.isValid(bookingId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid sessionId and bookingId are required',
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (!isBookingOwner(booking, req.user)) {
      return res.status(403).json({ success: false, message: 'Unauthorized booking access' });
    }

    if (isPaid(booking.status)) {
      return res.json({ success: true, message: 'Payment already verified', data: booking });
    }

    if (booking.status !== 'Pending') {
      return res.status(400).json({ success: false, message: 'Booking is not eligible for payment' });
    }

    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    const expectedAmount = Math.round(Number(booking.amount) * 100);
    if (
      session.payment_status !== 'paid' ||
      session.mode !== 'payment' ||
      session.metadata?.bookingId !== String(booking._id) ||
      session.metadata?.workshopId !== String(booking.workshop) ||
      session.currency !== 'bdt' ||
      session.amount_total !== expectedAmount
    ) {
      return res.status(400).json({ success: false, message: 'Payment does not match this booking' });
    }

    const transactionId = String(session.payment_intent || session.id);
    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'Pending' },
      { $set: { status: 'Paid', tranId: transactionId, paidAt: new Date() } },
      { new: true, runValidators: true }
    );

    if (!updatedBooking) {
      const latestBooking = await Booking.findById(booking._id);
      if (latestBooking && isPaid(latestBooking.status)) {
        return res.json({
          success: true,
          message: 'Payment already verified',
          data: latestBooking,
        });
      }
      return res.status(409).json({ success: false, message: 'Booking status has changed' });
    }

    await Workshop.findByIdAndUpdate(booking.workshop, { $inc: { availableSeats: -1 } });

    return res.json({
      success: true,
      message: 'Payment verified successfully',
      data: updatedBooking,
    });
  } catch (error) {
    console.error('Payment verify error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Payment verification failed',
    });
  }
};

module.exports = { createCheckoutSession, verifyPayment };
