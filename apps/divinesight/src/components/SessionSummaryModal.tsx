"use client";
import { SessionRecord, saveSession } from '@/data/sessionStorage';
export function SessionSummaryModal({record,onSave,onDiscard,onViewRecords}:{record:SessionRecord;onSave:()=>void;onDiscard:()=>void;onViewRecords:()=>void}) {
 return <div className="review-modal-backdrop"><section role="dialog" aria-modal="true" aria-label="Simulated session summary" className="review-modal">
 <p className="eyebrow">SIMULATED SESSION</p><h2>Your demo session</h2><p>{Math.round(record.durationSec)} seconds of generated input. These are demonstration values, not a person's EEG or measured emotions.</p>
 <h3>Time in displayed states</h3>{Object.entries(record.timeByState).map(([state,time])=><p key={state}>{state.replaceAll('_',' ')} · {Math.round(time)}s</p>)}
 <p>Save keeps this simulated session in this browser tab only. Nothing is uploaded. Closing the tab clears it.</p>
 <div className="review-actions"><button onClick={()=>{saveSession(record);onSave();}}>Save demo session</button><button onClick={()=>{saveSession(record);onViewRecords();}}>Save &amp; view records</button><button onClick={onDiscard}>Discard</button></div></section></div>
}
