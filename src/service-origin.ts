// Web uses its current deployment. Native builds require an explicit independent API URL.
declare const __KBS_BUILD_API_ORIGIN__: string;
const configured=typeof __KBS_BUILD_API_ORIGIN__==='string'?__KBS_BUILD_API_ORIGIN__:'';
const server=(globalThis as {__KBS_PUBLIC_ORIGIN__?:string}).__KBS_PUBLIC_ORIGIN__||'';
export const serviceOrigin=configured||server||(typeof location!=='undefined'&&location.origin?location.origin:'');
export const legacyOrigins=['https://kbs-industrial-workspace.ji4mans13.chatgpt.site','https://kbs-industrial-workspace.glossyduck1.chatgpt.site'];
export const referenceOrigins=[serviceOrigin,...legacyOrigins];
// Historical origins are recognized as data identifiers only, never as API fallbacks.
export function migratedPhotoURL(src:string){try{const u=new URL(src);return legacyOrigins.includes(u.origin)&&u.pathname.startsWith('/api/media/photo/')?serviceOrigin+u.pathname+u.search:src}catch{return src}}
