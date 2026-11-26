import React, { useState, useMemo } from 'react';
import { Search, Filter, Tag, ArrowUpRight, BellRing, Sparkles, CheckCircle2, Clock, MapPin, User, Printer } from 'lucide-react';

export default function ArchiveDossier({
  reports,
  currentUser,
  onOpenClaim,
  onPingOwner,
  onOpenReport,
  onViewReceipt,
  categories = []
}) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'lost' | 'found' | 'mine' | 'reunited'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'score'

  // Filter and sort reports
  const filteredReports = useMemo(() => {
    return reports.filter((item) => {
      // Tab filter
      if (activeTab === 'lost' && item.type !== 'lost') return false;
      if (activeTab === 'found' && item.type !== 'found') return false;
      if (activeTab === 'reunited' && item.status !== 'reunited') return false;
      if (activeTab === 'mine') {
        if (!currentUser) return false;
        if (item.user_id !== currentUser.id && item.person_name?.toLowerCase() !== currentUser.name?.toLowerCase()) {
          return false;
        }
      }

      // Category filter
      if (selectedCategory && item.category_norm !== selectedCategory) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCategory = item.category_raw?.toLowerCase().includes(q) || item.category_norm?.toLowerCase().includes(q);
        const matchesDesc = item.description_raw?.toLowerCase().includes(q);
        const matchesZone = item.zone_name?.toLowerCase().includes(q) || item.location_text?.toLowerCase().includes(q);
        const matchesPerson = item.person_name?.toLowerCase().includes(q);
        if (!matchesCategory && !matchesDesc && !matchesZone && !matchesPerson) return false;
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === 'score') {
        const scoreA = a.matches?.[0]?.score || a.top_matches?.[0]?.score || 0;
        const scoreB = b.matches?.[0]?.score || b.top_matches?.[0]?.score || 0;
        return scoreB - scoreA;
      }
      // 'recent'
      return new Date(b.created_at || b.event_time) - new Date(a.created_at || a.event_time);
    });
  }, [reports, activeTab, selectedCategory, searchQuery, sortBy, currentUser]);

  const totalAll = reports.length;
  const totalLost = reports.filter((r) => r.type === 'lost').length;
  const totalFound = reports.filter((r) => r.type === 'found').length;
  const totalReunited = reports.filter((r) => r.status === 'reunited').length;

  return (
    <section id="registry" className="max-w-6xl mx-auto px-4 pb-24 scroll-mt-28">
      
      {/* ========================================================
           DISTINCT ARCHIVE HEADER WITH CAMPUS TELEMETRY METRICS
           (Completely differentiated from the main Hero section)
         ======================================================== */}
      <div className="p-6 md:p-8 rounded-3xl glass-card flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-sm border border-[#3D4D29]/15 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAE3D2] border border-[#3D4D29]/20 text-[#283618] text-[11px] font-mono font-bold tracking-wider uppercase mb-3">
            <span className="w-2 h-2 rounded-full bg-[#606C38] animate-pulse"></span>
            <span>Live Campus Ledger · {totalAll} Reports</span>
          </div>
          <h2 className="font-serif-heading text-2xl sm:text-3xl md:text-4xl text-[#283618] font-bold tracking-tight">
            Campus Property Registry
          </h2>
          <p className="text-xs sm:text-sm text-[#556B2F] font-normal max-w-xl mt-1.5 leading-relaxed">
            Every item is tracked as an authenticated archival kraft tag with multi-factor TF-IDF scoring, zero-photo privacy protection, and a 6-stage verification workflow.
          </p>
        </div>

        {/* Live Metrics */}
        <div className="grid grid-cols-3 gap-3 w-full lg:w-auto">
          <div className="p-3.5 rounded-2xl bg-white/70 border border-[#3D4D29]/10 text-center min-w-[100px]">
            <div className="text-base sm:text-lg font-bold font-mono text-[#283618]">94.2%</div>
            <div className="text-[10px] uppercase font-semibold text-[#606C38] tracking-wider mt-0.5">Match Rate</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/70 border border-[#3D4D29]/10 text-center min-w-[100px]">
            <div className="text-base sm:text-lg font-bold font-mono text-[#283618]">&lt; 4h</div>
            <div className="text-[10px] uppercase font-semibold text-[#606C38] tracking-wider mt-0.5">Median Window</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/70 border border-[#3D4D29]/10 text-center min-w-[100px]">
            <div className="text-base sm:text-lg font-bold font-mono text-[#283618]">Zero</div>
            <div className="text-[10px] uppercase font-semibold text-[#606C38] tracking-wider mt-0.5">Photo Leak</div>
          </div>
        </div>
      </div>

      {/* Control Strip: Tabs, Search, and Filters */}
      <div className="glass-card p-3 rounded-2xl border border-[#3D4D29]/15 mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs transition-all whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-[#283618] text-[#F7F4EE] font-bold shadow-xs'
                : 'bg-transparent text-[#3D4D29] hover:bg-white/80 font-medium'
            }`}
          >
            All Items ({totalAll})
          </button>
          <button
            onClick={() => setActiveTab('lost')}
            className={`px-3.5 py-1.5 rounded-full text-xs transition-all whitespace-nowrap ${
              activeTab === 'lost'
                ? 'bg-[#283618] text-[#F7F4EE] font-bold shadow-xs'
                : 'bg-transparent text-[#3D4D29] hover:bg-white/80 font-medium'
            }`}
          >
            Lost ({totalLost})
          </button>
          <button
            onClick={() => setActiveTab('found')}
            className={`px-3.5 py-1.5 rounded-full text-xs transition-all whitespace-nowrap ${
              activeTab === 'found'
                ? 'bg-[#283618] text-[#F7F4EE] font-bold shadow-xs'
                : 'bg-transparent text-[#3D4D29] hover:bg-white/80 font-medium'
            }`}
          >
            Found ({totalFound})
          </button>
          <button
            onClick={() => setActiveTab('mine')}
            className={`px-3.5 py-1.5 rounded-full text-xs transition-all whitespace-nowrap ${
              activeTab === 'mine'
                ? 'bg-[#283618] text-[#F7F4EE] font-bold shadow-xs'
                : 'bg-transparent text-[#3D4D29] hover:bg-white/80 font-medium'
            }`}
          >
            My Reports
          </button>
          <button
            onClick={() => setActiveTab('reunited')}
            className={`px-3.5 py-1.5 rounded-full text-xs transition-all whitespace-nowrap ${
              activeTab === 'reunited'
                ? 'bg-[#283618] text-[#F7F4EE] font-bold shadow-xs'
                : 'bg-transparent text-[#3D4D29] hover:bg-white/80 font-medium'
            }`}
          >
            Reunited ({totalReunited})
          </button>
        </div>

        {/* Search Input & Sorters */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-56">
            <Search className="w-3.5 h-3.5 text-[#606C38] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tag or location..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white/80 border border-[#3D4D29]/20 text-xs text-[#283618] placeholder-[#606C38]/60 focus:outline-none focus:border-[#283618]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-1.5 rounded-full bg-white/80 border border-[#3D4D29]/20 text-xs text-[#283618] font-medium focus:outline-none"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="score">Sort: Match Score</option>
          </select>
        </div>

      </div>

      {/* Luggage Tags Grid */}
      {filteredReports.length === 0 ? (
        <div className="py-20 text-center glass-card rounded-3xl border border-[#3D4D29]/15">
          <Tag className="w-8 h-8 text-[#606C38] mx-auto mb-3 opacity-60" />
          <h3 className="font-serif-heading text-xl font-bold text-[#283618] mb-1">
            No Archival Tags Found
          </h3>
          <p className="text-xs text-[#556B2F] max-w-md mx-auto">
            Try adjusting your search keywords or switching between the Lost and Found tabs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12 pt-4">
          {filteredReports.map((item, index) => {
            const isLost = item.type === 'lost';
            const isReunited = item.status === 'reunited';
            const topMatch = item.matches?.[0] || item.top_matches?.[0];
            const swayVariant = (index % 4) + 1;
            const staggerDelay = ((index % 6) * -0.75).toFixed(2);
            const entranceDelay = Math.min(index * 0.04, 0.5).toFixed(2);

            return (
              <div 
                key={`${item.type}-${item.id}`} 
                className="hanging-unit tag-drop-entrance"
                style={{ animationDelay: `${entranceDelay}s` }}
              >
                {/* Brass Hanging Wall Pin / Nail */}
                <div className="hanging-pin"></div>

                {/* Rustic Twisted Jute Twine Loop */}
                <div 
                  className="hanging-twine"
                  style={{ animationDelay: `${staggerDelay}s` }}
                ></div>

                {/* Hanging Kraft Luggage Tag */}
                <div 
                  className={`luggage-tag luggage-tag-sway-${swayVariant} p-6 pt-9 flex flex-col justify-between`}
                  style={{ animationDelay: `${staggerDelay}s` }}
                >
                  {/* Brass Grommet */}
                  <div className="luggage-grommet"></div>

                {/* Tag Header */}
                <div>
                  <div className="flex items-start justify-between mb-3 border-b border-[#5c4033]/20 pb-2">
                    <div>
                      <span className="text-[9px] font-mono tracking-widest uppercase text-[#5c4033] block">
                        The Campus Archive
                      </span>
                      <span className="text-[10px] font-mono font-bold text-[#3d2817]">
                        PROPERTY NO. #{isLost ? 'L' : 'F'}-{item.id}
                      </span>
                    </div>

                    {isReunited ? (
                      <span className="stamp-badge-reunited-animated">[ REUNITED ]</span>
                    ) : isLost ? (
                      <span className="stamp-badge-lost">[ LOST ]</span>
                    ) : (
                      <span className="stamp-badge-found">[ FOUND ]</span>
                    )}
                  </div>

                  {/* Stamped Ink Overlay for Reunited Items */}
                  {isReunited && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                      <div className="rubber-stamp-reunited transform -rotate-12 opacity-90 scale-95 shadow-md">
                        <div className="text-[8px] font-mono tracking-widest opacity-80 mb-0.5">
                          ★ GLA UNIVERSITY ARCHIVE ★
                        </div>
                        <div className="text-xl sm:text-2xl font-black tracking-wider leading-none">
                          REUNITED
                        </div>
                        <div className="text-[7px] font-mono tracking-widest mt-0.5 opacity-90 border-t border-[#1e3a8a]/30 pt-0.5">
                          VERIFIED PROPERTY HANDOVER
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Item Title & Category */}
                  <h3 className="font-serif-heading text-xl font-bold text-[#283618] mb-1 capitalize leading-snug">
                    {item.category_raw}
                  </h3>

                  {/* Clean Description */}
                  <p className="text-xs text-[#5c4033] italic mb-4 line-clamp-2">
                    "{item.description_raw}"
                  </p>

                  {/* Location & Time Stamp */}
                  <div className="space-y-1 text-[11px] font-mono text-[#3d2817] mb-4">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-[#5c4033]" />
                      <span className="font-bold">Zone:</span>
                      <span className="truncate">{item.zone_name || item.location_text || 'GLA Campus'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-[#5c4033]" />
                      <span className="font-bold">Time:</span>
                      <span>{item.event_time?.slice(0, 16) || 'Recently'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <User className="w-3 h-3 text-[#5c4033]" />
                      <span className="font-bold">Reported By:</span>
                      <span>{item.person_name}</span>
                    </div>
                  </div>
                </div>

                {/* Match Engine Dossier Bar */}
                <div className="pt-3 border-t border-[#5c4033]/20 mt-2">
                  {topMatch ? (
                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#5c4033] font-bold">
                          Algorithmic Pairing
                        </span>
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.2 rounded-full ${
                          topMatch.label === 'Strong'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : topMatch.label === 'Likely'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-stone-100 text-stone-700'
                        }`}>
                          {topMatch.label} ({Math.round(topMatch.score)}%)
                        </span>
                      </div>
                      <p className="text-[10px] text-[#5c4033] font-mono leading-tight">
                        {Array.isArray(topMatch.reasons) ? topMatch.reasons.slice(0, 2).join(' · ') : 'TF-IDF semantic match'}
                      </p>
                    </div>
                  ) : (
                    <div className="text-[10px] font-mono text-[#5c4033] mb-3">
                      Matching in progress across open reports...
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2">
                    {isReunited ? (
                      <div className="flex-1 py-2 px-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold font-mono tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Reunited &amp; Closed</span>
                      </div>
                    ) : isLost ? (
                      <button
                        onClick={() => {
                          if (!topMatch) {
                            alert("This item is actively waiting for an algorithmic match to be discovered. When someone reports finding it, you can begin the claim verification.");
                            return;
                          }
                          onOpenClaim(item, { id: topMatch.found_id || topMatch.id, ...topMatch });
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold font-mono tracking-wider uppercase transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                      >
                        <span>Reunite</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            if (!topMatch) {
                              alert("This found item has no matching lost reports yet. Once an owner reports their lost item, claim details will open.");
                              return;
                            }
                            onOpenClaim({ id: topMatch.lost_id || topMatch.id, ...topMatch }, item);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold font-mono tracking-wider uppercase transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                        >
                          <span>Claim Details</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        {topMatch && (
                          <button
                            onClick={() => onPingOwner(item.id, topMatch.lost_id || topMatch.id)}
                            className="p-2 rounded-xl bg-white/80 hover:bg-white text-[#283618] border border-[#5c4033]/30 transition-all cursor-pointer"
                            title="Ping Lost Owner"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}

                    {onViewReceipt && (
                      <button
                        onClick={() => onViewReceipt(item)}
                        className="p-2 rounded-xl bg-white/80 hover:bg-white text-[#283618] border border-[#5c4033]/30 transition-all shadow-xs cursor-pointer"
                        title="Print / View Thermal Receipt"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#283618]" />
                      </button>
                    )}
                  </div>
                </div>

                </div>

              </div>
            );
          })}
        </div>
      )}

    </section>
  );
}
