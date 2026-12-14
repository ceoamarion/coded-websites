"use client";
import CodedSignature from '@/components/CodedSignature';
import { useState } from 'react';
import Experience from '@/components/Experience';
import MindStatesLibrary from '@/components/MindStatesLibrary';
import Records from '@/components/Records';
export default function Home(){const [tab,setTab]=useState('experience');return <><header className="review-header"><a className="review-brand" href="/coded-websites/divinesight/">DivineSight <span>INTERACTIVE DEMO</span></a><nav aria-label="Demo sections">{[['experience','Experience'],['states','State library'],['records','Demo records']].map(([id,label])=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>setTab(id)}>{label}</button>)}</nav></header><div className="review-notice"><strong>Simulated interactive prototype.</strong> Explore the four-state tour and hover over state cards for descriptions. No headset, personal recordings, or validated emotion measurements are used.</div><main><div hidden={tab!=='experience'}><Experience isVisible={tab==='experience'} onViewRecords={()=>setTab('records')}/></div>{tab==='states'&&<MindStatesLibrary/>}{tab==='records'&&<Records/>}</main><footer className="review-footer">Simulated demonstration · State names are exploratory software labels.<CodedSignature theme="dark" /></footer></>}
