const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        try {
            token = req.headers.authorization.split(' ')[1];

            // decode token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            // get user from the token

            req.user = await User.findById(decoded.id);

            return next();
        }
        catch (error) {
            return res.status(401).json({
                success: false,
                message: "Not authorized, token failed"

            })
        }
    }
    if (!token) {
        return res
            .status(401)
            .json({
                success: false,
                message: "Not authorized, no token found",
            });
    }
};
module.exports = { protect };
