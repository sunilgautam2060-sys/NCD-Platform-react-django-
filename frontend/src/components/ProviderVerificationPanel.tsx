import { useEffect, useState } from 'react';
import {
  downloadProviderDocument,
  getCurrentAccount,
  getProviderDocuments,
  uploadProviderDocument,
} from '../services/api';
import type { ProviderDocument, ProviderVerificationStatus } from '../services/api';

const documentTypeLabels: Record<ProviderDocument['document_type'], string> = {
  license: 'Professional license',
  certification: 'Certification',
  diploma: 'Diploma',
  specialty_proof: 'Specialty proof',
};

const verificationCopy: Record<ProviderVerificationStatus, { title: string; description: string }> = {
  pending: {
    title: 'Verification pending',
    description: 'Submit the clinic-required documents below. A clinic administrator will review them before full provider workspace access is enabled.',
  },
  approved: {
    title: 'Provider verification approved',
    description: 'Your current submitted documents have been approved by a clinic administrator.',
  },
  rejected: {
    title: 'Further review needed',
    description: 'At least one current document was not approved. Review the administrator’s notes and upload a corrected document.',
  },
};

export function ProviderVerificationPanel({
  allowUpload = true,
  onOpenSettings,
  onVerificationStatusChange,
}: {
  allowUpload?: boolean;
  onOpenSettings?: () => void;
  onVerificationStatusChange?: (status: ProviderVerificationStatus) => void;
}) {
  const [documents, setDocuments] = useState<ProviderDocument[]>([]);
  const [verificationStatus, setVerificationStatus] = useState<ProviderVerificationStatus>('pending');
  const [documentType, setDocumentType] = useState<ProviderDocument['document_type']>('license');
  const [specialty, setSpecialty] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [attested, setAttested] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadDocuments = async () => {
    setError(null);
    try {
      const [account, documentList] = await Promise.all([getCurrentAccount(), getProviderDocuments()]);
      const nextStatus = account.verification_status || 'pending';
      setVerificationStatus(nextStatus);
      onVerificationStatusChange?.(nextStatus);
      setDocuments(documentList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load verification status. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadDocuments(); }, []);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (!file) {
      setError('Choose a PDF, JPG, or PNG document to upload.');
      return;
    }
    if (!attested) {
      setError('Confirm the provider document declaration before uploading.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('The document must be 10 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('document_type', documentType);
    formData.append('specialty', specialty);
    formData.append('file', file);
    formData.append('attestation', 'true');
    setUploading(true);
    try {
      await uploadProviderDocument(formData);
      setFile(null);
      setAttested(false);
      setSpecialty('');
      setSuccess('Document uploaded. Its status is now pending administrator review.');
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the document. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (document: ProviderDocument) => {
    setError(null);
    setDownloadingId(document.id);
    try {
      const blob = await downloadProviderDocument(document.id);
      const objectUrl = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = objectUrl;
      link.download = document.original_filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download this document.');
    } finally {
      setDownloadingId(null);
    }
  };

  const statusCopy = verificationCopy[verificationStatus];

  return (
    <section className="provider-verification-card" aria-labelledby="provider-verification-title">
      <div className="provider-verification-heading">
        <div>
          <p className="dashboard-eyebrow">Provider account</p>
          <h2 id="provider-verification-title">Document verification</h2>
        </div>
        <span className={`provider-verification-badge is-${verificationStatus}`}>
          {statusCopy.title}
        </span>
      </div>
      <p className="provider-verification-copy">{statusCopy.description}</p>

      {loading ? <p className="state-loading" role="status">Loading your document status…</p> : (
        <>
          {documents.length > 0 ? (
            <ul className="provider-document-list" aria-label="Submitted verification documents">
              {documents.map((document) => (
                <li key={document.id} className="provider-document-item">
                  <div className="provider-document-main">
                    <strong>{documentTypeLabels[document.document_type]}</strong>
                    <span>{document.original_filename}{document.specialty ? ` · ${document.specialty}` : ''}</span>
                    <span className={`provider-document-status is-${document.status}`}>{document.status}</span>
                    {document.review_notes && <p className="provider-review-notes"><strong>Administrator notes:</strong> {document.review_notes}</p>}
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleDownload(document)}
                    disabled={downloadingId === document.id}
                    aria-busy={downloadingId === document.id}
                  >
                    {downloadingId === document.id ? 'Preparing…' : 'Download'}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="provider-verification-empty">No verification documents have been submitted yet.</div>
          )}

          {allowUpload ? (
            <form className="provider-document-form" onSubmit={handleUpload}>
              <h3>Submit a document</h3>
              <p className="form-hint">Use fictional demo documents only. Accepted files: PDF, JPG, or PNG, up to 10 MB. File-format checks do not prove a credential is genuine; administrator review determines verification.</p>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="provider-document-type">Document type</label>
                  <select id="provider-document-type" className="form-input" value={documentType} onChange={(event) => setDocumentType(event.target.value as ProviderDocument['document_type'])}>
                    {Object.entries(documentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="provider-document-specialty">Specialty (optional)</label>
                  <input id="provider-document-specialty" className="form-input" maxLength={120} value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="provider-document-file">Choose document</label>
                <input id="provider-document-file" className="form-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => { setFile(event.target.files?.[0] || null); setAttested(false); }} />
                {previewUrl && <img className="provider-document-preview" src={previewUrl} alt="Selected document image preview" />}
              </div>
              <label className="provider-document-attestation">
                <input type="checkbox" checked={attested} onChange={(event) => setAttested(event.target.checked)} />
                <span>I confirm this file visibly shows the selected credential and belongs to this fictional demo provider. I understand this upload is not verified until an administrator reviews it.</span>
              </label>
              {error && <div className="state-message state-error" role="alert">{error}</div>}
              {success && <div className="state-message state-success" role="status">{success}</div>}
              <button className="primary-button" type="submit" disabled={uploading || !attested} aria-busy={uploading}>
                {uploading ? 'Uploading…' : 'Upload for review'}
              </button>
            </form>
          ) : (
            <>
              {error && <div className="state-message state-error" role="alert">{error}</div>}
              {onOpenSettings && <button type="button" className="primary-button" onClick={onOpenSettings}>Open settings to submit documents</button>}
            </>
          )}
        </>
      )}
    </section>
  );
}
