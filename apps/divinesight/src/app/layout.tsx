import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata={title:'DivineSight | Private Demo',description:'Simulated interactive prototype for private project review.',robots:{index:false,follow:false,noarchive:true}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
