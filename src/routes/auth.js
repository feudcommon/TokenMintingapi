const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { users } = require('../models/store');
const { validate } = require('../utils/validate');
const { authenticate } = require('../middleware/auth');
const router = express.Router();

router.post('/register', async (req, res) => {
  const errors = validate(req.body, {
    username: { required: true, type: 'string', minLength: 3, maxLength: 32, pattern: /^[a-zA-Z0-9_]+$/, patternMsg: 'username may only contain letters, numbers, underscores' },
    email:    { required: true, type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMsg: 'email is invalid' },
    password: { required: true, type: 'string', minLength: 8 },
  });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const { username, email, password } = req.body;
  for (const u of users.values()) {
    if (u.email === email)       return res.status(409).json({ error: 'Conflict', message: 'Email already registered' });
    if (u.username === username) return res.status(409).json({ error: 'Conflict', message: 'Username already taken' });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = { id: uuidv4(), username, email, passwordHash, createdAt: new Date().toISOString() };
  users.set(user.id, user);
  res.status(201).json({ message: 'Account created successfully', user: { id: user.id, username: user.username, email: user.email, createdAt: user.createdAt } });
});

router.post('/login', async (req, res) => {
  const errors = validate(req.body, {
    email:    { required: true, type: 'string' },
    password: { required: true, type: 'string' },
  });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const { email, password } = req.body;
  let user;
  for (const u of users.values()) { if (u.email === email) { user = u; break; } }
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Invalid email or password' });
  }
  const token = jwt.sign({ userId: user.id, username: user.username }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
  res.json({ message: 'Login successful', token, user: { id: user.id, username: user.username, email: user.email } });
});

router.get('/me', authenticate, (req, res) => {
  const { passwordHash, ...safe } = req.user;
  res.json({ user: safe });
});

module.exports = router;
