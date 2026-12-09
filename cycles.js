const d=require(require("path").resolve(process.argv[2]));
const byId=new Map(d.stalled.map(r=>[r.id,r]));
const w=r=>r.snap.yielding&&r.snap.blockerId!=null?r.snap.blockerId:r.snap.sensBlockerId;
const reason=r=>r.snap.yielding?r.snap.why:r.snap.sens;
const cycles=new Map();
for(const r of d.stalled){const path=[];let c=r;while(c&&!path.includes(c.id)){path.push(c.id);c=byId.get(w(c));}
 if(!c)continue;const cyc=path.slice(path.indexOf(c.id));const key=[...cyc].sort().join(",");
 if(!cycles.has(key))cycles.set(key,cyc.map(id=>{const x=byId.get(id);return `${id}[${reason(x)}@${x.snap.node}/${x.snap.mode}]`}));}
const sig={};for(const c of cycles.values()){const k=c.map(s=>s.match(/\[(.*?)@/)[1]).sort().join(" + ");sig[k]=(sig[k]||0)+1;}
console.log("distinct cycles:",cycles.size);console.log(sig);
for(const c of [...cycles.values()].slice(0,6))console.log(" ",c.join(" -> "));
