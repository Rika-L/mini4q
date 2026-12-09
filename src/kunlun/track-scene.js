/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-scene.js
import * as _babel from "./babel-helpers";
import * as _ns_track_start_arrow from "./track-start-arrow.js";
const __req_0 = () => _ns_track_start_arrow.default;
import * as _ns_track_road_print from "./track-road-print.js";
const __req_1 = () => _ns_track_road_print.default;
import * as _ns_track_database_runtime from "./track-database-runtime.js";
const __req_2 = () => _ns_track_database_runtime.default;
import * as _ns_track_geometry from "./track-geometry.js";
const __req_3 = () => _ns_track_geometry.default;
import * as _ns_track_database_colors from "./track-database-colors.js";
const __req_4 = () => _ns_track_database_colors.default;
const module = { exports: {} };
const exports = module.exports;

"use strict";
  _babel.Arrayincludes;
  var t=_babel.toConsumableArray,e=_babel.defineProperty,n=_babel.objectSpread2,r=_babel.slicedToArray,a=_babel.createForOfIteratorHelper,o=__req_0(),i=o.startArrow,l=o.clipRoadToArrow,u=__req_1(),d=u.roadPrintFaces,f=u.ROAD_PRINT_LABELS,c=__req_2(),s=c.angleFamilyFromCatalogId,m=c.angleSlopeCatalogId,h=c.isAngleSlopeCatalogId,v=c.isAngleBankCatalogId,g=c.isAngleCurveCatalogId,p=function(t,e){
  return{
    x:t.y*e.z-t.z*e.y,y:t.z*e.x-t.x*e.z,z:t.x*e.y-t.y*e.x}},y=function(t,e){
  var n=e.axis,r=e.cosine,a=e.sine,o=t.x*n.x+t.y*n.y+t.z*n.z,i=p(n,t);
    return{
    x:t.x*r+i.x*a+n.x*o*(1-r),y:t.y*r+i.y*a+n.y*o*(1-r),z:t.z*r+i.z*a+n.z*o*(1-r)}};
  function x(t,e){
  var n,r=(t.modules||[]).filter((function(t){
    var n=e[t.catalogId];
      return"难点"===(null==n?void 0:n.category)&&n.label})),o=new Map(r.map((function(t){
    return[t.id,t]}))),i=new Map(r.map((function(t){
    return[t.id,[]]}))),l=a((t.connections||[]).filter((function(t){
    return t.connected})));
    try{
    for(l.s();
      !(n=l.n()).done;
      ){
      var u=n.value,d=o.get(u.from),f=o.get(u.to);
        d&&f&&d.catalogId===f.catalogId&&g(d.catalogId)&&(i.get(d.id).push(f.id),i.get(f.id).push(d.id))}}catch(t){
    l.e(t)}finally{
    l.f()}var c,s=new Set,m=new Set,h=a(r);
    try{
    for(h.s();
      !(c=h.n()).done;
      ){
      var v=c.value;
        if(g(v.catalogId)&&!m.has(v.id)){
        var p=[v.id];
          m.add(v.id);
          for(var y=0;
          y<p.length;
          y++){
          var x,I=a(i.get(p[y]));
            try{
            for(I.s();
              !(x=I.n()).done;
              ){
              var z=x.value;
                m.has(z)||(m.add(z),p.push(z))}}catch(t){
            I.e(t)}finally{
            I.f()}}p.slice(1).forEach((function(t){
          return s.add(t)}))}}}catch(t){
    h.e(t)}finally{
    h.f()}return r.filter((function(t){
    return!s.has(t.id)}))}var I=new WeakMap;
  function z(t,e,n){
  var o;
    if(!I.has(t)){
    var l,u=new Map,d=new Map(t.modules.map((function(t){
      return[t.id,t]}))),c=t.modules.filter((function(t){
      return"start"===t.catalogId})),s=1===c.length?c[0]:null,m=new Map,h=a(t.connections||[]);
      try{
      for(h.s();
        !(l=h.n()).done;
        ){
        var v=l.value;
          if(v.connected)for(var g=v.fromPort||"outlet",p=v.toPort||"inlet",y=0,x=[[v.from,g,v.to,p],[v.to,p,v.from,g]];
          y<x.length;
          y++){
          var z=r(x[y],4),M=z[0],b=z[1],w=z[2],k=z[3],P="".concat(M,":").concat(b);
            m.has(P)||m.set(P,[]),m.get(P).push({
            id:w,entry:k})}}}catch(t){
      h.e(t)}finally{
      h.f()}for(var S,B=function(t,e){
      return Math.hypot(t.x-e.x,t.y-e.y)},Y=s,X=s&&i(s).outline[3],A=s&&(B(X,s.outlet)<B(X,s.inlet)?"outlet":"inlet"),C=new Set;
      Y&&!C.has(Y.id);
      ){
      C.add(Y.id);
        var F=f[Y.catalogId];
        if(S&&null!=F&&F.some((function(t){
        return"A"===r(t,1)[0]}))){
        var E=Y.boundaries[0][0],N=Y.boundaries.at(-1)[0],L={
          x:(E.x+N.x)/2,y:(E.y+N.y)/2},D=F[S===(B(L,Y.inlet)<B(L,Y.outlet)?"inlet":"outlet")?0:1][0],Z="A"===D?"AB":"BA";
          u.set(Y.id,"local-small-ba"===Y.catalogId?"A"===D?"小a-b":"小b-a":"local-ab"===Y.catalogId?"大".concat(Z):Z)}var q=m.get("".concat(Y.id,":").concat(A))||[];
        if(1!==q.length)break;
        S=q[0].entry,Y=d.get(q[0].id),A="inlet"===S?"outlet":"inlet"}I.set(t,u)}return I.get(t).get(e.id)||(null===(o=n[e.catalogId])||void 0===o?void 0:o.label)}var M=new WeakMap,b=new WeakMap;
  function w(t){
  return M.has(t)||M.set(t,function(t){
    var r=function(t){
      return v(t.catalogId)},o=function(t){
      return s(t.catalogId)};
      if(!t.modules.some(r))return{
      modules:t.modules,meshes:t.meshes};
      var i,l=__req_3().buildTrack2DLayout,u={
      laneCount:t.lanes.length,modules:t.modules.map((function(t){
        return{
          id:t.id,catalogId:t.catalogId,x:t.pose.x,y:t.pose.y,rotation:t.pose.angle,mirrored:t.mirrored}}))},d=new Map(t.modules.map((function(t){
      return[t.id,t]}))),f=new Map(t.modules.map((function(t){
      return[t.id,t.id]}))),c=function(t){
      for(;
        f.get(t)!==t;
        )t=f.get(t);
        return t},m=function(t){
      return r(d.get(t.from))&&r(d.get(t.to))},g=t.connections.filter((function(t){
      return t.connected})).sort((function(t,e){
      return Number(m(e))-Number(m(t))})).filter((function(t){
      var e=c(t.from),n=c(t.to);
        return e!==n&&(f.set(n,e),!0)})),x=l(n(n({},t),{},{
  connections:g}),u),I=new Map(x.modules.map((function(t){
  return[t.id,t]}))),z=new Map(x.modules.map((function(t){
  return[t.id,x.meshes.filter((function(e){
    return e.moduleId===t.id}))]}))),M=new Map(t.modules.map((function(t){
  return[t.id,[]]}))),b=a(t.connections.filter((function(t){
  return t.connected})));
  try{
  for(b.s();
    !(i=b.n()).done;
    ){
    var w=i.value,k=d.get(w.from),P=d.get(w.to);
      r(k)&&r(P)&&o(k)===o(P)&&(M.get(k.id).push(P.id),M.get(P.id).push(k.id))}}catch(t){
  b.e(t)}finally{
  b.f()}var S,B=new Map,Y=new Map,X=new Set,A=new Map,C=a(t.modules.filter(r));
  try{
  var F=function(){
    var e=S.value;
      if(X.has(e.id))return 1;
      var r=[],i=[e.id];
      X.add(e.id);
      for(var l=0;
      l<i.length;
      l++){
      var u=i[l];
        r.push(u);
        var f,c=a(M.get(u));
        try{
        for(c.s();
          !(f=c.n()).done;
          ){
          var s=f.value;
            X.has(s)||(X.add(s),i.push(s))}}catch(t){
        c.e(t)}finally{
        c.f()}}for(var m=0,v=r;
      m<v.length;
      m++){
      var g=v[m];
        A.set(g,r)}for(var p=new Map(t.modules.map((function(t,e){
      return[t.id,e]}))),y=t.connections.filter((function(t){
      return t.connected&&r.includes(t.from)!==r.includes(t.to)&&h(d.get(r.includes(t.from)?t.to:t.from).catalogId)})).map((function(t){
      return r.includes(t.from)?{
        memberId:t.from,port:t.fromPort||"outlet"}:{
        memberId:t.to,port:t.toPort||"inlet"}})).sort((function(t,e){
      return p.get(t.memberId)-p.get(e.memberId)}))[0],x=y?y.memberId:e.id,b=y?y.port:"inlet",w=I.get(x)[b],k=(w.heading+("outlet"===b?180:0))*Math.PI/180,P=Number(o(e))*Math.PI/180,C={
      x:Math.cos(k),y:Math.sin(k)},F={
      x:-C.y,y:C.x},E=d.get(x)[b].z,N=function(t){
      var e=t.x-w.x,r=t.y-w.y,a=e*C.x+r*C.y,o=e*F.x+r*F.y;
        return n(n({},t),{},{
    x:w.x+a*Math.cos(P)*C.x+o*F.x,y:w.y+a*Math.cos(P)*C.y+o*F.y,z:E+a*Math.sin(P)})},L=0,D=r;
  L<D.length;
  L++){
  var Z=D[L],q=I.get(Z);
    B.set(Z,n(n({},q),{},{
inlet:N(q.inlet),outlet:N(q.outlet),boundaries:q.boundaries.map((function(t){
  return t.map(N)})),visualBank:{
  heading:k,bank:P,baseZ:E}})),Y.set(Z,z.get(Z).map((function(t){
return n(n({},t),{},{
left:t.left.map(N),right:t.right.map(N),points:t.points.map(N)})})))}var j,O=a(t.connections.filter((function(t){
return t.connected&&r.includes(t.from)&&r.includes(t.to)})));
try{
for(O.s();
  !(j=O.n()).done;
  )for(var T=j.value,R=Y.get(T.from),W=Y.get(T.to),H=T.fromPort||"outlet",J=T.toPort||"inlet",V="inlet"===H?0:-1,$="outlet"===J?-1:0,_=H===J!=(Boolean(d.get(T.from).mirrored)!==Boolean(d.get(T.to).mirrored)),U=0;
  U<R.length;
  U++)for(var G=0,K=["left","right"];
  G<K.length;
  G++){
  var Q=K[G],tt=R[U][Q].at(V),et=W[_?W.length-1-U:U][_?"left"===Q?"right":"left":Q];
    et[-1===$?et.length-1:0]=tt}}catch(t){
O.e(t)}finally{
O.f()}};
for(C.s();
!(S=C.n()).done;
)F()}catch(t){
C.e(t)}finally{
C.f()}for(var E=new Set,N=function(t){
return B.get(t)||d.get(t)},L=function(e){
return Y.get(e)||t.meshes.filter((function(t){
  return t.moduleId===e}))},D=new Map(t.modules.map((function(t,e){
return[t.id,e]}))),Z=t.connections.filter((function(t){
return t.connected})).sort((function(t,e){
return Math.min(D.get(t.from),D.get(t.to))-Math.min(D.get(e.from),D.get(e.to))})),q=0;
q<t.modules.length;
q++){
var j,O=!1,T=a(Z);
  try{
  var R=function(){
    var t=j.value,o=E.has(t.to)&&!E.has(t.from)||!r(d.get(t.from))&&!E.has(t.from)&&r(d.get(t.to))?{
      from:t.to,to:t.from,fromPort:t.toPort,toPort:t.fromPort}:t,i=d.get(o.from),l=d.get(o.to);
      if(r(i)&&r(l)&&A.get(i.id)===A.get(l.id))return 0;
      if(r(l)&&(h(i.catalogId)&&B.set(i.id,n(n({},N(i.id)),{},{
  visualSeamBank:n(n({},N(i.id).visualSeamBank),{},e({},o.fromPort,N(l.id).visualBank))})),!E.has(i.id)))return 0;
if(!r(i)&&!E.has(i.id))return 0;
if(E.has(l.id))return 0;
var u=L(i.id),f=L(l.id),c="inlet"===o.fromPort?0:-1,s="outlet"===o.toPort?-1:0,m=function(t,e){
return Math.hypot(t.x-e.x,t.y-e.y,t.z-e.z)},v=[i,l].some((function(t){
return["rainbow-changer","crossover"].includes(t.catalogId)})),g=o.fromPort===o.toPort!=(Boolean(i.mirrored)!==Boolean(l.mirrored)),x=v?z.get(i.id).map((function(t){
return z.get(l.id).flatMap((function(e,n){
  return["left","right"].map((function(r){
    return{
      lane:n,side:r,distance:m(t.left.at(c),e[r].at(s))+m(t.right.at(c),e["left"===r?"right":"left"].at(s))}}))})).sort((function(t,e){
  return t.distance-e.distance}))[0]})):u.map((function(t,e){
return{
  lane:g?f.length-1-e:e,side:g?"right":"left"}})),I=u[0].left.at(c),M=u[0].right.at(c),b={
x:M.x-I.x,y:M.y-I.y,z:M.z-I.z},w=f[x[0].lane][x[0].side].at(s),k=f[x[0].lane]["left"===x[0].side?"right":"left"].at(s),P={
x:k.x-w.x,y:k.y-w.y,z:k.z-w.z},S=Math.hypot(b.x,b.y,b.z),X=Math.hypot(P.x,P.y,P.z);
if(Math.abs(S-X)>.001)return 0;
var C=Object.fromEntries(["x","y","z"].map((function(t){
return[t,b[t]/S]}))),F=Object.fromEntries(["x","y","z"].map((function(t){
return[t,P[t]/X]}))),D=p(F,C),Z=Math.hypot(D.x,D.y,D.z),q=F.x*C.x+F.y*C.y+F.z*C.z;
if(q<-.999)return 0;
var T={
axis:Z?Object.fromEntries(["x","y","z"].map((function(t){
  return[t,D[t]/Z]}))):{
  x:0,y:0,z:1},sine:Z,cosine:q},R=function(t){
var e=y({
  x:t.x-w.x,y:t.y-w.y,z:t.z-w.z},T);
  return n(n({},t),{},{
x:I.x+e.x,y:I.y+e.y,z:I.z+e.z})};
if(!u.every((function(t,e){
return["left","right"].every((function(n){
  var r=t[n].at(c),a=f[x[e].lane],o=R(a[n===x[e].side?"left":"right"].at(s));
    return Math.hypot(r.x-o.x,r.y-o.y,r.z-o.z)<.001}))})))return 0;
var W,H=r(l)?A.get(l.id):[l.id],J=a(H);
try{
for(J.s();
  !(W=J.n()).done;
  ){
  var V=W.value;
    E.add(V)}}catch(t){
J.e(t)}finally{
J.f()}O=!0,r(i)&&h(l.catalogId)&&B.set(l.id,n(n({},N(l.id)),{},{
visualSeamBank:n(n({},N(l.id).visualSeamBank),{},e({},o.toPort,N(i.id).visualBank))}));
var $,_=a(H);
try{
for(_.s();
  !($=_.n()).done;
  ){
  var U=$.value,G=N(U);
    B.set(U,n(n({},G),{},{
visualFrame:T,visualBank:G.visualBank?n(n({},G.visualBank),{},{
frame:T}):void 0,inlet:R(G.inlet),outlet:R(G.outlet),boundaries:G.boundaries.map((function(t){
return t.map(R)}))})),Y.set(U,L(U).map((function(t){
return n(n({},t),{},{
left:t.left.map(R),right:t.right.map(R),points:t.points.map(R)})})))}}catch(t){
_.e(t)}finally{
_.f()}r(l)&&h(i.catalogId)&&B.set(i.id,n(n({},N(i.id)),{},{
visualSeamBank:n(n({},N(i.id).visualSeamBank),{},e({},o.fromPort,N(l.id).visualBank))}))};
for(T.s();
!(j=T.n()).done;
)R()}catch(t){
T.e(t)}finally{
T.f()}if(!O)break}return function(t,e){
var r,o=function(t){
  return t&&n({},t)},i=e.modules.map((function(t){
return n(n({},t),{},{
inlet:o(t.inlet),outlet:o(t.outlet),centerline:(t.centerline||[]).map(o),boundaries:(t.boundaries||[]).map((function(t){
  return t.map(o)}))})})),l=e.meshes.map((function(t){
return n(n({},t),{},{
left:t.left.map(o),right:t.right.map(o),points:(t.points||[]).map(o)})})),u={
modules:i,meshes:l},d=new Map(i.map((function(t){
return[t.id,t]}))),f=new Map(t.modules.map((function(t,e){
return[t.id,e]}))),c=t.connections.filter((function(t){
return t.connected})),s=__req_3().chainFromPort,m=a(c);
try{
var h=function(){
  var t,e,n=r.value,o={
    module:d.get(n.from),port:n.fromPort||"outlet"},i={
    module:d.get(n.to),port:n.toPort||"inlet"};
    if(!o.module||!i.module)return 0;
    var m=o.module[o.port],h=i.module[i.port];
    if(Math.hypot(m.x-h.x,m.y-h.y,(m.z||0)-(h.z||0))<1e-6)return 0;
    var v=(null!==(t=f.get(o.module.id))&&void 0!==t?t:0)>=(null!==(e=f.get(i.module.id))&&void 0!==e?e:0),g=v?o:i,p=v?i:o,y=s(u,c.filter((function(t){
    return t!==n})),g),x=y.chain,I=y.lengths,z=y.total,M=g.module[g.port],b=p.module[p.port],w={
    x:b.x-M.x,y:b.y-M.y,z:(b.z||0)-(M.z||0)},k=new Set,P=0;
    x.forEach((function(t,e){
    var n,r=I[e],o=function(e){
      return 1-(P+("inlet"===t.entry?e:1-e)*r)/z},i=function(t,e){
      if(t&&!k.has(t)){
        k.add(t);
          var n=o(e);
          t.x+=w.x*n,t.y+=w.y*n,Number.isFinite(t.z)&&(t.z+=w.z*n)}},u=function(t){
      return t.forEach((function(e,n){
        return i(e,t.length>1?n/(t.length-1):0)}))},d=a(t.module.boundaries);
      try{
      for(d.s();
        !(n=d.n()).done;
        ){
        u(n.value)}}catch(t){
      d.e(t)}finally{
      d.f()}var f,c=a(l);
      try{
      for(c.s();
        !(f=c.n()).done;
        ){
        var s=f.value;
          s.moduleId===t.module.id&&(u(s.left),u(s.right),u(s.points))}}catch(t){
      c.e(t)}finally{
      c.f()}i(t.module.inlet,0),i(t.module.outlet,1),P+=r})),Object.assign(M,{
    x:b.x,y:b.y,z:b.z})};
  for(m.s();
  !(r=m.n()).done;
  )h()}catch(t){
m.e(t)}finally{
m.f()}return u}(t,{
modules:t.modules.map((function(t){
  return B.get(t.id)||t})),meshes:t.modules.flatMap((function(e){
  return Y.get(e.id)||t.meshes.filter((function(t){
    return t.moduleId===e.id}))}))})}(t)),M.get(t)}function k(t,e){
var n,r=new Map,o=a(e||[]);
  try{
  for(o.s();
    !(n=o.n()).done;
    ){
    var i=n.value;
      r.has(i.moduleId)||r.set(i.moduleId,[]),r.get(i.moduleId).push(i)}}catch(t){
  o.e(t)}finally{
  o.f()}var l,u=function(t,e){
  var n=(r.get(t)||[]).slice().sort((function(t,e){
    return t.laneIndex-e.laneIndex}));
    if(!n.length)return null;
    var a="inlet"===e?0:-1;
    return[n[0].left.at(a),n.at(-1).right.at(a)]},d=function(t,e){
  return Math.hypot(t.x-e.x,t.y-e.y,t.z-e.z)},f=function(t,e){
  if(!t||!e)return!1;
    var n=Math.max(d(t[0],e[0]),d(t[1],e[1])),r=Math.max(d(t[0],e[1]),d(t[1],e[0]));
    return Math.min(n,r)<.001},c=new Set,s=(t||[]).filter((function(t){
  var e;
    return"cliff"===(null===(e=t.databaseShape)||void 0===e?void 0:e.kind)})),m=a(s);
  try{
  var h=function(){
    for(var e=l.value,n=function(){
      var n=a[r],o=u(e.id,n);
        (t||[]).some((function(t){
        return t.id!==e.id&&(f(o,u(t.id,"inlet"))||f(o,u(t.id,"outlet")))}))&&c.add("".concat(e.id,":").concat(n))},r=0,a=["inlet","outlet"];
      r<a.length;
      r++)n()};
    for(m.s();
    !(l=m.n()).done;
    )h()}catch(t){
  m.e(t)}finally{
  m.f()}return c}var P=2,S=6;
function B(t,e){
for(var n=0,r=[t,e];
  n<r.length;
  n++)for(var o=r[n],i=0;
  i<o.length;
  i++){
  var l=o[i],u=o[(i+1)%o.length],d=u.y-l.y,f=l.x-u.x,c=Math.hypot(d,f);
    if(!(c<1e-9)){
    var s,m=1/0,h=-1/0,v=1/0,g=-1/0,p=a(t);
      try{
      for(p.s();
        !(s=p.n()).done;
        ){
        var y=s.value,x=(y.x*d+y.y*f)/c;
          x<m&&(m=x),x>h&&(h=x)}}catch(t){
      p.e(t)}finally{
      p.f()}var I,z=a(e);
      try{
      for(z.s();
        !(I=z.n()).done;
        ){
        var M=I.value,b=(M.x*d+M.y*f)/c;
          b<v&&(v=b),b>g&&(g=b)}}catch(t){
      z.e(t)}finally{
      z.f()}if(h<=v+1e-6||g<=m+1e-6)return!1}}return!0}function Y(t,e){
var o,i=new Set((e||[]).filter((function(t){
  return t.connected})).flatMap((function(t){
  return["".concat(t.from,"|").concat(t.to),"".concat(t.to,"|").concat(t.from)]}))),l=new Map,u=[],d=a(t);
  try{
  for(d.s();
    !(o=d.n()).done;
    )for(var f=o.value,c=1;
    c<f.left.length;
    c++){
    for(var s=[f.left[c-1],f.left[c],f.right[c],f.right[c-1]],m=1/0,h=-1/0,v=1/0,g=-1/0,p=0,y=0,x=s;
      y<x.length;
      y++){
      var I=x[y];
        I.x<m&&(m=I.x),I.x>h&&(h=I.x),I.y<v&&(v=I.y),I.y>g&&(g=I.y),p+=(I.z||0)/4}for(var z=u.push({
      moduleId:f.moduleId,points:s,minX:m,maxX:h,minY:v,maxY:g,z:p})-1,M=Math.floor(m/40);
      M<=Math.floor(h/40);
      M++)for(var b=Math.floor(v/40);
      b<=Math.floor(g/40);
      b++){
      var w=M+","+b;
        l.has(w)||l.set(w,[]),l.get(w).push(z)}}}catch(t){
  d.e(t)}finally{
  d.f()}var k,Y=new Map,X=new Set,A=a(l.values());
  try{
  for(A.s();
    !(k=A.n()).done;
    )for(var C=k.value,F=0;
    F<C.length;
    F++)for(var E=F+1;
    E<C.length;
    E++){
    var N=u[C[F]],L=u[C[E]];
      if(N.moduleId!==L.moduleId&&!i.has("".concat(N.moduleId,"|").concat(L.moduleId))&&!(Math.abs(N.z-L.z)<P||N.maxX<=L.minX||L.maxX<=N.minX||N.maxY<=L.minY||L.maxY<=N.minY)){
      var D=C[F]<C[E]?C[F]+":"+C[E]:C[E]+":"+C[F];
        if(!X.has(D)&&(X.add(D),B(N.points,L.points))){
        var Z=N.z>L.z?N:L,q=Z===N?L:N,j="".concat(Z.moduleId,"|").concat(q.moduleId);
          Y.has(j)||Y.set(j,[]),Y.get(j).push({
          minX:Math.min(N.minX,L.minX),maxX:Math.max(N.maxX,L.maxX),minY:Math.min(N.minY,L.minY),maxY:Math.max(N.maxY,L.maxY)})}}}}catch(t){
  A.e(t)}finally{
  A.f()}var O,T=[],R=a(Y);
  try{
  for(R.s();
    !(O=R.n()).done;
    ){
    var W,H=r(O.value,2),J=H[0],V=H[1],$=J.split("|"),_=r($,2),U=_[0],G=_[1],K=[],Q=a(V);
      try{
      var tt=function(){
        var t=W.value,e=K.find((function(e){
          return t.minX<=e.maxX+S&&e.minX<=t.maxX+S&&t.minY<=e.maxY+S&&e.minY<=t.maxY+S}));
          if(!e)return K.push(n({},t)),1;
        e.minX=Math.min(e.minX,t.minX),e.maxX=Math.max(e.maxX,t.maxX),e.minY=Math.min(e.minY,t.minY),e.maxY=Math.max(e.maxY,t.maxY)};
      for(Q.s();
      !(W=Q.n()).done;
      )tt()}catch(t){
    Q.e(t)}finally{
    Q.f()}for(var et=0,nt=K;
    et<nt.length;
    et++){
    var rt=nt[et];
      T.push({
      upper:U,lower:G,minX:rt.minX-S,maxX:rt.maxX+S,minY:rt.minY-S,maxY:rt.maxY+S})}}}catch(t){
R.e(t)}finally{
R.f()}return T}module.exports={
findCrossingZones:Y,buildTrackVisualScene:function(e,o){
  o=__req_2().resolveCatalog(o,e.lanes.length);
    var u,c=function(t,e){
    var r,o=new Map(e.modules.map((function(t){
      return[t.id,t]}))),i=new Map(e.modules.map((function(t){
      return[t.id,e.meshes.filter((function(e){
        return e.moduleId===t.id}))]}))),l=new Map(e.modules.map((function(t){
      return[t.id,[]]}))),u=a((t.connections||[]).filter((function(t){
      return t.connected})));
      try{
      for(u.s();
        !(r=u.n()).done;
        ){
        var d,f,c=r.value,s=c.fromPort||"outlet",m=c.toPort||"inlet";
          null===(d=l.get(c.from))||void 0===d||d.push({
          id:c.to,ownPort:s,otherPort:m}),null===(f=l.get(c.to))||void 0===f||f.push({
          id:c.from,ownPort:m,otherPort:s})}}catch(t){
      u.e(t)}finally{
      u.f()}var h,v=[],g=new Set,p=a(t.dropConnections||[]);
      try{
      for(p.s();
        !(h=p.n()).done;
        ){
        var y,x=h.value;
          l.get(x.from).push({
          id:x.to,ownPort:x.fromPort,otherPort:x.toPort,drop:!0}),g.add(x.to);
          var I="cliff"===(null===(y=o.get(x.to).databaseShape)||void 0===y?void 0:y.kind);
          v.push({
          id:I?x.to:x.from,port:I?x.toPort:x.fromPort})}}catch(t){
      p.e(t)}finally{
      p.f()}var z,M=a(g);
      try{
      for(M.s();
        !(z=M.n()).done;
        ){
        var b,w=z.value,k=a(l.get(w));
          try{
          for(k.s();
            !(b=k.n()).done;
            ){
            var P=b.value;
              g.add(P.id)}}catch(t){
          k.e(t)}finally{
          k.f()}}}catch(t){
      M.e(t)}finally{
      M.f()}var S,B=g.size?e.modules.slice().sort((function(t,e){
      return Number(g.has(t.id))-Number(g.has(e.id))})):e.modules,Y=new Set,X=a(B);
      try{
      for(X.s();
        !(S=X.n()).done;
        ){
        var A=S.value;
          if(!Y.has(A.id)){
          Y.add(A.id);
            for(var C=[A.id],F=0;
            F<C.length;
            F++){
            var E,N=o.get(C[F]),L=a(l.get(N.id)||[]);
              try{
              var D=function(){
                var t=E.value;
                  if(Y.has(t.id))return 0;
                  Y.add(t.id),C.push(t.id);
                  var e=o.get(t.id);
                  if(!t.drop&&(N.visualBank||N.visualFrame)||e.visualBank||e.visualFrame)return 0;
                  var r=N[t.ownPort],a=e[t.otherPort],l=r.heading;
                  if(t.drop&&(N.visualBank||N.visualFrame)){
                  var u=i.get(N.id),d="inlet"===t.ownPort?0:-1,f=u[0].left.at(d),c=u.at(-1).right.at(d);
                    l=180*Math.atan2(f.x-c.x,c.y-f.y)/Math.PI,Math.cos((l-r.heading)*Math.PI/180)<0&&(l+=180)}var s=(l+(t.ownPort===t.otherPort?180:0)-a.heading+540)%360-180,m=s*Math.PI/180,h=Math.cos(m),v=Math.sin(m),g=function(e){
                  var o=e.x-a.x,i=e.y-a.y;
                    return n(n({},e),{},{
                x:r.x+o*h-i*v,y:r.y+o*v+i*h,z:t.drop?e.z:r.z+(e.z-a.z)})};
              if(Math.hypot(r.x-a.x,r.y-a.y,t.drop?0:r.z-a.z)<1e-9&&Math.abs(s)<1e-9)return 0;
              var p=function(t){
              return n(n({},g(t)),{},{
            heading:t.heading+s})};
          o.set(e.id,n(n({},e),{},{
      pose:n(n({},g(e.pose)),{},{
    angle:e.pose.angle+s}),inlet:p(e.inlet),outlet:p(e.outlet),centerline:e.centerline.map(g),boundaries:e.boundaries.map((function(t){
    return t.map(g)}))})),i.set(e.id,i.get(e.id).map((function(t){
  return n(n({},t),{},{
left:t.left.map(g),right:t.right.map(g),points:t.points.map(g)})})))};
for(L.s();
!(E=L.n()).done;
)D()}catch(t){
L.e(t)}finally{
L.f()}}}}}catch(t){
X.e(t)}finally{
X.f()}return{
cliffCuts:v.map((function(t){
  var e=t.id,n=t.port;
    return o.get(e)[n]})),modules:e.modules.map((function(t){
  return o.get(t.id)})),meshes:e.modules.flatMap((function(t){
  return i.get(t.id)}))}}(e,w(e)),I=new Map(c.modules.map((function(t){
return[t.id,t]}))),M=new Set(e.unmodeledElevation||[]),b=e.modules.findIndex((function(t){
return M.has(t.id)})),P=new Set(e.modules.slice(0,b<0?void 0:b).map((function(t){
return t.id}))),S=c.meshes.filter((function(t){
return P.has(t.moduleId)})),B=S.flatMap((function(e){
return[].concat(t(e.left),t(e.right))})),X=B.length?B:[{
x:-40,y:-40,z:0},{
x:40,y:40,z:0}],A={
minX:1/0,maxX:-1/0,minY:1/0,maxY:-1/0,minZ:0,maxZ:0},C=a(X);
try{
for(C.s();
  !(u=C.n()).done;
  ){
  var F=u.value;
    F.x<A.minX&&(A.minX=F.x),F.x>A.maxX&&(A.maxX=F.x),F.y<A.minY&&(A.minY=F.y),F.y>A.maxY&&(A.maxY=F.y),F.z<A.minZ&&(A.minZ=F.z),F.z>A.maxZ&&(A.maxZ=F.z)}}catch(t){
C.e(t)}finally{
C.f()}var E,N={
minX:A.minX-22,maxX:A.maxX+22,minY:A.minY-22,maxY:A.maxY+22},L=[{
x:N.minX,y:N.minY,z:0},{
x:N.maxX,y:N.minY,z:0},{
x:N.maxX,y:N.maxY,z:0},{
x:N.minX,y:N.maxY,z:0}],D=[],Z=[],q=[],j=[],O=[],T=[],R=new Map,W=new Set((e.connections||[]).filter((function(t){
return t.connected})).flatMap((function(t){
return["".concat(t.from,":").concat(t.fromPort||"outlet"),"".concat(t.to,":").concat(t.toPort||"inlet")]}))),H=k(c.modules,S),J=Y(S,e.connections),V=a(S);
try{
var $=function(){
  var r=E.value,u=I.get(r.moduleId),d=o[u.catalogId];
    if(d.databaseShape){
    var f,c=d.databaseShape,s=c.lanes[r.laneIndex],m="rainbow-changer"===c.key&&3===c.lanes.length&&0===r.laneIndex;
      "start"!==c.key||R.has(u.id)||R.set(u.id,i(u).pieces);
      var g=v(u.catalogId)?c.color:null,x=m?1:0,z=__req_4(),M=z.surfaceColor,b=z.mix,w=r.wallHeight,k=Number(null===(f=d.physical)||void 0===f?void 0:f.unitsPerMm)||1,P=(Number(c.shellThickness)||5)*k,S=h(u.catalogId)?-P:(u.visualBank?u.visualBank.baseZ:u.inlet.z-(Number(c.originZ)||0)*k)-P,B="ramp-half"===u.catalogId||"spiral"===c.kind,Y=function(t){
      return n(n({},t),{},{
    z:c.intentionalClearance||u.visualBank||B?t.z-P:S})},X=function(t,e,a){
  var o,i=u.visualSeamBank&&(0===a?u.visualSeamBank.inlet:a===s.left.length-1?u.visualSeamBank.outlet:null);
    if(u.visualBank||i){
    var l=i||u.visualBank,d=l.heading,f=l.bank,c=l.frame,m={
      x:-Math.cos(d)*Math.sin(f)*w,y:-Math.sin(d)*Math.sin(f)*w,z:Math.cos(f)*w},v=c?y(m,c):m;
      return n(n({},t),{},{
  x:t.x+v.x,y:t.y+v.y,z:t.z+v.z})}if(h(u.catalogId)){
var g=r.left[Math.max(0,a-1)],x=r.left[Math.min(r.left.length-1,a+1)],I={
  x:r.right[a].x-r.left[a].x,y:r.right[a].y-r.left[a].y,z:r.right[a].z-r.left[a].z},z=p({
  x:x.x-g.x,y:x.y-g.y,z:x.z-g.z},I),M=Math.hypot(z.x,z.y,z.z);
  return n(n({},t),{},{
x:t.x+z.x/M*w,y:t.y+z.y/M*w,z:t.z+z.z/M*w})}var b=u.pose.angle*Math.PI/180,k=(e.nx||0)*w,P={
x:k*Math.cos(b),y:k*Math.sin(b),z:(null!==(o=e.nz)&&void 0!==o?o:1)*w},S=u.visualFrame?y(P,u.visualFrame):P;
return n(n({},t),{},{
x:t.x+S.x,y:t.y+S.y,z:t.z+S.z})},A="straight"===c.kind&&"start"!==c.key&&[r.left,r.right].every((function(t){
return t.every((function(e){
  return Math.abs(e.z-t[0].z)<1e-9}))})),C=r.left.length-1,F=null;
if(A){
for(var N=J.filter((function(t){
  return t.upper===r.moduleId||t.lower===r.moduleId})),L=1/0,j=-1/0,O=function(){
  var t=[r.left[T-1],r.left[T],r.right[T],r.right[T-1]];
    N.some((function(e){
    return t.some((function(t){
      return function(t,e){
        return t.x>=e.minX&&t.x<=e.maxX&&t.y>=e.minY&&t.y<=e.maxY}(t,e)}))}))&&(L=Math.min(L,T-1),j=Math.max(j,T))},T=1;
  T<=C&&N.length;
  T++)O();
  F=L<=j?t(new Set([0,L].concat(t(Array.from({
  length:j-L+1},(function(t,e){
  return L+e}))),[C]))):[0,C]}for(var H=F||Array.from({
length:C+1},(function(t,e){
return e})),V=1;
V<H.length;
V++){
var $=H[V-1],_=H[V],U=0===$&&!W.has("".concat(r.moduleId,":inlet")),G=_===r.left.length-1&&!W.has("".concat(r.moduleId,":outlet")),K=[!0,G,!0,U],Q=[U,!0,G,!0],tt=[r.left[$],r.left[_],r.right[_],r.right[$]],et=(z.projectHeightColor&&u.visualBank&&/^bank-(?:straight|curve)-(?:20|30|45|60)$/.test(u.catalogId)?(tt[0].z+tt[1].z+tt[2].z+tt[3].z)/4/.12-Math.max(0,u.inlet.z/.12-c.originZ):(s.left[$].z+s.left[_].z+s.right[_].z+s.right[$].z)/4/.12+c.originZ),nt="rainbow-changer"===c.key&&3===c.lanes.length?0===r.laneIndex?"#FFBF00":"#F7F6F2":z.projectHeightColor?z.projectHeightColor(et+Math.max(0,u.inlet.z/.12-c.originZ),c,et,(_-.5)/(r.left.length-1)):M(c,et,(_-.5)/(r.left.length-1));
  if(D.push({
  type:"road",moduleId:r.moduleId,laneIndex:r.laneIndex,points:tt,color:"start"===c.key?"#F7F6F2":nt,paintLayer:x,strokeEdges:K}),"start"===c.key){
  var rt,at=a(R.get(u.id));
    try{
    for(at.s();
      !(rt=at.n()).done;
      ){
      var ot=rt.value,it=l(tt,ot);
        it.length&&D.push({
        type:"road-paint",moduleId:r.moduleId,laneIndex:r.laneIndex,points:it,color:nt,paintLayer:"start"===c.key?1:x,strokeEdges:it.map((function(){
          return!1}))})}}catch(t){
    at.e(t)}finally{
    at.f()}}c.closedMesh&&D.push({
  type:"underside",moduleId:r.moduleId,laneIndex:r.laneIndex,paintLayer:x,points:[Y(r.left[$]),Y(r.right[$]),Y(r.right[_]),Y(r.left[_])],color:"#AEB8BA",strokeEdges:Q});
  for(var lt=function(){
  var t=dt[ut];
    if("cliff"===c.kind&&!(0===r.laneIndex&&t===r.left||r.laneIndex===e.lanes.length-1&&t===r.right))return 1;
    var a=t===r.left?s.left:s.right;
    if(D.push({
    type:"wall",moduleId:r.moduleId,laneIndex:r.laneIndex,wallSide:t===r.left?"left":"right",paintLayer:x,points:[t[$],t[_],X(t[_],a[_],_),X(t[$],a[$],$)],color:"start"===c.key?"#F7F6F2":m?"#9B790D":g||(c.heightColor&&!h(u.catalogId)?b(nt,"#D1D5D5",.35):"#D1D5D5"),strokeEdges:K}),0===r.laneIndex&&t===r.left||r.laneIndex===e.lanes.length-1&&t===r.right){
    var o=["crossover","rainbow","loop"].includes(c.kind),i=function(t){
      return c.closedMesh?Y(t):n(n({},t),{},{
    z:h(u.catalogId)?S:!o&&c.peak>0?u.inlet.z-.12*c.originZ-.6:t.z-.6})};
  D.push({
  type:"base",moduleId:r.moduleId,laneIndex:r.laneIndex,wallSide:t===r.left?"left":"right",paintLayer:x,points:[t[$],t[_],i(t[_]),i(t[$])],color:"#CBD1D0",strokeEdges:K})}},ut=0,dt=[r.left,r.right];
ut<dt.length;
ut++)lt()}var ft,ct=[r.left,r.right].filter((function(t,n){
return"cliff"!==c.kind||5!==e.lanes.length||(0===n?0===r.laneIndex:4===r.laneIndex)})),st=J.some((function(t){
return t.upper===r.moduleId||t.lower===r.moduleId}))?4:0,mt=a(ct);
try{
var ht=function(){
  var t=ft.value;
    Z.push({
    type:"rail",moduleId:r.moduleId,paintLayer:"start"===c.key?2:x,depthBias:st,color:m?"#D7A700":"#ffffff",points:t.map((function(e,n){
      return X(e,(t===r.left?s.left:s.right)[n],n)}))})};
  for(mt.s();
  !(ft=mt.n()).done;
  )ht()}catch(t){
mt.e(t)}finally{
mt.f()}if(["crossover","rainbow"].includes(c.kind)&&r.laneIndex===e.lanes.length-1)for(var vt=0,gt=[.22,.78];
vt<gt.length;
vt++){
var pt=gt[vt],yt=r.left[Math.round(pt*(r.left.length-1))];
  yt.z>3&&q.push({
  moduleId:r.moduleId,from:{
    x:yt.x,y:yt.y,z:0},to:yt,visualOnly:!0})}return 1}for(var xt="ramp"===d.family&&"unmodeled"!==d.elevationStatus,It=Boolean(d.physical),zt=xt?It?"#e9bf4b":"#efce72":"#e5e9e9",Mt=r.wallHeight,bt=1;
bt<r.left.length;
bt++){
var wt=1===bt&&!W.has("".concat(r.moduleId,":inlet")),kt=[!0,bt===r.left.length-1&&!W.has("".concat(r.moduleId,":outlet")),!0,wt],Pt=[r.left[bt-1],r.left[bt],r.right[bt],r.right[bt-1]];
  D.push({
  type:"road",moduleId:r.moduleId,laneIndex:r.laneIndex,points:Pt,color:zt,strokeEdges:kt});
  for(var St=0,Bt=[r.left,r.right];
  St<Bt.length;
  St++){
  var Yt=Bt[St];
    Yt===r.right&&r.laneIndex!==e.lanes.length-1||D.push({
    type:"wall",moduleId:r.moduleId,laneIndex:r.laneIndex,wallSide:Yt===r.left?"left":"right",points:[Yt[bt-1],Yt[bt],n(n({},Yt[bt]),{},{
  z:Yt[bt].z+Mt}),n(n({},Yt[bt-1]),{},{
z:Yt[bt-1].z+Mt})],color:Yt===r.left?"#aeb8b9":"#8f9c9f",strokeEdges:kt})}}if(Z.push({
type:"rail",moduleId:r.moduleId,points:r.left.map((function(t){
  return n(n({},t),{},{
z:t.z+Mt})}))}),r.laneIndex===e.lanes.length-1&&Z.push({
type:"rail",moduleId:r.moduleId,points:r.right.map((function(t){
  return n(n({},t),{},{
z:t.z+Mt})}))}),0===r.laneIndex&&It)for(var Xt=Math.floor(r.points.length/2),At=[Math.floor(Xt/2),Xt,Math.floor((Xt+r.points.length-1)/2)],Ct=0,Ft=t(new Set(At));
Ct<Ft.length;
Ct++){
var Et=Ft[Ct],Nt=r.left[Et];
  Nt&&Nt.z>3&&q.push({
  moduleId:r.moduleId,from:{
    x:Nt.x,y:Nt.y,z:0},to:{
    x:Nt.x,y:Nt.y,z:Nt.z},visualOnly:!0})}};
for(V.s();
!(E=V.n()).done;
)$()}catch(t){
V.e(t)}finally{
V.f()}var _,U=function(t,e){
return Math.hypot(t.x-e.x,t.y-e.y,(t.z||0)-(e.z||0))},G=function(e,n){
for(var r=new Map,a=0,o=D;
  a<o.length;
  a++){
  var i=o[a];
    if("wall"===i.type&&i.moduleId===e){
    var l="".concat(i.laneIndex,":").concat(i.wallSide);
      r.has(l)||r.set(l,[]),r.get(l).push(i)}}var u="inlet"===n?0:1,d="inlet"===n?3:2;
  return t(r.values()).map((function(t){
  var e="inlet"===n?t[0]:t.at(-1);
    return{
    face:e,bottom:e.points[u],top:e.points[d],topIndex:d}}))},K=a(e.connections.filter((function(t){
return t.connected})));
try{
var Q=function(){
  var t,e=_.value,n=e.fromPort||"outlet",r=e.toPort||"inlet",o=G(e.from,n),i=G(e.to,r),l=new Set,u=a(o);
    try{
    var d=function(){
      var e=t.value;
        if(l.has(e))return 0;
        var u=o.filter((function(t){
        return U(t.bottom,e.bottom)<.001})),d=i.filter((function(t){
        return U(t.bottom,e.bottom)<.001}));
        if(u.forEach((function(t){
        return l.add(t)})),!d.length)return 0;
        var f,c=u.concat(d),s={
        x:c.reduce((function(t,e){
          return t+e.top.x}),0)/c.length,y:c.reduce((function(t,e){
          return t+e.top.y}),0)/c.length,z:c.reduce((function(t,e){
          return t+e.top.z}),0)/c.length},m=a(c);
        try{
        var h=function(){
          var t=f.value;
            t.face.points[t.topIndex]=s;
            var e,o=u.includes(t)?n:r,i=a(Z.filter((function(e){
            return"rail"===e.type&&e.moduleId===t.face.moduleId})));
            try{
            for(i.s();
              !(e=i.n()).done;
              ){
              var l=e.value,d="inlet"===o?0:l.points.length-1;
                U(l.points[d],t.top)<.001&&(l.points[d]=s)}}catch(t){
            i.e(t)}finally{
            i.f()}};
          for(m.s();
          !(f=m.n()).done;
          )h()}catch(t){
        m.e(t)}finally{
        m.f()}};
      for(u.s();
      !(t=u.n()).done;
      )d()}catch(t){
    u.e(t)}finally{
    u.f()}};
  for(K.s();
  !(_=K.n()).done;
  )Q()}catch(t){
K.e(t)}finally{
K.f()}for(var tt=function(t){
return{
  x:(t[0].x+t[1].x)/2,y:(t[0].y+t[1].y)/2,z:((t[0].z||0)+(t[1].z||0))/2}},et=function(t,e){
return"underside"===t?"inlet"===e?[[0,1],[3,2]]:[[3,2],[0,1]]:"inlet"===e?[[0,3],[1,2]]:[[1,2],[0,3]]},nt=function(t,e){
var n=et(t.type,e);
  return r(n,1)[0].map((function(e){
  return t.points[e]}))},rt=function(t,e){
var n=et(t.type,e),a=r(n,2),o=a[0],i=a[1];
  return o.map((function(e,n){
  var r=t.points[e],a=t.points[i[n]],o=U(r,a),l=o?Math.min(.75,.35*o)/o:0;
    return{
    x:r.x+(a.x-r.x)*l,y:r.y+(a.y-r.y)*l,z:(r.z||0)+((a.z||0)-(r.z||0))*l}}))},at=new Map,ot=0,it=D;
ot<it.length;
ot++){
var lt,ut=it[ot],dt="".concat(ut.moduleId,":").concat(ut.type);
  at.has(dt)||at.set(dt,new Map);
  var ft=at.get(dt),ct="".concat(null!==(lt=ut.laneIndex)&&void 0!==lt?lt:"",":").concat(ut.wallSide||""),st=ft.get(ct);
  st?st[1]=ut:ft.set(ct,[ut,ut])}var mt,ht=function(e,n,r){
var a,i,l,u,d=at.get("".concat(e,":").concat(n))||new Map,f=null===(a=I.get(e))||void 0===a?void 0:a[r],c=((null==f?void 0:f.heading)||0)*Math.PI/180,s=Math.cos(c),m=Math.sin(c),h="single-side-jump"===(null===(i=o[null===(u=I.get(e))||void 0===u?void 0:u.catalogId])||void 0===i||null===(l=i.databaseShape)||void 0===l?void 0:l.kind)&&"outlet"===r;
  return t(d.values()).map((function(t){
  return"inlet"===r?t[0]:t.at(-1)})).filter((function(t){
  if(!t||!f)return!1;
    if(!h)return!0;
    var e=tt(nt(t,r));
    return Math.abs((e.x-f.x)*s+(e.y-f.y)*m)<.001}))},vt=function(t,e,n,r){
var o,i=[t.from,t.to].some((function(t){
  var e,n;
    return"single-side-jump"===(null===(e=I.get(t))||void 0===e||null===(n=e.databaseShape)||void 0===n?void 0:n.kind)})),l=ht(t.from,e,t.fromPort||"outlet"),u=ht(t.to,e,t.toPort||"inlet").slice(),d=a(l);
  try{
  for(d.s();
    !(o=d.n()).done;
    ){
    var f=o.value;
      if(!u.length)break;
      for(var c=tt(nt(f,t.fromPort||"outlet")),s=0,m=1;
      m<u.length;
      m++)U(c,tt(nt(u[m],t.toPort||"inlet")))<U(c,tt(nt(u[s],t.toPort||"inlet")))&&(s=m);
      if(!(i&&U(c,tt(nt(u[s],t.toPort||"inlet")))>1)){
      var h=u.splice(s,1)[0];
        if("base"===e||"underside"===e){
        var v=nt(f,t.fromPort||"outlet"),g=nt(h,t.toPort||"inlet");
          if(Math.min(Math.max(U(v[0],g[0]),U(v[1],g[1])),Math.max(U(v[0],g[1]),U(v[1],g[0])))>1)continue}var p=rt(f,t.fromPort||"outlet"),y=rt(h,t.toPort||"inlet");
        U(p[0],y[1])+U(p[1],y[0])<U(p[0],y[0])+U(p[1],y[1])&&(y=[y[1],y[0]]),D.push({
        type:n,moduleId:t.to,fromModuleId:t.from,toModuleId:t.to,laneIndex:h.laneIndex,wallSide:h.wallSide,paintLayer:r,points:[p[0],y[0],y[1],p[1]],color:h.color,strokeEdges:[!1,!1,!1,!1]})}}}catch(t){
  d.e(t)}finally{
  d.f()}},gt=a(e.connections||[]);
try{
for(gt.s();
  !(mt=gt.n()).done;
  ){
  var pt=mt.value;
    pt.connected&&(vt(pt,"road","seam-cover",2),vt(pt,"underside","seam-underside-cover",2),vt(pt,"base","seam-base-cover",3),vt(pt,"wall","seam-wall-cover",4))}}catch(t){
gt.e(t)}finally{
gt.f()}var yt,xt=a(c.modules);
try{
var It=function(){
  var t,e=yt.value;
    if(!P.has(e.id))return 0;
    var i=o[e.catalogId],l=i.databaseShape;
    if(!l||!l.closedMesh&&"cliff"!==l.kind&&!i.label.includes("马鞍"))return 0;
    for(var u=Number(null===(t=i.physical)||void 0===t?void 0:t.unitsPerMm)||1,d=(Number(l.shellThickness)||5)*u,f=h(e.catalogId)?-d:(e.visualBank?e.visualBank.baseZ:e.inlet.z-(Number(l.originZ)||0)*u)-d,c=function(t){
    return n(n({},t),{},{
  z:l.intentionalClearance||e.visualBank?t.z-d:f})},s="cliff"===l.kind||"single-side-jump"===l.kind?S.filter((function(t){
return t.moduleId===e.id})).sort((function(t,e){
return t.laneIndex-e.laneIndex})):null,m=0,v=[["inlet",0],["outlet",-1]];
m<v.length;
m++){
var g,p,y=r(v[m],2),x=y[0],I=y[1];
  if(!W.has("".concat(e.id,":").concat(x))&&!H.has("".concat(e.id,":").concat(x)))if("single-side-jump"!==l.kind||"outlet"!==x){
  var z=(null==s||null===(g=s[0])||void 0===g?void 0:g.left.at(I))||e.boundaries[0].at(I),M=(null==s||null===(p=s.at(-1))||void 0===p?void 0:p.right.at(I))||e.boundaries.at(-1).at(I);
    D.push({
    type:"end-cap",moduleId:e.id,portName:x,points:[z,M,c(M),c(z)],color:"#9AA5A8"})}else{
  var b,w=e.outlet.heading*Math.PI/180,k={
    x:Math.cos(w),y:Math.sin(w)},B=a(S.filter((function(t){
    return t.moduleId===e.id})));
    try{
    for(B.s();
      !(b=B.n()).done;
      ){
      var Y=b.value,X=Y.left.at(-1),A=Y.right.at(-1),C={
        x:(X.x+A.x)/2,y:(X.y+A.y)/2},F=(C.x-e.outlet.x)*k.x+(C.y-e.outlet.y)*k.y;
        Math.abs(F)>.001||D.push({
        type:"end-cap",moduleId:e.id,portName:x,laneIndex:Y.laneIndex,points:[X,A,c(A),c(X)],color:"#9AA5A8"})}}catch(t){
    B.e(t)}finally{
    B.f()}}}};
for(xt.s();
!(yt=xt.n()).done;
)It()}catch(t){
xt.e(t)}finally{
xt.f()}var zt,Mt=a(c.modules);
try{
var bt=function(){
  var t,e=zt.value;
    if(!P.has(e.id))return 0;
    var n=o[e.catalogId];
    if("ramp"!==n.family)return 0;
    var r=S.filter((function(t){
    return t.moduleId===e.id})),a=null===(t=r[Math.floor(r.length/2)])||void 0===t?void 0:t.points;
    null!=a&&a.length&&j.push({
    moduleId:e.id,text:n.label.replace(/^JCJC\s*/,""),point:a[Math.floor(a.length/2)]})};
  for(Mt.s();
  !(zt=Mt.n()).done;
  )bt()}catch(t){
Mt.e(t)}finally{
Mt.f()}var wt,kt=a(c.modules);
try{
var Pt=function(){
  var t=wt.value;
    if(!f[t.catalogId]||!P.has(t.id))return 1;
    var e,r=S.filter((function(e){
    return e.moduleId===t.id})).sort((function(t,e){
    return t.laneIndex-e.laneIndex})),o=a(d(t.catalogId,r,"3d"));
    try{
    for(o.s();
      !(e=o.n()).done;
      ){
      var i=e.value;
        T.push(n(n({},i),{},{
    moduleId:t.id}))}}catch(t){
o.e(t)}finally{
o.f()}};
for(kt.s();
!(wt=kt.n()).done;
)Pt()}catch(t){
kt.e(t)}finally{
kt.f()}var St,Bt=new Set(x(e,o).map((function(t){
return t.id}))),Yt=a(c.modules);
try{
var Xt=function(){
  var t,n=St.value;
    if(!P.has(n.id))return 0;
    if(!Bt.has(n.id))return 0;
    var r=S.filter((function(t){
    return t.moduleId===n.id})),a=null===(t=r[Math.floor(r.length/2)])||void 0===t?void 0:t.points;
    null!=a&&a.length&&O.push({
    moduleId:n.id,text:z(e,n,o),point:a[Math.floor(a.length/2)]})};
  for(Yt.s();
  !(St=Yt.n()).done;
  )Xt()}catch(t){
Yt.e(t)}finally{
Yt.f()}var At,Ct=e.modules.find((function(t){
var e,n;
  return null===(e=o[t.catalogId])||void 0===e||null===(n=e.databaseShape)||void 0===n?void 0:n.rainbowRoundedTiltDeg})),Ft=e.modules.find((function(t){
return g(t.catalogId)})),Et=e.modules.find((function(t){
return/^bank-straight-(20|30|45|60)$/.test(t.catalogId)})),Nt=s(null==Ft?void 0:Ft.catalogId),Lt=(null==Et?void 0:Et.catalogId)==="bank-straight-".concat(Nt)?Et:e.modules.find((function(t){
return[3,5].some((function(e){
  return t.catalogId===m(Nt,e)}))})),Dt=2===e.modules.length&&Ft&&Lt&&e.connections.find((function(t){
return t.connected&&[t.from,t.to].includes(Ft.id)&&[t.from,t.to].includes(Lt.id)})),Zt=Dt&&(Dt.from===Ft.id?Dt.fromPort||"outlet":Dt.toPort||"inlet"),qt=Zt&&Ft[Zt],jt=Zt&&Ft["inlet"===Zt?"outlet":"inlet"],Ot=Lt?Lt.pose.angle*Math.PI/180:0,Tt=qt&&jt&&(jt.x-qt.x)*-Math.sin(Ot)+(jt.y-qt.y)*Math.cos(Ot)<-1e-6,Rt=null!=Lt&&Lt.catalogId.startsWith("bank-straight-")?Math.PI/6:.42*-Math.PI,Wt=Tt?Math.PI-2*Ot-Rt:null,Ht=a(e.connections||[]);
try{
for(Ht.s();
  !(At=Ht.n()).done;
  ){
  var Jt=At.value;
    if(Jt.connected){
    var Vt,$t="inlet"===(Jt.toPort||"inlet"),_t=a(S);
      try{
      for(_t.s();
        !(Vt=_t.n()).done;
        ){
        var Ut,Gt=Vt.value;
          if(Gt.moduleId===Jt.to&&null!==(Ut=Gt.left)&&void 0!==Ut&&Ut.length){
          var Kt=Gt.left.at($t?0:-1),Qt=Gt.right.at($t?0:-1);
            Z.push({
            type:"seam",moduleId:Gt.moduleId,color:"#C6C3BD",paintLayer:2,depthBias:1,points:[n(n({},Kt),{},{
          z:(Kt.z||0)+.05}),n(n({},Qt),{},{
      z:(Qt.z||0)+.05})]})}}}catch(t){
_t.e(t)}finally{
_t.f()}}}}catch(t){
Ht.e(t)}finally{
Ht.f()}var te,ee=t(c.cliffCuts||[]),ne=t(I.values()),re=a(ne);
try{
for(re.s();
  !(te=re.n()).done;
  ){
  var ae,oe=te.value;
    P.has(oe.id)&&"cliff"===(null===(ae=oe.databaseShape)||void 0===ae?void 0:ae.kind)&&ee.push(oe.inlet,oe.outlet)}}catch(t){
re.e(t)}finally{
re.f()}var ie,le=new Set,ue=a(ee);
try{
for(ue.s();
  !(ie=ue.n()).done;
  ){
  var de=ie.value;
    if(de){
    var fe,ce=a(ne);
      try{
      var se=function(){
        var t=fe.value;
          if(!P.has(t.id))return 1;
          for(var e=0,r=["inlet","outlet"];
          e<r.length;
          e++){
          var a=r[e],o=t[a];
            if(o&&!(Math.hypot(o.x-de.x,o.y-de.y)>=.01)&&o.z>de.z+1&&!le.has("".concat(t.id,":").concat(a))){
            le.add("".concat(t.id,":").concat(a));
              var i=S.filter((function(e){
              return e.moduleId===t.id})).sort((function(t,e){
              return t.laneIndex-e.laneIndex}));
              if(i.length){
              var l="inlet"===a?0:-1,u=i[0].left.at(l),d=i.at(-1).right.at(l),f=[n({},u),n({},d)];
            D.push({
            type:"drop-face",moduleId:t.id,points:[].concat(f,[n(n({},d),{},{
          z:de.z}),n(n({},u),{},{
      z:de.z})]),color:"rgba(201,71,76,0.55)",paintLayer:0,strokeEdges:[!0,!0,!0,!0]}),Z.push({
    type:"rail",moduleId:t.id,color:"#F08A8E",points:f,depthBias:.5})}}}};
for(ce.s();
!(fe=ce.n()).done;
)se()}catch(t){
ce.e(t)}finally{
ce.f()}}}}catch(t){
ue.e(t)}finally{
ue.f()}return{
bounds:N,ground:L,extents:A,faces:D,lines:Z,supports:q,labels:j,difficultyLabels:O,roadPrints:T,cliffCuts:c.cliffCuts,crossings:J,moduleCount:e.modules.length,previewYaw:null!=Wt?Wt:Ct&&1===e.modules.length?-70*Math.PI/180+Ct.pose.angle*Math.PI/180:e.modules.some((function(t){
  return g(t.catalogId)}))?e.modules.some((function(t){
  return/^bank-straight-(20|30|45|60)$/.test(t.catalogId)}))?Math.PI/6:.42*-Math.PI:void 0,unknownModuleIds:t(M),hiddenAfterUnknownIds:b<0?[]:e.modules.slice(b+1).map((function(t){
  return t.id})),visualSupportsOnly:!0}},difficultyLabelModules:x,difficultyLabelText:z,groundedAngleSlopeIssues:function(e){
return b.has(e)||b.set(e,function(e){
  var n=(e.modules||[]).filter((function(t){
    return h(t.catalogId)}));
    if(!n.length)return[];
    var r,o=e.modules.some((function(t){
    return v(t.catalogId)}))?w(e):{
    modules:e.modules,meshes:e.meshes},i=n.flatMap((function(e){
    var n=o.meshes.filter((function(t){
      return t.moduleId===e.id})).flatMap((function(e){
      return[].concat(t(e.left),t(e.right))}));
      return n.length&&n.every((function(t){
      return Number.isFinite(t.z)&&t.z>=-.001}))?[]:[{
      code:"slope-grounding",moduleIds:[e.id]}]})),l=new Map(e.modules.map((function(t){
    return[t.id,t]}))),u=new Set,d=[],f=a(e.connections.filter((function(t){
    return t.connected})));
    try{
    for(f.s();
      !(r=f.n()).done;
      ){
      var c=r.value,s=l.get(c.from),m=l.get(c.to);
        h(null==s?void 0:s.catalogId)&&v(null==m?void 0:m.catalogId)&&d.push(m.id),h(null==m?void 0:m.catalogId)&&v(null==s?void 0:s.catalogId)&&d.push(s.id)}}catch(t){
    f.e(t)}finally{
    f.f()}for(var g=function(){
    var t=d[p];
      if(u.has(t))return 1;
      u.add(t);
      var n,r=a(e.connections.filter((function(e){
      return e.connected&&[e.from,e.to].includes(t)})));
      try{
      for(r.s();
        !(n=r.n()).done;
        ){
        var o,i=n.value,f=i.from===t?i.to:i.from;
          v(null===(o=l.get(f))||void 0===o?void 0:o.catalogId)&&!u.has(f)&&d.push(f)}}catch(t){
      r.e(t)}finally{
      r.f()}},p=0;
    p<d.length;
    p++)g();
    var y,x=a(u);
    try{
    var I=function(){
      var e=y.value;
        o.meshes.filter((function(t){
        return t.moduleId===e})).flatMap((function(e){
        return[].concat(t(e.left),t(e.right))})).some((function(t){
        return!Number.isFinite(t.z)||t.z<-.001}))&&i.push({
        code:"slope-grounding",moduleIds:[e]})};
      for(x.s();
      !(y=x.n()).done;
      )I()}catch(t){
    x.e(t)}finally{
    x.f()}return i}(e)),b.get(e)},bankedCurveVisuals:w,findVisuallyJoinedCliffPorts:k};

export default module.exports;
