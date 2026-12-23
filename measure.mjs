import {solids} from './catalog.mjs';
import {footprint} from './geometry.mjs';
export const distance=([x,z],[u,v])=>Math.hypot(u-x,v-z);
// Round once, before splitting into feet and inches, to carry 12 inches correctly.
export function lengthText(mm,unit='metric'){
  if(!Number.isFinite(mm)||mm<0)throw Error('Invalid length');
  if(unit==='metric')return `${(mm/1000).toFixed(3)} m`;
  if(unit!=='us')throw Error('Unknown unit');
  const eighths=Math.round(mm*8/25.4), inches=Math.floor(eighths%96/8);
  return `${Math.floor(eighths/96)}′ ${inches}${['','⅛','¼','⅜','½','⅝','¾','⅞'][eighths%8]}″`;
}
export function anchors(level){
  const points=[];
  const add=(point,kind,id)=>points.push({point,kind,id});
  for(const {id,bounds:[a,b,c,d]} of level.rooms){
    for(const p of [[a,b],[c,b],[c,d],[a,d]])add(p,'room',id);
  }
  for(const {id,a,b,openings=[]} of level.walls){
    add(a,'wall',id);add(b,'wall',id);
    for(const o of openings)for(const s of [o.offset,o.offset+o.width]){
      add(a.map((v,k)=>v+(b[k]-v)*s/distance(a,b)),o.type,o.id??id);
    }
  }
  for(const f of level.furniture)for(const r of solids(f))for(const p of footprint(r))add(p,'furniture',f.id);
  return points;
}
// Pass pixel tolerance divided by the current SVG screen scale (px/mm).
export function snap(point,targets,tolerance){
  let nearest={point,kind:'free'},limit=tolerance;
  for(const target of targets){const d=distance(point,target.point);if(d<=limit){limit=d;nearest=target;}}
  return nearest;
}
// A dimension can refine its object's provenance. Unknown input never implies a survey.
export const sources={documented:'Documented',measured:'Measured',estimated:'Estimated',example:'Example'};
export function confidence(model,object,key){
  const source=object?.confidence?.[key]??object?.source??model.source;
  return Object.hasOwn(sources,source)?sources[source]:'Unverified';
}
