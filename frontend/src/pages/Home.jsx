import { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

const Home = () => {
    const { token } = useContext(AuthContext);
    const navigate = useNavigate();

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

            {/* Unified Portal Card */}
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800/80 rounded-2xl p-8 shadow-xl hover:border-slate-700 transition-all duration-300">
                <div className="flex flex-col h-full justify-between">
                    <div className="mb-6">
                        <div className="flex items-center gap-3 mb-3 justify-center">
                            <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                </svg>
                            </span>
                            <h2 className="text-lg font-bold text-white tracking-tight">Host as Interviewer</h2>
                        </div>
                        <p className="text-slate-400 text-xs text-center">
                            Log in to create new rooms, copy sharing URLs, and manage your live sessions.
                        </p>
                    </div>

                    <button
                        onClick={handleInterviewerGo}
                        className="w-full bg-indigo-600 hover:bg-indigo-550 active:scale-[0.98] text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-150 shadow-md shadow-indigo-600/10 text-xs cursor-pointer"
                    >
                        Enter Interviewer Portal
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Home;
