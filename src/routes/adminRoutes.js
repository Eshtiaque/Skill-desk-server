const express = require('express');
const {
  getAllUsers,
  updateUserRole,
  toggleBlockUser,
  getAllPayments,
  getAdminStats,
} = require('../controllers/adminController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.use(verifyJWT, verifyRole('admin'));

router.get('/users', getAllUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/block', toggleBlockUser);
router.get('/payments', getAllPayments);
router.get('/stats', getAdminStats);

module.exports = router;