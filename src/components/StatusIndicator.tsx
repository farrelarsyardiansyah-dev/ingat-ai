import { AlertCircle, AlertTriangle, CheckCircle2, CircleDashed } from 'lucide-react';
import type { ConceptStatus, ConfidenceLevel, ErrorClassification } from '../../shared/types';

export const STATUS_META: Record<
  ConceptStatus,
  {
    label: string;
    textClass: string;
    surfaceClass: string;
    strokeHex: string;
    fillHex: string;
  }
> = {
  MASTERED: {
    label: 'Dikuasai',
    textClass: 'text-emerald-800',
    surfaceClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    strokeHex: '#059669',
    fillHex: '#ECFDF5',
  },
  DEVELOPING: {
    label: 'Berkembang',
    textClass: 'text-amber-800',
    surfaceClass: 'bg-amber-50 border-amber-200 text-amber-800',
    strokeHex: '#D97706',
    fillHex: '#FFFBEB',
  },
  LEARNING_GAP: {
    label: 'Celah Pemahaman',
    textClass: 'text-rose-800',
    surfaceClass: 'bg-rose-50 border-rose-200 text-rose-800',
    strokeHex: '#DC2626',
    fillHex: '#FFF1F2',
  },
  NOT_TESTED: {
    label: 'Belum Diuji',
    textClass: 'text-slate-600',
    surfaceClass: 'bg-slate-100 border-slate-200 text-slate-600',
    strokeHex: '#94A3B8',
    fillHex: '#F8FAFC',
  },
};

export function StatusIndicator({ status }: { status: ConceptStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}>
      {status === 'MASTERED' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {status === 'DEVELOPING' && <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {status === 'LEARNING_GAP' && <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {status === 'NOT_TESTED' && <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{meta.label}</span>
    </span>
  );
}

export function formatConfidence(confidence: ConfidenceLevel): string {
  if (confidence === 'high') return 'Tinggi';
  if (confidence === 'medium') return 'Sedang';
  return 'Rendah (butuh bukti tambahan)';
}

export function formatErrorType(errType: ErrorClassification): string {
  switch (errType) {
    case 'conceptual_misunderstanding':
      return 'Miskonsepsi Konsep';
    case 'calculation_mistake':
      return 'Kesalahan Hitung Aritmetika';
    case 'misreading_question':
      return 'Kurang Teliti Membaca Soal';
    case 'guessing_risk':
      return 'Indikasi Tebakan Cepat';
    case 'incomplete_understanding':
      return 'Pemahaman Belum Konsisten';
    case 'insufficient_evidence':
      return 'Bukti Belum Memadai';
    default:
      return 'Tepat';
  }
}
