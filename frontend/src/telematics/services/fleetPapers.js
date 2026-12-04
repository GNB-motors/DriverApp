import { istDay, shiftDay } from './ownerReport';

function documentCount(count, status) {
  return `${count} ${count === 1 ? 'document' : 'documents'} ${status}`;
}

export function fleetPaperStatus(vehicle, digest, now = Date.now()) {
  const hasDigest = Array.isArray(digest) && digest.length > 0;
  const uploaded = hasDigest
    ? digest.filter((paper) => paper.uploaded)
    : Array.isArray(vehicle.documents) ? vehicle.documents : [];
  const missing = hasDigest ? digest.length - uploaded.length : (vehicle.missingDocTypes?.length || 0);
  const today = istDay(new Date(now));
  const dueThrough = shiftDay(today, 30);
  let expired = 0;
  let dueSoon = 0;

  for (const paper of uploaded) {
    if (!paper?.expiryDate) continue;
    const expiry = new Date(paper.expiryDate);
    if (!Number.isFinite(expiry.getTime())) continue;
    const day = istDay(expiry);
    if (day < today) expired += 1;
    else if (day <= dueThrough) dueSoon += 1;
  }

  const issues = [
    expired > 0 && documentCount(expired, 'expired'),
    missing > 0 && documentCount(missing, 'not added'),
    dueSoon > 0 && documentCount(dueSoon, 'due soon'),
  ].filter(Boolean);
  const onFile = hasDigest ? uploaded.length : (vehicle.documentsCount ?? (uploaded.length || null));
  let text = issues.join(' · ');
  if (!text) {
    if (onFile > 0) text = documentCount(onFile, 'on file');
    else if (onFile === 0) text = 'No documents added';
    else text = 'Document status unavailable';
  }
  return { text, tone: expired ? 'expired' : missing || dueSoon ? 'attention' : 'neutral' };
}
