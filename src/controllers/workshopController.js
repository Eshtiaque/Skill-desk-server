const mongoose = require('mongoose');
const Workshop = require('../models/Workshop');

const isValidNumber = (value, minimum) =>
  (typeof value === 'number' ||
    (typeof value === 'string' && value.trim() !== '')) &&
  Number.isFinite(Number(value)) &&
  Number(value) >= minimum;

const validateWorkshopFields = ({ title, description, category, date, price, totalSeats }) => {
  if (typeof title !== 'string' || !title.trim()) {
    return 'title is required';
  }
  if (typeof description !== 'string' || !description.trim()) {
    return 'description is required';
  }
  if (typeof category !== 'string' || !category.trim()) {
    return 'category is required';
  }
  if (date === undefined || date === null || date === '' || !Number.isFinite(new Date(date).getTime())) {
    return 'A valid date is required';
  }
  if (!isValidNumber(price, 0)) {
    return 'price must be a number greater than or equal to 0';
  }
  if (!isValidNumber(totalSeats, 1)) {
    return 'totalSeats must be a number greater than or equal to 1';
  }

  return null;
};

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
    const { title, description, category, thumbnail, price, date, totalSeats } = req.body || {};
    const validationError = validateWorkshopFields({
      title,
      description,
      category,
      date,
      price,
      totalSeats,
    });
    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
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

    const loggedInUserId = req.user._id || req.user.id;
    const isOwner =
      loggedInUserId &&
      String(workshop.instructor) === String(loggedInUserId);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only update your own workshops',
      });
    }

    const fields = req.body || {};
    const nextFields = {
      title: fields.title === undefined ? workshop.title : fields.title,
      description: fields.description === undefined ? workshop.description : fields.description,
      category: fields.category === undefined ? workshop.category : fields.category,
      date: fields.date === undefined ? workshop.date : fields.date,
      price: fields.price === undefined ? workshop.price : fields.price,
      totalSeats: fields.totalSeats === undefined ? workshop.totalSeats : fields.totalSeats,
    };
    const validationError = validateWorkshopFields(nextFields);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const nextAvailableSeats =
      fields.availableSeats === undefined ? workshop.availableSeats : fields.availableSeats;
    if (!isValidNumber(nextAvailableSeats, 0)) {
      return res.status(400).json({
        success: false,
        message: 'availableSeats must be a number greater than or equal to 0',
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
      if (fields[field] !== undefined) {
        workshop[field] = fields[field];
      }
    });

    workshop.title = nextFields.title.trim();
    workshop.description = nextFields.description.trim();
    workshop.category = nextFields.category.trim();
    workshop.date = new Date(nextFields.date);
    workshop.price = Number(nextFields.price);
    workshop.totalSeats = Number(nextFields.totalSeats);
    workshop.availableSeats = Number(nextAvailableSeats);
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

    const loggedInUserId = req.user._id || req.user.id;
    const isOwner =
      loggedInUserId &&
      String(workshop.instructor) === String(loggedInUserId);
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