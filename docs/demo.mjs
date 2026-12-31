const guid=n=>"{00000000-0000-4000-8000-"+String(n).padStart(12,"0")+"}";
const tr=(id,name,vol,pan,fx,items)=>({id,name,vol,pan,fx,items});
const item=(id,name,pos,len)=>({id,name,pos,len});
const tracks=[
tr(1,"Drums",.8,0,"ReaEQ",[item(11,"Drum loop",0,16),item(12,"Fill",20,12)]),
tr(2,"Bass",.7,0,"",[item(21,"Bass take",0,32)]),
tr(3,"Lead guitar",.8,-.25,"ReaComp",[item(31,"Intro",6,12),item(32,"Outro",23,9)]),
tr(4,"Guide track",.5,0,"",[item(41,"Guide",0,32)])];
const next=[
 {...tracks[0],vol:.9,items:[{...tracks[0].items[0],len:18},tracks[0].items[1]]},
 {...tracks[1],items:[{...tracks[1].items[0],pos:1}]},
 {...tracks[2],name:"Lead guitar – final",pan:.15,fx:"ReaEQ",items:[tracks[2].items[0],{...tracks[2].items[1],pos:24,len:8}]},
 tr(5,"Room ambience",.4,0,"",[item(51,"Room take",2,28)])];
const render=(rows,bpm)=>'<REAPER_PROJECT 0.1 "7.0/demo" 0\n  TEMPO '+bpm+' 4 4\n'+rows.map(t=>'  <TRACK '+guid(t.id)+'\n    NAME "'+t.name+'"\n    VOLPAN '+t.vol+' '+t.pan+' -1 -1 1\n    MUTESOLO 0 0 0\n    MAINSEND 1 0\n'+(t.fx?'    <FXCHAIN\n      BYPASS 0 0 0\n      <VST "'+t.fx+'" "demo.vst3"\n      >\n    >\n':'')+t.items.map(i=>'    <ITEM\n      POSITION '+i.pos+'\n      LENGTH '+i.len+'\n      NAME "'+i.name+'"\n      IGUID '+guid(i.id)+'\n      SOFFS 0\n      PLAYRATE 1 1 0 -1 0 0.0025\n      MUTE 0\n      <SOURCE WAVE\n        FILE "Media/'+i.name+'.wav"\n      >\n    >').join('\n')+'\n  >').join('\n')+'\n>';
export const demoBefore=render(tracks,120),demoAfter=render(next,124);
