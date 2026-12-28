import { describe, expect, it } from 'vitest';
import {
  categorizeTeacherPosition,
  computeSchoolProfileAnalytics,
  extractGradeLevel,
  extractMajor
} from './schoolStatsUtils';
import { Student, Teacher } from '../types';

describe('schoolStatsUtils', () => {
  it('extractGradeLevel parses Roman and numeric grades accurately', () => {
    expect(extractGradeLevel('XII MPLB 2')).toBe('XII');
    expect(extractGradeLevel('XI TJKT 1')).toBe('XI');
    expect(extractGradeLevel('X DKV 1')).toBe('X');
    expect(extractGradeLevel('VII A')).toBe('VII');
    expect(extractGradeLevel('10 RPL 1')).toBe('10');
    expect(extractGradeLevel('')).toBe('LAINNYA');
  });

  it('extractMajor parses SMK, SMA, combined majors, and falls back to UMUM', () => {
    expect(extractMajor('XII MPLB 2')).toBe('MPLB');
    expect(extractMajor('X TJKT 1')).toBe('TJKT');
    expect(extractMajor('XII DKV & AKL 1')).toBe('DKV & AKL');
    expect(extractMajor('XI MIPA 3')).toBe('MIPA');
    expect(extractMajor('VII A')).toBe('UMUM');
    expect(extractMajor('IX-2')).toBe('UMUM');
    expect(extractMajor('')).toBe('UMUM');
  });

  it('categorizeTeacherPosition maps realistic Indonesian school roles', () => {
    expect(categorizeTeacherPosition('Kepala Sekolah & Guru PKn').key).toBe('leadership');
    expect(categorizeTeacherPosition('Waka Kurikulum & Guru Matematika').key).toBe('leadership');
    expect(categorizeTeacherPosition('Kepala Program & Guru Produktif RPL').key).toBe('kaprog');
    expect(categorizeTeacherPosition('Guru Produktif TJKT').key).toBe('productive');
    expect(categorizeTeacherPosition('Guru BK / Konseling').key).toBe('staff');
    expect(categorizeTeacherPosition('Guru Bahasa Inggris').key).toBe('general');
  });

  it('computeSchoolProfileAnalytics aggregates students, grades, majors, classes, and teachers with cross-filters', () => {
    const students: Student[] = [
      { id: '1', name: 'A', nisn: '1', class: 'X MPLB 1', rfidUid: 'UID1', gender: 'P' },
      { id: '2', name: 'B', nisn: '2', class: 'X MPLB 1', rfidUid: '', gender: 'L' },
      { id: '3', name: 'C', nisn: '3', class: 'XI TJKT 1', rfidUid: 'UID3', gender: 'L' },
      { id: '4', name: 'D', nisn: '4', class: 'XII DKV 1', rfidUid: 'UID4', gender: 'P' }
    ];
    const teachers: Teacher[] = [
      { id: 't1', name: 'Kepsek', nip: '1', position: 'Kepala Sekolah', rfidUid: 'T1', gender: 'L' },
      { id: 't2', name: 'Guru', nip: '2', position: 'Guru Bahasa Inggris', rfidUid: '', gender: 'P' }
    ];

    const all = computeSchoolProfileAnalytics(
      students,
      teachers,
      ['X MPLB 1', 'XI TJKT 1', 'XII DKV 1'],
      { gradeFilter: 'ALL', majorFilter: 'ALL', classFilter: 'ALL' }
    );

    expect(all.totalStudents).toBe(4);
    expect(all.rfidStudents).toBe(3);
    expect(all.activeClassCount).toBe(3);
    expect(all.byGrade.map((g) => g.grade)).toEqual(['X', 'XI', 'XII']);
    expect(all.byMajor.map((m) => m.major)).toEqual(['MPLB', 'DKV', 'TJKT']);
    expect(all.teachers.total).toBe(2);
    expect(all.teachers.rfidPercentage).toBe(50);
    expect(all.teachers.studentToTeacherRatio).toBe(2);

    const filteredByMajor = computeSchoolProfileAnalytics(
      students,
      teachers,
      ['X MPLB 1', 'XI TJKT 1', 'XII DKV 1'],
      { gradeFilter: 'ALL', majorFilter: 'MPLB', classFilter: 'ALL' }
    );
    expect(filteredByMajor.totalStudents).toBe(2);
    expect(filteredByMajor.perClass).toHaveLength(1);
    expect(filteredByMajor.perClass[0].className).toBe('X MPLB 1');
  });
});
