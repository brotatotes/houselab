import {validateItems} from './exchange.mjs';
import {compare} from './comparison.mjs';
import {catalog,limits,finishes} from './catalog.mjs';
import {history,assess,barriers} from './layout.mjs';
const $=id=>document.getElementById(id);
const fields=['width','depth','height'];
// A new inspector binds to the shared controls on floor change, but the
// transaction history belongs to the floor, not the DOM or the view.
const histories=new WeakMap();
export function editor(model,level,refresh,changed){
  if(!histories.has(level))histories.set(level,history(level));
  const h=histories.get(level);
  $('finishes').replaceChildren();$('catalog').replaceChildren();
  $('layoutName').value='';$('precision').open=false;
  const storeKey='houselab.v1:'+JSON.stringify([model.name,level.id]);
  let id=level.furniture[0]?.id,active=false,comparison=null;
  const current=()=>level.furniture.find(f=>f.id===id);
  const note=(text,error=false)=>{ $('editStatus').textContent=text;$('editStatus').classList.toggle('problem',error); };
  function report(f){const {error,clearance,near}=assess(level,f);note(error??`${clearance} mm to ${near}`,!!error);return error;}
  function sync(){
    $('plan').classList.toggle('editing',active);$('edit').setAttribute('aria-pressed',active);
    $('edit').textContent=active?'Done':'Layout';$('editor').hidden=!active;
    $('workbench').hidden=$('editStatus').hidden=!!comparison;$('comparePanel').hidden=!comparison;
    if(!active||comparison)return;
    if(!current())id=level.furniture[0]?.id;
    const f=current();$('picked').replaceChildren(...level.furniture.map((item,i)=>new Option(`${i+1} · ${item.label}`,item.id,false,item.id===id)));
    $('pieceControls').hidden=!f;$('undo').disabled=!h.canUndo;$('redo').disabled=!h.canRedo;
    if(f){for(const {key,min,max} of limits.get(f.type))Object.assign($(key),{value:f[key],min,max:key==='height'?Math.min(level.height,max):max});
      $('angle').textContent=`${f.yaw??0}°`;$('posX').value=f.x;$('posZ').value=f.z;$('yaw').value=f.yaw??0;
      for(const b of $('finishes').children)b.setAttribute('aria-pressed',(f.material??'').toLowerCase()===b.value);
      report(f);}
    else note('Choose a piece to add.');
  }
  function update(){sync();refresh();changed();}
  function commit(next){const error=h.commit(next);if(error){sync();refresh();note(error,true);return false;}update();return true;}
  function replace(f){
    const {error}=assess(level,f);
    if(error){sync();refresh();note(error,true);return false;}
    return commit(level.furniture.map(v=>v.id===f.id?f:v));
  }
  function enable(on){active=on;comparison=null;sync();refresh();$('editor').parentNode.scrollTop=0;$('workbench').scrollTop=0;}
  $('position').onsubmit=e=>{
    e.preventDefault();replace({...current(),x:$('posX').valueAsNumber,z:$('posZ').valueAsNumber,yaw:$('yaw').valueAsNumber});
  };
  for(const [name,color] of [['Original',''],...finishes]){
    const b=document.createElement('button');b.value=color;b.title=name;b.setAttribute('aria-label',`${name} finish`);
    if(color)b.style.setProperty('--finish',color);else b.textContent='↺';
    b.onclick=()=>{const f={...current()};if(color)f.material=color;else delete f.material;replace(f);};
    $('finishes').append(b);
  }
  $('picked').onchange=e=>{id=e.target.value;sync();refresh();};
  $('rotate').onclick=()=>replace({...current(),yaw:((current().yaw??0)+90)%360});
  $('size').onsubmit=e=>{e.preventDefault();replace({...current(),...Object.fromEntries(fields.map(k=>[k,$(k).valueAsNumber]))});};
  $('remove').onclick=()=>commit(level.furniture.filter(f=>f.id!==id));
  $('undo').onclick=()=>{if(h.undo())update();};$('redo').onclick=()=>{if(h.redo())update();};
  for(const [key,item] of catalog)$('catalog').add(new Option(item.label,key));
  $('add').onclick=()=>{
    const f={...catalog.get($('catalog').value),id:crypto.randomUUID(),yaw:0};
    const walls=barriers(level);
    for(const {bounds:[a,b,c,d]} of level.rooms){
      for(let z=b+f.depth/2+180;z<d;z+=220)for(let x=a+f.width/2+180;x<c;x+=220){
        const candidate={...f,x,z};if(assess(level,candidate,level.furniture,walls).error)continue;
        id=f.id;commit([...level.furniture,candidate]);return;
      }
    }
    note('No free spot found for this piece.',true);
  };
  function list(){
    const data=JSON.parse(localStorage.getItem(storeKey)??'[]');
    if(!Array.isArray(data)||data.some(v=>typeof v?.name!=='string'||!Array.isArray(v.items)))throw Error();return data;
  }
  function options(data){$('layouts').replaceChildren(...data.map(v=>new Option(v.name,v.name)));$('load').disabled=$('compare').disabled=!data.length;}
  try{options(list());}catch{options([]);}
  $('save').onclick=()=>{
    const name=$('layoutName').value.trim();if(!name)return note('Name this layout first.',true);
    try{
      const data=list();if(data.some(v=>v.name===name))return note('Name already used. Choose a new name.',true);
      data.unshift({name,items:level.furniture});localStorage.setItem(storeKey,JSON.stringify(data));options(data);note(`Saved “${name}” on this device.`);
    }catch{note('Cannot save in this browser. Existing data kept.',true);}
  };
  const validated=items=>validateItems(items,level);
  $('load').onclick=()=>{
    try{
      const {name,items}=list().find(v=>v.name===$('layouts').value);
      if(commit(validated(items)))note(`Opened “${name}”.`);
    }catch{note('Cannot open this layout.',true);}
  };
  function comparisonView(layer='both'){
    const {data}=comparison;
    try{
      const a=validated(data[+$('reference').value].items),b=validated(data[+$('alternative').value].items);
      const delta=compare(a,b);
      comparison={data,a,b,delta,layer};
      $('difference').textContent=`${delta.changed.length} changed · ${delta.added.length} added · ${delta.removed.length} removed`;
      $('legend').hidden=layer!=='both';
      for(const button of $('layers').children)button.setAttribute('aria-pressed',button.dataset.layer===layer);
      sync();refresh();
    }catch{enable(true);note('Cannot compare this layout.',true);}
  }
  $('compare').onclick=()=>{
    try{
      const data=[...list(),{name:'Working copy',items:level.furniture}];
      for(const key of ['reference','alternative'])$(key).replaceChildren(...data.map((v,i)=>new Option(v.name,i)));
      $('reference').selectedIndex=$('layouts').selectedIndex;$('alternative').selectedIndex=data.length-1;
      comparison={data};comparisonView();$('editor').parentNode.scrollTop=0;$('workbench').scrollTop=0;
      if(comparison)$('reference').focus({preventScroll:true});
    }catch{note('Cannot read saved layouts.',true);}
  };
  $('reference').onchange=$('alternative').onchange=()=>comparisonView();
  for(const button of $('layers').children)button.onclick=()=>comparisonView(button.dataset.layer);
  $('backToEdit').onclick=()=>{enable(true);$(current()?'picked':'catalog').focus();};
  function importLayout({items,name}){
    enable(true);
    if(commit(validated(items))){$('layoutName').value=name.slice(0,48);note('Imported layout. Save to keep it on this device.');}
  }
  return {enable,importLayout,get active(){return active;},get comparison(){return comparison;},get selected(){return active&&!comparison?id:null;},
    start(node){if(!node||!active||comparison)return;id=node.dataset.item;sync();refresh();return current();},
    preview(f){
      const node=[...document.querySelectorAll('[data-item]')].find(n=>n.dataset.item===id);
      if(!node)return;
      node.setAttribute('transform',`translate(${f.x} ${f.z}) rotate(${-f.yaw||0})`);node.classList.toggle('bad',!!report(f));
    },finish:replace,cancel(){sync();refresh();}};
}
