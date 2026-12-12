import {PHOTO_ORIGIN} from './photo-reference';
export function requestPhotoConsent():Promise<string>{
 const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');url.search=new URLSearchParams({client_id:'516856837289-3dmja97ks8mmlclel1un7251ovhe18qo.apps.googleusercontent.com',redirect_uri:PHOTO_ORIGIN+'/api/drive/callback',response_type:'token',scope:'https://www.googleapis.com/auth/drive.file',include_granted_scopes:'false',login_hint:'ji4mans13@gmail.com',prompt:'select_account',state}).toString();
 const popup=window.open(url.href,'kbs-photo-transfer','popup,width=620,height=720');if(!popup)return Promise.reject(Error('المتصفح منع نافذة Google. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.'));
 return new Promise((resolve,reject)=>{
  let finished=false;const cleanup=()=>{window.removeEventListener('message',message);clearTimeout(timeout);clearInterval(closed);try{popup.close()}catch{}};
  const fail=(text:string)=>{if(finished)return;finished=true;cleanup();reject(Error(text))};
  const message=(event:MessageEvent)=>{
   if(finished||event.source!==popup||![PHOTO_ORIGIN].includes(event.origin)||event.data?.type!=='kbs-photo-consent'||event.data.state!==state)return;
   const value=event.data;if(value.error||typeof value.access_token!=='string'||value.access_token.length<20||value.access_token.length>4096||value.scope&&!String(value.scope).split(' ').includes('https://www.googleapis.com/auth/drive.file')){fail('لم تكتمل موافقة Google؛ الصور الأصلية محفوظة.');return}
   finished=true;cleanup();resolve(value.access_token);
  };
  const timeout=setTimeout(()=>fail('انتهت مهلة موافقة Google. الصور الأصلية محفوظة.'),10*60*1000);
  const closed=setInterval(()=>{if(popup.closed)fail('أُغلقت نافذة Google؛ يمكنك استكمال النقل لاحقًا.')},1000);
  window.addEventListener('message',message);
 });
}
