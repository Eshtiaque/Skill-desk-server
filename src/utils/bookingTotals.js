const PAID_STATUSES = new Set(['paid', 'approved', 'completed']);

const isPaidBooking = (booking) =>
  typeof booking.status === 'string' &&
  PAID_STATUSES.has(booking.status.toLowerCase());

const getBookingAmount = (booking) => {
  const amount = booking.amount;
  if (amount !== undefined && amount !== null && amount !== '') {
    const numericAmount = Number(amount);
    if (Number.isFinite(numericAmount)) {
      return numericAmount;
    }
  }

  const workshopPrice = booking.workshop && booking.workshop.price;
  const numericWorkshopPrice = Number(workshopPrice);
  return Number.isFinite(numericWorkshopPrice) ? numericWorkshopPrice : 0;
};

const sumPaidBookingAmounts = (bookings) =>
  bookings.reduce(
    (total, booking) => total + (isPaidBooking(booking) ? getBookingAmount(booking) : 0),
    0
  );

module.exports = { sumPaidBookingAmounts };
