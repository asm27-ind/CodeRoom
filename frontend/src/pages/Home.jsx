import { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

const Home = () => {
    const { token } = useContext(AuthContext);
    const navigate = useNavigate();
    const [mode, setMode] = useState('select'); // 'select' | 'candidate'
    const [roomId, setRoomId] = useState('');
    const [candidateName, setCandidateName] = useState('');

    const handleCandidateJoin = (e) => {
        e.preventDefault();
        if (roomId.trim() && candidateName.trim()) {
            navigate(`/room/${roomId.trim()}`, {
                state: { candidateName: candidateName.trim() }
            });
        }
    };

    const handleInterviewerGo = () => {
        if (token) {
            navigate('/dashboard');
        } else {
            navigate('/login');
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-6 font-sans">
            {/* Header */}
            <div className="flex flex-col items-center mb-10">
                <div className="flex items-center gap-3 justify-center mb-1">
                    <svg className="w-10 h-10 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 16l-4-4 4-4m8 0l4 4-4 4m-2-12l-4 16" />
                    </svg>
                    <h1 className="text-5xl font-extrabold tracking-tight bg-linear-to-r from-indigo-450 via-purple-400 to-emerald-400 bg-clip-text text-transparent font-display select-none">
                        CodeRoom
                    </h1>
                </div>
                <p className="text-slate-400 mt-2 text-sm max-w-sm mx-auto text-center">
                    Real-time collaborative technical interviews made simple.
                </p>
            </div>

            {/* Portal Card */}
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800/80 rounded-2xl p-8 shadow-xl hover:border-slate-700 transition-all duration-300">
                {mode === 'select' ? (
                    <div className="flex flex-col gap-4">
                        <h2 className="text-lg font-bold text-white text-center tracking-tight mb-4 select-none">Welcome to CodeRoom</h2>
                        
                        <button
                            onClick={handleInterviewerGo}
                            className="w-full bg-indigo-600 hover:bg-indigo-550 active:scale-[0.98] text-white font-bold py-3 px-4 rounded-xl transition-all duration-150 shadow-md shadow-indigo-600/10 text-xs cursor-pointer flex items-center justify-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            Host as Interviewer
                        </button>

                        <button
                            onClick={() => setMode('candidate')}
                            className="w-full bg-slate-800 hover:bg-slate-750 active:scale-[0.98] text-slate-200 font-bold py-3 px-4 rounded-xl border border-slate-700 transition-all duration-150 text-xs cursor-pointer flex items-center justify-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            Join as Candidate
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleCandidateJoin} className="space-y-4">
                        <div className="text-center mb-2">
                            <h2 className="text-lg font-bold text-white tracking-tight">Candidate Entry</h2>
                            <p className="text-slate-400 text-[10px] mt-0.5">Provide Room Code and Name to request access.</p>
                        </div>

                        <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Room Code</label>
                            <input
                                type="text"
                                required
                                value={roomId}
                                onChange={(e) => setRoomId(e.target.value)}
                                placeholder="Enter Room Code"
                                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-600 focus:outline-none transition-all duration-200 text-xs font-mono"
                            />
                        </div>

                        <div>
                            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Your Full Name</label>
                            <input
                                type="text"
                                required
                                value={candidateName}
                                onChange={(e) => setCandidateName(e.target.value)}
                                placeholder="e.g. John Doe"
                                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-4 py-2.5 text-slate-100 placeholder-slate-600 focus:outline-none transition-all duration-200 text-xs"
                            />
                        </div>

                        <button
                            type="submit"
                            className="w-full mt-2 bg-emerald-600 hover:bg-emerald-555 active:scale-[0.98] text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-150 shadow-md shadow-emerald-600/10 text-xs cursor-pointer"
                        >
                            Request Access
                        </button>

                        <button
                            type="button"
                            onClick={() => { setMode('select'); setRoomId(''); setCandidateName(''); }}
                            className="w-full bg-transparent hover:text-slate-200 text-slate-400 py-1 transition-colors text-xs font-semibold"
                        >
                            Cancel
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default Home;
