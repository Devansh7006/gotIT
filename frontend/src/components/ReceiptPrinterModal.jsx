import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { X, Printer, RotateCcw, ArrowRight, Volume2, VolumeX, Sparkles, Check } from 'lucide-react';

export default function ReceiptPrinterModal({
  isOpen,
  onClose,
  report,
  matches = [],
  onViewMatches
}) {
  const [printKey, setPrintKey] = useState(0);
  const [isPrinting, setIsPrinting] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioContextRef = useRef(null);

  // Play realistic acoustic thermal receipt printer sound
  const playThermalPrinterSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      
      const ctx = new AudioContext();
      audioContextRef.current = ctx;

      // Series of mechanical thermal stepper motor pulses
      const pulseTimes = [0.1, 0.45, 0.8, 1.15, 1.5, 1.85, 2.2, 2.55];
      pulseTimes.forEach((time) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(680, ctx.currentTime + time);
        osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + time + 0.18);

        gain.gain.setValueAtTime(0.12, ctx.currentTime + time);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + time + 0.18);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(ctx.currentTime + time);
        osc.stop(ctx.currentTime + time + 0.2);
      });

      // Paper guillotine cutter snap at 2.9s
      const cutOsc = ctx.createOscillator();
      const cutGain = ctx.createGain();
      cutOsc.type = 'triangle';
      cutOsc.frequency.setValueAtTime(220, ctx.currentTime + 2.9);
      cutOsc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 3.05);

      cutGain.gain.setValueAtTime(0.35, ctx.currentTime + 2.9);
      cutGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3.05);

      cutOsc.connect(cutGain);
      cutGain.connect(ctx.destination);

      cutOsc.start(ctx.currentTime + 2.9);
      cutOsc.stop(ctx.currentTime + 3.1);

    } catch (e) {
      // Audio playback allowed without blocking
    }
  };

  const startPrinting = () => {
    setIsPrinting(true);
    setPrintKey(prev => prev + 1);
    playThermalPrinterSound();

    // After 3.1s, printing completes and confetti fires
    setTimeout(() => {
      setIsPrinting(false);
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#dc2626', '#283618', '#606C38', '#dfcaa7']
      });
    }, 3100);
  };

  useEffect(() => {
    if (isOpen) {
      startPrinting();
    }
    return () => {
      if (audioContextRef.current) {
        try { audioContextRef.current.close(); } catch (e) {}
      }
    };
  }, [isOpen, report]);

  if (!isOpen || !report) return null;

  // Format date like: "03/10 2024 11.26"
  const formatDate = (dateStr) => {
    const d = dateStr ? new Date(dateStr) : new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month} ${year} ${hours}.${minutes}`;
  };

  const receiptNo = String(report.id || '001256').padStart(6, '0');
  const formattedDate = formatDate(report.event_time || report.created_at);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      
      <div className="relative w-full max-w-md my-8 flex flex-col items-center">

        {/* Top Control Bar */}
        <div className="flex items-center justify-between w-full max-w-[340px] sm:max-w-[370px] mb-3 px-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
            <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-[#E9EDC9]">
              Thermal Receipt Dispenser
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F7F4EE] transition-all"
              title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F7F4EE] transition-all"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ========================================================
             THERMAL PRINTER DISPENSER HOUSING (Physical Hardware Mouth)
           ======================================================== */}
        <div className="w-full max-w-[340px] sm:max-w-[370px] z-30">
          <div className="relative bg-gradient-to-b from-[#222720] via-[#161a15] to-[#0d100c] rounded-t-2xl px-5 pt-3.5 pb-2 shadow-2xl border-t border-x border-[#384624]/60">
            {/* Metallic Brushed Header Accent */}
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono tracking-widest text-[#CCD5AE] font-bold uppercase">
                  GLA* THERMAL-PRINT MK-IV
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[8px] font-mono uppercase text-[#CCD5AE]/70">
                  {isPrinting ? 'FEEDING' : 'READY'}
                </span>
                <span className={`w-2 h-2 rounded-full ${isPrinting ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`}></span>
              </div>
            </div>

            {/* Dispenser Ejection Mouth / Slot Cutout */}
            <div className="relative h-4 bg-[#080a07] rounded-sm shadow-inner border border-black/80 flex items-center justify-center overflow-hidden">
              {/* Serrated metallic cutter blade edge */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-b from-[#4a5840] to-transparent opacity-80"></div>
              {/* Paper slit shadow */}
              <div className="w-full h-1 bg-black/90"></div>
            </div>
          </div>
        </div>

        {/* ========================================================
             EMERGING THERMAL PAPER RECEIPT
           ======================================================== */}
        <div className="relative w-full max-w-[325px] sm:max-w-[350px] overflow-hidden -mt-1 z-20">
          
          <div 
            key={`receipt-${printKey}`}
            className="receipt-feed-animation"
          >
            {/* The Physical Paper Container */}
            <div className="bg-[#FAF8F5] text-[#1c1917] px-6 pt-5 pb-7 shadow-2xl relative select-text border-x border-[#e2dcd2] font-mono text-[11px] leading-relaxed receipt-paper-jagged">
              
              {/* Receipt Top Header */}
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm font-black tracking-widest text-[#dc2626] uppercase font-sans">
                  RECEIPT
                </span>
                <span className="text-xs font-mono font-bold tracking-wider text-[#1c1917]">
                  No. {receiptNo}
                </span>
              </div>

              {/* Red Handwritten Script Logo Header */}
              <div className="text-center my-3">
                <h1 
                  className="text-4xl sm:text-5xl font-normal text-[#dc2626] leading-none select-none tracking-normal"
                  style={{ fontFamily: "'Yellowtail', 'Caveat', cursive", transform: "rotate(-2.5deg)" }}
                >
                  gotIT* Mathura
                </h1>
                <div className="text-[10px] font-mono uppercase tracking-widest text-[#dc2626] font-bold mt-1">
                  CAMPUS PROPERTY ARCHIVE
                </div>
                <div className="text-[9px] font-mono text-[#57534e] mt-1 tracking-tight">
                  /Embrace the Heritage, Track the Legend/
                </div>
              </div>

              {/* Dashed Divider Line */}
              <div className="border-t border-dashed border-[#1c1917]/70 my-3"></div>

              {/* Date Line */}
              <div className="text-center font-mono font-bold text-xs tracking-wider text-[#1c1917] py-0.5">
                DATE: {formattedDate}
              </div>

              {/* Dashed Divider Line */}
              <div className="border-t border-dashed border-[#1c1917]/70 my-3"></div>

              {/* Line Items with Dot Leaders */}
              <div className="space-y-3.5 my-4 text-[11px] font-mono">
                
                {/* Item Category */}
                <div>
                  <div className="font-bold text-[#1c1917] capitalize">
                    {report.category_raw || 'Unspecified Item'}
                  </div>
                  <div className="flex items-baseline justify-between text-[#44403c]">
                    <span className="text-[10px] text-[#78716c]">Campus Property Class</span>
                    <span className="dotted-leader flex-1 mx-2"></span>
                    <span className="font-bold text-[#1c1917]">#L-{report.id}</span>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <div className="font-bold text-[#1c1917]">
                    Physical Description
                  </div>
                  <div className="flex items-baseline justify-between text-[#44403c]">
                    <span className="text-[10px] text-[#78716c] truncate max-w-[170px]">
                      "{report.description_raw}"
                    </span>
                    <span className="dotted-leader flex-1 mx-2"></span>
                    <span className="font-bold text-[#dc2626]">LOGGED</span>
                  </div>
                </div>

                {/* Location */}
                <div>
                  <div className="font-bold text-[#1c1917]">
                    Expected Location
                  </div>
                  <div className="flex items-baseline justify-between text-[#44403c]">
                    <span className="text-[10px] text-[#78716c] truncate max-w-[170px]">
                      {report.location_text || 'GLA Campus'}
                    </span>
                    <span className="dotted-leader flex-1 mx-2"></span>
                    <span className="font-bold text-[#1c1917]">TRACKED</span>
                  </div>
                </div>

                {/* Reporter */}
                <div>
                  <div className="flex items-baseline justify-between text-[#1c1917]">
                    <span className="font-bold">Reporter: {report.person_name}</span>
                    <span className="dotted-leader flex-1 mx-2"></span>
                    <span className="font-bold text-emerald-800">CONFIRMED</span>
                  </div>
                </div>

              </div>

              {/* Dashed Divider Line */}
              <div className="border-t border-dashed border-[#1c1917]/70 my-3"></div>

              {/* Total / Status Summary */}
              <div className="flex items-center justify-between text-xs sm:text-sm font-bold font-mono tracking-wider py-1">
                <span>TOTAL:</span>
                <span className="text-[#dc2626]">1 REPORT REGISTERED</span>
              </div>

              {/* Dashed Divider Line */}
              <div className="border-t border-dashed border-[#1c1917]/70 my-3"></div>

              {/* Authentic High-Density SVG Barcode */}
              <div className="my-4 flex flex-col items-center">
                <svg className="w-full max-w-[260px] h-14" viewBox="0 0 280 50">
                  {/* Outer & inner quiet zones */}
                  <rect x="0" y="0" width="280" height="50" fill="transparent" />
                  {/* Generated crisp barcode lines */}
                  {[
                    4, 2, 6, 2, 1, 4, 2, 5, 1, 3, 6, 2, 4, 1, 2, 5, 3, 2, 1, 4, 5, 2, 
                    1, 3, 2, 6, 4, 1, 3, 2, 5, 1, 4, 2, 3, 6, 1, 2, 4, 5, 2, 1, 3, 4, 
                    2, 5, 1, 3, 6, 2, 4, 1, 3, 5, 2, 1, 4, 2, 6, 3, 1, 5, 2, 4
                  ].map((w, idx) => {
                    const x = 12 + idx * 4.1;
                    return (
                      <rect 
                        key={idx} 
                        x={x} 
                        y="2" 
                        width={w > 3 ? 2.5 : 1.2} 
                        height="46" 
                        fill="#1c1917" 
                      />
                    );
                  })}
                </svg>
                <div className="text-[9px] font-mono tracking-[0.3em] text-[#44403c] mt-1 uppercase">
                  * L - {report.id} - GLA - MATHURA *
                </div>
              </div>

              {/* Red Handwritten Script Thank You! */}
              <div className="text-center my-3">
                <div 
                  className="text-3xl sm:text-4xl text-[#dc2626] font-normal leading-none select-none"
                  style={{ fontFamily: "'Yellowtail', 'Caveat', cursive", transform: "rotate(-3deg)" }}
                >
                  Thank You!
                </div>
              </div>

              {/* Halftone / Grunge Bottom Details */}
              <div className="pt-3 border-t border-[#1c1917]/20 flex items-center justify-between text-[8px] font-mono text-[#57534e] uppercase tracking-wider">
                <div>tel: 1800-GLA-CAMPUS</div>
                <div className="font-bold">WESTTENTHDENIM / GLA MATHURA</div>
              </div>

            </div>

            {/* Jagged Sawtooth Paper Cut Bottom Edge */}
            <div className="receipt-sawtooth-bottom w-full h-3"></div>

          </div>

        </div>

        {/* ========================================================
             BOTTOM ACTION CONTROLS (Displayed after printing finishes)
           ======================================================== */}
        <div className={`w-full max-w-[340px] sm:max-w-[370px] mt-4 flex flex-col gap-2 transition-all duration-300 ${isPrinting ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}>
          
          <div className="flex items-center gap-2">
            <button
              onClick={startPrinting}
              className="flex-1 py-2 px-3 rounded-xl bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
              title="Watch thermal receipt print again"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-print ↺</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex-1 py-2 px-3 rounded-xl bg-white hover:bg-[#F7F4EE] text-[#283618] border border-[#3D4D29]/25 text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#606C38]" />
              <span>Save / Print</span>
            </button>
          </div>

          {matches && matches.length > 0 ? (
            <button
              onClick={() => {
                onClose();
                if (onViewMatches) onViewMatches();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>View {matches.length} Algorithmic Matches Found →</span>
            </button>
          ) : (
            <button
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-[#EAE3D2] hover:bg-[#D8CCA8] text-[#283618] text-xs font-mono font-bold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
            >
              Done · Return to Campus Registry
            </button>
          )}

        </div>

      </div>

    </div>
  );
}
