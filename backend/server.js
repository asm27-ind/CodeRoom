const express = require("express");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/authRoutes");
const roomRoutes = require("./routes/roomRoutes");

const connectDB = require("./config/db");

// Socket.io setup
const http = require("http");
const { Server } = require("socket.io"); // Server class from socket.io
const initializeSocketEngine = require("./socket/socketHandler"); // Importing dynamic socket separator

// app instance
const app = express();

// Creating an HTTP Server using Express App instance to handle both http and websoket traffic
const server = http.createServer(app);

// Middlewares
app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json());

// Intinializing Socket.io server on top of HTTP Server With CORS compliance
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL,
    methods: ["GET", "POST"],
  },
});

connectDB();

app.use("/health", (req, res) => {
  res.status(200).json({ status: "online", message: "Server is running" });
});

// Endpoints mapping
app.use("/api/auth", authRoutes);
app.use("/api/rooms", roomRoutes);

// Socket.io connection handling invocation
initializeSocketEngine(io);

const PORT = process.env.PORT || 5000;

// Changed from app.listen to server.listen to bridge WebSockets traffic
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
