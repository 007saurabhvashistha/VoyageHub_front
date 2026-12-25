import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createQueryWrapper } from './test/queryWrapper.jsx';
import { importMarketplaceRequests } from './api.js';
import { IMPORT_TEMPLATE_CSV, RequestImportModal } from './RequestImportModal.jsx';

vi.mock('./api.js', () => ({ importMarketplaceRequests: vi.fn() }));

const previewReport = {
  totals: { rows: 2, ready: 1, duplicates: 1, invalid: 0 },
  rows: [
    { line: 2, externalReference: 'CRM-1', status: 'ready', message: null, route: 'Goa 3N', dates: '2027-02-10 - 2027-02-13', nights: 3, travelers: '2 adults' },
    { line: 3, externalReference: 'CRM-0', status: 'duplicate', message: 'Already imported as LX-1.', route: 'Jaipur', dates: '2027-03', nights: 3, travelers: '2 adults' },
  ],
};

describe('RequestImportModal', () => {
  beforeEach(() => vi.mocked(importMarketplaceRequests).mockReset());

  it('previews a CSV and imports the ready rows as drafts', async () => {
    vi.mocked(importMarketplaceRequests).mockImplementation(async (_file, mode) => mode === 'preview'
      ? previewReport
      : { created: [{ id: 'r1', requestCode: 'LX-2', line: 2, externalReference: 'CRM-1' }], totals: { ...previewReport.totals, imported: 1 } });
    const onImported = vi.fn();
    const { wrapper: Wrapper, client } = createQueryWrapper();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    render(<Wrapper><RequestImportModal onClose={() => {}} onImported={onImported} /></Wrapper>);

    const file = new File(['a,b\n1,2'], 'leads.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('CSV file with leads'), { target: { files: [file] } });
    expect(await screen.findByText('1 ready / 1 already imported / 0 need fixing')).toBeInTheDocument();
    expect(screen.getByText('Already imported as LX-1.')).toBeInTheDocument();
    expect(importMarketplaceRequests).toHaveBeenCalledWith(file, 'preview');

    fireEvent.click(screen.getByRole('button', { name: 'Import 1 draft' }));
    await waitFor(() => expect(onImported).toHaveBeenCalled());
    expect(importMarketplaceRequests).toHaveBeenLastCalledWith(file, 'import');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['marketplace'] });
  });

  it('keeps import disabled while any row needs fixing', async () => {
    vi.mocked(importMarketplaceRequests).mockResolvedValue({
      totals: { rows: 1, ready: 0, duplicates: 0, invalid: 1 },
      rows: [{ line: 2, externalReference: null, status: 'invalid', message: 'Add at least one destination.' }],
    });
    const { wrapper: Wrapper } = createQueryWrapper();
    render(<Wrapper><RequestImportModal onClose={() => {}} onImported={() => {}} /></Wrapper>);
    fireEvent.change(screen.getByLabelText('CSV file with leads'), { target: { files: [new File(['x'], 'bad.csv')] } });
    expect(await screen.findByText('Add at least one destination.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import drafts' })).toBeDisabled();
  });

  it('ships a template whose header uses the import column names', () => {
    const header = IMPORT_TEMPLATE_CSV.split('\n')[0].split(',');
    expect(header).toContain('external_reference');
    expect(header).toContain('destinations');
    expect(header).toContain('requirement_type');
  });
});
