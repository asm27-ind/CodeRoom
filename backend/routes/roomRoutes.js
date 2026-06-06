const express = require('express');
const router = express.Router();

const {roomRateLimiter} = require('../middlewares/rateLimiter')
const { createRoom, deleteRoom, getMyRooms } = require('../controllers/roomController');
const { protect } = require('../middlewares/authMiddleware');

router.post('/create', roomRateLimiter, protect, createRoom);
router.get('/my-rooms', protect, getMyRooms);
router.delete('/delete/:id', roomRateLimiter, protect, deleteRoom);

module.exports = router;