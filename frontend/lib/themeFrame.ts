import type { Outfit } from "./outfits";
import type { Themes } from "./themeChoices";

/**
 * A page of the site in a small frame in Settings → Festivals, dressed in a theme as the owner is setting it. The page is told what is switched
 * on before that is saved (`FrameMessage`), and is only there to be looked at: `themeFrameScript` keeps it from remembering or sending anything.
 */
export const FRAME_PARAM = "theme-frame";
export const isFrameAddress = (search: URLSearchParams) => search.has(FRAME_PARAM);
/** The theme on one page, in the evening: the lamps are on and the sky still has some light. */
export const frameAddress = (path: string, outfit: Outfit, date: string) => `${path}?${FRAME_PARAM}=1&festival=${outfit}&now=${date}T18:20`;

/** From the settings to the page: how the themes are set, and whether anything moves. */
export type FrameMessage = { type: "theme-frame-set"; themes: Themes; still: boolean };
/** From the page to the settings: it listens, or it is dressed. */
export type FrameAnswer = { type: "theme-frame-listens" } | { type: "theme-frame-dressed" };

export const inThemeFrame = () => typeof window !== "undefined" && window.parent !== window && isFrameAddress(new URLSearchParams(window.location.search));
export const answerSettings = (answer: FrameAnswer) => window.parent.postMessage(answer, window.location.origin);
/** Calls `onSet` with every message from the settings. Returns how to stop. */
export function listenToSettings(onSet: (message: FrameMessage) => void): () => void {
  const onMessage = ({ origin, source, data }: MessageEvent<Partial<FrameMessage> | null>) => {
    if (origin === window.location.origin && source === window.parent && data?.type === "theme-frame-set") onSet(data as FrameMessage);
  };
  window.addEventListener("message", onMessage);
  answerSettings({ type: "theme-frame-listens" });
  return () => window.removeEventListener("message", onMessage);
}

/** What a frame's `name` says: the posts its reader has finished, so there is something to see in a scene that grows with them. */
export const frameName = (read: readonly string[]) => JSON.stringify({ read });

/**
 * Runs before anything else in the page. The frame shares the owner's own storage, where a page keeps what was read and which theme a tab looks
 * at, so there it gets a copy that is gone with it. A press does nothing but on what is hidden in the scene: a link would lead the frame away.
 */
export const themeFrameScript = () => `(function(){
if(parent===window||!new URLSearchParams(location.search).has('${FRAME_PARAM}'))return;
document.documentElement.dataset.themeFrame='';
function copy(name){
  var kept={};try{var own=window[name];for(var i=0;i<own.length;i++)kept[own.key(i)]=own.getItem(own.key(i));}catch(e){}
  var made={getItem:function(k){return Object.prototype.hasOwnProperty.call(kept,k)?kept[k]:null;},setItem:function(k,v){kept[k]=String(v);},removeItem:function(k){delete kept[k];},clear:function(){kept={};},key:function(i){return Object.keys(kept)[i]||null;},get length(){return Object.keys(kept).length;}};
  Object.defineProperty(window,name,{configurable:true,value:made});
}
copy('localStorage');copy('sessionStorage');
try{var read={};JSON.parse(window.name).read.forEach(function(slug){read[slug]={percent:100,updatedAt:0};});localStorage.setItem('folio-progress',JSON.stringify(read));}catch(e){}
['click','auxclick','submit','keydown'].forEach(function(kind){addEventListener(kind,function(e){
  if(!e.isTrusted||(e.target.closest&&e.target.closest('.fest-spot')))return;
  e.preventDefault();e.stopImmediatePropagation();
},true);});
})();`;
