import React, { useState } from 'react';
import { X, Lock, User, KeyRound, ArrowRight } from 'lucide-react';
import { api } from '../api';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      setErrorMsg('PIN must be exactly 4 digits.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      let user;
      if (isRegister) {
        if (!name.trim()) {
          setErrorMsg('Please enter your full name.');
          setIsSubmitting(false);
          return;
        }
        user = await api.register(username.trim().toLowerCase(), name.trim(), pin);
      } else {
        user = await api.login(username.trim().toLowerCase(), pin);
      }

      onAuthSuccess(user);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#F7F4EE] rounded-3xl border border-[#3D4D29]/20 w-full max-w-md overflow-hidden shadow-2xl">
        
        {/* Header */}
        <div className="p-5 px-6 flex items-center justify-between border-b border-[#3D4D29]/15">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#283618]" />
            <h3 className="font-serif-heading text-xl font-bold text-[#283618]">
              {isRegister ? 'Student Registration' : 'GLA Campus Sign In'}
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
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-100 text-red-800 text-xs font-medium border border-red-200">
              {errorMsg}
            </div>
          )}

          {isRegister && (
            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Devansh Goyal"
                className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              placeholder="e.g. devansh or student_roll"
              className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 text-xs text-[#283618] focus:outline-none focus:border-[#283618]"
            />
          </div>

          <div>
            <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#3D4D29] mb-1">
              4-Digit PIN
            </label>
            <input
              type="password"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              required
              placeholder="••••"
              className="w-full px-3.5 py-2 rounded-xl bg-white/90 border border-[#3D4D29]/20 font-mono tracking-widest text-center text-sm font-bold text-[#283618] focus:outline-none focus:border-[#283618]"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold font-mono tracking-wider uppercase transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
            >
              <span>{isRegister ? 'Create Account' : 'Authenticate PIN'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setErrorMsg('');
              }}
              className="text-xs text-[#606C38] hover:text-[#283618] font-semibold underline"
            >
              {isRegister
                ? 'Already have an account? Sign in here'
                : "New here? Register with your student ID"}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
