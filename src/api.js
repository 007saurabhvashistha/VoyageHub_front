let csrfToken = '';

// The API base path. In development Vite proxies /api to the backend; a separately deployed
// frontend can point VITE_API_BASE_URL at the API origin (which must list it in CORS_ALLOWED_ORIGINS).
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, '');
const JSON_TIMEOUT_MS = 30000;
const UPLOAD_TIMEOUT_MS = 180000;

// Session checks on these paths answer 401 as a normal "signed out" result, not an expiry.
const SESSION_PROBE_PATHS = ['/v1/auth/me', '/v1/auth/login', '/v1/auth/register', '/v1/auth/mfa/challenge'];

function notifySessionExpired(path) {
  if (typeof window === 'undefined') return;
  if (SESSION_PROBE_PATHS.some((probe) => path.startsWith(probe))) return;
  if (!window.location.pathname.startsWith('/workspace')) return;
  window.dispatchEvent(new CustomEvent('voyagehub:session-expired'));
}

async function request(path, options = {}, csrfRequired = false, csrfPath = '/v1/auth/csrf', retried = false) {
  if (csrfRequired && !csrfToken) {
    const session = await request(csrfPath);
    csrfToken = session.csrfToken;
  }

  const headers = {
    ...(typeof options.body === 'string' ? { 'content-type': 'application/json' } : {}),
    ...options.headers,
  };
  if (csrfRequired) headers['x-csrf-token'] = csrfToken;
  const isUpload = typeof FormData !== 'undefined' && options.body instanceof FormData;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: options.signal ?? AbortSignal.timeout(isUpload ? UPLOAD_TIMEOUT_MS : JSON_TIMEOUT_MS),
      credentials: 'include',
      referrerPolicy: 'no-referrer',
      headers,
    });
  } catch (networkError) {
    const timedOut = networkError?.name === 'TimeoutError';
    if (networkError?.name === 'AbortError') throw networkError;
    const error = new Error(timedOut
      ? 'The server took too long to respond. Check your connection and try again.'
      : 'Cannot reach the VoyageHub server. Check your connection and try again.');
    error.status = 0;
    error.code = timedOut ? 'TIMEOUT' : 'NETWORK_ERROR';
    throw error;
  }

  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    // The session's CSRF token changes when the user signs in again (for example in another tab): refresh once.
    if (response.status === 403 && body?.error?.code === 'CSRF_INVALID' && csrfRequired && !retried) {
      csrfToken = '';
      return request(path, options, csrfRequired, csrfPath, true);
    }
    if (response.status === 401) {
      csrfToken = '';
      notifySessionExpired(path);
    }
    const error = new Error(body?.error?.message ?? (response.status >= 500
      ? 'Something went wrong on our side. Please try again in a moment.'
      : 'The request could not be completed.'));
    error.status = response.status;
    error.code = body?.error?.code;
    error.requestId = body?.error?.requestId ?? response.headers.get('x-request-id') ?? undefined;
    throw error;
  }
  if (body?.csrfToken) csrfToken = body.csrfToken;
  return body;
}

export function registerAccount(account) {
  return request('/v1/auth/register', { method: 'POST', body: JSON.stringify(account) });
}

export function loginAccount(credentials) {
  return request('/v1/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
}

export function requestEmailVerification(email) {
  return request('/v1/auth/verify-email/request', { method: 'POST', body: JSON.stringify({ email }) });
}

export function verifyEmailToken(token) {
  return request('/v1/auth/verify-email/confirm', { method: 'POST', body: JSON.stringify({ token }) });
}

export function requestPasswordReset(email) {
  return request('/v1/auth/password-reset/request', { method: 'POST', body: JSON.stringify({ email }) });
}

export function completePasswordReset(token, password) {
  return request('/v1/auth/password-reset/complete', { method: 'POST', body: JSON.stringify({ token, password }) });
}

export function verifyMfaChallenge(code) {
  return request('/v1/auth/mfa/challenge', { method: 'POST', body: JSON.stringify({ code }) }, true, '/v1/auth/mfa/challenge/csrf');
}

export function getMfaStatus() {
  return request('/v1/auth/mfa/status');
}

export function startMfaEnrollment() {
  return request('/v1/auth/mfa/enrollment/start', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function confirmMfaEnrollment(code) {
  return request('/v1/auth/mfa/enrollment/confirm', { method: 'POST', body: JSON.stringify({ code }) }, true);
}

export function rotateMfaRecoveryCodes(code) {
  return request('/v1/auth/mfa/recovery-codes/rotate', { method: 'POST', body: JSON.stringify({ code }) }, true);
}

export function disableMfa(code) {
  return request('/v1/auth/mfa/disable', { method: 'POST', body: JSON.stringify({ code }) }, true);
}

export function changePassword(currentPassword, newPassword) {
  return request('/v1/auth/password', { method: 'POST', body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) }, true);
}

export function getCurrentSession() {
  return request('/v1/auth/me');
}

export function listAuthSessions() {
  return request('/v1/auth/sessions');
}

export function revokeAuthSession(sessionId) {
  return request(`/v1/auth/sessions/${sessionId}`, { method: 'DELETE' }, true);
}

export async function signOutEverywhere() {
  const result = await request('/v1/auth/sessions/sign-out-everywhere', { method: 'POST', body: JSON.stringify({}) }, true);
  csrfToken = '';
  return result;
}

export function listOrganizations() {
  return request('/v1/auth/organizations');
}

export function switchOrganization(organizationId) {
  return request(`/v1/auth/organizations/${organizationId}/switch`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export async function logoutAccount() {
  await request('/v1/auth/logout', { method: 'POST' }, true);
  csrfToken = '';
}

export function listMarketplaceRequests() {
  return request('/v1/marketplace/requests');
}

export function createMarketplaceRequest(fields) {
  return request('/v1/marketplace/requests', { method: 'POST', body: JSON.stringify(fields) }, true);
}

export function getAgencyRequestTemplates() {
  return request('/v1/marketplace/request-templates');
}

export function createAgencyRequestTemplate(name, sourceRequestId) {
  return request('/v1/marketplace/request-templates', {
    method: 'POST',
    body: JSON.stringify({ name, source_request_id: sourceRequestId }),
  }, true);
}

export function getMarketplaceRequest(requestId) {
  return request(`/v1/marketplace/requests/${requestId}`);
}

export function publishMarketplaceRequest(requestId) {
  return request(`/v1/marketplace/requests/${requestId}/publish`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function listMarketplaceOffers() {
  return request('/v1/marketplace/offers');
}

export function listRequestOffers(requestId) {
  return request(`/v1/marketplace/requests/${requestId}/offers`);
}

export function getRequestSellerResponses(requestId) {
  return request(`/v1/marketplace/requests/${encodeURIComponent(requestId)}/seller-responses`);
}

export function exportOfferToAviatCrm(offerId, payload) {
  return request(`/v1/marketplace/offers/${offerId}/export/aviat-crm`, { method: 'POST', body: JSON.stringify(payload) }, true);
}

export function setMarketplaceOfferShortlisted(offerId, shortlisted) {
  return request(`/v1/marketplace/offers/${offerId}/shortlist`, { method: 'POST', body: JSON.stringify({ shortlisted }) }, true);
}

export function submitDmcOffer(requestId, offer) {
  return request(`/v1/marketplace/requests/${requestId}/offers`, { method: 'POST', body: JSON.stringify(offer) }, true);
}

export function submitHotelOffer(requestId, offer) {
  return request(`/v1/marketplace/requests/${requestId}/offers`, { method: 'POST', body: JSON.stringify(offer) }, true);
}

export function listDmcOfferLibrary() {
  return request('/v1/marketplace/offer-library');
}

export function saveDmcOfferLibraryItem(item) {
  return request('/v1/marketplace/offer-library', { method: 'POST', body: JSON.stringify(item) }, true);
}

export function deleteDmcOfferLibraryItem(itemId) {
  return request(`/v1/marketplace/offer-library/${itemId}`, { method: 'DELETE', body: JSON.stringify({}) }, true);
}

export function awardMarketplaceOffer(requestId, selections, notSelectedReason = '') {
  return request(`/v1/marketplace/requests/${requestId}/award`, {
    method: 'POST',
    body: JSON.stringify({
      selections: selections.map((selection) => ({ offer_id: selection.offerId, offer_option_id: selection.optionId ?? null })),
      ...(notSelectedReason.trim() ? { not_selected_reason: notSelectedReason.trim() } : {}),
    }),
  }, true);
}

export function undoMarketplaceAward(requestId, reason = '') {
  return request(`/v1/marketplace/requests/${requestId}/award/undo`, { method: 'POST', body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}) }, true);
}

export function createOfferNegotiation(offerId, negotiation) {
  return request(`/v1/marketplace/offers/${offerId}/negotiations`, { method: 'POST', body: JSON.stringify(negotiation) }, true);
}

export function withdrawOfferNegotiation(negotiationId) {
  return request(`/v1/marketplace/negotiations/${negotiationId}/withdraw`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function acceptOfferNegotiation(negotiationId) {
  return request(`/v1/marketplace/negotiations/${negotiationId}/accept`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function declineOfferNegotiation(negotiationId, note) {
  return request(`/v1/marketplace/negotiations/${negotiationId}/decline`, { method: 'POST', body: JSON.stringify({ note }) }, true);
}

export function uploadOfferAttachment(offerId, file) {
  const body = new FormData();
  body.append('file', file);
  return request(`/v1/attachments/offers/${offerId}`, { method: 'POST', body }, true);
}

export function removeAttachment(attachmentId) {
  return request(`/v1/attachments/${attachmentId}`, { method: 'DELETE' }, true);
}

export function sendMessageAttachment(requestId, file, { body = '', sellerOrganizationId = '' } = {}) {
  const form = new FormData();
  if (sellerOrganizationId) form.append('seller_organization_id', sellerOrganizationId);
  if (body.trim()) form.append('body', body.trim());
  form.append('file', file);
  return request(`/v1/attachments/requests/${requestId}/messages`, { method: 'POST', body: form }, true);
}

export function createAttachmentDownloadUrl(attachmentId) {
  return request(`/v1/attachments/${attachmentId}/download-url`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getSellerProfile() {
  return request('/v1/marketplace/seller-profile');
}

export function updateSellerProfile(profile) {
  return request('/v1/auth/profile', { method: 'PUT', body: JSON.stringify(profile) }, true);
}

export function listMarketplaceSuppliers({ search = '', country = '', limit = 25, offset = 0, favoritesOnly = false } = {}) {
  const query = new URLSearchParams({ search, country, limit: String(limit), offset: String(offset) });
  if (favoritesOnly) query.set('favorites_only', 'true');
  return request(`/v1/marketplace/suppliers?${query}`);
}

export function listPreferredSuppliers() {
  return request('/v1/marketplace/suppliers/favorites');
}

export function setPreferredSupplier(organizationId, preferred) {
  return request(`/v1/marketplace/suppliers/${organizationId}/favorite`, {
    method: preferred ? 'POST' : 'DELETE',
    ...(preferred ? { body: JSON.stringify({}) } : {}),
  }, true);
}

export function getRequestMessages(requestId, { sellerOrganizationId = '', limit = 100, offset = 0 } = {}) {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (sellerOrganizationId) query.set('seller_organization_id', sellerOrganizationId);
  return request(`/v1/marketplace/requests/${requestId}/messages?${query}`);
}

export function sendRequestMessage(requestId, body, sellerOrganizationId = '') {
  return request(`/v1/marketplace/requests/${requestId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body, ...(sellerOrganizationId ? { seller_organization_id: sellerOrganizationId } : {}) }),
  }, true);
}

export function listHotelInventory(from, to) {
  const query = new URLSearchParams({ from, to });
  return request(`/v1/marketplace/hotel/inventory?${query}`);
}

export function saveHotelInventory(inventory) {
  return request('/v1/marketplace/hotel/inventory', { method: 'PUT', body: JSON.stringify({ inventory }) }, true);
}

export function listHotelBlockedDates(from, to) {
  const query = new URLSearchParams({ from, to });
  return request(`/v1/marketplace/hotel/blocked-dates?${query}`);
}

export function createHotelBlockedDate({ startDate, endDate, roomType = null, reason = null }) {
  return request('/v1/marketplace/hotel/blocked-dates', {
    method: 'POST',
    body: JSON.stringify({ start_date: startDate, end_date: endDate, room_type: roomType, reason }),
  }, true);
}

export function deleteHotelBlockedDate(blockId) {
  return request(`/v1/marketplace/hotel/blocked-dates/${encodeURIComponent(blockId)}`, { method: 'DELETE' }, true);
}

export function listNotifications() {
  return request('/v1/notifications');
}

export function markNotificationRead(notificationId) {
  return request(`/v1/notifications/${notificationId}/read`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function markAllNotificationsRead() {
  return request('/v1/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getNotificationPreferences() {
  return request('/v1/notifications/preferences');
}

export function saveNotificationPreferences(preferences) {
  return request('/v1/notifications/preferences', { method: 'PUT', body: JSON.stringify(preferences) }, true);
}

export function getWhatsAppSettings() {
  return request('/v1/whatsapp');
}

export function startWhatsAppVerification(phone) {
  return request('/v1/whatsapp/contact', { method: 'POST', body: JSON.stringify({ phone, consent: true }) }, true);
}

export function confirmWhatsAppVerification(code) {
  return request('/v1/whatsapp/verify', { method: 'POST', body: JSON.stringify({ code }) }, true);
}

export function optOutOfWhatsApp() {
  return request('/v1/whatsapp/opt-out', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function saveWhatsAppAlertTypes(eventTypes) {
  return request('/v1/whatsapp/alerts', { method: 'PUT', body: JSON.stringify({ event_types: eventTypes }) }, true);
}

export function getDisplayPreferences() {
  return request('/v1/preferences/display');
}

export function saveDisplayPreferences(preferences) {
  return request('/v1/preferences/display', { method: 'PUT', body: JSON.stringify(preferences) }, true);
}

export function getExchangeRates(quoteCurrency) {
  return request(`/v1/preferences/exchange-rates?quote=${encodeURIComponent(quoteCurrency)}`);
}

export function getAdminDisputes(status = 'open') {
  return request(`/v1/admin/disputes?status=${encodeURIComponent(status)}`);
}

export function decideBookingDispute(disputeId, status, note) {
  return request(`/v1/admin/disputes/${disputeId}/decision`, { method: 'POST', body: JSON.stringify({ status, note }) }, true);
}

export function listPendingSellerProfiles() {
  return request('/v1/admin/seller-profiles/pending');
}

export function decideSellerVerification(organizationId, decision, reason) {
  return request(`/v1/admin/seller-profiles/${organizationId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  }, true);
}

export function getVerificationDocuments() {
  return request('/v1/verification-documents');
}

export function uploadVerificationDocument(documentType, file, expiresAt = '') {
  const body = new FormData();
  body.append('document_type', documentType);
  if (expiresAt) body.append('expires_at', expiresAt);
  body.append('file', file);
  return request('/v1/verification-documents', { method: 'POST', body }, true);
}

export function submitAgencyVerification() {
  return request('/v1/verification-documents/submit', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getAdminOrganizationDocuments(organizationId) {
  return request(`/v1/admin/organizations/${organizationId}/documents`);
}

export function listPendingAgencyVerifications() {
  return request('/v1/admin/agency-verifications/pending');
}

export function decideAgencyVerification(organizationId, decision, reason) {
  return request(`/v1/admin/agency-verifications/${organizationId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  }, true);
}

export function createDocumentDownloadUrl(documentId) {
  return request(`/v1/admin/documents/${documentId}/download-url`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getNotificationOutbox(status = '') {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return request(`/v1/admin/notification-outbox${query}`);
}

export function retryNotificationOutbox(outboxId) {
  return request(`/v1/admin/notification-outbox/${outboxId}/retry`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getPlatformSettings() {
  return request('/v1/admin/settings');
}

export function getReferenceData() {
  return request('/v1/reference-data');
}

export function getRegistrationCountries() {
  return request('/v1/reference-data/countries');
}

export function listTeamMembers() {
  return request('/v1/organization/members');
}

export function listTeamInvitations() {
  return request('/v1/organization/invitations');
}

export function inviteTeamMember(email, role) {
  return request('/v1/organization/invitations', { method: 'POST', body: JSON.stringify({ email, role }) }, true);
}

export function revokeTeamInvitation(invitationId) {
  return request(`/v1/organization/invitations/${invitationId}`, { method: 'DELETE' }, true);
}

export function updateTeamMemberRole(userId, role) {
  return request(`/v1/organization/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }, true);
}

export function removeTeamMember(userId) {
  return request(`/v1/organization/members/${userId}`, { method: 'DELETE' }, true);
}

export function listTeamAuditEvents() {
  return request('/v1/organization/audit-events');
}

export function previewInvitation(token) {
  return request(`/v1/auth/invitations/preview?${new URLSearchParams({ token })}`);
}

export function acceptInvitation(token, fullName, password, acceptedLegalDocumentIds = [], authenticated = false) {
  return request('/v1/auth/invitations/accept', { method: 'POST', body: JSON.stringify({ token, ...(fullName ? { full_name: fullName } : {}), ...(password ? { password } : {}), accepted_legal_document_ids: acceptedLegalDocumentIds }) }, authenticated);
}

export function createReport(targetType, targetId, category, details) {
  return request('/v1/marketplace/reports', { method: 'POST', body: JSON.stringify({ target_type: targetType, target_id: targetId, category, details }) }, true);
}

export function listAdminReports(status = 'open') {
  return request(`/v1/admin/reports?${new URLSearchParams({ status })}`);
}

export function resolveAdminReport(reportId, decision, note) {
  return request(`/v1/admin/reports/${reportId}/resolve`, { method: 'POST', body: JSON.stringify({ decision, note }) }, true);
}

export function listAdminOrganizations(search = '') {
  return request(`/v1/admin/organizations?${new URLSearchParams({ search })}`);
}

export function openAdminSupportView(organizationId, reason) {
  return request(`/v1/admin/organizations/${organizationId}/support-view`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}

export function suspendOrganization(organizationId, reason) {
  return request(`/v1/admin/organizations/${organizationId}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}

export function reinstateOrganization(organizationId, reason) {
  return request(`/v1/admin/organizations/${organizationId}/reinstate`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}

export function updatePlatformSetting(key, value) {
  return request(`/v1/admin/settings/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ value }) }, true);
}

export function searchDestinations(query, { kinds = [], country = '' } = {}) {
  const params = new URLSearchParams({ q: query });
  if (kinds.length) params.set('kinds', kinds.join(','));
  if (country) params.set('country', country);
  return request(`/v1/reference-data/destinations?${params}`);
}

export function getDestinationCountries() {
  return request('/v1/reference-data/destination-countries');
}

export function getDestinationChildren(destinationId) {
  return request(`/v1/reference-data/destinations/${destinationId}/children`);
}

export function previewLeadAudience(lead) {
  return request('/v1/marketplace/requests/audience-preview', { method: 'POST', body: JSON.stringify(lead) }, true);
}

export function repostRequest(requestId, { requirementType = null, cancelOriginal = false } = {}) {
  return request(`/v1/marketplace/requests/${requestId}/repost`, { method: 'POST', body: JSON.stringify({ ...(requirementType ? { requirement_type: requirementType } : {}), cancel_original: cancelOriginal }) }, true);
}

export function listHotelProperties() {
  return request('/v1/hotel-properties');
}

export function createHotelProperty(property) {
  return request('/v1/hotel-properties', { method: 'POST', body: JSON.stringify(property) }, true);
}

export function updateHotelProperty(propertyId, changes) {
  return request(`/v1/hotel-properties/${propertyId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
}

export function uploadHotelPropertyPhoto(propertyId, file) {
  const body = new FormData();
  body.append('file', file);
  return request(`/v1/hotel-properties/${propertyId}/photos`, { method: 'POST', body }, true);
}

export function createHotelPropertyPhotoUrl(propertyId, photoId) {
  return request(`/v1/hotel-properties/${propertyId}/photos/${photoId}/download-url`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function deleteHotelPropertyPhoto(propertyId, photoId) {
  return request(`/v1/hotel-properties/${propertyId}/photos/${photoId}`, { method: 'DELETE', body: JSON.stringify({}) }, true);
}
export function listHotelOfferPhotos(propertyId) {
  return request(`/v1/marketplace/hotel-properties/${propertyId}/photos`);
}

export function getAlertPreferences() {
  return request('/v1/alert-preferences');
}

export function saveAlertPreferences(preferences) {
  return request('/v1/alert-preferences', { method: 'PUT', body: JSON.stringify(preferences) }, true);
}

export function listPendingHotelProperties() {
  return request('/v1/admin/hotel-properties/pending');
}

export function decideHotelProperty(propertyId, decision, reason) {
  return request(`/v1/admin/hotel-properties/${propertyId}/decision`, { method: 'POST', body: JSON.stringify({ decision, reason }) }, true);
}

export function getAdminDestination(destinationId) {
  return request(`/v1/admin/destinations/${destinationId}`);
}

export function getDestinationLevels(countryCode) {
  return request(`/v1/admin/destination-levels?country=${encodeURIComponent(countryCode)}`);
}

export function saveDestinationLevels(countryCode, levels) {
  return request(`/v1/admin/destination-levels/${encodeURIComponent(countryCode)}`, { method: 'PUT', body: JSON.stringify({ levels }) }, true);
}

export function importFeaturedDestinations(file, countryCode = '') {
  const form = new FormData();
  form.append('file', file);
  if (countryCode) form.append('country_code', countryCode);
  return request('/v1/admin/destinations/featured-import', { method: 'POST', body: form }, true);
}

export function listAdminDestinations({ q = '', country = '', kind = '', featured = false } = {}) {
  const params = new URLSearchParams({ q });
  if (country) params.set('country', country);
  if (kind) params.set('kind', kind);
  if (featured) params.set('featured', 'true');
  return request(`/v1/admin/destinations?${params}`);
}

export function createAdminDestination(destination) {
  return request('/v1/admin/destinations', { method: 'POST', body: JSON.stringify(destination) }, true);
}

export function updateAdminDestination(destinationId, changes) {
  return request(`/v1/admin/destinations/${destinationId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
}

export function listLegalDocuments() {
  return request('/v1/legal/documents');
}

export function getLegalDocument(type) {
  return request(`/v1/legal/documents/${encodeURIComponent(type)}`);
}

export function acceptLegalDocuments(documentIds) {
  return request('/v1/legal/acceptances', { method: 'POST', body: JSON.stringify({ document_ids: documentIds }) }, true);
}

export function listAdminLegalDocuments() {
  return request('/v1/admin/legal/documents');
}

export function publishLegalDocument(document) {
  return request('/v1/admin/legal/documents', { method: 'POST', body: JSON.stringify(document) }, true);
}

export function exportAccountData() {
  return request('/v1/account/export');
}

export async function requestAccountDeletion(password) {
  const result = await request('/v1/account/deletion', { method: 'POST', body: JSON.stringify({ password }) }, true);
  csrfToken = '';
  return result;
}

export function cancelAccountDeletion() {
  return request('/v1/account/deletion/cancel', { method: 'POST', body: JSON.stringify({}) }, true);
}

/** CRM import: mode 'preview' checks every row; 'import' creates the ready rows as drafts. */
export function importMarketplaceRequests(file, mode = 'preview') {
  const form = new FormData();
  form.append('mode', mode);
  form.append('file', file);
  return request('/v1/marketplace/requests/import', { method: 'POST', body: form }, true);
}

export function closeMarketplaceRequest(requestId) {
  return request(`/v1/marketplace/requests/${requestId}/close`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function extendMarketplaceRequestDeadline(requestId, change) {
  return request(`/v1/marketplace/requests/${requestId}/deadline`, { method: 'PATCH', body: JSON.stringify(change) }, true);
}

export function cancelMarketplaceRequest(requestId, note = '') {
  return request(`/v1/marketplace/requests/${requestId}/cancel`, { method: 'POST', body: JSON.stringify(note.trim() ? { note: note.trim() } : {}) }, true);
}

export function changeRequestTrip(requestId, trip) {
  return request(`/v1/marketplace/requests/${requestId}/trip`, { method: 'PATCH', body: JSON.stringify(trip) }, true);
}

export function reconfirmMarketplaceOffer(offerId, tripVersion) {
  return request(`/v1/marketplace/offers/${offerId}/reconfirm`, { method: 'POST', body: JSON.stringify({ trip_version: tripVersion }) }, true);
}

export function declineMarketplaceRequest(requestId, reason) {
  return request(`/v1/marketplace/requests/${requestId}/decline`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}

export function updateSellerSettings(settings) {
  return request('/v1/marketplace/seller-settings', { method: 'PUT', body: JSON.stringify(settings) }, true);
}

export function getMarketplaceOffer(offerId) {
  return request(`/v1/marketplace/offers/${offerId}`);
}

export function getOfferRevisions(offerId) {
  return request(`/v1/marketplace/offers/${offerId}/revisions`);
}

export function reviseMarketplaceOffer(offerId, revision) {
  return request(`/v1/marketplace/offers/${offerId}`, { method: 'PUT', body: JSON.stringify(revision) }, true);
}

export function withdrawMarketplaceOffer(offerId) {
  return request(`/v1/marketplace/offers/${offerId}/withdraw`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getMarketplaceAward(awardId) {
  return request(`/v1/marketplace/awards/${awardId}`);
}

export function listBookings() {
  return request('/v1/bookings');
}

export function getBooking(awardId) {
  return request(`/v1/bookings/${awardId}`);
}

export function getBookingTrust(awardId) {
  return request(`/v1/trust/bookings/${awardId}`);
}

export function rateBookingParty(awardId, rating) {
  return request(`/v1/trust/bookings/${awardId}/reviews`, { method: 'POST', body: JSON.stringify({ rating }) }, true);
}

export function getBookingWrittenReview(awardId) {
  return request(`/v1/trust/bookings/${awardId}/written-review`);
}

export function saveBookingWrittenReview(awardId, comment) {
  return request(`/v1/trust/bookings/${awardId}/written-review`, { method: 'PUT', body: JSON.stringify({ comment }) }, true);
}

export function replyToBookingWrittenReview(awardId, reply) {
  return request(`/v1/trust/bookings/${awardId}/written-review/reply`, { method: 'PUT', body: JSON.stringify({ reply }) }, true);
}

export function getOrganizationWrittenReviews(organizationId) {
  return request(`/v1/trust/organizations/${organizationId}/reviews`);
}

export function getRequestAgencyWrittenReviews(requestId) {
  return request(`/v1/trust/requests/${requestId}/agency-reviews`);
}

export function getAdminWrittenReviews(status = 'pending') {
  return request(`/v1/admin/written-reviews?${new URLSearchParams({ status })}`);
}

export function decideWrittenReview(reviewId, target, decision, note) {
  return request(`/v1/admin/written-reviews/${reviewId}/decision`, { method: 'POST', body: JSON.stringify({ target, decision, note }) }, true);
}

export function openBookingDispute(awardId, dispute) {
  return request(`/v1/trust/bookings/${awardId}/disputes`, { method: 'POST', body: JSON.stringify(dispute) }, true);
}

export function addBookingDisputeEvidence(disputeId, evidence) {
  return request(`/v1/trust/disputes/${disputeId}/evidence`, { method: 'POST', body: JSON.stringify({ evidence }) }, true);
}

export function requestBookingChange(awardId, change) {
  return request(`/v1/bookings/${awardId}/changes`, { method: 'POST', body: JSON.stringify(change) }, true);
}

export function answerBookingChange(awardId, changeId, action, note = '') {
  return request(`/v1/bookings/${awardId}/changes/${changeId}/${action}`, { method: 'POST', body: JSON.stringify(note.trim() ? { note: note.trim() } : {}) }, true);
}

export function withdrawBookingChange(awardId, changeId) {
  return request(`/v1/bookings/${awardId}/changes/${changeId}/withdraw`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function confirmBooking(awardId, guestDetails) {
  return request(`/v1/bookings/${awardId}/confirm`, { method: 'POST', body: JSON.stringify(guestDetails) }, true);
}

export function getGuestDetails(awardId) {
  return request(`/v1/bookings/${awardId}/guest-details`);
}

export function correctGuestDetails(awardId, guestDetails) {
  return request(`/v1/bookings/${awardId}/guest-details`, { method: 'PUT', body: JSON.stringify(guestDetails) }, true);
}

export function revokeGuestDetails(awardId, reason) {
  return request(`/v1/bookings/${awardId}/guest-details/revoke`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}

export function restoreGuestDetails(awardId) {
  return request(`/v1/bookings/${awardId}/guest-details/restore`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getGuestAccessLog(awardId) {
  return request(`/v1/bookings/${awardId}/guest-details/access-log`);
}

export function listWebhookEndpoints() {
  return request('/v1/webhooks/endpoints');
}

export function listApiTokens() {
  return request('/v1/integrations/api-tokens');
}

export function createApiToken(name) {
  return request('/v1/integrations/api-tokens', { method: 'POST', body: JSON.stringify({ name }) }, true);
}

export function revokeApiToken(tokenId) {
  return request(`/v1/integrations/api-tokens/${tokenId}`, { method: 'DELETE' }, true);
}

function reportQuery(range) {
  const params = new URLSearchParams();
  if (range.from) params.set('from', range.from);
  if (range.to) params.set('to', range.to);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function getAgencyReport(range = {}) {
  return request(`/v1/reports/agency${reportQuery(range)}`);
}

export function getSellerPerformance(range = {}) {
  return request(`/v1/reports/seller${reportQuery(range)}`);
}

export function getHotelierPerformance(range = {}) {
  return request(`/v1/reports/hotel${reportQuery(range)}`);
}

export function getAdminMarketplaceAnalytics(range = {}) {
  return request(`/v1/admin/analytics/marketplace${reportQuery(range)}`);
}

export function listAdminAuditEvents(filters = {}, { page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  for (const key of ['q', 'organizationId', 'source', 'action', 'from', 'to']) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return request(`/v1/admin/audit-events?${params}`);
}

export function createWebhookEndpoint(endpoint) {
  return request('/v1/webhooks/endpoints', { method: 'POST', body: JSON.stringify(endpoint) }, true);
}

export function updateWebhookEndpoint(endpointId, changes) {
  return request(`/v1/webhooks/endpoints/${endpointId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
}

export function deleteWebhookEndpoint(endpointId) {
  return request(`/v1/webhooks/endpoints/${endpointId}`, { method: 'DELETE' }, true);
}

export function rotateWebhookSecret(endpointId) {
  return request(`/v1/webhooks/endpoints/${endpointId}/rotate-secret`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function sendWebhookTest(endpointId) {
  return request(`/v1/webhooks/endpoints/${endpointId}/test`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function listWebhookDeliveries(endpointId) {
  return request(`/v1/webhooks/endpoints/${endpointId}/deliveries`);
}

export function retryWebhookDelivery(deliveryId) {
  return request(`/v1/webhooks/deliveries/${deliveryId}/retry`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function getOperationsStatus() {
  return request('/v1/admin/operations');
}

export function confirmBookingReference(awardId, confirmationNumber, note) {
  return request(`/v1/bookings/${awardId}/seller-confirmation`, { method: 'POST', body: JSON.stringify({ confirmation_number: confirmationNumber, note: note || null }) }, true);
}

export function uploadBookingVoucher(awardId, file) {
  const body = new FormData();
  body.append('file', file);
  return request(`/v1/bookings/${awardId}/vouchers`, { method: 'POST', body }, true);
}

export function createVoucherDownloadUrl(awardId, voucherId) {
  return request(`/v1/bookings/${awardId}/vouchers/${voucherId}/download-url`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export function linkPropertyProof(propertyId, documentId, proofType) {
  return request(`/v1/hotel-properties/${propertyId}/proof`, { method: 'POST', body: JSON.stringify({ document_id: documentId, proof_type: proofType }) }, true);
}

export function decidePropertyOwnership(propertyId, decision, reason) {
  return request(`/v1/admin/hotel-properties/${propertyId}/ownership-review`, { method: 'POST', body: JSON.stringify({ decision, reason }) }, true);
}
/** Liveness probe used for the connection indicator. Never throws. */
export async function checkApiHealth() {
  try {
    const response = await fetch(`${API_BASE}/v1/health/live`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

// Billing (shown only while a monetization switch is on). Amounts are never sent: the server prices everything.
export function getBillingStatus() {
  return request('/v1/billing/status');
}

export function getBillingOverview() {
  return request('/v1/billing/overview');
}

export function saveBillingProfile(profile) {
  return request('/v1/billing/profile', { method: 'PUT', body: JSON.stringify(profile) }, true);
}

export function startBillingCheckout(kind, code) {
  return request('/v1/billing/checkout', { method: 'POST', body: JSON.stringify({ kind, code }) }, true);
}

export function verifyRazorpayPayment(result) {
  return request('/v1/billing/razorpay/verify', { method: 'POST', body: JSON.stringify(result) }, true);
}

export function confirmStripeCheckout(reference) {
  return request('/v1/billing/stripe/confirm', { method: 'POST', body: JSON.stringify({ reference }) }, true);
}

export function startSubscription(planCode) {
  return request('/v1/billing/subscription', { method: 'POST', body: JSON.stringify({ planCode }) }, true);
}

export function verifyRazorpaySubscription(result) {
  return request('/v1/billing/subscription/razorpay/verify', { method: 'POST', body: JSON.stringify(result) }, true);
}

export function cancelSubscription(atPeriodEnd = true) {
  return request('/v1/billing/subscription/cancel', { method: 'POST', body: JSON.stringify({ atPeriodEnd }) }, true);
}

export function resumeSubscription() {
  return request('/v1/billing/subscription/resume', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function changeSubscriptionPlan(planCode) {
  return request('/v1/billing/subscription/change', { method: 'POST', body: JSON.stringify({ planCode }) }, true);
}

export function openBillingPortal() {
  return request('/v1/billing/portal', { method: 'POST', body: JSON.stringify({}) }, true);
}

export function listBillingPayments() {
  return request('/v1/billing/payments');
}

export function listBillingInvoices() {
  return request('/v1/billing/invoices');
}

export function getCreditLedger() {
  return request('/v1/billing/credits/ledger');
}

export function billingInvoiceDocumentUrl(invoiceId, admin = false) {
  return `${API_BASE}/v1/${admin ? 'admin/' : ''}billing/invoices/${encodeURIComponent(invoiceId)}/document`;
}

export function getAdminBillingCatalog() {
  return request('/v1/admin/billing/plans');
}

export function getAdminBillingReadiness() {
  return request('/v1/admin/billing/readiness');
}

export function createAdminPlan(plan) {
  return request('/v1/admin/billing/plans', { method: 'POST', body: JSON.stringify(plan) }, true);
}

export function updateAdminPlan(planId, changes) {
  return request(`/v1/admin/billing/plans/${planId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
}

export function createAdminCatalogItem(item) {
  return request('/v1/admin/billing/catalog', { method: 'POST', body: JSON.stringify(item) }, true);
}

export function updateAdminCatalogItem(itemId, changes) {
  return request(`/v1/admin/billing/catalog/${itemId}`, { method: 'PATCH', body: JSON.stringify(changes) }, true);
}

export function adjustOrganizationCredits(organizationId, change) {
  return request(`/v1/admin/billing/organizations/${organizationId}/credits`, { method: 'POST', body: JSON.stringify(change) }, true);
}

export function listAdminBillingPayments(filters = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return request(`/v1/admin/billing/payments${query.size ? `?${query}` : ''}`);
}

export function refundBillingPayment(paymentId, refund) {
  return request(`/v1/admin/billing/payments/${paymentId}/refund`, { method: 'POST', body: JSON.stringify(refund) }, true);
}

export function listAdminBillingInvoices() {
  return request('/v1/admin/billing/invoices');
}

export function listBillingWebhookEvents(filters = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return request(`/v1/admin/billing/webhook-events${query.size ? `?${query}` : ''}`);
}

export function replayBillingWebhookEvent(eventId) {
  return request(`/v1/admin/billing/webhook-events/${eventId}/replay`, { method: 'POST', body: JSON.stringify({}) }, true);
}