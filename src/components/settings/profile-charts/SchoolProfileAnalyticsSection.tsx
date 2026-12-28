import React, { useEffect, useMemo, useState } from 'react';
import { Filter, RotateCcw, Sparkles, X } from 'lucide-react';
import { Student, Teacher } from '../../../types';
import { resolveMajorColor, useChartTheme } from '../../../hooks/useChartTheme';
import { computeSchoolProfileAnalytics } from '../../../lib/schoolStatsUtils';
import { FloatingChartTooltip, useFloatingTooltip } from './FloatingChartTooltip';
import { StudentsByGradeChart } from './StudentsByGradeChart';
import { StudentsByMajorChart } from './StudentsByMajorChart';
import { ClassDistributionChart } from './ClassDistributionChart';
import { TeachersOverviewChart } from './TeachersOverviewChart';

export interface SchoolProfileAnalyticsSectionProps {
  students: Student[];
  teachers: Teacher[];
  classes: string[];
  academicYear?: string;
  academicSemester?: string;
}

export const SchoolProfileAnalyticsSection: React.FC<SchoolProfileAnalyticsSectionProps> = ({
  students,
  teachers,
  classes,
  academicYear,
  academicSemester
}) => {
  const palette = useChartTheme();
  const { tooltip, elRef, show, move, hide } = useFloatingTooltip();

  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [majorFilter, setMajorFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [animKey, setAnimKey] = useState<number>(0);

  const analytics = useMemo(
    () =>
      computeSchoolProfileAnalytics(students, teachers, classes, {
        gradeFilter,
        majorFilter,
        classFilter
      }),
    [students, teachers, classes, gradeFilter, majorFilter, classFilter]
  );

  // Reset classFilter otomatis jika kelas terpilih tidak lagi ada di filter tingkat/jurusan
  useEffect(() => {
    if (classFilter !== 'ALL' && !analytics.classesInFilter.includes(classFilter)) {
      setClassFilter('ALL');
    }
  }, [classFilter, analytics.classesInFilter]);

  // Pemetaan warna identitas konsisten per jurusan (MPLB ungu muda, AKL hijau muda, PH biru muda, DKV oranye muda)
  const majorColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    analytics.majors.forEach((major, idx) => {
      map[major] = resolveMajorColor(major, palette, idx);
    });
    return map;
  }, [analytics.majors, palette]);

  const hasActiveFilter = gradeFilter !== 'ALL' || majorFilter !== 'ALL' || classFilter !== 'ALL';

  const handleResetFilters = () => {
    setGradeFilter('ALL');
    setMajorFilter('ALL');
    setClassFilter('ALL');
    setAnimKey((k) => k + 1);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header & Filter Controls */}
      <div className="ui-card p-4 sm:p-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Visualisasi Pangkalan Data Sekolah (Real-Time)</span>
              </h3>
              {(academicYear || academicSemester) && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  TA {academicYear || '2026/2027'} • {academicSemester || 'Ganjil'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dihitung otomatis dari Master Data Siswa, Guru, dan Kelas. Klik batang tingkat atau segmen jurusan untuk filter silang interaktif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filter:</span>
            </div>

            <select
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                setAnimKey((k) => k + 1);
              }}
              aria-label="Filter Tingkat"
              className="ui-input h-9 text-xs font-semibold cursor-pointer min-w-[125px]"
            >
              <option value="ALL">Semua Tingkat</option>
              {analytics.gradeLevels.map((g) => (
                <option key={g} value={g}>
                  Tingkat {g}
                </option>
              ))}
            </select>

            <select
              value={majorFilter}
              onChange={(e) => {
                setMajorFilter(e.target.value);
                setAnimKey((k) => k + 1);
              }}
              aria-label="Filter Jurusan"
              className="ui-input h-9 text-xs font-semibold cursor-pointer min-w-[130px]"
            >
              <option value="ALL">Semua Jurusan</option>
              {analytics.majors.map((m) => (
                <option key={m} value={m}>
                  Jurusan {m}
                </option>
              ))}
            </select>

            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setAnimKey((k) => k + 1);
              }}
              aria-label="Filter Kelas"
              className="ui-input h-9 text-xs font-semibold cursor-pointer min-w-[145px]"
            >
              <option value="ALL">Semua Kelas ({analytics.classesInFilter.length})</option>
              {analytics.classesInFilter.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-9 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: `${palette.rose}1f`,
                  color: palette.rose
                }}
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAnimKey((k) => k + 1)}
              title="Putar ulang animasi grafik"
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Animasi</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2-Column Balanced 2x2 Visualization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StudentsByGradeChart
          data={analytics.byGrade}
          totalFilteredStudents={analytics.totalStudents}
          activeGrade={gradeFilter}
          onSelectGrade={(next) => {
            setGradeFilter(next);
            setAnimKey((k) => k + 1);
          }}
          palette={palette}
          animKey={animKey}
        />

        <StudentsByMajorChart
          data={analytics.byMajor}
          rfidStudents={analytics.rfidStudents}
          totalFilteredStudents={analytics.totalStudents}
          rfidPercentage={analytics.rfidStudentPercentage}
          activeMajor={majorFilter}
          majorColorMap={majorColorMap}
          onSelectMajor={(next) => {
            setMajorFilter(next);
            setAnimKey((k) => k + 1);
          }}
          palette={palette}
          animKey={animKey}
          onShowTooltip={show}
          onMoveTooltip={move}
          onHideTooltip={hide}
        />

        <ClassDistributionChart
          data={analytics.perClass}
          majorColorMap={majorColorMap}
          palette={palette}
          animKey={animKey}
          onShowTooltip={show}
          onMoveTooltip={move}
          onHideTooltip={hide}
        />

        <TeachersOverviewChart
          data={analytics.teachers}
          palette={palette}
          animKey={animKey}
          onShowTooltip={show}
          onMoveTooltip={move}
          onHideTooltip={hide}
        />
      </div>

      {/* Shared Lerped Glassy Floating Tooltip */}
      <FloatingChartTooltip tooltip={tooltip} elRef={elRef} palette={palette} />
    </div>
  );
};
