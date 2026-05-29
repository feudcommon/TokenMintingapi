const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
const { tokens, balances, transfers, users } = require('../models/store');
const { validate } = require('../utils/validate');
const router = express.Router();
router.use(authenticate);

const balanceKey = (userId, tokenId) => `${userId}:${tokenId}`;
function getBalance(userId, tokenId) { return balances.get(balanceKey(userId, tokenId)) || BigInt(0); }
function setBalance(userId, tokenId, amount) { balances.set(balanceKey(userId, tokenId), amount); }
function tokenToJSON(t) { return { ...t, totalSupply: t.totalSupply.toString(), circulatingSupply: t.circulatingSupply.toString() }; }

router.post('/', (req, res) => {
  const errors = validate(req.body, {
    name:          { required: true, type: 'string', minLength: 1, maxLength: 64 },
    symbol:        { required: true, type: 'string', minLength: 1, maxLength: 10, pattern: /^[A-Z0-9]+$/, patternMsg: 'symbol must be uppercase letters/numbers only' },
    initialSupply: { required: true, type: 'number', min: 1 },
    decimals:      { type: 'number', min: 0, max: 18 },
  });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const { name, symbol, initialSupply, decimals = 18, metadata = {} } = req.body;
  for (const t of tokens.values()) {
    if (t.symbol === symbol) return res.status(409).json({ error: 'Conflict', message: `Symbol '${symbol}' already in use` });
  }
  const now = new Date().toISOString();
  const supply = BigInt(Math.floor(initialSupply));
  const token = { id: uuidv4(), name, symbol, decimals, totalSupply: supply, circulatingSupply: supply, ownerId: req.user.id, metadata: typeof metadata === 'object' ? metadata : {}, createdAt: now, updatedAt: now };
  tokens.set(token.id, token);
  setBalance(req.user.id, token.id, supply);
  transfers.push({ id: uuidv4(), tokenId: token.id, from: null, to: req.user.id, amount: supply.toString(), type: 'mint', timestamp: now });
  res.status(201).json({ message: 'Token minted successfully', token: tokenToJSON(token) });
});

router.get('/', (req, res) => {
  let all = Array.from(tokens.values());
  if (req.query.owner === 'me') all = all.filter(t => t.ownerId === req.user.id);
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  res.json({ data: all.slice((page-1)*limit, page*limit).map(tokenToJSON), pagination: { page, limit, total: all.length, pages: Math.ceil(all.length/limit) } });
});

router.get('/:id', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  res.json({ token: tokenToJSON(token) });
});

router.post('/:id/mint', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  if (token.ownerId !== req.user.id) return res.status(403).json({ error: 'Forbidden', message: 'Only the token owner can mint' });
  const errors = validate(req.body, { amount: { required: true, type: 'number', min: 1 } });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const amount = BigInt(Math.floor(req.body.amount));
  const now = new Date().toISOString();
  token.totalSupply += amount; token.circulatingSupply += amount; token.updatedAt = now;
  setBalance(req.user.id, token.id, getBalance(req.user.id, token.id) + amount);
  transfers.push({ id: uuidv4(), tokenId: token.id, from: null, to: req.user.id, amount: amount.toString(), type: 'mint', timestamp: now });
  res.json({ message: `Minted ${amount} additional ${token.symbol}`, token: tokenToJSON(token) });
});

router.post('/:id/burn', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  const errors = validate(req.body, { amount: { required: true, type: 'number', min: 1 } });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const amount = BigInt(Math.floor(req.body.amount));
  const current = getBalance(req.user.id, token.id);
  if (current < amount) return res.status(400).json({ error: 'Insufficient Balance', message: `Have ${current}, tried to burn ${amount}` });
  const now = new Date().toISOString();
  setBalance(req.user.id, token.id, current - amount);
  token.circulatingSupply -= amount; token.updatedAt = now;
  transfers.push({ id: uuidv4(), tokenId: token.id, from: req.user.id, to: null, amount: amount.toString(), type: 'burn', timestamp: now });
  res.json({ message: `Burned ${amount} ${token.symbol}`, token: tokenToJSON(token) });
});

router.post('/:id/transfer', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  const errors = validate(req.body, { toUserId: { required: true, type: 'string' }, amount: { required: true, type: 'number', min: 1 } });
  if (errors.length) return res.status(400).json({ error: 'Validation failed', errors });
  const { toUserId, amount: rawAmount } = req.body;
  const amount = BigInt(Math.floor(rawAmount));
  if (toUserId === req.user.id) return res.status(400).json({ error: 'Bad Request', message: 'Cannot transfer to yourself' });
  if (!users.has(toUserId)) return res.status(404).json({ error: 'Not Found', message: 'Recipient user not found' });
  const senderBalance = getBalance(req.user.id, token.id);
  if (senderBalance < amount) return res.status(400).json({ error: 'Insufficient Balance', message: `Have ${senderBalance}, tried to transfer ${amount}` });
  const now = new Date().toISOString();
  setBalance(req.user.id, token.id, senderBalance - amount);
  setBalance(toUserId, token.id, getBalance(toUserId, token.id) + amount);
  const tx = { id: uuidv4(), tokenId: token.id, from: req.user.id, to: toUserId, amount: amount.toString(), type: 'transfer', timestamp: now };
  transfers.push(tx);
  res.json({ message: `Transferred ${amount} ${token.symbol} to ${toUserId}`, transaction: tx });
});

router.get('/:id/balance', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  res.json({ tokenId: token.id, symbol: token.symbol, userId: req.user.id, balance: getBalance(req.user.id, token.id).toString() });
});

router.get('/:id/transfers', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const history = transfers.filter(t => t.tokenId === token.id && (t.from === req.user.id || t.to === req.user.id)).reverse();
  res.json({ data: history.slice((page-1)*limit, page*limit), pagination: { page, limit, total: history.length, pages: Math.ceil(history.length/limit) } });
});

router.delete('/:id', (req, res) => {
  const token = tokens.get(req.params.id);
  if (!token) return res.status(404).json({ error: 'Not Found', message: 'Token not found' });
  if (token.ownerId !== req.user.id) return res.status(403).json({ error: 'Forbidden', message: 'Only the owner can delete' });
  if (token.circulatingSupply > BigInt(0)) return res.status(400).json({ error: 'Bad Request', message: `Burn all supply first. Current: ${token.circulatingSupply}` });
  tokens.delete(token.id);
  res.json({ message: `Token '${token.symbol}' retired and deleted` });
});

module.exports = router;
