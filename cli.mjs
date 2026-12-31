#!/usr/bin/env node
import {readFile,stat} from "node:fs/promises";
import {compareText,reportText} from "./docs/engine.mjs";
const args=process.argv.slice(2),flags=new Set(args.filter(x=>x.startsWith("--"))),paths=args.filter(x=>!x.startsWith("--"));
if(flags.has("--help")||!args.length){console.log("Usage: node cli.mjs BEFORE.rpp AFTER.rpp [--json | --redact] [--fail-on-change]");process.exit(0);}
if(paths.length!==2||[...flags].some(x=>!["--json","--redact","--fail-on-change"].includes(x))||(flags.has("--json")&&flags.has("--redact"))){console.error("Invalid arguments; see --help. JSON contains names and paths.");process.exit(2);}
try {const data=await Promise.all(paths.map(async p=>{const s=await stat(p);if(!s.isFile()||s.size>50*1024*1024)throw new Error("Expected project files at most 50 MiB.");return readFile(p,"utf8");}));const r=compareText(...data);process.stdout.write(flags.has("--json")?JSON.stringify(r,null,2)+"\n":reportText(r,{redact:flags.has("--redact")}));if(flags.has("--fail-on-change")&&(r.projectChanges.length||r.counts.added+r.counts.removed+r.counts.changed))process.exitCode=1;}catch(e){console.error("ReaDelta: "+e.message);process.exitCode=2;}
