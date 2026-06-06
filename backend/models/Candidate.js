const mongoose = require('mongoose');

const CandidateSchema = new mongoose.Schema({
    candidateName: {
        type: String,
        required: true,
        trim:true
    },
    roomId : {
        type: String,
        required: true,
    },
    socketId: {
        type: String,
        required: true,
    }
}, { timestamps: true });

module.exports = mongoose.model('Candidate', CandidateSchema);