export const backend = "https://christian-wedding-celebration.kingmarion1234.chatgpt.site";
export const apiUrl=(path:string)=>backend+path;
export const apiFetch=(path:string,options:RequestInit={})=>fetch(apiUrl(path),{...options,credentials:'include'});
export const signIn=backend+'/signin-with-chatgpt?return_to=/pages-connected';
