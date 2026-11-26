import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Sparkles, RotateCcw, CheckCircle2 } from 'lucide-react';

export default function ReunitedStampEffect({
  item,
  onFinish,
  autoStart = true
}) {
  const [stampKey, setStampKey] = useState(0);
  const [stamped, setStamped] = useState(false);

  // Synthesize realistic acoustic stamp thud sound using browser Web Audio API
  const playStampSound = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();

      // 1. Heavy physical wood/rubber thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.18);

      gain.gain.setValueAtTime(0.7, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);

      // 2. Paper slap snap
      const snapOsc = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snapOsc.type = 'sine';
      snapOsc.frequency.setValueAtTime(450, ctx.currentTime);
      snapOsc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.08);

      snapGain.gain.setValueAtTime(0.4, ctx.currentTime);
      snapGain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);

      snapOsc.connect(snapGain);
      snapGain.connect(ctx.destination);

      snapOsc.start(ctx.currentTime);
      snapOsc.stop(ctx.currentTime + 0.1);
    } catch (e) {
      // Audio playback allowed without blocking
    }
  };

  const triggerStampAnimation = () => {
    setStamped(false);
    setStampKey(prev => prev + 1);

    // Audio & Confetti timing synchronized with stamp impact at 480ms
    setTimeout(() => {
      playStampSound();
      setStamped(true);
      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.65 },
        colors: ['#1e3a8a', '#2563eb', '#606C38', '#DDA15E', '#283618']
      });
    }, 480);
  };

  useEffect(() => {
    if (autoStart) {
      triggerStampAnimation();
    }
  }, [autoStart]);

  return (
    <div className="relative flex flex-col items-center justify-center p-4 py-8 overflow-hidden">
      
      {/* Interactive Stamp Re-trigger Header */}
      <div className="flex items-center justify-between w-full max-w-sm mb-4 px-2">
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#1e3a8a] flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Official Reunited Handover</span>
        </span>
        <button
          onClick={triggerStampAnimation}
          className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#EAE3D2] hover:bg-[#D8CCA8] text-[#283618] flex items-center gap-1 transition-all"
          title="Watch stamp slam down again"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Re-stamp Tag</span>
        </button>
      </div>

      {/* Kraft Tag Target Container */}
      <div 
        key={`card-${stampKey}`} 
        className="stamp-card-shake relative w-full max-w-sm p-6 pt-8 rounded-2xl border-2 border-[#1e3a8a]/40 bg-[#dfcaa7] shadow-xl overflow-hidden"
      >
        {/* Brass Grommet */}
        <div className="luggage-grommet"></div>

        {/* Shockwave Ring at Stamp Impact Point */}
        <div 
          key={`shockwave-${stampKey}`}
          className="ink-shockwave absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border-4 border-[#1e3a8a]/40 pointer-events-none"
        ></div>

        {/* Tag Header Info */}
        <div className="flex items-start justify-between mb-3 border-b border-[#5c4033]/20 pb-2">
          <div>
            <span className="text-[9px] font-mono tracking-widest uppercase text-[#5c4033] block">
              GLA Campus Registry
            </span>
            <span className="text-[10px] font-mono font-bold text-[#3d2817]">
              PROPERTY NO. #{item?.id ? `R-${item.id}` : 'REUNITED'}
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
            HANDOVER VERIFIED
          </span>
        </div>

        {/* Item Title & Quoted Details */}
        <h4 className="font-serif-heading text-lg font-bold text-[#283618] capitalize mb-1">
          {item?.category_raw || item?.category || 'Campus Item'}
        </h4>
        <p className="text-xs text-[#5c4033] italic mb-4 line-clamp-2">
          "{item?.description_raw || item?.description || 'Item returned safely to owner.'}"
        </p>

        <div className="text-[10px] font-mono text-[#3d2817] space-y-1 pt-2 border-t border-[#5c4033]/15">
          <div>📍 <strong>Zone:</strong> {item?.zone_name || item?.location || 'GLA Campus'}</div>
          <div>👤 <strong>Reunited By:</strong> {item?.person_name || item?.person || 'Student'}</div>
        </div>

        {/* Centered Inked Rubber Stamp Impression */}
        <div 
          key={`stamp-${stampKey}`}
          className="ink-stamp-animated absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
        >
          <div className="rubber-stamp-reunited text-center shadow-lg">
            <div className="text-[9px] font-mono tracking-widest opacity-80 mb-0.5">
              ★ GLA UNIVERSITY ARCHIVE ★
            </div>
            <div className="text-xl sm:text-2xl font-black tracking-wider leading-none">
              REUNITED
            </div>
            <div className="text-[8px] font-mono tracking-widest mt-1 opacity-90 border-t border-[#1e3a8a]/30 pt-0.5">
              VERIFIED PROPERTY HANDOVER
            </div>
          </div>
        </div>

      </div>

      {/* Physical 3D Wooden Stamp Tool (Descends, Slams down, and Lifts) */}
      <div 
        key={`tool-${stampKey}`}
        className="stamp-tool-slamming absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-50 flex flex-col items-center"
      >
        {/* Turned Wooden Knob Handle */}
        <div className="w-8 h-14 rounded-full bg-gradient-to-r from-[#4a2e16] via-[#7a4e27] to-[#3a200e] shadow-2xl border border-[#2b1609] relative flex items-center justify-center">
          <div className="w-1.5 h-10 rounded-full bg-white/20 absolute top-2 left-2 blur-[0.5px]"></div>
        </div>

        {/* Brass Ferrule Connector */}
        <div className="w-12 h-3 bg-gradient-to-r from-[#b38728] via-[#fbf5b7] to-[#9e721d] rounded-sm shadow-md border-y border-[#705213]"></div>

        {/* Wooden Stamp Head Base */}
        <div className="w-36 h-6 bg-gradient-to-b from-[#5c3a21] to-[#3b2311] rounded-md shadow-2xl border border-[#26150a] relative">
          <div className="w-full h-1 bg-white/25 rounded-t"></div>
        </div>

        {/* Rubber Cushion Layer */}
        <div className="w-34 h-2.5 bg-[#171717] rounded-b-sm border-t border-black/40"></div>
      </div>

    </div>
  );
}
