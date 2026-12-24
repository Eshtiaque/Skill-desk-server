const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const getNonEmptyName = (...values) =>
  values.find((value) => typeof value === 'string' && value.trim())?.trim();

const getFirebaseTokenName = (body) => {
  const firebaseToken = body.firebaseToken || body.idToken || body.firebaseIdToken;
  if (typeof firebaseToken !== 'string') {
    return null;
  }

  // The token supplies display-name data only; it is not used to authenticate the request.
  const claims = jwt.decode(firebaseToken);
  if (!claims || typeof claims !== 'object') {
    return null;
  }

  return getNonEmptyName(claims.name, claims.displayName, claims.fullName);
};

const syncUser = async (req, res) => {
  try {
    const body = req.body || {};
    const { email, photoURL } = body;

    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A non-empty email is required',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const providedName =
      getNonEmptyName(body.name, body.displayName, body.fullName) ||
      getFirebaseTokenName(body);
    const emailPrefix = normalizedEmail.split('@')[0].trim();
    const resolvedName = providedName || emailPrefix || 'SkillDesk User';
    let user = await User.findOne({ email: normalizedEmail });

    if (user && user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been blocked by admin',
      });
    }

    if (!user) {
      user = await User.create({
        name: resolvedName,
        email: normalizedEmail,
        photoURL: photoURL || '',
        role: 'student',
      });
    } else {
      let shouldSave = false;
      const currentName = typeof user.name === 'string' ? user.name.trim() : '';

      if ((!currentName || currentName === 'SkillDesk User') && resolvedName !== currentName) {
        user.name = resolvedName;
        shouldSave = true;
      }

      if (photoURL && user.photoURL !== photoURL) {
        user.photoURL = photoURL;
        shouldSave = true;
      }

      if (shouldSave) {
        await user.save();
      }
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        photoURL: user.photoURL,
        role: user.role,
        isBlocked: user.isBlocked,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Authentication failed',
    });
  }
};

const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
};

module.exports = { syncUser, getMe };