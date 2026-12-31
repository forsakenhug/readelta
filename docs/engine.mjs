// ReaDelta: read-only, bounded REAPER project comparison. No host or audio access.
const MAX_CHARS = 50 * 1024 * 1024;
const MAX_NODES = 1_000_000;
const MAX_DEPTH = 256;
const FX_TAGS = new Set(["VST", "JS", "AU", "CLAP", "DX", "VIDEO_EFFECT", "CONTAINER", "LV2"]);
export function tokens(s) {
  const list = [];
  const re = /"([^"]*)"|'([^']*)'|\x60([^\x60]*)\x60|[^\s]+/g;
  for (const m of s.matchAll(re)) list.push(m[1] ?? m[2] ?? m[3] ?? m[0]);
  return list;
}
export function parseRpp(input) {
  if (typeof input !== "string" || input.length > MAX_CHARS) throw new Error("Project must be text, at most 50 MiB.");
  const roots = [], stack = [];
  let count = 0;
  for (const [i, raw] of input.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (++count > MAX_NODES) throw new Error("Project exceeds the entry limit.");
    if (line === ">") {
      if (!stack.length) throw new Error("Unmatched closing delimiter at line " + (i + 1));
      stack.pop();
    } else if (line.startsWith("<")) {
      const [tag, ...args] = tokens(line.slice(1));
      if (!tag || stack.length >= MAX_DEPTH) throw new Error("Invalid or excessively nested block at line " + (i + 1));
      const n = {tag, args, children: [], line: i + 1};
      (stack.length ? stack.at(-1).children : roots).push(n);
      stack.push(n);
    } else {
      if (!stack.length) throw new Error("Text outside project at line " + (i + 1));
      // Preserve opaque state lines without expanding or executing them.
      stack.at(-1).children.push({raw: line, line: i + 1});
    }
  }
  if (stack.length) throw new Error("Unclosed block beginning at line " + stack.at(-1).line);
  if (roots.length !== 1 || roots[0].tag !== "REAPER_PROJECT") throw new Error("Expected a REAPER_PROJECT root.");
  return roots[0];
}
const blocks = (n, tag) => n.children.filter(c => c.tag === tag);
const rows = (n, tag) => n.children.filter(c => c.raw && (c.raw === tag || c.raw.startsWith(tag + " ") || c.raw.startsWith(tag + "\t"))).map(c => tokens(c.raw).slice(1));
const row = (n, tag) => rows(n, tag)[0] ?? [];
const guid = v => typeof v === "string" && /^\{[0-9a-f-]{36}\}$/i.test(v) ? v.toLowerCase() : null;
const num = s => s == null || s === "" || !Number.isFinite(Number(s)) ? null : Number(s);
const scalar = (n, tag, index=0) => num(row(n, tag)[index]);
const flag = n => n == null ? null : n !== 0;
const val = (n, tag) => row(n, tag).join(" ");
const descendants = (n, tag) => {
  const result = [];
  const visit = x => { for (const c of x.children ?? []) if (c.tag) { if (c.tag === tag) result.push(c); visit(c); } };
  visit(n); return result;
};
function blockState(node) {
  // Formatting indentation is already stripped; content/arguments remain opaque.
  return JSON.stringify([node.tag, node.args, node.children.map(c => c.tag ? blockState(c) : c.raw)]);
}
function effects(n) {
  const chain = blocks(n, "FXCHAIN")[0];
  if (!chain) return [];
  let bypass = null;
  return chain.children.flatMap(c => {
    if (c.raw?.startsWith("BYPASS ")) { bypass = num(tokens(c.raw)[1]); return []; }
    if (!FX_TAGS.has(c.tag)) return [];
    const result = {type:c.tag, name:c.args[0] ?? c.tag, bypass:flag(bypass), state:blockState(c)};
    bypass = null; return [result];
  });
}
function extractItem(n, index) {
  return {id:guid(row(n,"IGUID")[0]) ?? guid(row(n,"GUID")[0]), index,
    name:val(n,"NAME") || "Unnamed item",
    position:scalar(n,"POSITION"), length:scalar(n,"LENGTH"), offset:scalar(n,"SOFFS"),
    rate:scalar(n,"PLAYRATE"), muted:flag(scalar(n,"MUTE")),
    media:descendants(n,"SOURCE").flatMap(s => rows(s,"FILE").map(a => a.join(" "))),
    sourceState:descendants(n,"SOURCE").map(s => blockState(s)).join("\n")};
}
function extractTrack(n, index) {
  const vp=row(n,"VOLPAN"), ms=row(n,"MUTESOLO");
  return {id:guid(n.args[0]) ?? guid(row(n,"TRACKID")[0]), index,
    name:val(n,"NAME") || "Unnamed track", volume:num(vp[0]), pan:num(vp[1]), mute:flag(num(ms[0])), solo:num(ms[1]),
    sends:rows(n,"AUXRECV").map(a=>a.join(" ")), mainSend:scalar(n,"MAINSEND"), fx:effects(n),
    items:blocks(n,"ITEM").map(extractItem)};
}
export function project(input) {
  const root = parseRpp(input);
  const tempo = row(root,"TEMPO");
  return {tempo:num(tempo[0]), meter:tempo.slice(1,3).join("/"), tracks:blocks(root,"TRACK").map(extractTrack),
    markers:rows(root,"MARKER").map(a=>a.join(" "))};
}
function same(a,b) {return JSON.stringify(a)===JSON.stringify(b);}
function countBy(list,key) {
  const map = new Map();
  for (const x of list) {const k=key(x); if(k!=null)map.set(k,(map.get(k)??0)+1);}
  return map;
}
// Never pair ambiguous IDs or duplicate names. Fallback only when a GUID is missing.
function match(oldList,newList,fallback) {
  const used=new Set(), result=[], oldIds=countBy(oldList,x=>x.id), newIds=countBy(newList,x=>x.id);
  const oldNames=countBy(oldList,fallback),newNames=countBy(newList,fallback);
  const byID=new Map(newList.filter(n=>n.id && newIds.get(n.id)===1).map(n=>[n.id,n]));
  const byName=new Map(newList.filter(n=>fallback(n)!=null && newNames.get(fallback(n))===1).map(n=>[fallback(n),n]));
  for(const a of oldList) {
    let b=a.id && oldIds.get(a.id)===1 ? byID.get(a.id):null, confidence="guid";
    if(!b || used.has(b)) {
      const k=fallback(a), candidate=k!=null && oldNames.get(k)===1 ? byName.get(k):null;
      b=candidate && !used.has(candidate) && (!a.id || !candidate.id) ? candidate:null;
      confidence="unique fallback";
    }
    if(b)used.add(b);
    result.push({before:a,after:b??null,confidence:b?confidence:"unmatched"});
  }
  for(const b of newList) if(!used.has(b))result.push({before:null,after:b,confidence:"unmatched"});
  return result;
}
function changes(a,b,fields) {
  const result=[];
  for(const [key,label] of fields) if(!same(a[key],b[key]))result.push({field:key,label,before:a[key],after:b[key]});
  return result;
}
function itemChanges(a,b) {
  const out=changes(a,b,[["name","Name"],["position","Position (s)"],["length","Length (s)"],["offset","Source offset (s)"],["rate","Playback rate"],["muted","Muted"],["media","Media references"]]);
  if(a.sourceState!==b.sourceState)out.push({field:"sourceState",label:"Source chunk",before:"Previous chunk",after:"Changed (opaque contents not decoded)"});
  return out;
}
function fxChanges(a,b) {
  const old=a.fx.map(f=>[f.type,f.name,f.bypass]),next=b.fx.map(f=>[f.type,f.name,f.bypass]);
  const out=[];
  if(!same(old,next))out.push({field:"fx",label:"FX chain / bypass",before:old.map(f=>f[1]+(f[2]?" (bypassed)":"")),after:next.map(f=>f[1]+(f[2]?" (bypassed)":""))});
  else {
    const edited=a.fx.flatMap((f,i)=>f.state!==b.fx[i].state ? [f.name]:[]);
    if(edited.length)out.push({field:"fxState",label:"FX serialized state",before:"Previous chunk",after:edited.join(", ")+" — state changed; parameters not decoded"});
  }
  return out;
}
const publicItem=i=>i?(({sourceState,...rest})=>rest)(i):null;
const publicTrack=t=>t?(({items,fx,...rest})=>({...rest,fx:fx.map(({state,...safe})=>safe),itemCount:items.length}))(t):null;
export function compare(before,after) {
  const projectChanges=changes(before,after,[["tempo","Tempo (BPM)"],["meter","Time signature"],["markers","Marker records"]]);
  const tracks=match(before.tracks,after.tracks,t=>t.name==="Unnamed track"?null:t.name).map(pair=>{
    const a=pair.before,b=pair.after;
    const edits=a&&b ? [...changes(a,b,[["name","Track name"],["index","Track index"],["volume","Volume (linear)"],["pan","Pan"],["mute","Mute"],["solo","Solo mode"],["sends","Receive records"],["mainSend","Main send"]]),...fxChanges(a,b)]:[];
    const items=match(a?.items??[],b?.items??[],i=>i.name==="Unnamed item"?null:JSON.stringify([i.name,i.media])).map(p=>{
      let edits=p.before&&p.after?itemChanges(p.before,p.after):[];
      return {before:publicItem(p.before),after:publicItem(p.after),confidence:p.confidence,edits,status:!p.before?"added":!p.after?"removed":edits.length?"changed":"unchanged"};
    });
    return {before:publicTrack(a),after:publicTrack(b),confidence:pair.confidence,edits,items,status:!a?"added":!b?"removed":edits.length||items.some(i=>i.status!=="unchanged")?"changed":"unchanged"};
  });
  const counts={added:0,removed:0,changed:0,unchanged:0};
  const itemCounts={added:0,removed:0,changed:0,unchanged:0};
  for(const t of tracks){counts[t.status]++; for(const i of t.items)itemCounts[i.status]++;}
  return {schema:1,counts,itemCounts,projectChanges,tracks};
}
export const compareText=(a,b)=>compare(project(a),project(b));
export function formatValue(v) {
  if(v==null)return "Not recorded";
  if(typeof v==="boolean")return v?"Yes":"No";
  if(Array.isArray(v))return v.length ? v.join(" · "):"None";
  if(typeof v==="number")return Number.isInteger(v)?String(v):String(Number(v.toFixed(5)));
  return String(v);
}
export function reportText(r,{redact=false}={}) {
  const line=["ReaDelta project comparison","Track changes: "+JSON.stringify(r.counts),"Item changes: "+JSON.stringify(r.itemCounts),""];
  for(const c of r.projectChanges)line.push(c.label+": "+(redact&&c.field==="markers"?"Changed":formatValue(c.before)+" → "+formatValue(c.after)));
  r.tracks.forEach((t,i)=>{
    if(t.status==="unchanged")return;
    line.push("\n"+t.status.toUpperCase()+": "+(redact?"Track "+(i+1):t.after?.name??t.before?.name));
    for(const c of t.edits)line.push("  "+c.label+": "+(redact&&(c.field==="name"||c.field==="fx"||c.field==="fxState"||c.field==="sends")?"Changed":formatValue(c.before)+" → "+formatValue(c.after)));
    t.items.filter(x=>x.status!=="unchanged").forEach((it,j)=>{
      line.push("  "+it.status+": "+(redact?"Item "+(j+1):it.after?.name??it.before?.name));
      for(const c of it.edits)line.push("    "+c.label+": "+(redact&&(c.field==="name"||c.field==="media")?"Changed":formatValue(c.before)+" → "+formatValue(c.after)));
    });
  });
  line.push("\nScope: project metadata only, not an audio or audible-mix equivalence test.");
  return line.join("\n")+"\n";
}
