const { randomInt } = require('node:crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const requests = new Map();
const windowMs = 15 * 60 * 1000;
setInterval(() => {
  for (const [key, value] of requests) if (value.end <= Date.now()) requests.delete(key);
}, windowMs).unref();

exports.limit = (req, res, next) => {
  const key = req.ip + req.path;
  let bucket = requests.get(key);
  if (!bucket || bucket.end <= Date.now()) {
    bucket = { count: 0, end: Date.now() + windowMs };
    requests.set(key, bucket);
  }
  if (++bucket.count > 20) return res.status(429).json({ message: 'Too many requests. Try again in 15 minutes.' });
  const email = req.body?.email;
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email.trim())) {
    return res.status(400).json({ message: 'Enter a valid registered email address.' });
  }
  req.resetEmail = email.trim().toLowerCase();
  next();
};

exports.send = async (req, res) => {
  const { RESEND_API_KEY, RESET_EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !RESET_EMAIL_FROM) {
    return res.status(503).json({ message: 'Password recovery email is not configured. Contact the administrator.' });
  }
  const email = req.resetEmail;
  const code = String(randomInt(100000, 1000000));
  try {
    const resetHash = await bcrypt.hash(code, 10);
    const account = await User.findOneAndUpdate({
      email, $or: [{ resetSent: null }, { resetSent: { $lte: new Date(Date.now() - 60000) } }],
    }, { $set: { resetHash, resetAttempts: 5, resetSent: new Date(), resetExpires: new Date(Date.now() + 600000) } })
      .select('_id');
    // Keep the response independent of registration and mail provider latency.
    res.json({ message: 'If this email is registered, check your inbox for a six-digit code. It expires in 10 minutes.' });
    if (!account) return;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: RESET_EMAIL_FROM, to: [email], subject: 'PoshanAI password reset',
          text: 'Your PoshanAI verification code is ' + code + '. It expires in 10 minutes. Never share this code. If you did not request a reset, ignore this email.',
        }),
      });
      if (!response.ok) throw new Error('Mail rejected');
    } catch {
      console.error('Password reset email delivery failed. Check Resend configuration and delivery logs.');
      await User.updateOne({ _id: account._id, resetHash }, { $unset: { resetHash: 1, resetExpires: 1, resetAttempts: 1 } });
    }
  } catch {
    if (!res.headersSent) res.status(503).json({ message: 'Password recovery is temporarily unavailable.' });
  }
};

exports.reset = async (req, res) => {
  const { code, password, confirmPassword } = req.body;
  const email = req.resetEmail;
  const invalid = () => res.status(400).json({ message: 'Invalid or expired code. Try again or request a new code.' });
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid();
  if (typeof password !== 'string' || password.trim().length < 8 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: 'Use at least 8 characters and at most 72 bytes.' });
  }
  if (password !== confirmPassword) return res.status(400).json({ message: 'Passwords do not match.' });
  try {
    const account = await User.findOneAndUpdate({
      email, resetExpires: { $gt: new Date() }, resetAttempts: { $gt: 0 },
    }, { $inc: { resetAttempts: -1 } }).select('_id +resetHash');
    if (!account?.resetHash || !(await bcrypt.compare(code, account.resetHash))) return invalid();
    const hash = await bcrypt.hash(password, 10);
    const result = await User.updateOne({
      _id: account._id, email, resetHash: account.resetHash, resetExpires: { $gt: new Date() },
    }, {
      $set: { password: hash }, $inc: { sessionVersion: 1 },
      $unset: { resetHash: 1, resetExpires: 1, resetAttempts: 1, resetSent: 1 },
    });
    if (!result.modifiedCount) return invalid();
    res.json({ message: 'Password updated. Sign in with your new password.' });
  } catch {
    res.status(503).json({ message: 'Could not reset password. Try again.' });
  }
};
