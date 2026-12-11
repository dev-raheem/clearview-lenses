/** Theme preference shared by the no-flash script and the toggle. */
export const THEME_STORAGE_KEY = "cv-theme";

/**
 * Runs in <head> before the first paint: applies the saved theme, or the device setting when the
 * visitor has not chosen one, and keeps following the device setting until they do.
 */
export const THEME_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)},r=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");function a(d){r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"}var t=localStorage.getItem(k);a(t?t==="dark":m.matches);m.addEventListener("change",function(e){if(!localStorage.getItem(k))a(e.matches)})}catch(e){}})()`;
