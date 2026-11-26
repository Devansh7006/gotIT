import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import CampusMap from './components/CampusMap';
import ArchiveDossier from './components/ArchiveDossier';
import ReportModal from './components/ReportModal';
import ClaimModal from './components/ClaimModal';
import AuthModal from './components/AuthModal';
import MatchResultsModal from './components/MatchResultsModal';
import ReceiptPrinterModal from './components/ReceiptPrinterModal';
import { api } from './api';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentView, setCurrentView] = useState('map'); // 'map' | 'lost' | 'found' | 'completed'
  
  // Data state
  const [zonesData, setZonesData] = useState(null);
  const [points, setPoints] = useState([]);
  const [hotspots, setHotspots] = useState(null);
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [reportModalType, setReportModalType] = useState(null); // 'lost' | 'found' | null
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [claimPair, setClaimPair] = useState(null); // { lostItem, foundItem } | null
  const [matchResults, setMatchResults] = useState(null); // { report, matches } | null
  const [printedReceipt, setPrintedReceipt] = useState(null); // { report, matches } | null
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // 1. Initial Data Fetch
  const refreshData = useCallback(async () => {
    try {
      const [zones, pts, hs, reps] = await Promise.all([
        api.getZones().catch(() => null),
        api.getPoints().catch(() => []),
        api.getHotspots().catch(() => null),
        api.getAllReports().catch(() => []),
      ]);

      if (zones) setZonesData(zones);
      if (pts) setPoints(pts);
      if (hs) setHotspots(hs);
      if (reps) setReports(reps);
    } catch (e) {
      console.error("Error fetching data:", e);
    }
  }, []);

  const refreshUserAndNotifications = useCallback(async () => {
    try {
      const user = await api.getMe().catch(() => null);
      setCurrentUser(user);
      if (user) {
        const notifs = await api.getNotifications().catch(() => []);
        setNotifications(notifs || []);
      }
    } catch (e) {
      // not logged in
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([refreshData(), refreshUserAndNotifications()]);
      setLoading(false);
    };
    init();

    // Listen for hash changes if any
    const handleHash = () => {
      const hash = window.location.hash.replace('#', '');
      if (['map', 'lost', 'found', 'completed'].includes(hash)) {
        setCurrentView(hash);
      }
    };
    window.addEventListener('hashchange', handleHash);
    handleHash();

    return () => window.removeEventListener('hashchange', handleHash);
  }, [refreshData, refreshUserAndNotifications]);

  // Handlers
  const handleOpenReport = (type) => {
    setReportModalType(type);
  };

  const handleReportCreated = (created, matches) => {
    refreshData();
    refreshUserAndNotifications();
    showToast(`Report #${created.id} submitted successfully!`);
    // Launch thermal receipt printer animation
    setPrintedReceipt({ report: created, matches: matches || [] });
  };

  const handleOpenClaim = (lost, found) => {
    if (!currentUser) {
      showToast('Please sign in with your student PIN to start a claim.');
      setShowAuthModal(true);
      return;
    }
    setClaimPair({ lostItem: lost, foundItem: found });
  };

  const handlePingOwner = async (foundId, lostId) => {
    try {
      await api.pingOwner(foundId, lostId);
      showToast('Notification ping sent to the item owner!');
      refreshUserAndNotifications();
    } catch (err) {
      showToast(err.message || 'Failed to ping owner.');
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      setCurrentUser(null);
      setNotifications([]);
      showToast('Logged out of campus session.');
    } catch (e) {
      // ignore
    }
  };

  const handleMarkNotificationRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: 1 } : n));
    } catch (e) {}
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: 1 })));
    } catch (e) {}
  };

  const counts = {
    all: reports.length,
    lost: reports.filter(r => r.type === 'lost').length,
    found: reports.filter(r => r.type === 'found').length,
    reunited: reports.filter(r => r.status === 'reunited').length,
  };

  return (
    <div className="min-h-screen relative flex flex-col justify-between selection:bg-[#606C38]/20">
      
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 glass-pill px-4 py-2.5 rounded-2xl bg-[#283618] text-[#F7F4EE] text-xs font-mono font-bold shadow-2xl animate-in slide-in-from-bottom-3 duration-200">
          {toastMsg}
        </div>
      )}

      {/* Floating Navbar */}
      <Navbar
        currentView={currentView}
        setCurrentView={(view) => {
          setCurrentView(view);
          window.location.hash = `#${view}`;
        }}
        user={currentUser}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        counts={counts}
        notifications={notifications}
        onOpenReport={handleOpenReport}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllRead}
      />

      {/* Main Views Container */}
      <main className="flex-1">
        {currentView === 'map' && (
          <>
            <Hero onOpenReport={handleOpenReport} />
            <CampusMap
              zonesData={zonesData}
              points={points}
              hotspots={hotspots}
              onSelectReport={(r) => {}}
            />
            <ArchiveDossier
              reports={reports}
              currentUser={currentUser}
              onOpenClaim={handleOpenClaim}
              onPingOwner={handlePingOwner}
              onOpenReport={handleOpenReport}
              onViewReceipt={(item) => setPrintedReceipt({ report: item, matches: item.matches || [] })}
            />
          </>
        )}

        {currentView === 'lost' && (
          <div className="pt-28">
            <div className="max-w-6xl mx-auto px-4 mb-6 flex items-center justify-between">
              <div>
                <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#283618]">
                  Campus Lost Items
                </h1>
                <p className="text-xs sm:text-sm text-[#556B2F]">
                  All active lost reports tracked across GLA campus with real-time algorithmic matching.
                </p>
              </div>
              <button
                onClick={() => handleOpenReport('lost')}
                className="px-5 py-2.5 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] font-bold text-xs uppercase tracking-wider shadow-md"
              >
                + Report Lost Item
              </button>
            </div>
            <ArchiveDossier
              reports={reports.filter(r => r.type === 'lost')}
              currentUser={currentUser}
              onOpenClaim={handleOpenClaim}
              onPingOwner={handlePingOwner}
              onOpenReport={handleOpenReport}
              onViewReceipt={(item) => setPrintedReceipt({ report: item, matches: item.matches || [] })}
            />
          </div>
        )}

        {currentView === 'found' && (
          <div className="pt-28">
            <div className="max-w-6xl mx-auto px-4 mb-6 flex items-center justify-between">
              <div>
                <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#283618]">
                  Campus Found Items
                </h1>
                <p className="text-xs sm:text-sm text-[#556B2F]">
                  Recovered items awaiting verification and safe cryptographic handover.
                </p>
              </div>
              <button
                onClick={() => handleOpenReport('found')}
                className="px-5 py-2.5 rounded-full bg-white hover:bg-[#F7F4EE] text-[#283618] border border-[#3D4D29]/25 font-bold text-xs uppercase tracking-wider shadow-sm"
              >
                + Report Found Item
              </button>
            </div>
            <ArchiveDossier
              reports={reports.filter(r => r.type === 'found')}
              currentUser={currentUser}
              onOpenClaim={handleOpenClaim}
              onPingOwner={handlePingOwner}
              onOpenReport={handleOpenReport}
              onViewReceipt={(item) => setPrintedReceipt({ report: item, matches: item.matches || [] })}
            />
          </div>
        )}

        {currentView === 'completed' && (
          <div className="pt-28">
            <div className="max-w-6xl mx-auto px-4 mb-6">
              <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#283618]">
                Reunited Ledger
              </h1>
              <p className="text-xs sm:text-sm text-[#556B2F]">
                Verified transactions completed with OTP verification and logged to completed.db.
              </p>
            </div>
            <ArchiveDossier
              reports={reports.filter(r => r.status === 'reunited')}
              currentUser={currentUser}
              onOpenClaim={handleOpenClaim}
              onPingOwner={handlePingOwner}
              onOpenReport={handleOpenReport}
              onViewReceipt={(item) => setPrintedReceipt({ report: item, matches: item.matches || [] })}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#3D4D29]/15 py-8 px-4 bg-white/40">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-[#556B2F]">
          <div>
            <span className="font-bold text-[#283618]">gotIT*</span> · GLA University Mathura Lost &amp; Found System
          </div>
        </div>
      </footer>

      {/* Modals */}
      <ReportModal
        isOpen={reportModalType !== null}
        onClose={() => setReportModalType(null)}
        type={reportModalType || 'lost'}
        currentUser={currentUser}
        zonesData={zonesData}
        onReportCreated={handleReportCreated}
      />

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          showToast(`Welcome back, ${user.name}!`);
          refreshUserAndNotifications();
        }}
      />

      <ClaimModal
        isOpen={claimPair !== null}
        onClose={() => setClaimPair(null)}
        lostItem={claimPair?.lostItem}
        foundItem={claimPair?.foundItem}
        currentUser={currentUser}
        zonesData={zonesData}
        onClaimCompleted={() => {
          refreshData();
          refreshUserAndNotifications();
          showToast('Property successfully reunited!');
        }}
      />

      <MatchResultsModal
        isOpen={matchResults !== null}
        onClose={() => setMatchResults(null)}
        report={matchResults?.report}
        matches={matchResults?.matches}
        onOpenClaim={handleOpenClaim}
      />

      <ReceiptPrinterModal
        isOpen={printedReceipt !== null}
        onClose={() => setPrintedReceipt(null)}
        report={printedReceipt?.report}
        matches={printedReceipt?.matches}
        onViewMatches={() => {
          if (printedReceipt?.matches && printedReceipt.matches.length > 0) {
            setMatchResults(printedReceipt);
          }
        }}
      />

    </div>
  );
}
