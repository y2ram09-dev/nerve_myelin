/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Play, Pause, RotateCcw, Zap, Gauge, Activity, ChevronDown, BookOpen, Brain, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Constants
const AXON_LENGTH = 1000;
const NODE_COUNT = 10;
const UNMYELINATED_BASE_SPEED = 1.5;
const MYELINATED_BASE_SPEED = 10;
const SIGNAL_WIDTH = 120; // Half-width of the active depolarization zone

interface Ion {
  id: number;
  type: 'Na' | 'K';
  baseX: number;
  baseY: number;
  offsetY: number;
}

interface SignalState {
  unmyelinated: {
    x: number;
    active: boolean;
    finished: boolean;
    timeTaken: number;
  };
  myelinated: {
    x: number;
    active: boolean;
    finished: boolean;
    timeTaken: number;
    currentNode: number;
    state: 'atNode' | 'jumping';
    stateTimer: number;
  };
}

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [signal, setSignal] = useState<SignalState>({
    unmyelinated: { x: 0, active: false, finished: false, timeTaken: 0 },
    myelinated: { x: 0, active: false, finished: false, timeTaken: 0, currentNode: 0, state: 'atNode', stateTimer: 0 },
  });

  const requestRef = useRef<number>(null);
  const lastTimeRef = useRef<number>(null);
  const labRef = useRef<HTMLDivElement>(null);

  const scrollToLab = () => {
    labRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Generate static ions for the background
  const ions = useMemo(() => {
    const tempIons: Ion[] = [];
    for (let i = 0; i < 300; i++) {
      const type = Math.random() > 0.5 ? 'Na' : 'K';
      let baseY;
      if (type === 'Na') {
        // Na+ starts outside (above or below the membrane)
        baseY = Math.random() > 0.5 ? 5 + Math.random() * 15 : 108 + Math.random() * 15;
      } else {
        // K+ starts inside the axon
        baseY = 45 + Math.random() * 38;
      }
      
      tempIons.push({
        id: i,
        type,
        baseX: Math.random() * AXON_LENGTH,
        baseY,
        offsetY: (Math.random() - 0.5) * 5,
      });
    }
    return tempIons;
  }, []);

  const resetSimulation = useCallback(() => {
    setSignal({
      unmyelinated: { x: 0, active: false, finished: false, timeTaken: 0 },
      myelinated: { x: 0, active: false, finished: false, timeTaken: 0, currentNode: 0, state: 'atNode', stateTimer: 0 },
    });
    setIsPlaying(false);
  }, []);

  const startSimulation = () => {
    if (signal.unmyelinated.finished && signal.myelinated.finished) {
      resetSimulation();
    }
    lastTimeRef.current = null;
    setIsPlaying(true);
    setSignal(prev => ({
      ...prev,
      unmyelinated: { ...prev.unmyelinated, active: true },
      myelinated: { ...prev.myelinated, active: true },
    }));
  };

  const animate = useCallback((time: number) => {
    if (lastTimeRef.current !== null && isPlaying) {
      const deltaTime = (time - lastTimeRef.current) * speedMultiplier;
      const step = (deltaTime / 16.67);

      setSignal(prev => {
        const next = { ...prev };

        // Unmyelinated Logic
        if (next.unmyelinated.active && !next.unmyelinated.finished) {
          next.unmyelinated.x += UNMYELINATED_BASE_SPEED * step;
          next.unmyelinated.timeTaken += deltaTime;
          
          if (next.unmyelinated.x >= AXON_LENGTH) {
            next.unmyelinated.x = AXON_LENGTH;
            next.unmyelinated.finished = true;
          }
        }

        // Myelinated Logic (Saltatory Conduction)
        if (next.myelinated.active && !next.myelinated.finished) {
          const nodeDistance = AXON_LENGTH / (NODE_COUNT - 1);
          next.myelinated.timeTaken += deltaTime;
          next.myelinated.stateTimer += deltaTime;

          if (next.myelinated.state === 'atNode') {
            // Stay at node for a short duration (depolarization / ion exchange)
            if (next.myelinated.stateTimer > 500) {
              if (next.myelinated.currentNode < NODE_COUNT - 1) {
                next.myelinated.state = 'jumping';
                next.myelinated.stateTimer = 0;
              } else {
                next.myelinated.finished = true;
              }
            }
            next.myelinated.x = next.myelinated.currentNode * nodeDistance;
          } else if (next.myelinated.state === 'jumping') {
            // Rapidly move to next node (local current flow)
            const jumpDuration = 80; // ms
            const progress = Math.min(1, next.myelinated.stateTimer / jumpDuration);
            const startX = next.myelinated.currentNode * nodeDistance;
            const endX = (next.myelinated.currentNode + 1) * nodeDistance;
            
            next.myelinated.x = startX + (endX - startX) * progress;

            if (progress >= 1) {
              next.myelinated.currentNode++;
              next.myelinated.state = 'atNode';
              next.myelinated.stateTimer = 0;
              if (next.myelinated.currentNode >= NODE_COUNT - 1) {
                next.myelinated.x = AXON_LENGTH;
                next.myelinated.finished = true;
              }
            }
          }
        }

        if (next.unmyelinated.finished && next.myelinated.finished) {
          setIsPlaying(false);
        }

        return next;
      });
    }
    lastTimeRef.current = time;
    requestRef.current = requestAnimationFrame(animate);
  }, [isPlaying, speedMultiplier]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [animate]);

  interface IonParticleProps {
    key?: number;
    ion: Ion;
    signalX: number;
    active: boolean;
    isMyelinated?: boolean;
    myelinatedState?: 'atNode' | 'jumping';
    stateTimer?: number;
  }

  const IonParticle = ({ ion, signalX, active, isMyelinated = false, myelinatedState = 'atNode', stateTimer = 0 }: IonParticleProps) => {
    const interactionWidth = isMyelinated ? 40 : SIGNAL_WIDTH;
    const dist = ion.baseX - signalX;
    const isNear = Math.abs(dist) < interactionWidth;
    
    // For myelinated, only active if at node
    const isActuallyActive = active && isNear && (!isMyelinated || myelinatedState === 'atNode');
    
    let yPos = ion.baseY;
    let opacity = 0.25;
    
    if (isActuallyActive) {
      opacity = 1;
      
      if (isMyelinated) {
        // Time-based movement for myelinated nodes (Saltatory conduction)
        // Total time at node is 500ms
        const progress = stateTimer / 500;
        
        if (ion.type === 'Na') {
          // Na+ enters in the first half of the stay (0 to 250ms)
          const influence = Math.pow(Math.max(0, 1 - Math.abs(progress - 0.3) * 4), 2);
          yPos = ion.baseY + (64 - ion.baseY) * influence;
        } else {
          // K+ exits in the second half of the stay (250 to 500ms)
          const influence = Math.pow(Math.max(0, 1 - Math.abs(progress - 0.7) * 4), 2);
          const targetY = ion.baseY < 64 ? 5 : 123;
          yPos = ion.baseY + (targetY - ion.baseY) * influence;
        }
      } else {
        // Normalized position in the wave (-1 to 1) for unmyelinated
        // dist > 0: Leading edge (ahead of signal)
        // dist < 0: Trailing edge (behind signal)
        const t = dist / interactionWidth; 
        
        if (ion.type === 'Na') {
          // Na+ enters at the LEADING edge (t > 0)
          const influence = Math.pow(Math.max(0, 1 - Math.abs(t - 0.5) * 2.5), 2);
          yPos = ion.baseY + (64 - ion.baseY) * influence;
        } else {
          // K+ exits at the TRAILING edge (t < 0)
          const influence = Math.pow(Math.max(0, 1 - Math.abs(t + 0.5) * 2.5), 2);
          const targetY = ion.baseY < 64 ? 5 : 123;
          yPos = ion.baseY + (targetY - ion.baseY) * influence;
        }
      }
    }

    return (
      <div 
        className={`absolute w-1.5 h-1.5 rounded-full ${
          ion.type === 'Na' ? 'bg-yellow-400' : 'bg-purple-400'
        }`}
        style={{ 
          left: `${(ion.baseX / AXON_LENGTH) * 100}%`, 
          top: `${yPos}px`,
          opacity: opacity,
          boxShadow: isActuallyActive ? `0 0 10px ${ion.type === 'Na' ? '#facc15' : '#c084fc'}` : 'none',
          zIndex: isActuallyActive ? 30 : 5
        }}
      />
    );
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 font-sans selection:bg-red-500/30">
      {/* Hero Section */}
      <section className="relative h-screen flex flex-col items-center justify-center overflow-hidden px-4">
        <div className="absolute inset-0 z-0">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-red-600/10 rounded-full blur-[120px] animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-[120px] animate-pulse delay-700" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="relative z-10 text-center space-y-6 max-w-4xl"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-800/50 border border-slate-700 backdrop-blur-sm text-red-400 text-xs font-bold tracking-widest uppercase mb-4">
            <Zap size={14} /> Interactive Neuroscience Lab
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tighter text-white leading-none">
            NEURAL<span className="text-red-600">PULSE</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            신경 전도의 비밀을 탐구하세요. 민말이집과 말이집 신경의 차이를 실시간 이온 교환 시뮬레이션으로 완벽하게 이해할 수 있습니다.
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <button 
              onClick={scrollToLab}
              className="px-8 py-4 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold transition-all hover:scale-105 active:scale-95 shadow-xl shadow-red-900/20 flex items-center gap-2"
            >
              실험 시작하기 <ChevronDown size={20} />
            </button>
            <a 
              href="#theory"
              className="px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all border border-slate-700 flex items-center gap-2"
            >
              원리 학습 <BookOpen size={20} />
            </a>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 1 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 text-slate-500 animate-bounce"
        >
          <ChevronDown size={32} />
        </motion.div>
      </section>

      {/* Theory Section */}
      <section id="theory" className="max-w-7xl mx-auto px-4 py-24 space-y-16">
        <div className="text-center space-y-4">
          <h2 className="text-3xl md:text-4xl font-bold text-white">핵심 학습 포인트</h2>
          <div className="w-20 h-1 bg-red-600 mx-auto rounded-full" />
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {[
            {
              icon: <Zap className="text-yellow-400" />,
              title: "활동 전위 (Action Potential)",
              desc: "세포막의 이온 통로가 열리며 Na+가 유입되고 K+가 유출되는 과정에서 발생하는 전기적 신호입니다."
            },
            {
              icon: <Brain className="text-blue-400" />,
              title: "연속 전도 (Continuous)",
              desc: "민말이집 신경에서 신호가 막을 따라 순차적으로 이동하는 방식입니다. 속도가 상대적으로 느립니다."
            },
            {
              icon: <Activity className="text-red-500" />,
              title: "도약 전도 (Saltatory)",
              desc: "말이집 신경의 랑비에 결절 사이를 신호가 뛰어넘듯 이동하여 매우 빠른 속도를 냅니다."
            }
          ].map((item, i) => (
            <motion.div 
              key={i}
              whileHover={{ y: -10 }}
              className="p-8 bg-slate-900/50 rounded-[2.5rem] border border-slate-800 backdrop-blur-sm space-y-4"
            >
              <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center">
                {item.icon}
              </div>
              <h3 className="text-xl font-bold text-white">{item.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Lab Section */}
      <div ref={labRef} className="max-w-7xl mx-auto px-4 py-24 space-y-12">
        <header className="flex flex-col md:flex-row justify-between items-end gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-red-500 font-bold tracking-widest text-xs uppercase">
              <Info size={14} /> Simulation Lab
            </div>
            <h2 className="text-4xl font-black text-white">실시간 전도 실험실</h2>
          </div>
          
          <div className="flex items-center gap-6 bg-slate-900/80 p-5 rounded-3xl border border-slate-800 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded-full bg-yellow-400 shadow-[0_0_10px_#facc15]" />
              <span className="text-xs font-bold text-slate-300">Na+</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded-full bg-purple-400 shadow-[0_0_10px_#c084fc]" />
              <span className="text-xs font-bold text-slate-300">K+</span>
            </div>
            <div className="h-4 w-px bg-slate-700" />
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded-full bg-red-500 shadow-[0_0_10px_#ef4444]" />
              <span className="text-xs font-bold text-slate-300">탈분극</span>
            </div>
          </div>
        </header>

        <main className="space-y-8">
        {/* Unmyelinated Axon */}
        <div className="bg-slate-900/50 rounded-3xl p-6 border border-slate-800 relative overflow-hidden">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-slate-300 uppercase tracking-widest">Unmyelinated Axon</h2>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Time</span>
              <span className="text-xl font-mono text-blue-400">{(signal.unmyelinated.timeTaken / 1000).toFixed(2)}s</span>
            </div>
          </div>
          
          <div className="relative h-32 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
            {/* Axon Membrane */}
            <div className="absolute inset-x-0 top-1/4 h-1/2 border-y border-slate-700/50 bg-slate-900/30" />
            
            {/* Depolarization Wave (Red Gradient Glow) */}
            {signal.unmyelinated.active && (
              <div 
                className="absolute top-1/4 h-1/2 bg-gradient-to-r from-transparent via-red-600 to-transparent opacity-90"
                style={{ 
                  left: `${((signal.unmyelinated.x - SIGNAL_WIDTH) / AXON_LENGTH) * 100}%`,
                  width: `${(SIGNAL_WIDTH * 2 / AXON_LENGTH) * 100}%`,
                  boxShadow: '0 0 60px rgba(239, 68, 68, 0.9), inset 0 0 30px rgba(239, 68, 68, 0.5)',
                  borderRadius: '100px'
                }}
              />
            )}

            {/* Ions */}
            {ions.map(ion => (
              <IonParticle 
                key={ion.id} 
                ion={ion} 
                signalX={signal.unmyelinated.x} 
                active={signal.unmyelinated.active} 
              />
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500 text-center italic">Continuous conduction: Ion channels open sequentially along the entire membrane.</p>
        </div>

        {/* Myelinated Axon */}
        <div className="bg-slate-900/50 rounded-3xl p-6 border border-slate-800 relative overflow-hidden">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-slate-300 uppercase tracking-widest">Myelinated Axon</h2>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Time</span>
              <span className="text-xl font-mono text-amber-400">{(signal.myelinated.timeTaken / 1000).toFixed(2)}s</span>
            </div>
          </div>
          
          <div className="relative h-32 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
            {/* Axon Membrane */}
            <div className="absolute inset-x-0 top-1/4 h-1/2 border-y border-slate-700/50 bg-slate-900/30" />
            
            {/* Myelin Sheaths (Insulation) */}
            <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
              {Array.from({ length: NODE_COUNT - 1 }).map((_, i) => (
                <div key={i} className="h-12 flex-1 mx-2 bg-slate-700/80 rounded-md border border-slate-600 flex items-center justify-center">
                  <span className="text-[10px] text-slate-500 font-bold uppercase rotate-90 md:rotate-0">Myelin</span>
                </div>
              ))}
            </div>

            {/* Nodes of Ranvier (Ion Channels concentrated here) */}
            <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
              {Array.from({ length: NODE_COUNT }).map((_, i) => (
                <div key={i} className="w-4 h-16 bg-blue-500/10 border-x border-blue-500/20 z-10" />
              ))}
            </div>

            {/* Depolarization at Nodes (Red) */}
            {signal.myelinated.active && Array.from({ length: NODE_COUNT }).map((_, i) => {
              const nodeX = (i * AXON_LENGTH) / (NODE_COUNT - 1);
              const isCurrentNode = signal.myelinated.currentNode === i;
              const isAtNode = signal.myelinated.state === 'atNode';
              const isActive = isCurrentNode && isAtNode;
              
              return (
                <div 
                  key={i}
                  className={`absolute top-1/4 h-1/2 transition-all duration-200 ${isActive ? 'bg-red-500 opacity-100' : 'opacity-0'}`}
                  style={{ 
                    left: `${(nodeX / AXON_LENGTH) * 100}%`,
                    width: '20px',
                    transform: 'translateX(-50%)',
                    boxShadow: isActive ? '0 0 40px rgba(239, 68, 68, 1)' : 'none',
                    zIndex: 20
                  }}
                />
              );
            })}

            {/* Local Current Flow (Yellow pulse inside myelin) */}
            {signal.myelinated.active && signal.myelinated.state === 'jumping' && (
              <motion.div 
                className="absolute top-1/2 -translate-y-1/2 h-2 bg-gradient-to-r from-transparent via-yellow-400 to-yellow-200 shadow-[0_0_15px_#facc15] z-0 rounded-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{ 
                  left: `${(signal.myelinated.currentNode * (AXON_LENGTH / (NODE_COUNT - 1)) / AXON_LENGTH) * 100}%`,
                  width: `${((signal.myelinated.x - (signal.myelinated.currentNode * (AXON_LENGTH / (NODE_COUNT - 1)))) / AXON_LENGTH) * 100}%`
                }}
              />
            )}

            {/* Ions (Only moving at nodes) */}
            {ions.map(ion => {
              const nodeDistance = AXON_LENGTH / (NODE_COUNT - 1);
              const nearestNodeIdx = Math.round(ion.baseX / nodeDistance);
              const nearestNodeX = nearestNodeIdx * nodeDistance;
              const isAtNode = Math.abs(ion.baseX - nearestNodeX) < 15;
              
              // Only render ions near nodes for myelinated axon to show where exchange happens
              if (!isAtNode) return null;

              return (
                <IonParticle 
                  key={ion.id} 
                  ion={ion} 
                  signalX={signal.myelinated.x} 
                  active={signal.myelinated.active} 
                  isMyelinated={true}
                  myelinatedState={signal.myelinated.state}
                  stateTimer={signal.myelinated.stateTimer}
                />
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500 text-center italic">Saltatory conduction: Ion exchange only occurs at the Nodes of Ranvier, allowing the signal to jump.</p>
        </div>
      </main>

      {/* Controls */}
        <section className="bg-slate-900/80 backdrop-blur-md p-8 rounded-[3rem] border border-slate-800 flex flex-wrap items-center justify-center gap-8 lg:gap-16 shadow-2xl relative z-10">
          <div className="flex items-center gap-6">
            <button 
              onClick={isPlaying ? () => setIsPlaying(false) : startSimulation}
              className={`w-16 h-16 rounded-3xl flex items-center justify-center transition-all active:scale-95 shadow-xl ${
                isPlaying ? 'bg-slate-700 text-slate-200 hover:bg-slate-600' : 'bg-red-600 text-white hover:bg-red-700'
              }`}
            >
              {isPlaying ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
            </button>
            <button 
              onClick={resetSimulation}
              className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center hover:bg-slate-700 transition-colors active:scale-95 border border-slate-700"
            >
              <RotateCcw size={20} />
            </button>
          </div>

          <div className="flex flex-col gap-3 min-w-[240px]">
            <div className="flex justify-between items-center text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
              <span className="flex items-center gap-2"><Gauge size={14} /> Simulation Speed</span>
              <span className="text-red-500">{speedMultiplier}x</span>
            </div>
            <input 
              type="range" 
              min="0.5" 
              max="3" 
              step="0.1" 
              value={speedMultiplier} 
              onChange={(e) => setSpeedMultiplier(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-600"
            />
          </div>

          <div className="hidden lg:flex flex-col gap-1 text-center bg-slate-950/50 px-6 py-3 rounded-2xl border border-slate-800">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Speed Ratio</span>
            <span className="text-2xl font-bold text-white">
              ~{(MYELINATED_BASE_SPEED / UNMYELINATED_BASE_SPEED).toFixed(1)}x <span className="text-sm font-normal text-slate-500">Faster</span>
            </span>
          </div>
        </section>
      </div>

      <footer className="bg-slate-950 border-t border-slate-900 py-12">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-red-600 rounded-xl flex items-center justify-center text-white font-black">N</div>
            <span className="text-xl font-bold text-white tracking-tighter">NeuralPulse</span>
          </div>
          <p className="text-slate-600 text-xs uppercase tracking-[0.3em] font-medium text-center">
            &copy; 2026 NeuralPulse Lab &bull; Biological Signal Conduction Model
          </p>
          <div className="flex gap-4">
            <div className="w-8 h-8 rounded-full bg-slate-900 border border-slate-800" />
            <div className="w-8 h-8 rounded-full bg-slate-900 border border-slate-800" />
          </div>
        </div>
      </footer>

      {/* Completion Modal */}
      <AnimatePresence>
        {(signal.unmyelinated.finished && signal.myelinated.finished) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-slate-900 p-8 rounded-[3rem] border border-slate-800 max-w-md w-full text-center space-y-6 shadow-2xl"
            >
              <div className="w-16 h-16 bg-red-500/20 text-red-500 rounded-full flex items-center justify-center mx-auto">
                <Zap size={32} />
              </div>
              <h2 className="text-2xl font-bold text-white">Transmission Complete</h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Unmyelinated</span>
                  <span className="text-xl font-mono text-blue-400">{(signal.unmyelinated.timeTaken / 1000).toFixed(2)}s</span>
                </div>
                <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Myelinated</span>
                  <span className="text-xl font-mono text-amber-400">{(signal.myelinated.timeTaken / 1000).toFixed(2)}s</span>
                </div>
              </div>
              <p className="text-slate-400 text-sm">
                Saltatory conduction in the myelinated axon allows for rapid signal propagation by bypassing insulated segments.
              </p>
              <button 
                onClick={resetSimulation}
                className="w-full py-4 bg-white text-slate-950 rounded-2xl font-bold hover:bg-slate-200 transition-colors"
              >
                Restart Simulation
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
