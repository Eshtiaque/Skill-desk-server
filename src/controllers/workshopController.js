const mongoose = require('mongoose');
const Workshop = require('../models/Workshop');

const getWorkshops = async (req, res) => {
  try {
    const {
      search = '',
      category = '',
      sort = 'newest',
      page = 1,
      limit = 6,
    } = req.query;

    const query = {};

    if (search.trim()) {
      query.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    if (category.trim() && category !== 'All') {
      query.category = category.trim();
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'price_asc') sortOption = { price: 1 };
    if (sort === 'price_desc') sortOption = { price: -1 };
    if (sort === 'date_asc') sortOption = { date: 1 };

    const pageNum = Math.max(Number(page) || 1, 1);
    const limitNum = Math.max(Number(limit) || 6, 1);
    const skip = (pageNum - 1) * limitNum;

    const [workshops, total] = await Promise.all([
      Workshop.find(query)
        .populate('instructor', 'name email photoURL')
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum),
      Workshop.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      data: workshops,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getWorkshopById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid workshop ID' });
    }

    const workshop = await Workshop.findById(req.params.id).populate(
      'instructor',
      'name email photoURL'
    );

    if (!workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    return res.status(200).json({ success: true, data: workshop });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const getMyWorkshops = async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { instructor: req.user._id };
    const workshops = await Workshop.find(filter)
      .populate('instructor', 'name email')
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, data: workshops });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const createWorkshop = async (req, res) => {
  try {
    const { title, description, category, thumbnail, price, date, totalSeats } = req.body;

    if (!title || !description || !category || price === undefined || !date || !totalSeats) {
      return res.status(400).json({
        success: false,
        message: 'All required fields must be provided',
      });
    }

    if (Number(price) < 0 || Number(totalSeats) < 1) {
      return res.status(400).json({
        success: false,
        message: 'Price must be 0 or more and totalSeats must be at least 1',
      });
    }

    const workshop = await Workshop.create({
      title: title.trim(),
      description: description.trim(),
      category: category.trim(),
      thumbnail: thumbnail || '',
      price: Number(price),
      date: new Date(date),
      totalSeats: Number(totalSeats),
      availableSeats: Number(totalSeats),
      instructor: req.user._id,
    });

    return res.status(201).json({ success: true, data: workshop });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const updateWorkshop = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid workshop ID' });
    }

    const workshop = await Workshop.findById(req.params.id);
    if (!workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    const isOwner = workshop.instructor.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only update your own workshops',
      });
    }

    const allowedFields = [
      'title',
      'description',
      'category',
      'thumbnail',
      'price',
      'date',
      'totalSeats',
      'availableSeats',
    ];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        workshop[field] = req.body[field];
      }
    });

    if (
      Number(workshop.price) < 0 ||
      Number(workshop.totalSeats) < 1 ||
      Number(workshop.availableSeats) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid price or seat count',
      });
    }

    await workshop.save();
    return res.status(200).json({ success: true, data: workshop });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const deleteWorkshop = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid workshop ID' });
    }

    const workshop = await Workshop.findById(req.params.id);
    if (!workshop) {
      return res.status(404).json({ success: false, message: 'Workshop not found' });
    }

    const isOwner = workshop.instructor.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only delete your own workshops',
      });
    }

    await workshop.deleteOne();
    return res.status(200).json({ success: true, message: 'Workshop deleted successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getWorkshops,
  getWorkshopById,
  getMyWorkshops,
  createWorkshop,
  updateWorkshop,
  deleteWorkshop,
};