import React, { useRef, useState } from 'react';
import { Download } from 'lucide-react';

function renderFieldValue(val, fallback = 'Not provided') {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return s || fallback;
}

export default function ComplaintReceipt({ receipt, compactActionBar = false }) {
  const exportRef = useRef(null);
  const [downloading, setDownloading] = useState(false);

  if (!receipt) return null;

  const proofList =
    Array.isArray(receipt.incident?.proofFileNames) && receipt.incident.proofFileNames.length > 0
      ? receipt.incident.proofFileNames.join(', ')
      : 'Not provided';

  const agentText = receipt.assignedAgent?.name
    ? `${receipt.assignedAgent.name} (${receipt.assignedAgent.role || 'Support Agent'})`
    : 'Pending assignment (Human review queue)';

  async function handleDownloadPdf() {
    if (!exportRef.current || downloading) return;
    setDownloading(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf')
      ]);

      // Clone into an exact fixed-width A4 sheet container off-screen so phones still export clean A4
      const clone = exportRef.current.cloneNode(true);
      clone.classList.add('receipt-pdf-sheet');
      const host = document.createElement('div');
      host.style.position = 'fixed';
      host.style.left = '-99999px';
      host.style.top = '0';
      host.style.width = '794px';
      host.style.background = '#ffffff';
      host.appendChild(clone);
      document.body.appendChild(host);

      try {
        const canvas = await html2canvas(clone, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          width: 794,
          windowWidth: 794
        });

        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 8;
        const maxWidth = pageWidth - margin * 2;
        const maxHeight = pageHeight - margin * 2;

        let drawW = maxWidth;
        let drawH = (canvas.height * drawW) / canvas.width;
        if (drawH > maxHeight) {
          drawH = maxHeight;
          drawW = (canvas.width * drawH) / canvas.height;
        }
        const offsetX = (pageWidth - drawW) / 2;
        const imgData = canvas.toDataURL('image/png', 1.0);
        pdf.addImage(imgData, 'PNG', offsetX, margin, drawW, drawH, undefined, 'FAST');
        pdf.save(`RAKSHA-Acknowledgement-${receipt.refId || 'Case'}.pdf`);
      } finally {
        document.body.removeChild(host);
      }
    } catch {
      window.print();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="receipt-shell">
      <div
        className="receipt-toolbar no-print"
        style={compactActionBar ? { justifyContent: 'space-between', marginBottom: 10 } : undefined}
      >
        <div className="receipt-toolbar-note">
          <strong>Complaint Acknowledgement</strong> · A4 PDF Ready
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleDownloadPdf}
          disabled={downloading}
          style={{ padding: '9px 16px', fontSize: 13 }}
        >
          <Download size={15} /> {downloading ? 'Generating PDF...' : 'Download PDF'}
        </button>
      </div>

      <article ref={exportRef} className="receipt-paper" aria-label="Complaint Acknowledgement Receipt">
        <header className="receipt-header">
          <div className="receipt-brand">
            <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <path
                d="M18 3L5 8.5V17.5C5 25.5 10.6 31.8 18 33.5C25.4 31.8 31 25.5 31 17.5V8.5L18 3Z"
                fill="#16233F"
              />
              <path
                d="M13 18.2L16.4 21.6L23.5 14.5"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <div className="receipt-org-name">R.A.K.S.H.A</div>
              <div className="receipt-org-sub">Reporting Assistance for Kids, Survivors, Harassment &amp; Abuse</div>
            </div>
          </div>
          <div className="receipt-doc-title-wrap">
            <div className="receipt-doc-title">Complaint Acknowledgement / शिकायत पावती</div>
            <div className="receipt-doc-sub">https://raksha.website</div>
          </div>
        </header>

        <section className="receipt-meta-grid" aria-label="Case Metadata">
          <div className="receipt-meta-cell">
            <div className="receipt-label">Reference ID</div>
            <div className="receipt-value mono" style={{ fontSize: 15, fontWeight: 700, color: '#16233F' }}>
              {renderFieldValue(receipt.refId)}
            </div>
          </div>
          <div className="receipt-meta-cell">
            <div className="receipt-label">Date &amp; Time (IST)</div>
            <div className="receipt-value">{renderFieldValue(receipt.submittedAtIst)}</div>
          </div>
          <div className="receipt-meta-cell">
            <div className="receipt-label">Current Status</div>
            <div className="receipt-value" style={{ fontWeight: 700, color: '#16233F' }}>
              {renderFieldValue(receipt.status, 'Pending Review')}
            </div>
          </div>
        </section>

        <section className="receipt-section">
          <h2 className="receipt-h2">1. Victim Details</h2>
          <table className="receipt-table">
            <tbody>
              <tr>
                <th>Name</th>
                <td>{renderFieldValue(receipt.victim?.name)}</td>
                <th>Contact Verified</th>
                <td>{renderFieldValue(receipt.victim?.contactVerified, 'Unverified')}</td>
              </tr>
              <tr>
                <th>Contact</th>
                <td>{renderFieldValue(receipt.victim?.contact)}</td>
                <th>City / State</th>
                <td>{renderFieldValue(receipt.victim?.cityState)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="receipt-section">
          <h2 className="receipt-h2">2. Suspect Details</h2>
          <table className="receipt-table">
            <tbody>
              <tr>
                <th>Name (if known)</th>
                <td>{renderFieldValue(receipt.suspect?.name)}</td>
                <th>Platform</th>
                <td>{renderFieldValue(receipt.suspect?.platform)}</td>
              </tr>
              <tr>
                <th>ID / Number</th>
                <td className="mono">{renderFieldValue(receipt.suspect?.identifier)}</td>
                <th>Profile Link</th>
                <td style={{ overflowWrap: 'anywhere', wordBreak: 'normal' }}>{renderFieldValue(receipt.suspect?.profileLink)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="receipt-section">
          <h2 className="receipt-h2">3. Incident &amp; Support Summary</h2>
          <table className="receipt-table">
            <tbody>
              <tr>
                <th>Incident Date</th>
                <td>{renderFieldValue(receipt.incident?.date)}</td>
                <th>Incident Type</th>
                <td>{renderFieldValue(receipt.incident?.type)}</td>
              </tr>
              <tr>
                <th>Proof Files</th>
                <td colSpan={3}>{proofList}</td>
              </tr>
              <tr>
                <th>Description</th>
                <td colSpan={3} className="receipt-desc-cell">
                  {renderFieldValue(receipt.incident?.description)}
                </td>
              </tr>
              <tr>
                <th>Assigned Agent &amp; Role</th>
                <td colSpan={3}>{agentText}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="receipt-section">
          <h2 className="receipt-h2">4. Important Next Steps</h2>
          <ol className="receipt-steps">
            <li>Keep your Reference ID (<strong>{renderFieldValue(receipt.refId)}</strong>) safe for checking status updates.</li>
            <li>Never share your secret 6-digit Tracking PIN or password with anyone.</li>
            <li>Do not delete threatening chats, call logs, URLs, or screenshots.</li>
            <li>Do not send any money or yield to blackmail or extortion demands.</li>
            <li>Also file an official report at <strong>cybercrime.gov.in</strong> (our support agent can guide you).</li>
          </ol>
        </section>

        <footer className="receipt-footer">
          <div className="receipt-helpline-row">
            <span><strong>Cyber Crime Helpline:</strong> 1930</span>
            <span><strong>Emergency Police:</strong> 112</span>
            <span><strong>Official Portal:</strong> cybercrime.gov.in</span>
          </div>
          <div className="receipt-disclaimer">
            {receipt.disclaimer || 'This is not an FIR or a government/police document.'}
          </div>
        </footer>
      </article>
    </div>
  );
}
