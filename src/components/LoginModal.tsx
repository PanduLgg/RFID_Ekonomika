import React, { useState, useEffect } from 'react';
import { AuthUser } from '../types';
import { BaseModal } from './ui/BaseModal';
import { LoginForm } from './auth/LoginForm';
import { ShieldCheck } from 'lucide-react';
import { AttendanceStorage } from '../lib/storage';

export interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: AuthUser) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess
}) => {
  const [schoolName, setSchoolName] = useState<string>(
    () => AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah'
  );

  useEffect(() => {
    const unsub = AttendanceStorage.subscribeToSync((evt) => {
      if (evt.type === 'SCHEDULE_UPDATED' || evt.type === 'BACKUP_RESTORED') {
        setSchoolName(AttendanceStorage.getSchedule().schoolName || 'Sistem Presensi Sekolah');
      }
    });
    return () => unsub();
  }, []);

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title="Autentikasi Petugas & Admin"
      subtitle={`Portal Masuk ${schoolName}`}
      icon={<ShieldCheck className="w-5 h-5 text-blue-500" />}
    >
      <LoginForm
        isModal={true}
        onLoginSuccess={(user) => {
          onLoginSuccess(user);
          onClose();
        }}
        onCancel={onClose}
        schoolName={schoolName}
      />
    </BaseModal>
  );
};
