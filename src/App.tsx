import React, { useState, useEffect } from 'react';
import { Role, GateLocation, SchoolSchedule, Student } from './types';
import { AttendanceStorage } from './lib/storage';
import { Navbar } from './components/Navbar';
import { KioskMonitor } from './components/KioskMonitor';
import { GuruPiketDashboard } from './components/GuruPiketDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { ManualCheckinModal } from './components/ManualCheckinModal';
import { CardPairingModal } from './components/CardPairingModal';
import { LoginModal } from './components/LoginModal';

interface AuthUser {
  username: string;
  role: Role;
  name: string;
}

export default function App() {
  const [currentRole, setCurrentRole] = useState<Role>('kiosk');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [selectedGate, setSelectedGate] = useState<GateLocation>('pintu_depan');
  const [schedule, setSchedule] = useState<SchoolSchedule>(initialScheduleState());
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Modals state
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isManualCheckinOpen, setIsManualCheckinOpen] = useState<boolean>(false);
  const [pairingStudent, setPairingStudent] = useState<Student | null>(null);

  function initialScheduleState(): SchoolSchedule {
    return AttendanceStorage.getSchedule();
  }

  useEffect(() => {
    // Initialize real-time Cloud Firestore synchronization across all devices
    AttendanceStorage.initCloudSync();
    setSchedule(AttendanceStorage.getSchedule());

    const unsubscribe = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED') {
        setSchedule(AttendanceStorage.getSchedule());
      }
    });

    return () => unsubscribe();
  }, []);

  const [globalRfidBuffer, setGlobalRfidBuffer] = useState<string>('');
  const globalBufferTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  // Global hardware RFID scanner listener when not in Kiosk mode
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Don't capture when explicitly typing in inputs/textareas/selects
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.key === 'Enter') {
        if (globalRfidBuffer.trim().length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const uid = globalRfidBuffer.trim();
          setGlobalRfidBuffer('');
          
          // Switch to Kiosk Monitor and close modals
          setCurrentRole('kiosk');
          setIsLoginModalOpen(false);
          setIsManualCheckinOpen(false);
          setPairingStudent(null);

          try {
            window.focus();
          } catch {
            // Ignore if restricted
          }

          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('rfid_tap_event', {
              detail: { uid, gate: selectedGate }
            }));
          }, 60);
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        setGlobalRfidBuffer(prev => prev + e.key);

        if (globalBufferTimerRef.current) clearTimeout(globalBufferTimerRef.current);
        globalBufferTimerRef.current = setTimeout(() => {
          setGlobalRfidBuffer('');
        }, 1500);
      }
    };

    if (currentRole !== 'kiosk') {
      window.addEventListener('keydown', handleGlobalKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [currentRole, globalRfidBuffer, selectedGate]);

  const handleRoleChangeRequest = (targetRole: Role) => {
    if (targetRole === 'kiosk') {
      if (currentUser?.role === 'guru_piket') {
        alert('Akses Ditolak: Guru Piket tidak memiliki hak akses untuk melihat Layar Monitor.');
        return;
      }
      setCurrentRole('kiosk');
      return;
    }

    // Require logged in user for guru_piket or admin
    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }

    // Allow logged in user
    if (currentUser.role === 'admin') {
      setCurrentRole(targetRole); // Admin can access admin and guru_piket
    } else if (currentUser.role === 'guru_piket') {
      if (targetRole === 'admin') {
        alert('Akses Ditolak: Fitur Super Admin hanya dapat diakses oleh Administrator Utama.');
      } else {
        setCurrentRole('guru_piket');
      }
    }
  };

  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user);
    setCurrentRole(user.role);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentRole('kiosk');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-100 selection:bg-blue-500 selection:text-white flex flex-col">
      
      {/* Top Navigation Bar (Hidden in pure Kiosk mode) */}
      {currentRole !== 'kiosk' && (
        <Navbar
          currentRole={currentRole}
          setCurrentRole={handleRoleChangeRequest}
          currentUser={currentUser}
          onOpenLoginModal={() => setIsLoginModalOpen(true)}
          onLogout={handleLogout}
          selectedGate={selectedGate}
          setSelectedGate={setSelectedGate}
          onOpenManualCheckin={() => setIsManualCheckinOpen(true)}
          isMuted={isMuted}
          setIsMuted={setIsMuted}
        />
      )}

      {/* Main View Router */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {currentRole === 'kiosk' && (
          <KioskMonitor
            gateLocation={selectedGate}
            setGateLocation={setSelectedGate}
            schedule={schedule}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            currentUser={currentUser}
            onLogout={handleLogout}
            onOpenDashboard={(role) => setCurrentRole(role)}
          />
        )}

        {currentRole === 'guru_piket' && currentUser && (
          <div className="h-full overflow-y-auto">
            <GuruPiketDashboard
              schedule={schedule}
              onOpenManualCheckin={() => setIsManualCheckinOpen(true)}
            />
          </div>
        )}

        {currentRole === 'admin' && currentUser?.role === 'admin' && (
          <div className="h-full overflow-y-auto">
            <AdminDashboard
              schedule={schedule}
              setSchedule={setSchedule}
              onOpenCardPairing={(std) => setPairingStudent(std)}
              onOpenKioskMode={() => handleRoleChangeRequest('kiosk')}
            />
          </div>
        )}
      </main>

      {/* Single Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Manual Checkin Modal */}
      <ManualCheckinModal
        isOpen={isManualCheckinOpen}
        onClose={() => setIsManualCheckinOpen(false)}
        onSuccess={() => {
          // Trigger refresh event
        }}
      />

      {/* Card Pairing Modal */}
      <CardPairingModal
        student={pairingStudent}
        onClose={() => setPairingStudent(null)}
        onSuccess={() => {
          // Card paired successfully
        }}
      />

    </div>
  );
}
