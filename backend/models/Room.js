const mongoose = require('mongoose');

const RoomSchema = new mongoose.Schema({
    roomId: {
        type: String,
        required: true,
        unique: true,
        trim:true
    },
    roomName: {
        type: String,
        required: [true, "Please add a room name"],
        trim:true
    },
    interviewerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    isActive: {
        type: Boolean,
        default: true // set false when the interview is completed
    }
},{timestamps:true});

module.exports = mongoose.model('Room', RoomSchema);