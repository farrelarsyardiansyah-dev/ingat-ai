import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, GitBranch, RotateCcw } from 'lucide-react';
import type { LearningMapData, LearningMapNode } from '../../shared/types';
import {
  STATUS_META,
  StatusIndicator,
  formatConfidence,
  formatErrorType,
} from '../components/StatusIndicator';

interface LearningGapMapPageProps {
  mapData: LearningMapData | null;
  onStartRemedial: (conceptId: string) => void;
  onStartRetest: (conceptId: string) => void;
  onBackToDiagnosis: () => void;
}

export function LearningGapMapPage({
  mapData,
  onStartRemedial,
  onStartRetest,
  onBackToDiagnosis,
}: LearningGapMapPageProps) {
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);

  const layoutData = useMemo(() => {
    if (!mapData) return null;

    // Group nodes by layer (0..7)
    const layers = new Map<number, LearningMapNode[]>();
    for (const node of mapData.nodes) {
      const list = layers.get(node.layer) ?? [];
      list.push(node);
      layers.set(node.layer, list);
    }

    const sortedLayers = Array.from(layers.keys()).sort((a, b) => a - b);
    const nodeWidth = 178;
    const nodeHeight = 64;
    const xGap = 28;
    const yGap = 110;
    const paddingX = 28;
    const paddingY = 28;

    const maxCols = Math.max(...sortedLayers.map((l) => (layers.get(l) ?? []).length), 1);
    const svgWidth = Math.max(880, paddingX * 2 + maxCols * nodeWidth + (maxCols - 1) * xGap);
    const svgHeight = paddingY * 2 + sortedLayers.length * nodeHeight + (sortedLayers.length - 1) * (yGap - nodeHeight);

    const positions = new Map<string, { x: number; y: number }>();

    sortedLayers.forEach((layerNum, layerIdx) => {
      const nodesInLayer = layers.get(layerNum) ?? [];
      const rowWidth =
        nodesInLayer.length * nodeWidth + Math.max(0, nodesInLayer.length - 1) * xGap;
      const startX = (svgWidth - rowWidth) / 2;
      const y = paddingY + layerIdx * yGap;

      nodesInLayer.forEach((node, idx) => {
        positions.set(node.concept_id, {
          x: startX + idx * (nodeWidth + xGap),
          y,
        });
      });
    });

    return { positions, svgWidth, svgHeight, nodeWidth, nodeHeight };
  }, [mapData]);

  if (!mapData || !layoutData) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Peta Celah Belajar Belum Tersedia
        </h1>
        <p className="text-slate-600 mt-2">
          Selesaikan minimal satu pertanyaan asesmen untuk melihat peta hubungan prasyarat.
        </p>
      </div>
    );
  }

  const effectiveSelectedId =
    selectedConceptId ?? mapData.earliest_unresolved_concept_id ?? mapData.target_concept_id;
  const selectedNode =
    mapData.nodes.find((n) => n.concept_id === effectiveSelectedId) ?? mapData.nodes[0];

  const prereqNodes = mapData.nodes.filter((n) =>
    selectedNode.prerequisite_ids.includes(n.concept_id)
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Graf Pengetahuan Prasyarat · Kurikulum Merdeka
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Peta Celah Pemahaman (Learning Gap Map)
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToDiagnosis}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 self-start sm:self-auto min-h-[40px]"
        >
          Kembali ke Ringkasan Diagnosis
        </button>
      </div>

      {/* Legend */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <StatusIndicator status="MASTERED" />
          <StatusIndicator status="DEVELOPING" />
          <StatusIndicator status="LEARNING_GAP" />
          <StatusIndicator status="NOT_TESTED" />
        </div>
        <div className="flex items-center gap-4 text-slate-500">
          <span>Panah solid: Prasyarat Wajib</span>
          <span aria-hidden="true">·</span>
          <span>Garis putus-putus: Pengayaan / Terkait</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Top: Interactive Graph (desktop SVG + responsive list fallback on small screens) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">
              Struktur Prasyarat (Dari Fondasi ke Topik Target)
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {mapData.nodes.length} konsep
            </span>
          </div>

          {/* Desktop/Tablet Interactive SVG Canvas */}
          <div className="hidden sm:block overflow-x-auto p-3 bg-slate-50/50">
            <svg
              viewBox={`0 0 ${layoutData.svgWidth} ${layoutData.svgHeight}`}
              className="w-full h-auto min-w-[680px]"
              role="img"
              aria-label="Graf prasyarat konsep Bunga Tunggal"
            >
              <defs>
                <marker
                  id="arrow-prereq"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,1 L7,4 L0,7 Z" fill="#94A3B8" />
                </marker>
                <marker
                  id="arrow-ext"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,1 L7,4 L0,7 Z" fill="#CBD5E1" />
                </marker>
              </defs>

              {/* Edges */}
              {mapData.relationships.map((rel, idx) => {
                const fromPos = layoutData.positions.get(rel.from_concept_id);
                const toPos = layoutData.positions.get(rel.to_concept_id);
                if (!fromPos || !toPos) return null;

                const x1 = fromPos.x + layoutData.nodeWidth / 2;
                const y1 = fromPos.y + layoutData.nodeHeight;
                const x2 = toPos.x + layoutData.nodeWidth / 2;
                const y2 = toPos.y;
                const isExt = rel.type === 'extension' || rel.type === 'related';

                return (
                  <line
                    key={`${rel.from_concept_id}_${rel.to_concept_id}_${idx}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isExt ? '#CBD5E1' : '#94A3B8'}
                    strokeWidth={isExt ? 1.5 : 1.75}
                    strokeDasharray={isExt ? '5 4' : undefined}
                    markerEnd={isExt ? 'url(#arrow-ext)' : 'url(#arrow-prereq)'}
                  />
                );
              })}

              {/* Nodes */}
              {mapData.nodes.map((node) => {
                const pos = layoutData.positions.get(node.concept_id);
                if (!pos) return null;
                const meta = STATUS_META[node.state.status];
                const isSelected = node.concept_id === selectedNode.concept_id;

                return (
                  <g
                    key={node.concept_id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedConceptId(node.concept_id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedConceptId(node.concept_id);
                      }
                    }}
                    aria-label={`${node.concept_name}: ${meta.label}`}
                  >
                    <rect
                      width={layoutData.nodeWidth}
                      height={layoutData.nodeHeight}
                      rx={10}
                      fill={meta.fillHex}
                      stroke={isSelected ? '#1D4ED8' : meta.strokeHex}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text
                      x={12}
                      y={22}
                      fontSize={12}
                      fontWeight={600}
                      fill="#0F172A"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {node.short_label}
                    </text>
                    <text
                      x={12}
                      y={42}
                      fontSize={10.5}
                      fontWeight={500}
                      fill={meta.strokeHex}
                      fontFamily="DM Sans, sans-serif"
                    >
                      {meta.label}
                      {node.is_earliest_unresolved ? ' · Prioritas' : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Mobile Responsive Stacked Layer List */}
          <div className="sm:hidden p-4 space-y-2.5">
            {mapData.nodes.map((node) => {
              const isSelected = node.concept_id === selectedNode.concept_id;
              return (
                <button
                  key={node.concept_id}
                  type="button"
                  onClick={() => setSelectedConceptId(node.concept_id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-slate-900">
                      {node.concept_name}
                    </span>
                    <StatusIndicator status={node.state.status} />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{node.category}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Concept Detail Panel */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-500">{selectedNode.category}</span>
              <StatusIndicator status={selectedNode.state.status} />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-1.5">
              {selectedNode.concept_name}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {selectedNode.description}
            </p>
          </div>

          {selectedNode.is_earliest_unresolved && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
              Titik awal perbaikan yang direkomendasikan: konsep ini adalah prasyarat terdalam yang
              belum tuntas.
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Tingkat Keyakinan</span>
              <span className="font-medium text-slate-900">
                {formatConfidence(selectedNode.state.confidence)}
              </span>
            </div>
            <p className="text-xs text-slate-600">{selectedNode.state.confidence_note}</p>
            <p className="text-xs text-slate-700 pt-1">{selectedNode.state.explanation}</p>
          </div>

          {/* Prerequisite Links */}
          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prasyarat Langsung ({prereqNodes.length})</span>
            </p>
            {prereqNodes.length === 0 ? (
              <p className="text-xs text-slate-500">Konsep fondasi awal (tidak memiliki prasyarat).</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {prereqNodes.map((pn) => (
                  <button
                    key={pn.concept_id}
                    type="button"
                    onClick={() => setSelectedConceptId(pn.concept_id)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                  >
                    {pn.short_label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recorded Evidence */}
          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Bukti Asesmen Terkait ({selectedNode.state.evidence.length})
            </p>
            {selectedNode.state.evidence.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada bukti jawaban untuk konsep ini sehingga statusnya tetap Belum Diuji.
              </p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {selectedNode.state.evidence.map((ev) => (
                  <div
                    key={ev.evidence_id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-slate-700">
                        {ev.question_id}
                        {ev.is_retest ? ' (Retest)' : ''}
                      </span>
                      <span className={ev.is_correct ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {ev.is_correct ? 'Benar' : 'Keliru'}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-1">
                      Jawaban: <span className="font-mono">{ev.submitted_answer}</span> ·{' '}
                      {formatErrorType(ev.error_classification)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-col gap-2.5">
            <p className="text-xs text-slate-600">
              Rekomendasi tindakan: <span className="font-medium text-slate-900">{selectedNode.state.recommended_action}</span>
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onStartRemedial(selectedNode.concept_id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[44px]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Pelajari Remedial</span>
              </button>
              <button
                type="button"
                onClick={() => onStartRetest(selectedNode.concept_id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Uji Ulang Konsep</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
