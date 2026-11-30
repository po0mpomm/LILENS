import React, { useRef, useState } from 'react';
import { MapHealthReport } from '../lib/mapHealthAudit';
import { MapId } from '../types';

interface AuditModalProps {
  open: boolean;
  activeMap: MapId;
  report: MapHealthReport;
  showExfils: boolean;
  onClose: () => void;
  onFlyToSector: (u: number, v: number) => void;
  onToggleExfils: () => void;
  onDropFile: (file: File) => Promise<void>;
}

const GRADE_COLORS: Record<MapHealthReport['grade'], string> = {
  A: '#34d399',
  B: '#2dd4bf',
  C: '#f59e0b',
  D: '#ff3b5c',
};

export const AuditModal: React.FC<AuditModalProps> = ({
  open,
  activeMap,
  report,
  showExfils,
  onClose,
  onFlyToSector,
  onToggleExfils,
  onDropFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      await onDropFile(files[0]);
      setStatusMsg(`Loaded ${files[0].name} into 3D Replay`);
      onClose();
    } catch (err) {
      setStatusMsg(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="cmdk-backdrop visor-interactive" onClick={onClose}>
      <div
        className="cmdk-modal visor-glass"
        style={{ padding: 16, width: 'min(580px, calc(100vw - 28px))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: 10,
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              title="Composite heuristic score (weights: Gini 40, Unvisited 0.6, Storm 2.2, Corr +10)"
              style={{
                fontFamily: 'var(--font-mono)',
                fontWeight: 800,
                fontSize: 16,
                padding: '3px 9px',
                borderRadius: 4,
                background: 'rgba(255,255,255,0.06)',
                border: `1px solid ${GRADE_COLORS[report.grade]}`,
                color: GRADE_COLORS[report.grade],
              }}
            >
              HEURISTIC {report.grade}
            </span>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>
                {activeMap.toUpperCase()} — LEVEL DESIGN AUDIT
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#94a3b8' }}>
                COMPOSITE HEURISTIC SCORECARD (0-TRAFFIC INCLUDES WATER/WALLS)
              </div>
            </div>
          </div>
          <button type="button" className="visor-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: 8,
            marginTop: 12,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
          }}
        >
          <div style={{ padding: 10, borderRadius: 4, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ color: '#64748b', fontSize: 10 }}>KILL CHOKE GINI INDEX</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: report.giniKill > 0.65 ? '#ff3b5c' : '#2dd4bf', marginTop: 2 }}>
              {report.giniKill.toFixed(2)}
            </div>
            <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 2 }}>
              Peak sector {report.hottestSector.label} ({report.hottestSector.kills} kills)
            </div>
            <button
              type="button"
              className="visor-btn active"
              style={{ marginTop: 6, width: '100%' }}
              onClick={() => {
                onFlyToSector(report.hottestSector.u, report.hottestSector.v);
                onClose();
              }}
            >
              FLY TO {report.hottestSector.label} →
            </button>
          </div>

          <div style={{ padding: 10, borderRadius: 4, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ color: '#64748b', fontSize: 10 }}>UNVISITED BBOX CELLS (0 TRAFFIC)</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#f59e0b', marginTop: 2 }}>
              {report.deadArtPct.toFixed(1)}%
            </div>
            <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 2 }}>
              Quiet sector {report.deadestSector.label} ({report.deadestSector.traffic} pts)
            </div>
            <button
              type="button"
              className="visor-btn active-cyan"
              style={{ marginTop: 6, width: '100%' }}
              onClick={() => {
                onFlyToSector(report.deadestSector.u, report.deadestSector.v);
                onClose();
              }}
            >
              FLY TO {report.deadestSector.label} →
            </button>
          </div>

          <div style={{ padding: 10, borderRadius: 4, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ color: '#64748b', fontSize: 10 }}>HUMAN ↔ BOT CORRELATION (r)</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#2dd4bf', marginTop: 2 }}>
              {report.humanBotCorr.toFixed(2)}
            </div>
            <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 2 }}>
              Spatial overlap between human &amp; bot routes
            </div>
          </div>

          <div style={{ padding: 10, borderRadius: 4, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div style={{ color: '#64748b', fontSize: 10 }}>STORM FATALITY SHARE</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#c084fc', marginTop: 2 }}>
              {report.stormSharePct.toFixed(2)}%
            </div>
            <button
              type="button"
              className={`visor-btn ${showExfils ? 'active-cyan' : ''}`}
              style={{ marginTop: 6, width: '100%', border: '1px solid rgba(255,255,255,0.08)' }}
              onClick={onToggleExfils}
            >
              {showExfils ? 'HIDE INFERRED ENDPOINTS' : 'SHOW INFERRED ENDPOINTS'}
            </button>
          </div>
        </div>

        {/* Browser-Side Raw .nakama-0 Parquet Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFiles(e.dataTransfer.files);
          }}
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 4,
            border: '1px dashed rgba(209, 255, 0, 0.45)',
            background: 'rgba(209, 255, 0, 0.04)',
            textAlign: 'center',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
          }}
        >
          <div style={{ color: '#d1ff00', fontWeight: 700 }}>
            DROP RAW .nakama-0 PARQUET OR .json MATCH FILE
          </div>
          <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 3 }}>
            Parsed directly in browser via hyparquet — zero server upload needed
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".nakama-0,.parquet,.json"
            style={{ display: 'none' }}
            onChange={(e) => handleFiles(e.target.files)}
          />
          <button
            type="button"
            className="visor-btn active"
            style={{ marginTop: 8 }}
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
          >
            {loading ? 'PARSING PARQUET...' : 'SELECT .nakama-0 FILE'}
          </button>
          {statusMsg && (
            <div style={{ marginTop: 6, color: '#fca5a5', fontSize: 10 }}>{statusMsg}</div>
          )}
        </div>
      </div>
    </div>
  );
};
