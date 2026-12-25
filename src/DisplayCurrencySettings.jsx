import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Coins, Save } from 'lucide-react';
import { saveDisplayPreferences } from './api.js';
import { DEFAULT_DISPLAY_CURRENCY } from './displayCurrency.js';
import { displayPreferencesKey, useDisplayCurrency } from './useDisplayCurrency.jsx';

function currencyName(code) {
  try {
    return new Intl.DisplayNames(undefined, { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function DisplayCurrencySettings() {
  const queryClient = useQueryClient();
  const { displayCurrency, supportedCurrencies } = useDisplayCurrency();
  const [selected, setSelected] = useState(null);
  const current = selected ?? displayCurrency ?? DEFAULT_DISPLAY_CURRENCY;
  const save = useMutation({
    mutationFn: (currency) => saveDisplayPreferences({ display_currency: currency }),
    onSuccess: (result) => {
      queryClient.setQueryData(displayPreferencesKey, result);
      setSelected(null);
    },
  });
  const options = supportedCurrencies.length ? supportedCurrencies : [DEFAULT_DISPLAY_CURRENCY];

  return (
    <section className="surface-section full-section display-currency-settings">
      <div className="section-heading request-list-heading"><div><p className="eyebrow">YOUR ACCOUNT</p><h2><Coins size={19} />Display currency</h2></div></div>
      <form className="request-form" onSubmit={(event) => { event.preventDefault(); save.mutate(current); }}>
        <label className="field-label">Show approximate prices in
          <select className="form-select" value={current} onChange={(event) => { setSelected(event.target.value); save.reset(); }}>
            {options.map((code) => <option key={code} value={code}>{code} - {currencyName(code)}</option>)}
          </select>
        </label>
        <p className="privacy-note">Prices always stay in the currency the seller quoted. The converted amount is shown next to it for reference only, using the latest available exchange rate.</p>
        {save.error && <p className="auth-error" role="alert">{save.error.message}</p>}
        <div className="modal-actions"><button className="primary-button" disabled={save.isPending || current === displayCurrency}><Save size={15} />{save.isPending ? 'Saving...' : 'Save currency'}</button>{save.isSuccess && <span className="privacy-note"><Check size={15} />Saved</span>}</div>
      </form>
    </section>
  );
}
