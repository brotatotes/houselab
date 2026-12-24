import {maxBytes,measuredRoom,readModel,readLayout,writeLayout} from './exchange.mjs';
import {localOnly} from './intake.mjs';
import {sources,confidence} from './measure.mjs';
const $=id=>document.getElementById(id), key='houselab.tab.model.v1';
// A model switch starts a fresh scene. Only retain the validated input in
// this tab, never private data in a URL or an automatic localStorage save.
export function initialModel(sample){
  try{const raw=sessionStorage.getItem(key);if(raw)return readModel(raw);}catch{
    $('fileWarning').hidden=false;
  }
  return sample;
}
export function openStudy(model){
  const raw=JSON.stringify(model);readModel(raw);
  sessionStorage.setItem(key,raw);
  location.assign('./');
}
export function download(raw,name){
  const a=document.createElement('a'),blob=new Blob([raw],{type:'application/json'});
  if(blob.size>maxBytes)throw Error('Check file size (1 MiB maximum).');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  // Downloads are asynchronous. Revoke on the next interaction or page exit.
  document.addEventListener('pointerdown',()=>URL.revokeObjectURL(a.href),{once:true});
}
function safeMessage(e){
  if(e instanceof Error&&/^(Check |Invalid JSON\.)/.test(e.message))return e.message;
  return 'Could not read this file. Check the format and try again.';
}
export function setupFiles(model,currentLevel,sample,applyLayout,stopWalk){
  const dialog=$('exchange'),file=$('localFile'),form=$('roomForm'),apply=$('applyFile');
  if(localOnly())$('sourceNotice').textContent='Download edits before leaving. Keep private files outside the served folder.';
  $('accuracy').textContent=model.accuracy??'';
  let ticket=0,kind;
  function clear(){ticket++;$('fileResult').hidden=apply.hidden=true;apply.onclick=null;}
  function result(message,label,action){
    clear();$('fileResult').hidden=false;$('fileMessage').textContent=message;
    $('fileMessage').classList.toggle('problem',!action);
    if(action){apply.textContent=label;apply.onclick=action;apply.hidden=false;}
    $('fileResult').scrollIntoView({block:'nearest'});
  }
  function preview(next,prefix='',reset=false){
    const raw=JSON.stringify(next);readModel(raw);
    const l={rooms:next.levels.flatMap(f=>f.rooms),furniture:next.levels.flatMap(f=>f.furniture)};
    const count=next.levels.length>1?`${next.levels.length} floors · `:'';
    result(`${prefix}${next.name} · ${count}${l.rooms.length} room${l.rooms.length===1?'':'s'} · ${l.furniture.length} piece${l.furniture.length===1?'':'s'}\nReplaces this model and discards unsaved edits. Saved layouts stay on this device.`, 'Replace model',()=>{
      try{
        if(reset)sessionStorage.removeItem(key);else sessionStorage.setItem(key,raw);
        location.reload();
      }catch{result('This browser cannot store the model in this tab. No changes made.');}
    });
  }
  function mode(room){
    clear();$('transfers').hidden=room;form.hidden=!room;
    $('transfer').setAttribute('aria-pressed',!room);$('measureRoom').setAttribute('aria-pressed',room);dialog.scrollTop=0;
  }
  $('transfer').onclick=()=>mode(false);$('measureRoom').onclick=()=>mode(true);
  $('files').onclick=()=>{
    stopWalk();mode(false);$('currentModel').textContent=`${model.name} · ${confidence(model)} default`;
    dialog.showModal();dialog.scrollTop=0;
  };
  $('dismiss').onclick=()=>dialog.close();dialog.onclose=clear;
  $('restoreSample').onclick=()=>preview(sample,'',true);
  $('openLinden').onclick=async()=>{
    clear();const id=ticket;
    try{
      const raw=await (await fetch('./loft.json')).text();
      if(id===ticket)preview(readModel(raw));
    }catch{if(id===ticket)result('Could not load the local Linden example.');}
  };
  $('openModel').onclick=()=>choose('model');$('openLayout').onclick=()=>choose('layout');
  function choose(type){clear();kind=type;file.value='';file.click();}
  file.onchange=async()=>{
    clear();const id=ticket,input=file.files[0];file.value='';if(!input)return;
    try{
      if(input.size>maxBytes)throw Error('Check file size (1 MiB maximum).');
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(await input.arrayBuffer());
      if(ticket!==id)return;
      if(kind==='model')preview(readModel(raw));
      else{
        const data=readLayout(raw,model,currentLevel());
        result(`${data.name} · ${data.items.length} pieces\nReplaces working furniture only. Use Undo in Layout to go back.`, 'Apply layout',()=>{dialog.close();applyLayout(data);});
      }
    }catch(e){if(ticket===id)result(safeMessage(e));}
  };
  $('exportModel').onclick=()=>{
    try{const raw=JSON.stringify(model,null,2);readModel(raw);download(raw,'houselab-model.json');}catch(e){result(safeMessage(e));}
  };
  $('exportLayout').onclick=()=>{
    try{download(writeLayout(model,currentLevel(),$('layoutName').value.trim()||'Working layout'),'houselab-layout.json');}catch(e){result(safeMessage(e));}
  };
  const dimensions=[['width','Inside width'],['depth','Inside depth'],['height','Ceiling height',2600],['wallThickness','Wall thickness',120]];
  for(const [k,text,initial] of dimensions){
    const label=document.createElement('label'),n=document.createElement('input'),s=document.createElement('select');
    label.textContent=text+' · mm';n.type='number';n.id='room-'+k;n.required=true;n.min=k==='height'?2000:k==='wallThickness'?50:1;
    n.max=k==='height'?6000:k==='wallThickness'?600:24000;n.step='any';if(initial)n.value=initial;
    s.setAttribute('aria-label',text+' source');s.id='basis-'+k;
    for(const [value,name] of Object.entries(sources))s.add(new Option(name,value));s.value='estimated';
    label.append(n);$('roomFields').append(label,s);
  }
  form.oninput=clear;form.onchange=clear;
  form.onsubmit=e=>{
    e.preventDefault();const input={name:$('roomName').value.trim(),confidence:{}};
    for(const [k] of dimensions){input[k]=$('room-'+k).valueAsNumber;input.confidence[k]=$('basis-'+k).value;}
    const drawn=$('drawn').valueAsNumber,actual=$('actual').valueAsNumber;
    if(drawn||actual){
      if(!drawn||!actual)return result('Enter both reference lengths, or clear both for 1:1.');
      input.reference={drawn,actual};
    }
    try{
      const next=measuredRoom(input),[,,w,d]=next.levels[0].rooms[0].bounds,t=input.wallThickness;
      preview(next,`${input.reference?`${+(actual/drawn).toFixed(5)}× · `:''}${Math.round(w-t)} × ${Math.round(d-t)} mm clear\n${w} × ${d} mm wall axes · ${input.height} mm high\n`);
    }catch{result('Check name and scale. Clear spans must be at least 900 mm and wall axes at most 24,000 mm.');}
  };
}
