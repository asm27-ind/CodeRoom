import { useState, useEffect, useRef, useContext, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { AuthContext } from '../context/AuthContext';

const defaultTemplates = {
    javascript: '// Welcome to codeRoom\nfunction solve() {\n  console.log("Hello World");\n}\nsolve();',
    cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello World" << endl;\n    return 0;\n}',
    java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello World");\n    }\n}',
    python: '# Welcome to codeRoom\ndef solve():\n    print("Hello World")\n\nsolve()'
};

const rtcConfig = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

const Room = () => {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { user, token } = useContext(AuthContext);

    // Derive authentication roles
    const isInterviewer = !!(token && user) && !location.state?.candidateName;
    const role = isInterviewer ? 'interviewer' : 'candidate';

    const [joinStatus, setJoinStatus] = useState(() => {
        if (isInterviewer) return 'approved';
        if (location.state?.candidateName) return 'requesting';
        return 'idle';
    });

    const [candidateName, setCandidateName] = useState('');
    const [nameState, setNameState] = useState(() => {
        return isInterviewer ? (user?.name || '') : (location.state?.candidateName || '');
    });
    const name = isInterviewer ? user?.name : nameState;

    const [usersList, setUsersList] = useState([]);
    const [language, setLanguage] = useState('javascript');
    const [code, setCode] = useState(defaultTemplates.javascript);
    const [errorMessage, setErrorMessage] = useState('');
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [hasRemoteStream, setHasRemoteStream] = useState(false);
    const [pendingRequests, setPendingRequests] = useState([]);

    // Hardware Device UI States
    const [isMicOn, setIsMicOn] = useState(true);
    const [isCamOn, setIsCamOn] = useState(true);

    const socketRef = useRef(null);
    const localStreamRef = useRef(null);
    const peerConnectionsRef = useRef(new Map());

    const localVideoRef = useRef(null);
    const remoteVideoRef = useRef(null);

    // Refs for synchronization and loop prevention
    const codeRef = useRef(code);
    const languageRef = useRef(language);
    const isSocketUpdateRef = useRef(false);

    useEffect(() => {
        codeRef.current = code;
    }, [code]);

    useEffect(() => {
        languageRef.current = language;
    }, [language]);

    // Helper: Create peer connection
    const createPeerConnection = useCallback((targetSocketId) => {
        if (peerConnectionsRef.current.has(targetSocketId)) {
            return peerConnectionsRef.current.get(targetSocketId);
        }

        const pc = new RTCPeerConnection(rtcConfig);

        localStreamRef.current.getTracks().forEach(track => {
            pc.addTrack(track, localStreamRef.current);
        });

        pc.onicecandidate = (event) => {
            if (event.candidate && socketRef.current) {
                socketRef.current.emit('ice-candidate', { targetSocketId, candidate: event.candidate });
            }
        };

        pc.ontrack = (event) => {
            if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = event.streams[0];
            }
            setHasRemoteStream(true);
        };

        peerConnectionsRef.current.set(targetSocketId, pc);
        return pc;
    }, []);

    // Helper: Cleanup connections
    const cleanupMediaAndConnections = useCallback(() => {
        if (socketRef.current) socketRef.current.disconnect();
        peerConnectionsRef.current.forEach(pc => pc.close());
        peerConnectionsRef.current.clear();
        setHasRemoteStream(false);
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
        }
    }, []);

    useEffect(() => {
        if (joinStatus === 'idle') return;
        let isCancelled = false;

        const startMediaAndSockets = async () => {
            try {
                const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
                const socketInstance = io(backendUrl);
                socketRef.current = socketInstance;

                // Approval events handling (available to candidate immediately)
                socketInstance.on('join-approved', () => {
                    if (isCancelled) return;
                    setJoinStatus('approved');
                });

                socketInstance.on('join-rejected', (reason) => {
                    setErrorMessage(reason || 'Your request to join was declined by the interviewer.');
                    setJoinStatus('rejected');
                    cleanupMediaAndConnections();
                });

                // Request phase
                if (joinStatus === 'requesting') {
                    socketInstance.emit('candidate-request-join', { roomId, name });
                    return;
                }

                // Full entry phase
                if (joinStatus === 'approved') {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                    if (isCancelled) {
                        stream.getTracks().forEach(track => track.stop());
                        return;
                    }
                    localStreamRef.current = stream;
                    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

                    socketInstance.emit('join-room', { roomId, name, role });

                    // Only interviewer handles incoming join requests
                    if (isInterviewer) {
                        socketInstance.on('candidate-join-request', ({ candidateSocketId, name: candidateName }) => {
                            setPendingRequests(prev => {
                                if (prev.some(req => req.socketId === candidateSocketId)) return prev;
                                return [...prev, { socketId: candidateSocketId, name: candidateName }];
                            });
                        });
                    }

                    socketInstance.on('user-joined', async ({ socketId }) => {
                        const pc = createPeerConnection(socketId);
                        const offer = await pc.createOffer();
                        await pc.setLocalDescription(offer);
                        if (socketRef.current) {
                            socketRef.current.emit('webrtc-offer', { targetSocketId: socketId, offer });
                        }

                        // Sync current code & language to the newly joined candidate
                        if (socketRef.current && isInterviewer) {
                            socketRef.current.emit('sync-code', {
                                targetSocketId: socketId,
                                code: codeRef.current,
                                language: languageRef.current
                            });
                        }
                    });

                    socketInstance.on('webrtc-offer', async ({ senderSocketId, offer }) => {
                        const pc = createPeerConnection(senderSocketId);
                        await pc.setRemoteDescription(new RTCSessionDescription(offer));
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        if (socketRef.current) {
                            socketRef.current.emit('webrtc-answer', { targetSocketId: senderSocketId, answer });
                        }
                    });

                    socketInstance.on('webrtc-answer', async ({ senderSocketId, answer }) => {
                        const pc = peerConnectionsRef.current.get(senderSocketId);
                        if (pc) {
                            await pc.setRemoteDescription(new RTCSessionDescription(answer));
                        }
                    });

                    socketInstance.on('ice-candidate', async ({ senderSocketId, candidate }) => {
                        const pc = peerConnectionsRef.current.get(senderSocketId);
                        if (pc && candidate) {
                            await pc.addIceCandidate(new RTCIceCandidate(candidate));
                        }
                    });

                    socketInstance.on('presence-update', (currentActiveUsersList) => {
                        setUsersList(currentActiveUsersList);
                    });

                    socketInstance.on('code-update', (incomingCodeUpdate) => {
                        isSocketUpdateRef.current = true;
                        setCode(incomingCodeUpdate);
                    });

                    socketInstance.on('language-update', (incomingLang) => {
                        setLanguage(incomingLang);
                    });

                    socketInstance.on('error-message', (msg) => {
                        setErrorMessage(msg);
                        socketInstance.disconnect();
                    });

                    socketInstance.on('room-ended', () => {
                        alert('The session has been terminated by the interviewer.');
                        cleanupMediaAndConnections();
                        navigate('/login');
                    });
                }

            } catch (err) {
                console.error("Media/Socket error:", err);
                alert("Camera and Microphone access are crucial for collaboration.");
            }
        };

        startMediaAndSockets();

        return () => {
            isCancelled = true;
            cleanupMediaAndConnections();
        };
    }, [joinStatus, name, roomId, role, navigate, createPeerConnection, cleanupMediaAndConnections, isInterviewer]);

    // Dynamic Audio Track Toggler
    const toggleMic = () => {
        if (localStreamRef.current) {
            const audioTrack = localStreamRef.current.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setIsMicOn(audioTrack.enabled);
                if (socketRef.current) {
                    socketRef.current.emit('media-toggle', { roomId, mediaType: 'audio', isActive: audioTrack.enabled });
                }
            }
        }
    };

    // Dynamic Video Track Toggler
    const toggleCamera = () => {
        if (localStreamRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setIsCamOn(videoTrack.enabled);
                if (socketRef.current) {
                    socketRef.current.emit('media-toggle', { roomId, mediaType: 'video', isActive: videoTrack.enabled });
                }
            }
        }
    };

    const handleEditorChange = (value) => {
        if (isSocketUpdateRef.current) {
            isSocketUpdateRef.current = false;
            setCode(value);
            return;
        }
        setCode(value);
        if (socketRef.current) {
            socketRef.current.emit('code-change', { roomId, code: value });
        }
    };

    const handleLanguageChange = (e) => {
        const selectedLang = e.target.value;
        setLanguage(selectedLang);
        setCode(defaultTemplates[selectedLang]);
        if (socketRef.current) {
            socketRef.current.emit('language-change', { roomId, language: selectedLang, code: defaultTemplates[selectedLang] });
        }
    };

    const handleApproveCandidate = (candidateSocketId) => {
        if (socketRef.current) {
            socketRef.current.emit('approve-join', { candidateSocketId });
        }
        setPendingRequests(prev => prev.filter(req => req.socketId !== candidateSocketId));
    };

    const handleRejectCandidate = (candidateSocketId) => {
        if (socketRef.current) {
            socketRef.current.emit('reject-join', { candidateSocketId });
        }
        setPendingRequests(prev => prev.filter(req => req.socketId !== candidateSocketId));
    };

    const handleEndSession = () => {
        if (window.confirm('Are you absolutely certain you want to terminate this live coding room?')) {
            if (socketRef.current) {
                socketRef.current.emit('end-room', { roomId });
                navigate('/dashboard');
            }
        }
    };

    const getLanguageExtension = () => {
        switch (language) {
            case 'cpp': return [cpp()];
            case 'java': return [java()];
            case 'python': return [python()];
            default: return [javascript({ jsx: true })];
        }
    };

    const getInitials = (str) => {
        if (!str) return 'U';
        return str.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    };

    if (joinStatus === 'idle' || joinStatus === 'rejected') {
        return (
            <div className="flex items-center justify-center min-h-screen bg-radial from-slate-900 to-slate-950 px-4 font-sans">
                <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl p-8 rounded-2xl border border-slate-800 shadow-2xl transition-all duration-300 hover:border-slate-700">
                    <div className="text-center mb-6">
                        <div className="inline-block p-3 rounded-full bg-emerald-500/10 text-emerald-450 border border-emerald-500/20 mb-4 animate-pulse">
                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 16l-4-4 4-4m8 0l4 4-4 4m-2-12l-4 16" />
                            </svg>
                        </div>
                        <h2 className="text-3xl font-extrabold text-white tracking-tight font-display">Join CodeRoom</h2>
                        <p className="text-slate-400 text-sm mt-1">Please enter your name to connect to the session</p>
                    </div>

                    {errorMessage && (
                        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-4 rounded-xl text-sm text-center mb-4 font-medium flex items-center justify-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                            {errorMessage}
                        </div>
                    )}

                    <form onSubmit={(e) => { e.preventDefault(); if (candidateName.trim()) { setNameState(candidateName); setJoinStatus('requesting'); } }} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Your Full Name</label>
                            <input
                                type="text"
                                required
                                value={candidateName}
                                onChange={(e) => setCandidateName(e.target.value)}
                                placeholder="e.g. John Doe"
                                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-600 focus:outline-none transition-all duration-200"
                            />
                        </div>
                        <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold py-3 rounded-xl transition-all duration-150 shadow-lg shadow-emerald-600/20">
                            Join Live Session
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    if (joinStatus === 'requesting') {
        return (
            <div className="flex items-center justify-center min-h-screen bg-radial from-slate-900 to-slate-950 px-4 font-sans">
                <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl p-8 rounded-2xl border border-slate-800 shadow-2xl text-center">
                    <div className="inline-block p-4 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 mb-6 animate-pulse">
                        <svg className="w-10 h-10 animate-spin text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                    </div>
                    <h2 className="text-3xl font-extrabold text-white tracking-tight font-display mb-2">Waiting for Host</h2>
                    <p className="text-slate-400 text-sm max-w-xs mx-auto mb-6">
                        We've notified the interviewer that you're waiting. They will let you in shortly.
                    </p>
                    <div className="text-xs text-slate-500 font-mono bg-slate-950/50 py-2 px-3 rounded-lg border border-slate-850 inline-block">
                        Joining as: <span className="text-indigo-400 font-semibold">{name}</span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col font-sans items-center">
            <div className="w-full max-w-[1126px] flex-1 flex flex-col border-x border-slate-900 bg-slate-950">
                {/* Header toolbar */}
            <header className="bg-slate-900/60 backdrop-blur-md border-b border-slate-900/80 px-6 py-4 flex justify-between items-center z-10">
                <div className="flex items-center gap-4 md:gap-6">
                    <div className="flex items-center gap-2 select-none">
                        <svg className="w-5 h-5 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 16l-4-4 4-4m8 0l4 4-4 4m-2-12l-4 16" />
                        </svg>
                        <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400 bg-clip-text text-transparent font-display">
                            CodeRoom
                        </span>
                    </div>
                    <div className="h-4 w-px bg-slate-800 hidden md:block"></div>
                    <h2 className="text-sm font-medium tracking-tight text-slate-300 hidden md:flex items-center gap-2">
                        Session: <span className="text-indigo-400 font-mono select-all bg-slate-950 px-2 py-0.5 rounded border border-slate-800">{roomId}</span>
                    </h2>
                    <select
                        value={language}
                        onChange={handleLanguageChange}
                        className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none font-medium cursor-pointer transition-colors"
                    >
                        <option value="javascript">JavaScript</option>
                        <option value="cpp">C++</option>
                        <option value="java">Java</option>
                        <option value="python">Python</option>
                    </select>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                        className="lg:hidden p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 transition-colors"
                        title="Toggle panel"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                    </button>

                    {role === 'interviewer' ? (
                        <button onClick={handleEndSession} className="bg-rose-600/10 hover:bg-rose-600 border border-rose-500/20 hover:border-rose-500 text-rose-400 hover:text-white font-semibold px-4 py-2 rounded-xl transition-all duration-200 text-xs shadow-lg shadow-rose-600/5 active:scale-[0.98]">
                            End Session
                        </button>
                    ) : (
                        <button onClick={() => navigate('/')} className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-semibold px-4 py-2 rounded-xl transition-all duration-200 text-xs active:scale-[0.98]">
                            Leave Session
                        </button>
                    )}
                </div>
            </header>

            {/* Main content frame */}
            <main className="flex-1 flex overflow-hidden relative">
                {/* Code Editor Panel */}
                <div className="flex-1 flex flex-col p-4 overflow-hidden bg-slate-950">
                    <div className="rounded-2xl overflow-hidden border border-slate-900 bg-slate-950 h-full shadow-2xl relative flex flex-col">
                        <div className="bg-slate-900/40 border-b border-slate-900 px-4 py-2 flex items-center justify-between text-xs text-slate-500 font-mono">
                            <div className="flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                                <span>main.{language === 'python' ? 'py' : language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : 'js'}</span>
                            </div>
                            <span className="capitalize">{language} Editor</span>
                        </div>
                        <div className="flex-1 overflow-auto text-left">
                            <CodeMirror
                                value={code}
                                height="100%"
                                theme={oneDark}
                                extensions={getLanguageExtension()}
                                onChange={handleEditorChange}
                                className="text-sm h-full"
                            />
                        </div>
                    </div>
                </div>

                {/* Sidebar - Interactive controls & participant matrix */}
                <aside className={`fixed lg:static inset-y-0 right-0 z-20 w-80 bg-slate-900/60 backdrop-blur-xl border-l border-slate-900/80 p-6 flex flex-col justify-between transform transition-transform duration-300 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                    <div className="space-y-6 overflow-y-auto pr-1 flex-1">
                        {/* Live Videos layout */}
                        <div>
                            <div className="flex justify-between items-center mb-3">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Feeds</h3>
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                            </div>
                            <div className="grid grid-rows-2 gap-4">
                                {/* Local Video stream */}
                                <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-900 aspect-video shadow-lg group">
                                    <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100" />
                                    <span className="absolute bottom-2 left-2 bg-slate-950/85 border border-slate-800 text-[10px] font-medium px-2.5 py-1 rounded-lg text-slate-300 backdrop-blur-sm z-10">
                                        You ({name})
                                    </span>

                                    {/* Mute indicator overlay */}
                                    {!isMicOn && (
                                        <span className="absolute top-2 right-2 p-1.5 bg-rose-600/85 rounded-lg border border-rose-500/20 text-white z-10" title="Microphone muted">
                                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                                            </svg>
                                        </span>
                                    )}

                                    {/* Local avatar overlay when camera is disabled */}
                                    {!isCamOn && (
                                        <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center gap-2">
                                            <div className="h-12 w-12 rounded-full bg-slate-900 border border-slate-800 text-indigo-400 font-bold flex items-center justify-center shadow-inner text-base">
                                                {getInitials(name)}
                                            </div>
                                            <span className="text-[10px] font-medium text-slate-500">Camera Off</span>
                                        </div>
                                    )}
                                </div>

                                {/* Remote Video stream */}
                                <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-900 aspect-video shadow-lg flex items-center justify-center group">
                                    <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                                    <span className="absolute bottom-2 left-2 bg-slate-950/85 border border-slate-800 text-[10px] font-medium px-2.5 py-1 rounded-lg text-slate-300 backdrop-blur-sm z-10">
                                        Peer Stream Connection
                                    </span>
                                    {/* Placeholder when no remote track is loaded */}
                                    {!hasRemoteStream && (
                                        <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center gap-2">
                                            <div className="h-12 w-12 rounded-full bg-slate-900 border border-slate-850 text-slate-600 flex items-center justify-center animate-pulse">
                                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                                </svg>
                                            </div>
                                            <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest">Waiting for peer...</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Stream controllers pad */}
                            <div className="flex gap-3 mt-4">
                                <button
                                    onClick={toggleMic}
                                    className={`flex-1 text-xs font-semibold py-2.5 px-3 rounded-xl border transition-all duration-200 flex items-center justify-center gap-1.5 ${isMicOn
                                            ? 'bg-slate-800 border-slate-750 text-slate-200 hover:bg-slate-750'
                                            : 'bg-rose-550/20 border-rose-500/30 text-rose-450 hover:bg-rose-550 hover:text-white'
                                        }`}
                                >
                                    {isMicOn ? (
                                        <>
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                                            </svg>
                                            Mute
                                        </>
                                    ) : (
                                        <>
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                                            </svg>
                                            Unmute
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={toggleCamera}
                                    className={`flex-1 text-xs font-semibold py-2.5 px-3 rounded-xl border transition-all duration-200 flex items-center justify-center gap-1.5 ${isCamOn
                                            ? 'bg-slate-800 border-slate-750 text-slate-200 hover:bg-slate-750'
                                            : 'bg-rose-550/20 border-rose-500/30 text-rose-450 hover:bg-rose-550 hover:text-white'
                                        }`}
                                >
                                    {isCamOn ? (
                                        <>
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                            </svg>
                                            Cam Off
                                        </>
                                    ) : (
                                        <>
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                            </svg>
                                            Cam On
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Active Participants display list */}
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Participants ({usersList.length})</h3>
                            <div className="space-y-2">
                                {usersList.map((peer) => (
                                    <div key={peer.socketId} className="flex items-center justify-between bg-slate-950/60 border border-slate-900 p-3 rounded-xl hover:border-slate-800 transition-colors">
                                        <div className="flex items-center gap-2.5 truncate">
                                            <div className="h-6 w-6 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-300 flex items-center justify-center uppercase">
                                                {getInitials(peer.name)}
                                            </div>
                                            <span className="text-sm font-medium text-slate-200 truncate">{peer.name}</span>
                                        </div>
                                        <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md border tracking-wider select-none ${peer.role === 'interviewer'
                                                ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400'
                                                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                            }`}>
                                            {peer.role}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Bottom Status bar */}
                    <div className="border-t border-slate-900/80 pt-4 mt-4">
                        <div className="text-[10px] text-slate-500 flex items-center gap-2 font-mono">
                            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span>Pipeline active & synchronized</span>
                        </div>
                    </div>
                </aside>
            </main>
            </div>

            {/* Pending Join Requests Modal */}
            {pendingRequests.length > 0 && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
                    <div className="w-full max-w-sm bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500"></div>
                        <h3 className="text-lg font-bold text-white mb-2 font-display">Join Request</h3>
                        <p className="text-slate-400 text-xs mb-6">
                            A candidate is requesting permission to enter this interview session.
                        </p>
                        <div className="flex items-center gap-3 bg-slate-950 border border-slate-850 p-4 rounded-xl mb-6">
                            <div className="h-10 w-10 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold flex items-center justify-center text-sm">
                                {getInitials(pendingRequests[0].name)}
                            </div>
                            <div>
                                <div className="text-sm font-semibold text-white">{pendingRequests[0].name}</div>
                                <div className="text-[10px] font-medium text-slate-500 uppercase tracking-widest">Candidate</div>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={() => handleRejectCandidate(pendingRequests[0].socketId)}
                                className="flex-1 bg-slate-800 hover:bg-slate-700 text-rose-450 border border-slate-750 font-bold py-2.5 rounded-xl transition-all duration-150 text-xs active:scale-[0.98]"
                            >
                                Decline
                            </button>
                            <button
                                onClick={() => handleApproveCandidate(pendingRequests[0].socketId)}
                                className="flex-1 bg-indigo-600 hover:bg-indigo-550 text-white font-bold py-2.5 rounded-xl transition-all duration-150 text-xs shadow-md shadow-indigo-600/10 active:scale-[0.98]"
                            >
                                Approve
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Room;