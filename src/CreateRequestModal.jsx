import { useEffect, useRef, useState } from 'react';
import { FileUp, Search, X } from 'lucide-react';
import { addDays, addHours, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { fromMinorUnits, toMinorUnits } from './money.js';
import { labelFor, useReferenceData } from './referenceData.js';
import { DestinationPicker } from './DestinationPicker.jsx';
import { AudiencePreview, StopsEditor, routeText } from './LeadDestinations.jsx';
import { createAgencyRequestTemplate, getAgencyRequestTemplates, listMarketplaceSuppliers, searchDestinations } from './api.js';
import { SkeletonRegion, SkeletonText } from './Skeleton.jsx';

function SupplierInvitePicker({ selected, onChange, maxInvited }) {
  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timeout = window.setTimeout(() => {
      listMarketplaceSuppliers({ search: search.trim(), limit: 10, favoritesOnly })
        .then((result) => { if (active) { setResults(result.suppliers); setError(''); } })
        .catch((requestError) => active && setError(requestError.message))
        .finally(() => active && setLoading(false));
    }, 250);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [search, favoritesOnly]);

  const selectedIds = new Set(selected.map((supplier) => supplier.organizationId));
  function toggle(supplier) {
    if (selectedIds.has(supplier.organizationId)) onChange(selected.filter((item) => item.organizationId !== supplier.organizationId));
    else if (selected.length < maxInvited) onChange([...selected, { organizationId: supplier.organizationId, name: supplier.name, type: supplier.type }]);
  }

  return (
    <fieldset className="invite-picker">
      <legend>Invite verified suppliers ({selected.length}/{maxInvited})</legend>
      {selected.length > 0 && <div className="invite-chips">{selected.map((supplier) => <button type="button" key={supplier.organizationId} className="invite-chip" onClick={() => toggle(supplier)} aria-label={`Remove ${supplier.name}`}>{supplier.name}<X size={12} /></button>)}</div>}
      <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company or destination" aria-label="Search suppliers to invite" /></label>
      <label className="preferred-filter"><input type="checkbox" checked={favoritesOnly} onChange={(event) => setFavoritesOnly(event.target.checked)} />Preferred suppliers only</label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <div className="invite-results">
        {loading ? <small className="table-secondary">Searching verified suppliers...</small> : results.length ? results.map((supplier) => (
          <label key={supplier.organizationId} className="invite-result">
            <input type="checkbox" checked={selectedIds.has(supplier.organizationId)} disabled={!selectedIds.has(supplier.organizationId) && selected.length >= maxInvited} onChange={() => toggle(supplier)} />
            <span><strong>{supplier.name}{supplier.isFavorite && <em className="preferred-label">Preferred</em>}</strong><small>{supplier.type === 'hotelier' ? `Hotel / ${supplier.propertyCity ?? supplier.countryCode}` : `DMC / ${supplier.coverageDestinations.join(', ')}`}</small></span>
          </label>
        )) : <small className="table-secondary">No verified suppliers match this search.</small>}
      </div>
    </fieldset>
  );
}

export function CreateRequestModal({ draft, onClose, onCreate, onPublish }) {
  const { data: reference, error: referenceError } = useReferenceData();
  const [dateMode, setDateMode] = useState('exact');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [visibility, setVisibility] = useState('open');
  const [invitedSuppliers, setInvitedSuppliers] = useState([]);
  const [destination, setDestination] = useState([]);
  const [requirementType, setRequirementType] = useState('');
  const [stops, setStops] = useState([]);
  const [hotelCategory, setHotelCategory] = useState('');
  const [importedValues, setImportedValues] = useState(null);
  const [requestTemplates, setRequestTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateBusy, setTemplateBusy] = useState(false);
  const requestFormRef = useRef(null);
  const [, setPreviewRevision] = useState(0);
  const isHotelOnly = reference?.requirementTypes.find((type) => type.value === requirementType)?.audience === 'hotelier';
  const allowedServices = (reference?.services ?? []).filter((service) => service.allowedFor.includes(requirementType));
  const chosenDestinationIds = isHotelOnly ? destination.map((item) => item.id) : stops.map((stop) => stop.destination.id);
  const now = new Date();
  const deadlineLimits = reference?.limits.requestDeadline;
  const deadlineInputFormat = "yyyy-MM-dd'T'HH:mm";
  const previewForm = requestFormRef.current ? new FormData(requestFormRef.current) : null;
  const previewBudgetMin = previewForm?.get('budgetMin');
  const previewBudgetMax = previewForm?.get('budgetMax');
  let previewBudgetMinMinor = null;
  let previewBudgetMaxMinor = null;
  if (previewBudgetMin && previewBudgetMax) {
    try {
      previewBudgetMinMinor = toMinorUnits(previewBudgetMin, previewForm.get('budgetCurrency'));
      previewBudgetMaxMinor = toMinorUnits(previewBudgetMax, previewForm.get('budgetCurrency'));
    } catch {
      previewBudgetMinMinor = null;
      previewBudgetMaxMinor = null;
    }
  }
  const audienceFacts = {
    group_type: previewForm?.get('groupType') || importedValues?.group_type || importedValues?.groupType || reference?.groupTypes[0]?.value,
    adults: Number(previewForm?.get('adults') ?? importedValues?.adults ?? 2),
    children: Number(previewForm?.get('children') ?? importedValues?.children ?? 0),
    infants: Number(previewForm?.get('infants') ?? importedValues?.infants ?? 0),
    budget_min_minor: previewBudgetMinMinor,
    budget_max_minor: previewBudgetMaxMinor,
    budget_currency: previewBudgetMinMinor == null ? null : previewForm.get('budgetCurrency'),
    travel_start_date: previewForm?.get('travelStartDate') || null,
    travel_end_date: previewForm?.get('travelEndDate') || null,
    room_count: previewForm?.get('roomCount') ? Number(previewForm.get('roomCount')) : null,
  };

  useEffect(() => {
    if (importedValues) setPreviewRevision((revision) => revision + 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally runs only when the listed inputs change
  }, [importedValues?.importKey]);

  useEffect(() => {
    let active = true;
    getAgencyRequestTemplates().then(({ templates }) => {
      if (active) setRequestTemplates(templates);
    }).catch((error) => {
      if (active) setFormError(error.message);
    });
    return () => { active = false; };
  }, []);

  async function importCrmRequest(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFormError('');
    try {
      const parsed = JSON.parse(await file.text());
      const source = parsed?.request ?? parsed;
      await applyRequestSource(source, 'CRM request imported. Review all details before saving.');
    } catch (error) {
      setFormError(error instanceof SyntaxError ? 'Choose a valid CRM JSON export.' : error.message);
    }
  }

  async function applyRequestSource(source, successMessage) {
    setFormError('');
    try {
      if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('The CRM export must contain a request object.');
      const nextRequirement = source.requirement_type ?? source.requirementType;
      if (!reference.requirementTypes.some((item) => item.value === nextRequirement)) throw new Error('Choose a supported request type in the CRM export.');
      const rawDestinations = source.destinations ?? (source.destination ? [source.destination] : []);
      if (!Array.isArray(rawDestinations) || rawDestinations.length === 0) throw new Error('The CRM export must include at least one destination.');
      const requirement = reference.requirementTypes.find((item) => item.value === nextRequirement);
      const isHotelRequest = requirement.audience === 'hotelier';
      const kinds = isHotelRequest
        ? reference.limits.hotelLeadAllowedDestinationKinds ?? [] : [];
      const resolved = await Promise.all(rawDestinations.map(async (item) => {
        const name = typeof item === 'string' ? item : item?.name ?? item?.destination;
        if (typeof name !== 'string' || !name.trim()) throw new Error('Every CRM destination needs a name.');
        const result = await searchDestinations(name.trim(), { kinds });
        const destinationMatch = result.destinations.find((candidate) => candidate.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
        if (!destinationMatch) throw new Error(`Match "${name}" to a destination in the master list before importing.`);
        return { destination: destinationMatch, nights: typeof item === 'object' ? item.nights ?? null : null };
      }));
      const importedServices = Array.isArray(source.services) ? source.services : typeof source.services === 'string' ? [source.services] : [];
      const allowedServiceValues = new Set(reference.services.filter((item) => item.allowedFor.includes(nextRequirement)).map((item) => item.value));
      if (importedServices.some((service) => !allowedServiceValues.has(service))) throw new Error('The CRM export includes a service that is not valid for this request type.');
      const groupType = source.group_type ?? source.groupType;
      if (!reference.groupTypes.some((item) => item.value === groupType)) throw new Error('The CRM export must include a supported group type.');
      const nextDateMode = source.date_mode === 'month' || source.travel_month || source.travelMonth ? 'month' : 'exact';
      const nextNights = source.nights ?? (source.travel_start_date && source.travel_end_date ? differenceInCalendarDays(parseISO(source.travel_end_date), parseISO(source.travel_start_date)) : null);
      if (!Number.isInteger(Number(nextNights)) || Number(nextNights) < 1) throw new Error('The CRM export must include travel dates or a travel month and nights.');
      if (requirement.maxDestinations != null && resolved.length > requirement.maxDestinations) throw new Error(`${requirement.label} can include at most ${requirement.maxDestinations} destination(s).`);

      setRequirementType(nextRequirement);
      setDateMode(nextDateMode);
      setHotelCategory(source.hotel_category == null ? '' : String(source.hotel_category));
      const budgetCurrency = source.budget_currency ?? source.budgetCurrency;
      const budgetMin = source.budget_min ?? (source.budget_min_minor == null || !budgetCurrency ? '' : fromMinorUnits(source.budget_min_minor, budgetCurrency));
      const budgetMax = source.budget_max ?? (source.budget_max_minor == null || !budgetCurrency ? '' : fromMinorUnits(source.budget_max_minor, budgetCurrency));
      setImportedValues({ ...source, budget_min: budgetMin, budget_max: budgetMax, group_type: groupType, services: importedServices, nights: Number(nextNights), importKey: Date.now() });
      if (isHotelRequest) {
        setDestination(resolved.map((item) => item.destination));
        setStops([]);
      } else {
        setStops(resolved.map((item) => ({ destination: item.destination, nights: item.nights == null ? '' : String(item.nights) })));
        setDestination([]);
      }
      setVisibility('open');
      setInvitedSuppliers([]);
      setFormError(successMessage);
    } catch (error) {
      setFormError(error.message);
    }
  }

  async function applyRequestTemplate(event) {
    const template = requestTemplates.find((item) => item.id === event.target.value);
    setSelectedTemplateId(template?.id ?? '');
    if (!template) return;
    await applyRequestSource(template.payload, `Template "${template.name}" loaded. Choose current travel dates and review all details.`);
  }

  async function saveRequestTemplate() {
    if (!draft || !templateName.trim()) {
      setFormError('Enter a name for this request template.');
      return;
    }
    setTemplateBusy(true);
    setFormError('');
    try {
      const { template } = await createAgencyRequestTemplate(templateName.trim(), draft.id);
      setRequestTemplates((items) => [...items, template].sort((left, right) => left.name.localeCompare(right.name)));
      setTemplateName('');
      setFormError(`Template "${template.name}" saved.`);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setTemplateBusy(false);
    }
  }

  async function submitDraft(event) {
    event.preventDefault();
    setFormError('');
    const form = new FormData(event.currentTarget);
    const services = isHotelOnly ? allowedServices.map((service) => service.value) : form.getAll('services');
    if (!requirementType) {
      setFormError('Choose whether you need a hotel only or a full itinerary.');
      return;
    }
    if (!chosenDestinationIds.length) {
      setFormError('Choose a destination from the list.');
      return;
    }
    if (services.length === 0) {
      setFormError('Select at least one requested service.');
      return;
    }
    if (visibility !== 'open' && invitedSuppliers.length === 0) {
      setFormError('Invite at least one verified supplier, or choose open visibility.');
      return;
    }
    const startDate = form.get('travelStartDate');
    const endDate = form.get('travelEndDate');
    const nights = dateMode === 'exact'
      ? differenceInCalendarDays(parseISO(endDate), parseISO(startDate))
      : Number(form.get('nights'));
    const budgetMin = form.get('budgetMin');
    const budgetMax = form.get('budgetMax');
    const budgetCurrency = form.get('budgetCurrency');
    const childrenCount = Number(form.get('children') ?? 0);
    const childAges = String(form.get('childAges') ?? '').split(/[\s,;]+/).filter(Boolean).map(Number);
    const childRange = reference.travellerTypes.find((traveller) => traveller.value === 'child');
    if (childrenCount > 0 && (childAges.length !== childrenCount || childAges.some((age) => !Number.isInteger(age) || age < childRange.minAge || age > childRange.maxAge))) {
      setFormError(`Enter one age between ${childRange.minAge} and ${childRange.maxAge} for each child.`);
      return;
    }
    if ((budgetMin && !budgetMax) || (!budgetMin && budgetMax)) {
      setFormError('Enter both budget limits or leave the budget blank.');
      return;
    }

    const fields = {
      requirement_type: requirementType,
      destinations: isHotelOnly
        ? destination.map((item) => ({ destination_id: item.id }))
        : stops.map((stop) => ({ destination_id: stop.destination.id, nights: stop.nights ? Number(stop.nights) : null })),
      travel_start_date: dateMode === 'exact' ? startDate : null,
      travel_end_date: dateMode === 'exact' ? endDate : null,
      travel_month: dateMode === 'month' ? form.get('travelMonth') : null,
      nights,
      adults: Number(form.get('adults')),
      children: Number(form.get('children')),
      infants: Number(form.get('infants')),
      child_ages: childAges,
      special_requests: String(form.get('specialRequests') ?? '').trim() || null,
      group_type: form.get('groupType'),
      hotel_category: hotelCategory ? Number(hotelCategory) : null,
      room_count: form.get('roomCount') ? Number(form.get('roomCount')) : null,
      meal_plan: form.get('mealPlan') || null,
      services,
      budget_min_minor: budgetMin && budgetMax ? toMinorUnits(budgetMin, budgetCurrency) : null,
      budget_max_minor: budgetMin && budgetMax ? toMinorUnits(budgetMax, budgetCurrency) : null,
      budget_currency: budgetMin && budgetMax ? budgetCurrency : null,
      response_deadline: new Date(form.get('responseDeadline')).toISOString(),
      visibility,
      invited_seller_ids: visibility === 'open' ? [] : invitedSuppliers.map((supplier) => supplier.organizationId),
    };
    if (nights < 1) {
      setFormError('Travel end must be after travel start.');
      return;
    }
    setSaving(true);
    await onCreate(fields);
    setSaving(false);
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal request-modal" role="dialog" aria-modal="true" aria-labelledby="request-modal-title">
        <div className="modal-heading"><div><p className="eyebrow">AGENCY WORKSPACE</p><h2 id="request-modal-title">{draft ? 'Review seller-visible request' : 'Create a trip request'}</h2></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        {draft ? (
          <>
            <p className="modal-copy">This allowlisted snapshot is what matched sellers will receive. No traveler names, contacts, or internal notes are included.</p>
            <dl className="request-preview-list"><div><dt>Lead type</dt><dd>{labelFor(reference?.requirementTypes, draft.requirementType)}</dd></div><div><dt>Destination</dt><dd>{draft.destinations?.length ? routeText(draft.destinations) : draft.destination}, {draft.destinationCountry}</dd></div><div><dt>Travel</dt><dd>{draft.dates} / {draft.nights} nights</dd></div><div><dt>Travelers</dt><dd>{draft.travelers}</dd></div>{draft.childAges?.length > 0 && <div><dt>Child ages</dt><dd>{draft.childAges.join(', ')}</dd></div>}{draft.specialRequests && <div><dt>Special requests</dt><dd>{draft.specialRequests}</dd></div>}<div><dt>Services</dt><dd>{draft.services.map((service) => labelFor(reference?.services, service)).join(', ')}</dd></div><div><dt>Response deadline</dt><dd>{new Date(draft.responseDeadline).toLocaleString()}</dd></div><div><dt>Visibility</dt><dd>{labelFor(reference?.requestVisibilities, draft.visibility)}</dd></div>{draft.invitedSellers?.length > 0 && <div><dt>Invited suppliers</dt><dd>{draft.invitedSellers.map((seller) => seller.name).join(', ')}</dd></div>}</dl>
            <div className="request-form-grid"><label className="field-label">Save reusable template<input className="form-input" value={templateName} maxLength={80} onChange={(event) => setTemplateName(event.target.value)} placeholder="e.g. Kyoto family itinerary" /></label><button type="button" className="secondary-button" onClick={saveRequestTemplate} disabled={templateBusy}>{templateBusy ? 'Saving template...' : 'Save template'}</button></div>
            {formError && <p className={formError.startsWith('Template "') ? 'import-success' : 'auth-error'} role={formError.startsWith('Template "') ? 'status' : 'alert'}>{formError}</p>}
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Keep draft</button><button type="button" className="primary-button" onClick={onPublish}>Publish request</button></div>
          </>
        ) : !reference ? (referenceError ? <div className="empty-state">{referenceError}</div> : <SkeletonRegion label="Loading request options..."><SkeletonText lines={6} /></SkeletonRegion>) : (
          <>
          {requestTemplates.length > 0 && <label className="field-label">Use a saved request template<select className="form-select" value={selectedTemplateId} onChange={applyRequestTemplate}><option value="">Choose a template</option>{requestTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>}
          <label className="secondary-button document-upload"><FileUp size={15} />Import CRM JSON<input type="file" className="visually-hidden" accept="application/json,.json" onChange={importCrmRequest} /></label>
          <form ref={requestFormRef} key={importedValues?.importKey ?? 'blank-request'} className="request-form" onChange={() => setPreviewRevision((revision) => revision + 1)} onSubmit={submitDraft}>
            <fieldset className="requirement-picker"><legend>What do you need?</legend>
              {reference.requirementTypes.map((type) => (
                <label key={type.value} className={`requirement-option ${requirementType === type.value ? 'selected' : ''}`}>
                  <input type="radio" name="requirementType" value={type.value} checked={requirementType === type.value} onChange={() => { setRequirementType(type.value); setDestination([]); setStops([]); }} />
                  <strong>{type.label}</strong><small>{type.description}</small>
                </label>
              ))}
              <small className="table-secondary">The lead type cannot be changed after publishing.</small>
            </fieldset>
            {requirementType && (isHotelOnly
              ? <DestinationPicker label="Destination" value={destination} onChange={setDestination} kinds={reference.limits.hotelLeadAllowedDestinationKinds ?? []} placeholder="Search a state, district or place" />
              : <StopsEditor stops={stops} onChange={setStops} max={reference.limits.maxRequestDestinations ?? 1} />)}
            <AudiencePreview requirementType={requirementType} destinationIds={chosenDestinationIds} hotelCategory={hotelCategory} facts={audienceFacts} />
            <div className="request-form-grid"><label className="field-label">Date mode<select className="form-select" aria-label="Date mode" value={dateMode} onChange={(event) => setDateMode(event.target.value)}><option value="exact">Exact dates</option><option value="month">Month and nights</option></select></label>{dateMode === 'exact' ? <><label className="field-label">Arrival<input className="form-input" name="travelStartDate" type="date" min={format(now, 'yyyy-MM-dd')} defaultValue={importedValues?.travel_start_date ?? importedValues?.travelStartDate ?? ''} required /></label><label className="field-label">Departure<input className="form-input" name="travelEndDate" type="date" min={format(now, 'yyyy-MM-dd')} defaultValue={importedValues?.travel_end_date ?? importedValues?.travelEndDate ?? ''} required /></label></> : <><label className="field-label">Travel month<input className="form-input" name="travelMonth" type="month" min={format(now, 'yyyy-MM')} defaultValue={importedValues?.travel_month ?? importedValues?.travelMonth ?? ''} required /></label><label className="field-label">Nights<input className="form-input" name="nights" type="number" min="1" max="90" defaultValue={importedValues?.nights ?? ''} required /></label></>}
              <label className="field-label">Adults<input className="form-input" name="adults" type="number" min="1" max="100" defaultValue={importedValues?.adults ?? 2} required /></label><label className="field-label">Children<input className="form-input" name="children" type="number" min="0" max="80" defaultValue={importedValues?.children ?? 0} /></label><label className="field-label">Infants<input className="form-input" name="infants" type="number" min="0" max="40" defaultValue={importedValues?.infants ?? 0} /></label><label className="field-label">Group type<select className="form-select" name="groupType" defaultValue={importedValues?.group_type ?? importedValues?.groupType ?? reference.groupTypes[0]?.value}>{reference.groupTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label><label className="field-label">Hotel category<select className="form-select" name="hotelCategory" value={hotelCategory} onChange={(event) => setHotelCategory(event.target.value)}><option value="">Any</option>{reference.hotelCategories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label><label className="field-label">Rooms<input className="form-input" name="roomCount" type="number" min="1" max="50" defaultValue={importedValues?.room_count ?? importedValues?.roomCount ?? 1} /></label><label className="field-label">Meal plan<select className="form-select" name="mealPlan" defaultValue={importedValues?.meal_plan ?? importedValues?.mealPlan ?? ''}><option value="">Any</option>{reference.mealPlans.map((plan) => <option key={plan.value} value={plan.value}>{plan.label}</option>)}</select></label></div>
            <div className="request-form-grid"><label className="field-label">Child ages<input className="form-input" name="childAges" inputMode="numeric" defaultValue={Array.isArray(importedValues?.child_ages) ? importedValues.child_ages.join(', ') : importedValues?.childAges ?? ''} placeholder="Comma-separated" /></label></div>
            <label className="field-label">Special requests<textarea className="form-input" name="specialRequests" maxLength="2000" defaultValue={importedValues?.special_requests ?? importedValues?.specialRequests ?? ''} /></label>
            {requirementType && <fieldset className="service-picker"><legend>Services requested</legend>{allowedServices.map((service) => <label key={service.value}><input type="checkbox" name="services" value={service.value} defaultChecked={isHotelOnly || importedValues?.services?.includes(service.value)} {...(isHotelOnly ? { checked: true, disabled: true, readOnly: true } : {})} />{service.label}</label>)}</fieldset>}
            <p className="field-label budget-title">Optional budget range</p><div className="request-form-grid budget-grid"><select className="form-select" name="budgetCurrency" aria-label="Budget currency" defaultValue={importedValues?.budget_currency ?? importedValues?.budgetCurrency ?? reference.defaults.currency}>{reference.currencies.map((code) => <option key={code} value={code}>{code}</option>)}</select><input className="form-input" name="budgetMin" type="number" min="0" step="any" placeholder="Minimum" defaultValue={importedValues?.budget_min ?? importedValues?.budgetMin ?? ''} /><input className="form-input" name="budgetMax" type="number" min="0" step="any" placeholder="Maximum" defaultValue={importedValues?.budget_max ?? importedValues?.budgetMax ?? ''} /></div>
            <label className="field-label">Response deadline<input className="form-input" name="responseDeadline" type="datetime-local" required min={format(addHours(now, deadlineLimits.minHours), deadlineInputFormat)} max={format(addDays(now, deadlineLimits.maxDays), deadlineInputFormat)} defaultValue={format(addHours(now, deadlineLimits.defaultHours), deadlineInputFormat)} /></label>
            <label className="field-label">Who can see this request<select className="form-select" aria-label="Who can see this request" value={visibility} onChange={(event) => setVisibility(event.target.value)}>{reference.requestVisibilities.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            {visibility !== 'open' && <SupplierInvitePicker selected={invitedSuppliers} onChange={setInvitedSuppliers} maxInvited={reference.limits.maxInvitedSuppliers} />}
            {formError && <p className={formError.startsWith('CRM request imported') || formError.startsWith('Template "') ? 'import-success' : 'auth-error'} role={formError.startsWith('CRM request imported') || formError.startsWith('Template "') ? 'status' : 'alert'}>{formError}</p>}
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Save draft and preview'}</button></div>
          </form>
          </>
        )}
      </section>
    </div>
  );
}
