const jwt = require('jsonwebtoken');
const { users } = require('../models/store');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Missing or invalid Authorization header' });
  }
  try {
    const decoded = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET || 'dev-secret');
    const user = users.get(decoded.userId);
    if (!user) return res.status(401).json({ error: 'Unauthorized', message: 'User not found' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized', message: err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token' });
  }
}
module.exports = { authenticate };
