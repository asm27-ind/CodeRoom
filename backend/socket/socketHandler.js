const activeRoomSessions = new Map();

const initializeSocketEngine = (io) => {
  io.on("connection", (socket) => {
    console.log(
      `Connection pipe established with unique socket id: ${socket.id}`,
    );

    // flow 1: Room registration and User presence tracking
    socket.on("join-room", ({ roomId, name, role }) => {
      if (!activeRoomSessions.has(roomId)) {
        if (role !== "interviewer") {
          socket.emit(
            "error-message",
            "Interviewer has not started this session yet. Please wait.",
          );
          return;
        }
        activeRoomSessions.set(roomId, new Map());
      }

      socket.join(roomId);

      // Default tracking includes initial media states as true
      activeRoomSessions.get(roomId).set(socket.id, {
        socketId: socket.id,
        name,
        role,
        micActive: true,
        camActive: true,
      });

      socket.to(roomId).emit("user-joined", {
        socketId: socket.id,
        name,
        role,
      });

      const currentActiveUsersList = Array.from(
        activeRoomSessions.get(roomId).values(),
      );

      io.to(roomId).emit("presence-update", currentActiveUsersList);
    });

    // Approval Flow: Candidate requests to join
    socket.on("candidate-request-join", ({ roomId, name }) => {
      if (!activeRoomSessions.has(roomId)) {
        socket.emit("join-rejected", "Interviewer has not started this session yet. Please wait.");
        return;
      }
      
      const roomUsers = activeRoomSessions.get(roomId);
      let interviewerFound = false;
      
      for (const [id, user] of roomUsers.entries()) {
        if (user.role === "interviewer") {
          io.to(id).emit("candidate-join-request", {
            candidateSocketId: socket.id,
            name: name
          });
          interviewerFound = true;
        }
      }
      
      if (!interviewerFound) {
        socket.emit("join-rejected", "Interviewer is not currently in the room.");
      }
    });

    socket.on("approve-join", ({ candidateSocketId }) => {
      io.to(candidateSocketId).emit("join-approved");
    });

    socket.on("reject-join", ({ candidateSocketId }) => {
      io.to(candidateSocketId).emit("join-rejected", "Your request to join was declined by the interviewer.");
    });

    // Direct synchronization forwarder
    socket.on("sync-code", ({ targetSocketId, code, language }) => {
      io.to(targetSocketId).emit("code-update", code);
      io.to(targetSocketId).emit("language-update", language);
    });

    // flow 2: Code Updation
    socket.on("code-change", ({ roomId, code }) => {
      socket.to(roomId).emit("code-update", code);
    });

    // flow 2.5: Language Synchronization
    socket.on("language-change", ({ roomId, language, code }) => {
      socket.to(roomId).emit("language-update", language);
      socket.to(roomId).emit("code-update", code);
    });

    // 🎙️ flow 2.6: Media Toggle Sync (Syncing Mic/Cam state instantly across sidebar)
    socket.on("media-toggle", ({ roomId, mediaType, isActive }) => {
      if (
        activeRoomSessions.has(roomId) &&
        activeRoomSessions.get(roomId).has(socket.id)
      ) {
        const userSession = activeRoomSessions.get(roomId).get(socket.id);

        // Dynamic state update based on media type toggled
        if (mediaType === "audio") userSession.micActive = isActive;
        if (mediaType === "video") userSession.camActive = isActive;

        const updatedUsersList = Array.from(
          activeRoomSessions.get(roomId).values(),
        );
        io.to(roomId).emit("presence-update", updatedUsersList);
      }
    });

    // flow 3: Signaling tunnel
    // offer
    socket.on("webrtc-offer", ({ targetSocketId, offer }) => {
      io.to(targetSocketId).emit("webrtc-offer", {
        senderSocketId: socket.id,
        offer,
      });
    });

    // answer
    socket.on("webrtc-answer", ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit("webrtc-answer", {
        senderSocketId: socket.id,
        answer,
      });
    });

    // ICE Candidates
    socket.on("ice-candidate", ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit("ice-candidate", {
        senderSocketId: socket.id,
        candidate,
      });
    });

    // flow 4: Session forced termination
    socket.on("end-room", ({ roomId }) => {
      console.log(
        `Session tracking loop for room ${roomId} killed by command sequence.`,
      );
      socket.to(roomId).emit("room-ended");
      activeRoomSessions.delete(roomId);
    });

    // flow 5: Connection disconnect
    socket.on("disconnecting", () => {
      for (const roomId of socket.rooms) {
        if (activeRoomSessions.has(roomId)) {
          activeRoomSessions.get(roomId).delete(socket.id);

          const remainingActiveUsersList = Array.from(
            activeRoomSessions.get(roomId).values(),
          );

          io.to(roomId).emit("presence-update", remainingActiveUsersList);

          if (activeRoomSessions.get(roomId).size === 0) {
            activeRoomSessions.delete(roomId);
          }
        }
      }
    });

    socket.on("disconnect", () => {
      console.log(
        `Connection line cleanly dropped for socket instance: ${socket.id}`,
      );
    });
  });
};

module.exports = initializeSocketEngine;
