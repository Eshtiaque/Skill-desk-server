const express = require('express');
const {
  getWorkshops,
  getWorkshopById,
  getMyWorkshops,
  createWorkshop,
  updateWorkshop,
  deleteWorkshop,
} = require('../controllers/workshopController');
const { verifyJWT, verifyRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', getWorkshops);
router.get('/mine', verifyJWT, verifyRole('instructor', 'admin'), getMyWorkshops);
router.get('/:id', getWorkshopById);

router.post('/', verifyJWT, verifyRole('instructor', 'admin'), createWorkshop);
router.patch('/:id', verifyJWT, verifyRole('instructor', 'admin'), updateWorkshop);
router.delete('/:id', verifyJWT, verifyRole('instructor', 'admin'), deleteWorkshop);

module.exports = router;