import React, { useState } from 'react';
import { MapPin, Bell, LogOut, User, CheckCircle2, AlertCircle } from 'lucide-react';

export default function Navbar({
  currentView,
  setCurrentView,
  user,
  onOpenAuth,
  onLogout,
  counts,
  notifications,
  onOpenReport,
  onMarkNotificationRead,
  onMarkAllRead
}) {
  const [showNotifications, setShowNotifications] = useState(false);
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-3 sm:px-6 pt-3 pointer-events-none">
      <div className="max-w-6xl mx-auto flex items-center justify-between pointer-events-auto">
        
        {/* Brand Pill */}
        <div 
          onClick={() => setCurrentView('map')}
          className="glass-pill px-4 py-2 rounded-full flex items-center gap-2 cursor-pointer hover:bg-white/90 transition-all shadow-sm"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#283618] inline-block animate-pulse"></span>
          <span className="font-serif-heading text-lg sm:text-xl font-bold tracking-tight text-[#283618]">
            gotIT<span className="text-[#606C38]">*</span>
          </span>
          <span className="hidden md:inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#EAE3D2] text-[#3D4D29] uppercase tracking-wider">
            GLA Mathura
          </span>
        </div>

        {/* Navigation Tabs Pill */}
        <nav className="glass-pill px-2 sm:px-3 py-1.5 rounded-full hidden sm:flex items-center gap-1 shadow-sm">
          <button
            onClick={() => setCurrentView('map')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
              currentView === 'map'
                ? 'bg-[#283618] text-[#F7F4EE] shadow-xs'
                : 'text-[#3D4D29] hover:bg-white/60'
            }`}
          >
            Campus Map
          </button>
          <button
            onClick={() => setCurrentView('lost')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
              currentView === 'lost'
                ? 'bg-[#283618] text-[#F7F4EE] shadow-xs'
                : 'text-[#3D4D29] hover:bg-white/60'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
            Lost
            {counts.lost > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 font-bold">
                {counts.lost}
              </span>
            )}
          </button>
          <button
            onClick={() => setCurrentView('found')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
              currentView === 'found'
                ? 'bg-[#283618] text-[#F7F4EE] shadow-xs'
                : 'text-[#3D4D29] hover:bg-white/60'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Found
            {counts.found > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                {counts.found}
              </span>
            )}
          </button>
          <button
            onClick={() => setCurrentView('completed')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
              currentView === 'completed'
                ? 'bg-[#283618] text-[#F7F4EE] shadow-xs'
                : 'text-[#3D4D29] hover:bg-white/60'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#606C38]" />
            Reunited
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[#EAE3D2] text-[#283618] font-bold">
              {counts.reunited || 0}
            </span>
          </button>
        </nav>

        {/* User Capsule & Notifications */}
        <div className="flex items-center gap-2">
          
          {/* Notification Bell */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="glass-pill p-2 sm:px-3 sm:py-2 rounded-full flex items-center gap-1.5 hover:bg-white/90 transition-all text-[#283618] relative shadow-sm"
              title="Notifications"
            >
              <Bell className="w-4 h-4 text-[#283618]" />
              {unreadCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-red-500 absolute top-1.5 right-1.5 animate-ping"></span>
              )}
              {unreadCount > 0 && (
                <span className="text-[10px] font-mono font-bold text-red-600 hidden sm:inline">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Notification Drawer Popover */}
            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl glass-card bg-white/95 border border-[#3D4D29]/20 shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between pb-3 border-b border-[#3D4D29]/15">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#283618]" />
                    <span className="text-xs font-bold text-[#283618] uppercase tracking-wider font-mono">
                      Notifications ({unreadCount} new)
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={onMarkAllRead}
                      className="text-[10px] text-[#606C38] hover:text-[#283618] font-semibold underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto mt-2 space-y-2 divide-y divide-[#3D4D29]/10">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#556B2F]">
                      No notifications yet. You're all caught up!
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => onMarkNotificationRead(notif.id)}
                        className={`pt-2 pb-1.5 px-2 rounded-lg cursor-pointer transition-colors ${
                          notif.read ? 'opacity-65 hover:bg-[#EAE3D2]/40' : 'bg-[#EAE3D2]/70 hover:bg-[#EAE3D2]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-medium text-[#283618] leading-tight">
                            {notif.text}
                          </p>
                          {!notif.read && (
                            <span className="w-2 h-2 rounded-full bg-emerald-600 flex-shrink-0 mt-1"></span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-[#606C38] mt-1 block">
                          {notif.created_at?.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Auth Capsule */}
          {user ? (
            <div className="glass-pill px-3 py-1.5 rounded-full flex items-center gap-2 shadow-sm">
              <div className="w-6 h-6 rounded-full bg-[#283618] text-[#F7F4EE] flex items-center justify-center text-[10px] font-bold">
                {user.name?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-bold text-[#283618] leading-tight">{user.name}</div>
                <div className="text-[10px] font-mono text-[#606C38]">@{user.username}</div>
              </div>
              <button
                onClick={onLogout}
                className="p-1 hover:text-red-700 transition-colors ml-1 text-[#3D4D29]"
                title="Logout"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex-shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-full flex items-center gap-1.5 text-xs font-bold bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] transition-all shadow-sm cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-[#F7F4EE]" />
              <span>Campus Login</span>
            </button>
          )}

        </div>

      </div>
    </header>
  );
}
