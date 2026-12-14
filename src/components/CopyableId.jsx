import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { shortMiddleId } from '../utils/dataLoader';

export default function CopyableId({ value }) {
  const [copied, setCopied] = useState(false);

  if (!value) return <span>—</span>;

  function handleCopy() {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <button
      type="button"
      className={`copy-id-btn ${copied ? 'copied' : ''}`}
      onClick={handleCopy}
      title={`Click to copy full ID: ${value}`}
      aria-label={`Copy ID ${value}`}
    >
      <span>{shortMiddleId(value, 6, 4)}</span>
      {copied ? (
        <>
          <Check size={12} />
          <span className="copy-toast">Copied</span>
        </>
      ) : (
        <Copy size={12} />
      )}
    </button>
  );
}
