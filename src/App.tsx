import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { globalAudio } from './lib/AudioManager';
import { EffectsCanvas, EffectsCanvasRef } from './components/EffectsCanvas';
import { Cpu, Orbit, Activity, Share2, Compass } from 'lucide-react';
import { cn } from './lib/utils';
import { HandTracking } from './components/HandTracking';
import { socket } from './lib/socket';

const PROMPTS = [
  "WHAT DO YOU WANT TO LEAVE BEHIND?",
  "WHAT HAVE YOU LEARNED RECENTLY?",
  "ARE THERE ANY UNSOLVED PROBLEMS?",
];

export default function App() {
  const isRemote = window.location.pathname.startsWith('/sync');

  const [started, setStarted] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);
  const [promptList, setPromptList] = useState<string[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [intensity, setIntensity] = useState(0);
  const [emotion, setEmotion] = useState({ valence: 0.5, arousal: 0 });
  const canvasRef = useRef<EffectsCanvasRef>(null);

  // New states for hands
  const [hands, setHands] = useState<any[]>([]);

  useEffect(() => {
    setPromptList([...PROMPTS].sort(() => Math.random() - 0.5));
  }, []);

  // Set up socket listeners
  useEffect(() => {
    const handleSync = (data: any) => {
      globalAudio.playNodePulse(isRemote);
      if (canvasRef.current) {
        canvasRef.current.triggerRemoteParticle();
      }

      if (data.type === 'climax') {
        if (canvasRef.current) canvasRef.current.triggerClimax();
        globalAudio.fadeDroneIn();
        setIntensity(1);
      }
    };

    socket.on("sync-action", handleSync);
    return () => {
      socket.off("sync-action", handleSync);
    };
  }, [isRemote]);

  // Cycle Prompts
  useEffect(() => {
    if (!started || promptList.length === 0 || isRemote) return;
    const interval = setInterval(() => {
      setPromptIdx(prev => (prev + 1) % promptList.length);
    }, 12000);
    return () => clearInterval(interval);
  }, [started, promptList, isRemote]);

  const handleStart = async () => {
    await globalAudio.init();
    setStarted(true);
  };

  const handleQuit = () => {
    setStarted(false);
    setIntensity(0);
    globalAudio.setIntensity(0);
  };

  const handleSubmitEmotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    if (canvasRef.current) {
        canvasRef.current.explodeText(inputValue.toUpperCase());
    }

    globalAudio.playImpactSound();
    
    setInputValue("");
    
    const nextIntensity = Math.min(1, intensity + 0.35);
    setIntensity(nextIntensity);
    globalAudio.setIntensity(nextIntensity);

    const newEmotion = { valence: Math.random() * 2 - 1, arousal: Math.random() * 0.5 + 0.5 };
    setEmotion(prev => ({
        valence: prev.valence * 0.4 + newEmotion.valence * 0.6,
        arousal: prev.arousal * 0.4 + newEmotion.arousal * 0.6
    }));

    if (nextIntensity >= 1) {
        socket.emit("sync-action", { type: 'climax' });
        if (canvasRef.current) canvasRef.current.triggerClimax();
        globalAudio.fadeDroneIn();
        
        setTimeout(() => {
            setIntensity(0);
            globalAudio.setIntensity(0);
        }, 8000);
    } else {
        socket.emit("sync-action", { type: 'pulse' });
    }
  };

  const handleRemoteClick = () => {
    globalAudio.playNodePulse(isRemote);
    if (canvasRef.current) {
        canvasRef.current.triggerRemoteParticle();
    }
    socket.emit("sync-action", { type: 'pulse' });
  };


  if (!started) {
    return (
      <div className="fixed inset-0 bg-[#020205] text-[#e0e0ff] flex flex-col items-center justify-center cursor-pointer font-sans" onClick={handleStart}>
        <motion.div 
            animate={{ scale: [1, 1.05, 1], opacity: [0.5, 1, 0.5] }}
            transition={{ repeat: Infinity, duration: 3 }}
            className="w-[142px] h-[140px] rounded-full border-[0.5px] border-cyan-400/40 flex items-center justify-center mb-8 shadow-[0_0_50px_rgba(34,211,238,0.2)] bg-gradient-to-br from-cyan-400/10 via-[#0a0a20] to-fuchsia-600/10 backdrop-blur-xl"
        >
            <Orbit className="text-cyan-400 w-12 h-12 animate-spin-slow" />
        </motion.div>
        <p className="text-[13px] tracking-[0.4em] uppercase text-cyan-400 font-bold mb-2">CONSCIOUSNESS ENGINE</p>
        <h1 className="text-[29px] italic font-light tracking-tighter leading-[32px] h-[88px] mb-12 text-center text-[#e0e0ff]">WORLD<br/>CORE<br/><span className="text-2xl font-serif">PROCESSOR</span></h1>
        <button className="px-8 py-3 border border-white/20 bg-white/5 rounded-md text-cyan-300 hover:bg-white/10 hover:border-cyan-400/50 transition-all uppercase tracking-widest text-[10px] font-bold font-mono">
          [ SYSTEM INITIALIZE ]
        </button>
        <button 
          className="mt-8 px-4 py-2 text-[#e0e0ff]/40 hover:text-cyan-300 text-[10px] tracking-widest font-mono underline transition-colors"
          onClick={(e) => {
             e.stopPropagation();
             navigator.clipboard.writeText(`${window.location.origin}/sync`);
             alert("EXTERNAL NODE LINK SECURED");
          }}
        >
          GENERATE AUDIENCE SYNC LINK
        </button>
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 bg-[#020205] text-[#e0e0ff] font-sans overflow-hidden select-none border-4 border-[#1a1a2e]"
      onClick={isRemote ? handleRemoteClick : undefined}
    >
      <HandTracking onHandsDetected={setHands} />
      <EffectsCanvas ref={canvasRef} intensity={intensity} emotion={emotion} hands={hands} />
      
      {/* UI Overlay */}
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-8 pointer-events-none">
        
        {/* Top telemetry bar */}
        {!isRemote && (
            <div className="absolute top-0 left-0 w-full p-4 md:p-8 flex justify-between items-start z-20 pointer-events-auto">
           <div className="flex gap-4 md:gap-12 flex-wrap">
             <div>
               <div className="text-[10px] text-cyan-400 font-bold uppercase tracking-widest mb-1">CORE TEMP.</div>
               <div className="text-xl md:text-2xl font-mono text-[#e0e0ff] flex items-center gap-2">
                 <Activity size={20} className={cn(intensity > 0.5 && "animate-pulse text-fuchsia-400")} />
                 {(34 + intensity * 60).toFixed(1)}°C
               </div>
             </div>
             <div className="h-12 w-px bg-white/10 hidden md:block"></div>
             <div>
               <div className="text-[10px] text-fuchsia-400 font-bold uppercase tracking-widest mb-1">NETWORK SYNC</div>
               <div className="text-xl md:text-2xl font-mono text-[#e0e0ff]">{(intensity * 100).toFixed(0)}%</div>
             </div>
             <div className="h-12 w-px bg-white/10 hidden md:block"></div>
             <div>
               <div className="text-[10px] text-purple-400 font-bold uppercase tracking-widest mb-1">RESONANCE STATE</div>
               <div className="text-xs font-mono text-[#e0e0ff] mt-1 flex gap-4">
                 <div>V: {emotion.valence.toFixed(2)}</div>
                 <div>A: {emotion.arousal.toFixed(2)}</div>
               </div>
             </div>
           </div>
           <div className="text-right flex flex-col items-end gap-4 mt-2 md:mt-0">
             <div>
                 <div className="text-[10px] text-white/50 uppercase tracking-[0.3em] mb-1 font-bold">ATMOSPHERIC DENSITY</div>
                 <div className="flex gap-1 justify-end">
                   <div className={cn("w-4 h-1", intensity > 0.1 ? "bg-cyan-400" : "bg-white/20")}></div>
                   <div className={cn("w-4 h-1", intensity > 0.3 ? "bg-cyan-400" : "bg-white/20")}></div>
                   <div className={cn("w-4 h-1", intensity > 0.5 ? "bg-cyan-400" : "bg-white/20")}></div>
                   <div className={cn("w-4 h-1", intensity > 0.7 ? "bg-fuchsia-500" : "bg-white/20")}></div>
                   <div className={cn("w-4 h-1", intensity > 0.9 ? "bg-fuchsia-500" : "bg-white/20")}></div>
                 </div>
             </div>
             <button 
                 onClick={handleQuit}
                 className="px-4 py-1.5 border border-red-500/30 text-red-400/80 hover:bg-red-500/10 hover:text-red-300 rounded text-[10px] uppercase tracking-widest font-bold transition-all focus:outline-none"
             >
                 [ TERMINATE LINK ]
             </button>
           </div>
        </div>
        )}

        {/* Core Screen Area */}
        {!isRemote && (
          <div className="relative w-full max-w-3xl pointer-events-auto flex items-center justify-center mt-12 md:mt-0">
              {/* Holographic Rings from theme */}
              <div className="absolute w-[350px] h-[350px] md:w-[450px] md:h-[450px] border-[0.5px] border-cyan-400/40 rounded-full rotate-[15deg] shadow-[0_0_50px_rgba(34,211,238,0.2)] pointer-events-none"></div>
              <div className="absolute w-[400px] h-[400px] md:w-[520px] md:h-[520px] border-[0.5px] border-fuchsia-500/30 rounded-full -rotate-[25deg] pointer-events-none"></div>

              <div className="relative z-10 w-full max-w-2xl bg-gradient-to-br from-cyan-400/10 via-[#0a0a20]/90 to-fuchsia-600/10 backdrop-blur-xl rounded-2xl p-6 md:p-12 flex flex-col items-center border border-white/20 shadow-[0_0_100px_rgba(34,211,238,0.3)]">
                  <div className="text-[10px] tracking-[0.4em] uppercase text-cyan-400 font-bold mb-4 md:mb-8 text-center flex flex-col gap-1">
                    <span>CONSCIOUSNESS ENGINE</span>
                  </div>
                  
                  <AnimatePresence mode="wait">
                      <motion.h2 
                          key={`prompt-${promptIdx}`}
                          initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
                          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                          exit={{ opacity: 0, y: -20, filter: "blur(10px)" }}
                          transition={{ duration: 1.5, ease: "easeInOut" }}
                          className="text-xl md:text-2xl font-serif leading-loose text-center mb-6 md:mb-12 text-[#e0e0ff] drop-shadow-[0_0_15px_rgba(255,255,255,0.3)] min-h-[4rem] flex items-center justify-center"
                      >
                          <span>{promptList[promptIdx]}</span>
                      </motion.h2>
                  </AnimatePresence>

                  <form onSubmit={handleSubmitEmotion} className="w-full relative group max-w-md mx-auto">
                      <div className="absolute -inset-1 bg-gradient-to-r from-cyan-400/0 via-fuchsia-500/20 to-cyan-400/0 rounded-lg opacity-0 group-hover:opacity-100 transition duration-500 blur"></div>
                      <div className="relative flex flex-col sm:flex-row items-center bg-white/5 border border-white/20 focus-within:border-cyan-400/50 rounded-lg p-2 transition-colors duration-300 overflow-hidden shadow-[0_0_30px_rgba(34,211,238,0.05)] gap-2">
                          <textarea 
                              value={inputValue}
                              onChange={(e) => setInputValue(e.target.value)}
                              placeholder="INPUT THOUGHTS..."
                              className="w-full bg-transparent border-none text-[#e0e0ff] placeholder-white/30 focus:outline-none focus:ring-0 font-sans text-xs md:text-sm tracking-widest py-3 px-3 uppercase resize-none h-12"
                              onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleSubmitEmotion(e as any);
                                  }
                              }}
                          />
                          <button 
                              type="submit"
                              disabled={!inputValue.trim()}
                              className="bg-white/5 text-cyan-300 px-6 py-2 h-10 w-full sm:w-auto rounded-md uppercase text-[10px] tracking-widest font-bold font-mono hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-white/10 shrink-0"
                          >
                              PROCESS
                          </button>
                      </div>
                  </form>
                  
                  {/* Intensity meter */}
                  <div className="w-full mt-8 max-w-md mx-auto">
                     <div className="text-[8px] uppercase tracking-[0.5em] text-white/50 mb-2 font-bold text-center">TRANSFORMATION IN PROGRESS</div>
                     <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden relative">
                       <div 
                         className="absolute top-0 left-0 h-full shadow-[0_0_10px_#22d3ee] transition-all duration-1000 ease-out"
                         style={{ 
                           width: `${intensity * 100}%`,
                           background: `linear-gradient(to right, ${emotion.valence > 0 ? '#22d3ee' : '#d946ef'}, ${emotion.valence > 0 ? '#4ade80' : '#f43f5e'})`
                         }}
                       />
                     </div>
                  </div>
              </div>
          </div>
        )}

        {isRemote && (
          <div className="absolute bottom-8 left-0 right-0 text-center pointer-events-none">
            <p className="text-[10px] tracking-[0.5em] uppercase text-white/30 font-bold animate-pulse">
                TAP TO SYNCHRONIZE PULSE
            </p>
          </div>
        )}

      </div>
    </div>
  );
}

