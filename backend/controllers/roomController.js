const Room = require('../models/Room');

const generateRoomId = () => {
    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let roomId = '';
    for (let i = 0; i < 10; i++) {
        roomId += characters.charAt(Math.floor(Math.random() * characters.length));
    }
    return roomId;
};

const createRoom = async (req, res) => {
    try {
        const { roomName } = req.body;
        if (!roomName) {
            return res.status(400).json({
                success: false,
                message: "Please provide a room name"
            })
        }
        let roomId = generateRoomId();
        // ensure roomId is unique
        let roomExists = await Room.findOne({ roomId });

        while (roomExists) {
            roomId = generateRoomId();
            roomExists = await Room.findOne({ roomId });
        }

        const room = await Room.create({
            roomId,
            roomName,
            interviewerId: req.user._id // provided by protect middleware
        });

        return res.status(201).json({
            success: true,
            data: room
        });

    }
    
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const getMyRooms = async (req, res) => {
    try {
        const rooms = await Room.find({
            interviewerId: req.user._id, isActive: true
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: rooms.length,
            data: rooms
        })
        
    }
    catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const deleteRoom = async (req, res) => {
    try {
        let { id } = req.params;
        //find the room
        let room = await Room.findById(id);
        if (!room) {
            return res.status(404).json({
                success: false,
                message: "Room not found"
            });
        }
        // check if the user is the owner of the room
        if (room.interviewerId.toString() !== req.user._id.toString()) {
            return res.status(401).json({
                success: false,
                message: "Not authorized to delete this room"
            });
        }
        await Room.findByIdAndDelete(id);
        return res.status(200).json({
            success: true,
            message: 'Interview room has been permanently deleted from the database'
        });
        
    }
    catch (error) {

        return res.status(500).json({
            success: false,
            message: error.message
        });
        
    }
};

module.exports = {
    createRoom,
    getMyRooms,
    deleteRoom
}