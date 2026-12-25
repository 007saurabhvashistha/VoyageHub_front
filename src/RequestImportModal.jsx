import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp, X } from 'lucide-react';
import { importMarketplaceRequests } from './api.js';

export const IMPORT_TEMPLATE_CSV = [
  'external_reference,requirement_type,destinations,country,travel_start_date,travel_end_date,travel_month,nights,adults,children,infants,child_ages,group_type,hotel_category,room_count,meal_plan,services,budget_min,budget_max,budget_currency,response_deadline,special_requests',
  'CRM-1001,itinerary,Goa:3; Mumbai:2,IN,2027-02-10,2027-02-15,,,2,1,0,7,family,4,1,breakfast,hotel;transfers;sightseeing,150000,200000,INR,,Sea-facing rooms preferred',
  'CRM-1002,hotel_only,Jaipur,IN,,,2027-03,3,2,0,0,,honeymoon,5,1,half_board,hotel,,,,,',
].join('\n');

const statusLabels = { ready: 'Ready', duplicate: 'Already imported', invalid: 'Needs fixing' };
const statusPill = { ready: 'open', duplicate: 'closed', invalid: 'draft' };

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([IMPORT_TEMPLATE_CSV], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'voyagehub-lead-import-template.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export function RequestImportModal({ onClose, onImported }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const preview = useMutation({ mutationFn: (selected) => importMarketplaceRequests(selected, 'preview') });
  const runImport = useMutation({
    mutationFn: (selected) => importMarketplaceRequests(selected, 'import'),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      onImported(result);
    },
  });
  const report = preview.data;
  const error = runImport.error?.message ?? preview.error?.message ?? '';
  const canImport = Boolean(report && file && report.totals.invalid === 0 && report.totals.ready > 0);

  function chooseFile(event) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    preview.reset();
    runImport.reset();
    if (selected) preview.mutate(selected);
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal request-modal request-import-modal" role="dialog" aria-modal="true" aria-labelledby="request-import-title">
        <div className="modal-heading"><div><p className="eyebrow">AGENCY WORKSPACE</p><h2 id="request-import-title">Import leads from your CRM</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        <p className="modal-copy">Upload a CSV exported from your CRM (up to 100 leads). Each valid row becomes a draft request that you review and publish as usual; nothing is sent to sellers by importing. Leads with a reference you already imported are skipped.</p>
        <div className="request-import-actions">
          <label className="secondary-button request-import-file"><FileUp size={15} />{file ? file.name : 'Choose CSV file'}<input type="file" accept=".csv,text/csv" onChange={chooseFile} aria-label="CSV file with leads" /></label>
          <button type="button" className="text-button" onClick={downloadTemplate}><Download size={14} />Download template</button>
        </div>
        <small className="table-secondary">Destinations are separated by semicolons with optional nights (Goa:3; Mumbai:2). Add a two-letter country code when a name exists in several countries. Budgets are in whole currency units. A blank deadline uses the standard response window; publish drafts before their deadline passes.</small>
        {preview.isPending && <div className="empty-state" role="status">Checking leads...</div>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {report && (
          <>
            <p className="request-import-totals" role="status">{report.totals.ready} ready / {report.totals.duplicates} already imported / {report.totals.invalid} need fixing</p>
            <div className="request-import-table">
              <table>
                <thead><tr><th>Line</th><th>Reference</th><th>Lead</th><th>Status</th></tr></thead>
                <tbody>{report.rows.map((row) => (
                  <tr key={row.line}>
                    <td>{row.line}</td>
                    <td>{row.externalReference ?? '-'}</td>
                    <td>{row.route ? <><strong>{row.route}</strong><small className="table-secondary">{[row.dates, row.nights ? `${row.nights} nights` : null, row.travelers].filter(Boolean).join(' / ')}</small></> : null}{row.message && <small className="request-import-message">{row.message}</small>}</td>
                    <td><span className={`status-pill ${statusPill[row.status]}`}><i />{statusLabels[row.status]}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary-button" disabled={!canImport || runImport.isPending} onClick={() => runImport.mutate(file)}>
            {runImport.isPending ? 'Importing...' : report?.totals.ready ? `Import ${report.totals.ready} draft${report.totals.ready === 1 ? '' : 's'}` : 'Import drafts'}
          </button>
        </div>
      </section>
    </div>
  );
}
