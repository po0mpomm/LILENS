import { useEffect, useState } from 'react';
import { loadReport, ValidationReport } from '../lib/dataLoader';

export function HelpModal({ onClose }: { onClose: () => void }) {
  const [report, setReport] = useState<ValidationReport | null>(null);

  useEffect(() => {
    loadReport()
      .then(setReport)
      .catch(() => setReport(null));
  }, []);

  const partialDays = report?.days.filter((d) => d.partial) ?? [];
  const pvpTotal =
    (report?.event_counts.Kill ?? 0) + (report?.event_counts.Killed ?? 0);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Data caveats and shortcuts"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Data Caveats &amp; Controls</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            Close (Esc)
          </button>
        </div>

        {!report ? (
          <div className="skeleton" style={{ height: 140 }} />
        ) : (
          <ul>
            <li>
              <strong>Timestamp Normalization:</strong> Raw <code>ts</code> integers are interpreted as epoch seconds normalized per match (<code>t = ts - min(ts)</code>), producing{' '}
              <span className="mono">{report.match_duration_s.min}s–{report.match_duration_s.max}s</span> matches (median{' '}
              <span className="mono">{Math.round(report.match_duration_s.median)}s</span>).
            </li>
            <li>
              <strong>Match Composition ({report.matches.toLocaleString()} matches):</strong>{' '}
              <span className="mono">{report.matches_by_human_count['1'] ?? 0}</span> single-human,{' '}
              <span className="mono">{report.matches_by_human_count['0'] ?? 0}</span> bot-only, and{' '}
              <span className="mono">{report.matches_by_human_count['2+'] ?? 0}</span> multi-human match.
            </li>
            <li>
              <strong>Combat Scope:</strong> PvP events total{' '}
              <span className="mono">{pvpTotal}</span> (<code>Kill</code>:{' '}
              {report.event_counts.Kill ?? 0}, <code>Killed</code>: {report.event_counts.Killed ?? 0}); Kill &amp; Death heatmaps largely reflect PvE combat (<code>BotKill</code>:{' '}
              {(report.event_counts.BotKill ?? 0).toLocaleString()}, <code>BotKilled</code>:{' '}
              {(report.event_counts.BotKilled ?? 0).toLocaleString()}).
            </li>
            <li>
              <strong>Actor Classification:</strong> Bots ({report.unique_bots}) are classified strictly by numeric <code>user_id</code> vs Humans ({report.unique_humans}).{' '}
              {report.n1_numeric_ids_with_position.ids.length} numeric IDs emit{' '}
              <code>Position</code> ({report.n1_numeric_ids_with_position.rows} rows across{' '}
              {report.n1_numeric_ids_with_position.matches} matches) and remain classified as bots.
            </li>
            <li>
              <strong>Duplicates Hidden by Default:</strong>{' '}
              <span className="mono">{report.flagged_duplicates.toLocaleString()}</span> exact duplicate rows flagged ({report.collapsed_position_duplicates} position copies collapsed); toggle <em>Show Duplicates</em> to inspect discrete copies.
            </li>
            <li>
              <strong>Sample &amp; Multi-Day Notes:</strong>{' '}
              {partialDays.length > 0
                ? `Partial day(s): ${partialDays.map((d) => `${d.label} (${d.matches} matches)`).join(', ')}. `
                : 'No partial days detected. '}
              {Object.keys(report.n8_duplicate_file_across_folders).length} cross-folder duplicate file(s) and{' '}
              {Object.keys(report.n5_multi_day_matches).length} multi-day match(es) normalized cleanly.
            </li>
          </ul>
        )}

        <div
          style={{
            borderTop: '1px solid rgba(255,255,255,0.08)',
            paddingTop: 10,
            fontSize: 12,
            color: '#94a3b8',
          }}
        >
          <strong>Shortcuts:</strong>{' '}
          <span className="mono">I</span> 2D/2.5D · <span className="mono">Z</span> Zone Box (or{' '}
          <span className="mono">Shift+Drag</span>) · <span className="mono">V</span> Pan ·{' '}
          <span className="mono">M</span> Ruler · <span className="mono">G</span> Grid ·{' '}
          <span className="mono">R</span> Reset Zoom · <span className="mono">Space</span> Play/Pause ·{' '}
          <span className="mono">←/→</span> ±5s · <span className="mono">[ / ]</span> Speed ·{' '}
          <span className="mono">Esc</span> Cancel
        </div>
      </div>
    </div>
  );
}
