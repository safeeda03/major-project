const express = require('express');
const router = express.Router();
const recovery = require('../controllers/passwordRecovery');
router.post('/forgot-password', recovery.limit, recovery.send);
router.post('/reset-password', recovery.limit, recovery.reset);
const { login, logout, register } = require('../controllers/authController');

// Login route
router.post('/login', login);

// Logout route
router.post('/logout', logout);

// Register route
router.post('/register', register);

module.exports = router;
