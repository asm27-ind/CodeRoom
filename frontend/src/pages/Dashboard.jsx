import { useState, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';

const Dashboard = () => {
    const [roomName, setRoomName] = useState('');
    const [rooms, setRooms] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [copiedId, setCopiedId] = useState('');

    const { user, token, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

    // Fetch existing rooms
    useEffect(() => {
        const fetchRooms = async () => {
            try {
                const response = await axios.get(`${backendUrl}/api/rooms/my-rooms`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                if (response.data && response.data.data) {
                    setRooms(response.data.data);
                }
            } catch (err) {
                console.error("Failed to fetch rooms:", err);
            }
        };
        if (token) {
            fetchRooms();
        }
    }, [token, backendUrl]);

    const handleCreateRoom = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await axios.post(
                `${backendUrl}/api/rooms/create`,
                { roomName },
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            if (response.data && response.data.data && response.data.data.roomId) {
                navigate(`/room/${response.data.data.roomId}`);
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to create room. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteRoom = async (id) => {
        if (window.confirm('Are you absolutely sure you want to delete this room?')) {
            try {
                await axios.delete(`${backendUrl}/api/rooms/delete/${id}`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                setRooms(rooms.filter(room => room._id !== id));
            } catch (err) {
                console.error("Failed to delete room:", err);
                setError('Failed to delete the selected room.');
            }
        }
    };

    const copyToClipboard = (roomId) => {
        const joinLink = `${window.location.origin}/room/${roomId}`;
        navigator.clipboard.writeText(joinLink).then(() => {
            setCopiedId(roomId);
            setTimeout(() => setCopiedId(''), 2000);
        });
    };

    return (
        <div className="min-h-screen bg-radial from-slate-900 to-slate-950 text-slate-50 font-sans p-4 md:p-8">
            {/* Top Navbar Header */}
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 md:mb-12 border-b border-slate-900 pb-6 gap-4">
                <div>
                    <h1 className="text-3xl font-extrabold text-white tracking-tight font-display">
                        Welcome, <span className="bg-linear-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">{user?.name || 'Interviewer'}</span>
                    </h1>
                    <p className="text-slate-400 text-sm mt-1">Create and manage your live interview coding rooms</p>
                </div>
                <button
                    onClick={logout}
                    className="bg-slate-900 hover:bg-slate-800 text-rose-400 hover:text-rose-350 border border-slate-850 hover:border-slate-800 font-bold px-5 py-2.5 rounded-xl transition-all duration-200 text-sm active:scale-[0.98]"
                >
                    Logout
                </button>
            </div>

            {/* Error Alert */}
            {error && (
                <div className="max-w-6xl mx-auto bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm p-4 rounded-xl mb-6 text-center font-medium flex items-center justify-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
                    {error}
                </div>
            )}

            {/* Main Panel Layout */}
            <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Card: Set Up Room */}
                <div className="lg:col-span-1 bg-slate-900/60 backdrop-blur-xl border border-slate-900/80 rounded-2xl p-6 md:p-8 shadow-2xl h-fit">
                    <h2 className="text-xl font-bold text-indigo-400 mb-6 font-display">Set Up New Session</h2>
                    
                    <form onSubmit={handleCreateRoom} className="space-y-5">
                        <div>
                            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Interview Room Title</label>
                            <input
                                type="text"
                                required
                                value={roomName}
                                onChange={(e) => setRoomName(e.target.value)}
                                placeholder="e.g. SDE-1 Interview - John"
                                className="w-full bg-slate-950 border border-slate-850 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-650 focus:outline-none transition-all duration-200"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold py-3 px-4 rounded-xl transition-all duration-150 shadow-lg shadow-indigo-600/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                        >
                            {loading ? 'Initializing Room...' : 'Generate Live Room'}
                        </button>
                    </form>
                </div>

                {/* Right Card: Manage Existing Rooms */}
                <div className="lg:col-span-2 bg-slate-900/60 backdrop-blur-xl border border-slate-900/80 rounded-2xl p-6 md:p-8 shadow-2xl flex flex-col">
                    <h2 className="text-xl font-bold text-purple-400 mb-6 font-display">Active & Previous Rooms</h2>
                    
                    {rooms.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-slate-500 border border-dashed border-slate-800 rounded-2xl bg-slate-950/20">
                            <svg className="w-10 h-10 mb-3 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 114 0v2m-4 0h4m-4 0h4m-4 0v1a3 3 0 003 3h10a3 3 0 003-3V7M4 19h16" />
                            </svg>
                            <p className="text-sm font-semibold">No active interview rooms found</p>
                            <p className="text-xs text-slate-600 mt-1">Create one on the left to get started</p>
                        </div>
                    ) : (
                        <div className="space-y-4 max-h-105 overflow-y-auto pr-1">
                            {rooms.map((room) => (
                                <div
                                    key={room._id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-950/60 border border-slate-900 rounded-xl hover:border-slate-800 transition-all duration-200 gap-4"
                                >
                                    <div className="truncate pr-2">
                                        <h3 className="font-semibold text-slate-200 truncate">{room.roomName}</h3>
                                        <div className="flex items-center gap-2 mt-1.5 font-mono text-[10px] text-slate-500">
                                            <span>ID:</span>
                                            <span className="text-indigo-400 bg-slate-900 border border-slate-850 px-1.5 py-0.5 rounded">{room.roomId}</span>
                                            <span className="text-slate-700">•</span>
                                            <span>{new Date(room.createdAt).toLocaleDateString()}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 sm:self-center">
                                        <button
                                            onClick={() => navigate(`/room/${room.roomId}`)}
                                            className="px-3.5 py-2 rounded-lg bg-indigo-650 hover:bg-indigo-600 text-xs font-semibold text-white transition-colors"
                                        >
                                            Enter
                                        </button>
                                        <button
                                            onClick={() => copyToClipboard(room.roomId)}
                                            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-all ${copiedId === room.roomId
                                                    ? 'bg-emerald-550/20 border-emerald-550/30 text-emerald-400'
                                                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                                                }`}
                                        >
                                            {copiedId === room.roomId ? 'Copied!' : 'Copy Link'}
                                        </button>
                                        <button
                                            onClick={() => handleDeleteRoom(room._id)}
                                            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-rose-400 hover:bg-rose-900/20 hover:border-rose-500/20 transition-all"
                                            title="Delete room"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;