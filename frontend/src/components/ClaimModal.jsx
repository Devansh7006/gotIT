import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { X, ShieldCheck, CheckCircle2, MessageSquare, MapPin, KeyRound, AlertTriangle, Send, Sparkles } from 'lucide-react';
import { api } from '../api';
import ReunitedStampEffect from './ReunitedStampEffect';

export default function ClaimModal({
  isOpen,
  onClose,
  lostItem,
  foundItem,
  currentUser,
  zonesData,
  onClaimCompleted
}) {
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Stages state
  const [answerText, setAnswerText] = useState('');
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [issuedOtp, setIssuedOtp] = useState('');
  const [inputOtp, setInputOtp] = useState('');

  // Determine roles
  const isOwner = currentUser && lostItem && (lostItem.user_id === currentUser.id || lostItem.person_name === currentUser.name);
  const isFinder = currentUser && foundItem && (foundItem.user_id === currentUser.id || foundItem.person_name === currentUser.name);

  // Initialize or fetch existing claim
  useEffect(() => {
    if (!isOpen || !lostItem || !foundItem) return;

    const lId = lostItem.id || lostItem.lost_id;
    const fId = foundItem.id || foundItem.found_id;

    if (!lId || !fId) {
      setErrorMsg("Both Lost report ID and Found report ID are required to open a claim.");
      setLoading(false);
      return;
    }

    const initClaim = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        // Attempt to create or fetch claim
        const claimRes = await api.createClaim(lId, fId);
        const resolvedId = claimRes?.id || claimRes?.claim_id;
        if (resolvedId) {
          fetchClaimDetails(resolvedId);
        } else {
          setClaim(claimRes);
        }
      } catch (err) {
        setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
      } finally {
        setLoading(false);
      }
    };

    initClaim();
  }, [isOpen, lostItem, foundItem]);

  const fetchClaimDetails = async (claimId) => {
    try {
      const data = await api.getClaim(claimId);
      setClaim(data);
      if (data.status === 'chat_open' || data.status === 'meeting_set' || data.status === 'otp_issued') {
        const msgs = await api.getMessages(claimId);
        setMessages(msgs || []);
      }
    } catch (err) {
      // ignore
    }
  };

  if (!isOpen) return null;

  // Handlers
  const handleAnswerSubmit = async () => {
    if (!answerText.trim()) return;
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return setErrorMsg('Claim reference ID is missing.');
    try {
      const updated = await api.submitAnswer(cid, answerText.trim());
      setClaim(updated);
      fetchClaimDetails(cid);
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  const handleReviewAnswer = async (approved) => {
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return;
    try {
      const updated = await api.reviewAnswer(cid, approved);
      setClaim(updated);
      fetchClaimDetails(cid);
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMsg.trim()) return;
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return;
    try {
      await api.sendMessage(cid, newMsg.trim());
      setNewMsg('');
      const msgs = await api.getMessages(cid);
      setMessages(msgs);
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  const handleSetMeeting = async () => {
    if (!selectedZoneId) return;
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return;
    const zoneList = Array.isArray(zonesData) ? zonesData : (zonesData?.zones || []);
    const zone = zoneList.find(z => String(z.id) === String(selectedZoneId));
    const numericId = parseInt(selectedZoneId, 10);
    const lat = zone?.lat ?? null;
    const lng = zone?.lng ?? null;

    try {
      const updated = await api.setMeeting(cid, isNaN(numericId) ? selectedZoneId : numericId, lat, lng);
      setClaim(updated);
      fetchClaimDetails(cid);
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  const handleIssueOtp = async () => {
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return;
    try {
      const res = await api.issueOtp(cid);
      if (res.otp) {
        setIssuedOtp(res.otp);
      }
      fetchClaimDetails(cid);
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  const handleVerifyOtp = async () => {
    if (!inputOtp.trim()) return;
    const cid = claim?.id || claim?.claim_id;
    if (!cid) return;
    try {
      const res = await api.verifyOtp(cid, inputOtp.trim());
      setClaim(res);
      // Trigger celebration confetti!
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#283618', '#606C38', '#DDA15E', '#BC6C25']
      });
      if (onClaimCompleted) onClaimCompleted();
    } catch (err) {
      setErrorMsg(typeof err === 'object' ? err.message || JSON.stringify(err) : String(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#F7F4EE] rounded-3xl border border-[#3D4D29]/20 w-full max-w-xl overflow-hidden shadow-2xl flex flex-col">
        
        {/* Modal Header */}
        <div className="p-5 px-6 flex items-center justify-between border-b border-[#3D4D29]/15">
          <div>
            <span className="text-[10px] font-mono uppercase font-bold tracking-wider text-[#606C38] block">
              Cryptographic Reunitement
            </span>
            <h3 className="font-serif-heading text-xl font-bold text-[#283618]">
              Verify &amp; Reunite Property
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/10 text-[#3D4D29] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Claim Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-100 text-red-800 text-xs font-medium border border-red-200">
              {errorMsg}
            </div>
          )}

          {/* Paired Items Banner */}
          <div className="p-4 rounded-2xl bg-white/70 border border-[#3D4D29]/15 grid grid-cols-2 gap-4">
            <div>
              <span className="text-[9px] font-mono uppercase text-red-700 font-bold block">Lost Report</span>
              <div className="font-bold text-xs text-[#283618] truncate">{lostItem?.category_raw}</div>
              <div className="text-[10px] text-[#556B2F]">#{lostItem?.id} · {lostItem?.person_name}</div>
            </div>
            <div>
              <span className="text-[9px] font-mono uppercase text-emerald-700 font-bold block">Found Report</span>
              <div className="font-bold text-xs text-[#283618] truncate">{foundItem?.category_raw}</div>
              <div className="text-[10px] text-[#556B2F]">#{foundItem?.id} · {foundItem?.person_name}</div>
            </div>
          </div>

          {/* Claim Lifecycle Steps */}
          {claim && (
            <div className="space-y-4">
              
              {/* STEP 1: Security Question */}
              <div className={`p-4 rounded-2xl border transition-all ${
                claim.status === 'awaiting_answer' || claim.status === 'answer_submitted'
                  ? 'bg-white border-[#283618]/30 shadow-sm'
                  : 'bg-[#EAE3D2]/40 border-[#3D4D29]/10'
              }`}>
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#283618]" />
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#283618]">
                    Stage 1: Verification Question
                  </span>
                </div>
                
                <div className="text-xs text-[#3D4D29] mb-3">
                  <strong>Finder's Question:</strong> "{foundItem?.verification_question || 'Describe identifying marks or characteristics'}"
                </div>

                {claim.status === 'awaiting_answer' ? (
                  <div>
                    <textarea
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Type your answer to prove ownership..."
                      rows={2}
                      className="w-full p-2.5 rounded-xl bg-[#F7F4EE] border border-[#3D4D29]/20 text-xs text-[#283618] mb-2 focus:outline-none"
                    />
                    <button
                      onClick={handleAnswerSubmit}
                      className="px-4 py-2 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-mono font-bold uppercase tracking-wider"
                    >
                      Submit Answer
                    </button>
                  </div>
                ) : (
                  <div className="text-xs p-2.5 rounded-xl bg-[#F7F4EE] border border-[#3D4D29]/10 text-[#283618]">
                    <strong>Submitted Answer:</strong> "{claim.answer_text}"
                    {claim.status === 'answer_submitted' && (
                      <div className="mt-2 text-amber-700 font-semibold text-[11px]">
                        Review verification answer:
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={() => handleReviewAnswer(true)}
                            className="px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-mono font-bold uppercase transition-all shadow-xs cursor-pointer"
                          >
                            ✓ Approve Answer
                          </button>
                          <button
                            onClick={() => handleReviewAnswer(false)}
                            className="px-3.5 py-1.5 rounded-full bg-red-700 hover:bg-red-800 text-white text-[10px] font-mono font-bold uppercase transition-all shadow-xs cursor-pointer"
                          >
                            ✕ Reject Answer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* STEP 2: Chat & Meeting Setup */}
              {(claim.status === 'chat_open' || claim.status === 'meeting_set' || claim.status === 'otp_issued' || claim.status === 'completed') && (
                <div className="p-4 rounded-2xl bg-white border border-[#283618]/30 shadow-sm space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#283618]" />
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#283618]">
                      Stage 2: Coordination Chat &amp; Meeting Point
                    </span>
                  </div>

                  {/* Messages Area */}
                  <div className="max-h-40 overflow-y-auto space-y-2 p-2 rounded-xl bg-[#F7F4EE] border border-[#3D4D29]/10">
                    {messages.length === 0 ? (
                      <p className="text-[11px] text-[#556B2F] text-center py-4">
                        Chat opened. Coordinate a safe campus handover spot.
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className={`text-xs p-2 rounded-xl max-w-[85%] ${
                            m.sender_id === currentUser?.id
                              ? 'ml-auto bg-[#283618] text-[#F7F4EE]'
                              : 'mr-auto bg-white border border-[#3D4D29]/20 text-[#283618]'
                          }`}
                        >
                          {m.text}
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={newMsg}
                      onChange={(e) => setNewMsg(e.target.value)}
                      placeholder="Type a message..."
                      className="flex-1 px-3 py-1.5 rounded-full bg-[#F7F4EE] border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="p-2 rounded-full bg-[#283618] text-[#F7F4EE] hover:bg-[#3D4D29]"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  {/* Designated Campus Zone Picker */}
                  <div className="pt-2 border-t border-[#3D4D29]/15">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#283618] mb-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#606C38]" />
                      <span>Designate Safe Campus Handover Zone:</span>
                    </div>
                    {claim.meeting_zone_id ? (
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-semibold">
                        📍 Meeting Zone Set: {(Array.isArray(zonesData) ? zonesData : (zonesData?.zones || [])).find(z => String(z.id) === String(claim.meeting_zone_id))?.name || claim.meeting_zone_id}
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <select
                          value={selectedZoneId}
                          onChange={(e) => setSelectedZoneId(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-[#F7F4EE] border border-[#3D4D29]/20 text-xs text-[#283618]"
                        >
                          <option value="">Select a campus zone...</option>
                          {(Array.isArray(zonesData) ? zonesData : (zonesData?.zones || [])).map((z) => (
                            <option key={z.id} value={z.id}>{z.name}</option>
                          ))}
                        </select>
                        <button
                          onClick={handleSetMeeting}
                          className="px-3 py-1.5 rounded-xl bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold uppercase font-mono cursor-pointer shadow-xs"
                        >
                          Confirm Zone
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 3: Cryptographic OTP Handover */}
              {(claim.status === 'meeting_set' || claim.status === 'otp_issued' || claim.status === 'completed') && (
                <div className={`p-4 rounded-2xl border transition-all ${
                  claim.status === 'completed'
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-white border-[#283618]/30 shadow-sm'
                }`}>
                  <div className="flex items-center gap-2 mb-2">
                    <KeyRound className="w-4 h-4 text-[#283618]" />
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#283618]">
                      Stage 3: Cryptographic 6-Digit OTP Handover
                    </span>
                  </div>

                  {claim.status === 'completed' ? (
                    <div className="space-y-4">
                      <ReunitedStampEffect 
                        item={lostItem || foundItem} 
                        autoStart={true} 
                      />
                      <div className="text-center pt-2">
                        <button
                          onClick={onClose}
                          className="px-6 py-2.5 rounded-full bg-[#283618] text-[#F7F4EE] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#3D4D29] shadow-md transition-all cursor-pointer"
                        >
                          Close &amp; View in Reunited Ledger
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-[#556B2F]">
                        When you meet in person, generate the single-use 6-digit OTP. The other party enters it to verify the physical handover.
                      </p>

                      <div className="flex flex-col sm:flex-row items-center gap-3">
                        <button
                          onClick={handleIssueOtp}
                          className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#EAE3D2] hover:bg-[#D8CCA8] text-[#283618] border border-[#3D4D29]/20 text-xs font-bold font-mono uppercase"
                        >
                          Generate Single-Use OTP
                        </button>
                        {issuedOtp && (
                          <div className="flex items-center gap-2">
                            <div className="px-4 py-1.5 rounded-xl bg-amber-100 border border-amber-300 font-mono text-base font-bold text-amber-900 tracking-widest">
                              {issuedOtp}
                            </div>
                            <button
                              type="button"
                              onClick={() => setInputOtp(issuedOtp)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold uppercase hover:bg-emerald-200 transition-all cursor-pointer"
                            >
                              Auto-Fill Code
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#3D4D29]/10">
                        <input
                          type="text"
                          maxLength={6}
                          value={inputOtp}
                          onChange={(e) => setInputOtp(e.target.value)}
                          placeholder="Enter 6-digit OTP"
                          className="flex-1 px-3.5 py-2 rounded-xl bg-[#F7F4EE] border border-[#3D4D29]/20 font-mono text-center tracking-widest text-sm font-bold text-[#283618] focus:outline-none"
                        />
                        <button
                          onClick={handleVerifyOtp}
                          className="px-5 py-2 rounded-xl bg-[#283618] text-[#F7F4EE] text-xs font-mono font-bold uppercase tracking-wider hover:bg-[#3D4D29]"
                        >
                          Verify &amp; Complete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>
          )}
        </div>

      </div>
    </div>
  );
}
