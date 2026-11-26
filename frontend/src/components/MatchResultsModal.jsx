import React from 'react';
import { X, Sparkles, CheckCircle2, ArrowRight, ShieldCheck, MapPin, Clock } from 'lucide-react';

export default function MatchResultsModal({
  isOpen,
  onClose,
  report,
  matches = [],
  onOpenClaim
}) {
  if (!isOpen || !report) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#F7F4EE] rounded-3xl border border-[#3D4D29]/20 w-full max-w-xl overflow-hidden shadow-2xl flex flex-col">
        
        {/* Header */}
        <div className="p-5 px-6 flex items-center justify-between border-b border-[#3D4D29]/15">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#283618]" />
            <h3 className="font-serif-heading text-xl font-bold text-[#283618]">
              Instant Algorithmic Match Results
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/10 text-[#3D4D29] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="p-3.5 rounded-2xl bg-white border border-[#3D4D29]/15">
            <span className="text-[9px] font-mono uppercase text-[#606C38] font-bold block">
              Your {report.type.toUpperCase()} Report
            </span>
            <div className="font-bold text-sm text-[#283618]">{report.category_raw}</div>
            <p className="text-xs text-[#556B2F] italic mt-0.5">"{report.description_raw}"</p>
          </div>

          <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29]">
            {matches.length > 0 ? `Found ${matches.length} Potential Matches` : 'No Immediate Match'}
          </h4>

          {matches.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-white/70 border border-[#3D4D29]/15">
              <CheckCircle2 className="w-8 h-8 text-[#606C38] mx-auto mb-2 opacity-60" />
              <p className="text-xs text-[#283618] font-semibold">
                No matching found items yet, but your report is live!
              </p>
              <p className="text-[11px] text-[#556B2F] mt-1">
                We'll automatically notify you via the bell drawer as soon as a finder logs an item matching your description.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {matches.map((m) => {
                const labelColor = 
                  m.label === 'Strong'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : m.label === 'Likely'
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-stone-100 text-stone-700 border-stone-200';

                return (
                  <div key={m.id} className="p-4 rounded-2xl bg-white border border-[#3D4D29]/15 shadow-xs">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="font-bold text-xs text-[#283618] capitalize">
                          {m.category_raw || m.category_norm}
                        </div>
                        <div className="text-[10px] text-[#556B2F]">
                          Reported by {m.person_name} · 📍 {m.zone_name || 'Campus Zone'}
                        </div>
                      </div>
                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${labelColor}`}>
                        {m.label} ({Math.round(m.score)}%)
                      </span>
                    </div>

                    <p className="text-[11px] text-[#5c4033] italic mb-3">
                      "{m.description_raw}"
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-[#3D4D29]/10">
                      <div className="text-[10px] font-mono text-[#606C38]">
                        {Array.isArray(m.reasons) ? m.reasons.join(' · ') : 'TF-IDF semantic match'}
                      </div>
                      <button
                        onClick={() => {
                          const lostObj = report.type === 'lost' ? report : { id: m.lost_id || m.id, ...m };
                          const foundObj = report.type === 'found' ? report : { id: m.found_id || m.id, ...m };
                          onOpenClaim(lostObj, foundObj);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#283618] text-[#F7F4EE] text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1 hover:bg-[#3D4D29]"
                      >
                        <span>Reunite</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2">
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-full bg-[#EAE3D2] text-[#283618] text-xs font-mono font-bold uppercase tracking-wider hover:bg-[#D8CCA8] transition-all"
            >
              Close &amp; View All Archive Tags
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
