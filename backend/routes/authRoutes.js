const express = require('express');
const router = express.Router();
const { authenticate, authenticateProfile, requireRoles } = require('../middleware/auth');
const profiles = require('../controllers/otherBeneficiary');
const workerOnly = [authenticate, requireRoles('worker')];
const selfOnly = [authenticateProfile, requireRoles('other_beneficiary')];
router.post('/notifications', workerOnly, profiles.notify);
router.get('/profile/dashboard', selfOnly, profiles.dashboard);
router.post('/profile/follow-up', selfOnly, profiles.requestFollowUp);
router.patch('/applications/:id/review', workerOnly, profiles.reviewFollowUp);
router.patch('/notifications/:id/read', selfOnly, profiles.markRead);
router.get('/applications/:id/visits', workerOnly, profiles.history);
router.post('/applications/:id/visits', workerOnly, profiles.history);
router.get('/applications', authenticate, requireRoles('worker'), profiles.list);
router.patch('/applications/:id/approve', authenticate, requireRoles('worker'), profiles.approve);
router.get('/profile', authenticateProfile, requireRoles('other_beneficiary'), profiles.read);
router.put('/profile', authenticateProfile, requireRoles('other_beneficiary'), profiles.save);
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
