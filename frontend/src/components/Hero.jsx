import React from 'react';
import { ShieldCheck, Sparkles, Clock, CheckCircle2, ArrowRight } from 'lucide-react';

export default function Hero({ onOpenReport }) {
  return (
    <section className="pt-28 pb-12 px-4 max-w-6xl mx-auto text-center relative">
      
      {/* Top Tagline Pill */}
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAE3D2]/80 border border-[#3D4D29]/15 text-[#3D4D29] text-xs font-semibold mb-6 tracking-wide shadow-xs">
        <Sparkles className="w-3.5 h-3.5 text-[#283618]" />
        <span>GLA University Mathura · Algorithmic Campus Lost & Found</span>
      </div>

      {/* Main Headline */}
      <h1 className="font-serif-heading text-4xl sm:text-6xl md:text-7xl lg:text-[76px] font-normal tracking-tight text-[#283618] leading-[1.08] mb-6">
        Lost it on campus? <br className="hidden sm:inline" />
        <span className="font-display-italic italic font-normal text-[#3D4D29] relative inline-block">
          Consider it gotIT.
          {/* Organic Hand-Drawn Olive Underline */}
          <svg className="absolute -bottom-2.5 left-0 w-full text-[#606C38]/40" height="9" viewBox="0 0 400 9" fill="none" preserveAspectRatio="none">
            <path d="M2 7C120 2 280 2 398 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
        </span>
      </h1>

      {/* Subtext */}
      <p className="text-sm sm:text-base md:text-lg text-[#556B2F] font-normal max-w-2xl mx-auto leading-relaxed mb-8">
        gotIT pairs lost campus items with real-time finder reports before lunch. Multi-factor color &amp; location matching, 30-second claims, and live property archives.
      </p>

      {/* Primary Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
        <button
          onClick={() => onOpenReport('lost')}
          className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] font-bold text-xs uppercase tracking-wider shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2"
        >
          <span>I Lost An Item</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => onOpenReport('found')}
          className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-white hover:bg-[#F7F4EE] text-[#283618] border border-[#3D4D29]/25 font-bold text-xs uppercase tracking-wider shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>I've Found An Item</span>
          <CheckCircle2 className="w-3.5 h-3.5 text-[#606C38]" />
        </button>
      </div>
    </section>
  );
}
