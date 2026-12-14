import React from 'react';
import './CodedSignature.css';
export default function CodedSignature({theme='light'}) {
  return <div className="coded-credit" data-theme={theme}><span className="coded-signature"><span className="coded-mark" aria-hidden="true">{'</>'}</span><span>Made by <strong className="coded-wordmark">Coded™<span className="coded-shimmer" aria-hidden="true">Coded™</span></strong></span></span></div>;
}
