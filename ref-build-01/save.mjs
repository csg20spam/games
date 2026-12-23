// Save reading and writing, with the two rules that a silent default gets wrong:
//   a corrupt save is a FAULT, not a fresh campaign;
//   a field missing from an older save is a MIGRATION, not a zero.
// Storage is injected so this is testable outside a browser.
export function readSave(storage,key,fallback,fault){
 try{
  const raw=storage.getItem(key);
  if(raw==null)return {value:{...fallback},fresh:true,missing:Object.keys(fallback)};
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object')throw new Error('save is not an object');
  const missing=Object.keys(fallback).filter(k=>!(k in parsed));
  if(missing.length&&fault)fault('save-migrate',missing.join(','));
  return {value:{...fallback,...parsed},fresh:false,missing};
 }catch(err){
  if(fault)fault('save-read',err);
  return {value:{...fallback},fresh:true,missing:Object.keys(fallback),error:true};
 }
}
export function writeSave(storage,key,value,fault){
 try{storage.setItem(key,JSON.stringify(value));return true;}
 catch(err){if(fault)fault('save-write',err);return false;}
}
