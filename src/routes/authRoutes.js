const express = require('express');
const { syncUser, getMe } = require('../controllers/authController');
const { verifyJWT } = require('../middleware/auth');

const router = express.Router();

router.post('/sync', syncUser);
router.get('/me', verifyJWT, getMe);

module.exports = router;