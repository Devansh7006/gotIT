import React, { useState, useEffect } from 'react';
import { X, MapPin, Clock, HelpCircle, Sparkles, Send, Tag } from 'lucide-react';
import { api } from '../api';
import MapPickerModal from './MapPickerModal';

export default function ReportModal({
  isOpen,
  onClose,
  type = 'lost', // 'lost' | 'found'
  currentUser,
  zonesData,
  onReportCreated
}) {
  const [personName, setPersonName] = useState('');
  const [categoryRaw, setCategoryRaw] = useState('');
  const [descriptionRaw, setDescriptionRaw] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [locationText, setLocationText] = useState('');
  const [verificationQuestion, setVerificationQuestion] = useState('');
  const [pickedCoords, setPickedCoords] = useState(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPersonName(currentUser?.name || 'GLA Student');
      setCategoryRaw('');
      setDescriptionRaw('');
      setLocationText('');
      setVerificationQuestion('');
      setPickedCoords(null);
      setErrorMsg('');

      // Default event time to current local time formatted
      const now = new Date();
      const yr = now.getFullYear();
      const mo = String(now.getMonth() + 1).padStart(2, '0');
      const da = String(now.getDate()).padStart(2, '0');
      const ho = String(now.getHours()).padStart(2, '0');
      const mi = String(now.getMinutes()).padStart(2, '0');
      setEventTime(`${yr}-${mo}-${da} ${ho}:${mi}`);
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!categoryRaw.trim()) {
      setErrorMsg('Please specify what item was lost/found.');
      return;
    }
    if (!descriptionRaw.trim()) {
      setErrorMsg('Please enter a brief item description.');
      return;
    }
    if (type === 'found' && !verificationQuestion.trim()) {
      setErrorMsg('Please enter a security verification question for the owner.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        type,
        person_name: personName.trim() || 'Anonymous',
        category_raw: categoryRaw.trim(),
        description_raw: descriptionRaw.trim(),
        location_text: locationText.trim() || 'GLA Campus',
        event_time: eventTime.trim(),
      };

      if (type === 'found') {
        payload.verification_question = verificationQuestion.trim();
      }

      if (pickedCoords) {
        payload.lat = pickedCoords.lat;
        payload.lng = pickedCoords.lng;
      }

      const created = await api.createReport(payload);
      const matches = await api.getMatches(created.id);

      onReportCreated(created, matches);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
        <div className="bg-[#F7F4EE] rounded-3xl border border-[#3D4D29]/20 w-full max-w-lg overflow-hidden shadow-2xl">
          
          {/* Header */}
          <div className="p-5 px-6 flex items-center justify-between border-b border-[#3D4D29]/15">
            <div className="flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${type === 'lost' ? 'bg-red-500' : 'bg-emerald-500'}`}></span>
              <h3 className="font-serif-heading text-xl font-bold text-[#283618]">
                {type === 'lost' ? 'Report Lost Property' : 'Report Found Property'}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full hover:bg-black/10 text-[#3D4D29] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-100 text-red-800 text-xs font-medium border border-red-200">
                {errorMsg}
              </div>
            )}

            {/* Reporter Name */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                required
                className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
                placeholder="Devansh Goyal"
              />
            </div>

            {/* Item Category (Free Text) */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Item Category <span className="text-[10px] lowercase font-normal text-[#606C38]">(e.g. water bottle, hoodie, id card, earphones)</span>
              </label>
              <input
                type="text"
                value={categoryRaw}
                onChange={(e) => setCategoryRaw(e.target.value)}
                required
                placeholder="e.g. Milton thermosteel flask"
                className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
              />
            </div>

            {/* Description (Free Text) */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Description &amp; Marks <span className="text-[10px] lowercase font-normal text-[#606C38]">(color, brand, scratches, stickers)</span>
              </label>
              <textarea
                value={descriptionRaw}
                onChange={(e) => setDescriptionRaw(e.target.value)}
                required
                rows={3}
                placeholder="Navy blue finish with boAt sticker and a small scratch near the base cap..."
                className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
              />
              <p className="text-[10px] text-[#556B2F] mt-1 font-mono">
                🔒 Privacy safe: Phone numbers are automatically redacted. No photo uploads needed.
              </p>
            </div>

            {/* Location & Pick on Map */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Location on Campus
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={locationText}
                  onChange={(e) => setLocationText(e.target.value)}
                  placeholder="e.g. Central Library 2nd floor, KC canteen"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
                />
                <button
                  type="button"
                  onClick={() => setShowMapPicker(true)}
                  className="px-3 py-2 rounded-xl bg-[#EAE3D2] hover:bg-[#D8CCA8] text-[#283618] border border-[#3D4D29]/20 text-xs font-mono font-bold transition-all flex items-center gap-1.5 whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#283618]" />
                  <span>Pick on Map</span>
                </button>
              </div>
              {pickedCoords && (
                <span className="text-[10px] font-mono text-[#283618] mt-1 block">
                  ✓ Precise coordinates pinned ({pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)})
                </span>
              )}
            </div>

            {/* Event Time */}
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Time {type === 'lost' ? 'Lost' : 'Found'}
              </label>
              <input
                type="text"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                placeholder="e.g. yesterday 4 pm or 2026-11-26 14:00"
                className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
              />
            </div>

            {/* Security Question (Only for Found items) */}
            {type === 'found' && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-900 uppercase mb-1">
                  <HelpCircle className="w-4 h-4 text-amber-700" />
                  <span>Security Verification Question</span>
                </div>
                <p className="text-[11px] text-amber-800 mb-2 leading-tight">
                  Ask a question only the genuine owner can answer (e.g. "What sticker is on the back?").
                </p>
                <input
                  type="text"
                  value={verificationQuestion}
                  onChange={(e) => setVerificationQuestion(e.target.value)}
                  required
                  placeholder="e.g. What is written on the keychain tag?"
                  className="w-full px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs text-[#283618] focus:outline-none focus:border-amber-600"
                />
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold font-mono tracking-wider uppercase transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Normalising &amp; Matching...</span>
                ) : (
                  <>
                    <span>Submit &amp; Match Instantly</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>

          </form>

        </div>
      </div>

      {/* Map Picker Modal */}
      <MapPickerModal
        isOpen={showMapPicker}
        onClose={() => setShowMapPicker(false)}
        zonesData={zonesData}
        onSelectLocation={(loc) => {
          setPickedCoords({ lat: loc.lat, lng: loc.lng });
          setLocationText(loc.zoneName);
          setShowMapPicker(false);
        }}
      />
    </>
  );
}
