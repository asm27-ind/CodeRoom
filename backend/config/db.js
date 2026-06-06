const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const connection_ = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${connection_.connection.host}`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
