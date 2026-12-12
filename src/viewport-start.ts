/** Reset the SPA shell before its first paint and when restored from back/forward cache. */
export function startViewport(win:Window){
 const previous=win.history.scrollRestoration;
 win.history.scrollRestoration='manual';
 const reset=()=>win.scrollTo({top:0,left:0,behavior:'instant'});
 const restored=(event:PageTransitionEvent)=>{if(event.persisted)reset()};
 reset();win.addEventListener('pageshow',restored);
 return()=>{win.removeEventListener('pageshow',restored);win.history.scrollRestoration=previous};
}
