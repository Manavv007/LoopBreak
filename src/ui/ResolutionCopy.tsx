import { useState } from 'react';
import { Copy } from 'lucide-react';

export function ResolutionCopy({ text }: { text: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }
  return (
    <div className="lb-copy">
      <button type="button" className="lb-btn lb-btn-subtle lb-btn-sm" onClick={copy}>
        <Copy size={14} aria-hidden="true" /> Copy summary
      </button>
      <span role="status">
        {status === 'copied' && 'Copied without task titles.'}
        {status === 'manual' && 'Select the text below and copy it manually.'}
      </span>
      {status === 'manual' && (
        <textarea readOnly rows={7} value={text} aria-label="Resolution summary"
          onFocus={event => event.currentTarget.select()} />
      )}
    </div>
  );
}
