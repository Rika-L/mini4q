/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-geometry.js
import * as _babel from "./babel-helpers";
import * as _ns_track_module_catalog from "./track-module-catalog.js";
const __req_0 = () => _ns_track_module_catalog.default;
import * as _ns_track_database_runtime from "./track-database-runtime.js";
const __req_1 = () => _ns_track_database_runtime.default;
import * as _ns_track_scene from "./track-scene.js";
const __req_2 = () => _ns_track_scene.default;
const module = { exports: {} };
const exports = module.exports;

"use strict";
  _babel.Arrayincludes;
  var t=_babel.slicedToArray,e=_babel.toConsumableArray,n=_babel.createForOfIteratorHelper,r=_babel.objectSpread2,o=__req_0(),a=o.TRACK_MODULE_CATALOG,i=o.isTrackModuleDefinition,u=14,l=1,c=2;
  function d(t){
  return t*Math.PI/180}function s(t,e){
  var n=d(e);
    return{
    x:t.x*Math.cos(n)-t.y*Math.sin(n),y:t.x*Math.sin(n)+t.y*Math.cos(n)}}function m(t,e){
  return Math.hypot(t.x-e.x,t.y-e.y)}function h(t,e){
  return Math.abs((t-e+540)%360-180)}function f(t,e,n){
  var r=s(t,n);
    return{
    x:e.x+r.x,y:e.y+r.y}}function p(t,e,n,r){
  return t.map((function(o,a){
    if(0===a||a===t.length-1){
      var i=d(0===a?n:r);
        return{
        x:o.x-Math.sin(i)*e,y:o.y+Math.cos(i)*e}}var u=t[Math.max(0,a-1)],l=t[Math.min(t.length-1,a+1)],c=l.x-u.x,s=l.y-u.y,m=Math.hypot(c,s)||1;
      return{
      x:o.x-s/m*e,y:o.y+c/m*e}}))}function g(t,e,n){
  var r=n.x-e.x,o=n.y-e.y,a=r*r+o*o,i=a?Math.max(0,Math.min(1,((t.x-e.x)*r+(t.y-e.y)*o)/a)):0;
    return m(t,{
    x:e.x+r*i,y:e.y+o*i})}function v(t,e,n){
  return(e.x-t.x)*(n.y-t.y)-(e.y-t.y)*(n.x-t.x)}function y(t,e,n,r){
  return v(t,e,n)*v(t,e,r)<0&&v(n,r,t)*v(n,r,e)<0}function M(t){
  if(t&&t.aabb&&[t.aabb.minX,t.aabb.minY,t.aabb.maxX,t.aabb.maxY].every(Number.isFinite))return r({},t.aabb);
  var e=t&&Array.isArray(t.boundaries)?t.boundaries.flat():[];
  return e.length?e.reduce((function(t,e){
  return{
    minX:Math.min(t.minX,e.x),minY:Math.min(t.minY,e.y),maxX:Math.max(t.maxX,e.x),maxY:Math.max(t.maxY,e.y)}}),{
  minX:1/0,minY:1/0,maxX:-1/0,maxY:-1/0}):null}function x(t,e){
return Boolean(t&&e&&t.minX<e.maxX&&t.maxX>e.minX&&t.minY<e.maxY&&t.maxY>e.minY)}var b=new Map,I=5e4,P=new WeakMap;
function z(t){
if(P.has(t))return P.get(t);
  var e,r=0,o=0,a=n(t.boundaries||[]);
  try{
  for(a.s();
    !(e=a.n()).done;
    ){
    var i,u=e.value,l=n(u);
      try{
      for(l.s();
        !(i=l.n()).done;
        ){
        var c=i.value;
          r=(31*r+7*Math.round(1e3*c.x)+13*Math.round(1e3*c.y))%2147483647,o++}}catch(t){
      l.e(t)}finally{
      l.f()}}}catch(t){
  a.e(t)}finally{
  a.f()}var d,s=n(t.centerline||[]);
  try{
  for(s.s();
    !(d=s.n()).done;
    ){
    var m=d.value;
      r=(31*r+3*Math.round(1e3*m.x)+5*Math.round(1e3*m.y))%2147483647}}catch(t){
  s.e(t)}finally{
  s.f()}var h="".concat(t.catalogId,":").concat(o,":").concat(r);
  return P.set(t,h),h}function k(t,n){
if(!x(M(t),M(n)))return!1;
  var r=z(t),o=z(n),a=r<o?"".concat(r,"|").concat(o):"".concat(o,"|").concat(r);
  if(b.has(a))return b.get(a);
  b.size>=I&&b.clear();
  var i=function(t,n){
  if(!x(M(t),M(n)))return!1;
    for(var r=function(t){
    return[].concat(e(t.boundaries[0]),e(t.boundaries.at(-1).slice().reverse()))},o=r(t),a=r(n),i=function(t,e){
    for(var n=!1,r=0,o=e.length-1;
      r<e.length;
      o=r++){
      if(g(t,e[r],e[o])<1e-6)return!1;
        e[r].y>t.y!=e[o].y>t.y&&t.x<(e[o].x-e[r].x)*(t.y-e[r].y)/(e[o].y-e[r].y)+e[r].x&&(n=!n)}return n},u=0;
    u<o.length;
    u++)for(var l=0;
    l<a.length;
    l++)if(y(o[u],o[(u+1)%o.length],a[l],a[(l+1)%a.length]))return!0;
    var c=function(t){
    return t.centerline.slice(1).map((function(e,n){
      return{
        x:(e.x+t.centerline[n].x)/2,y:(e.y+t.centerline[n].y)/2}}))};
    return[].concat(e(o),e(c(t))).some((function(t){
    return i(t,a)}))||[].concat(e(a),e(c(n))).some((function(t){
    return i(t,o)}))}(t,n);
  return b.set(a,i),i}function w(t){
for(var e=0,n=0;
  n<t.length;
  n++){
  var r=t[(n+1)%t.length];
    e+=t[n].x*r.y-r.x*t[n].y}return e/2}function C(t,e,n,o){
var a=e.x-t.x,i=e.y-t.y,u=o.x-n.x,l=o.y-n.y,c=a*l-i*u;
  if(Math.abs(c)<1e-9)return r({},e);
var d=((n.x-t.x)*l-(n.y-t.y)*u)/c;
return{
x:t.x+d*a,y:t.y+d*i}}function A(t,e){
for(var n=t.slice(),r=w(e)>=0?1:-1,o=function(){
  var t=e[a],o=e[(a+1)%e.length],i=n;
    n=[];
    for(var u=function(e){
    return r*v(t,o,e)>=-1e-8},l=0;
    l<i.length;
    l++){
    var c=i[l],d=i[(l+i.length-1)%i.length];
      u(c)?(u(d)||n.push(C(d,c,t,o)),n.push(c)):u(d)&&n.push(C(d,c,t,o))}},a=0;
  a<e.length&&n.length;
  a++)o();
  return n}function S(t){
var e=t&&t.boundaries&&t.boundaries[0],n=t&&t.boundaries&&t.boundaries.at(-1);
  if(!e||!n||e.length<2||e.length!==n.length)return[];
  for(var r=[],o=1;
  o<e.length;
  o++)r.push([e[o-1],e[o],n[o],n[o-1]]);
  return r}function L(t,e,n){
return(t.allowedOverlaps||[]).some((function(t){
  return Array.isArray(t)&&2===t.length&&t.includes(e)&&t.includes(n)}))}function F(t,e,n,r){
var o,a;
  if(!x(M(t),M(e)))return!0;
  var i=null===(o=r[t.catalogId])||void 0===o?void 0:o.physical,l=null===(a=r[e.catalogId])||void 0===a?void 0:a.physical;
  if(!(null!=i&&i.wallHeightMm&&null!=l&&l.wallHeightMm&&null!=i&&i.unitsPerMm&&null!=l&&l.unitsPerMm))return!1;
  for(var c=(i.wallHeightMm*i.unitsPerMm+l.wallHeightMm*l.unitsPerMm)/2,d=n*u,s=function(t){
  for(var e=new Array(t.length),n=1;
    n<t.length;
    n++){
    var r=t[n-1],o=t[n];
      e[n]=[Math.min(r.x,o.x),Math.max(r.x,o.x),Math.min(r.y,o.y),Math.max(r.y,o.y)]}return e},m=s(t.centerline),h=s(e.centerline),f=function(t,e,n,r,o){
  var a=n.x-e.x,i=n.y-e.y,u=Math.max(0,Math.min(1,((t.x-e.x)*a+(t.y-e.y)*i)/(a*a+i*i||1))),l=e.x+a*u,s=e.y+i*u,m=(e.z||0)+((n.z||0)-(e.z||0))*u;
    if(Math.hypot(t.x-l,t.y-s)>d)return!1;
    var h=o?r:m,f=o?m:r;
    return Math.abs(h-f)<c},p=1;
  p<t.centerline.length;
  p++)for(var g=m[p],v=1;
  v<e.centerline.length;
  v++){
  var y=h[v];
    if(!(g[0]-y[1]>d||y[0]-g[1]>d||g[2]-y[3]>d||y[2]-g[3]>d)){
    var b=t.centerline[p-1],I=t.centerline[p],P=e.centerline[v-1],z=e.centerline[v],k=I.x-b.x,w=I.y-b.y,C=z.x-P.x,A=z.y-P.y,S=k*A-w*C,L=P.x-b.x,F=P.y-b.y;
      if(Math.abs(S)>1e-8){
      var N=(L*A-F*C)/S,X=(L*w-F*k)/S;
        if(N>=0&&N<=1&&X>=0&&X<=1&&Math.abs((b.z||0)+((I.z||0)-(b.z||0))*N-((P.z||0)+((z.z||0)-(P.z||0))*X))<c)return!1}if(f(b,P,z,b.z||0,!0)||f(I,P,z,I.z||0,!0))return!1;
      if(f(P,b,I,P.z||0,!1)||f(z,b,I,z.z||0,!1))return!1}}return!0}var N=new WeakMap;
function X(t){
return N.has(t)||N.set(t,function(t){
  for(var n=t.localPath,r=[0],o=1;
    o<n.length;
    o++)r.push(r.at(-1)+m(n[o-1],n[o]));
    var a=r.at(-1)||1,i=r.map((function(t){
    return t/a})),u=e(new Set([].concat(e(i),e(t.elevation.map((function(t){
    return t.t})))))).sort((function(t,e){
    return t-e}));
    function l(t,e,n){
    for(var r=1;
      r<n.length-1&&n[r]<t;
      )r++;
      var o=(t-n[r-1])/(n[r]-n[r-1]||1);
      return Object.fromEntries(Object.keys(e[0]).map((function(t){
      return[t,e[r-1][t]+(e[r][t]-e[r-1][t])*o]})))}return{
    path:u.map((function(t){
      return l(t,n,i)})),heights:u.map((function(e){
      return l(e,t.elevation,t.elevation.map((function(t){
        return t.t}))).z}))}}(t)),N.get(t)}function Y(t,e){
return t.laneMap||Array.from({
  length:e},(function(t,e){
  return e}))}function q(t,e){
return t.laneMap.length===e.laneMap.length&&t.laneMap.every((function(t,n){
  return t===e.laneMap[n]}))}function H(t,e){
return t.connector===e.connector||(t.acceptsConnectors||[]).includes(e.connector)||(e.acceptsConnectors||[]).includes(t.connector)}function T(t,e,n,r){
var o=e===r?180:0;
  return Math.abs(h(t.heading,n.heading)-o)<=c}function E(t,e,n,r){
return Math.abs((t.pitch||0)-(e===r?-(n.pitch||0):n.pitch||0))<1e-6}function O(t,e,n,r){
return Math.abs(t[e].z-n[r].z)<1e-6}function R(t,e,n,r){
return"inlet"===e&&"outlet"===r?{
  from:n,fromPort:r,to:t,toPort:e}:{
  from:t,fromPort:e,to:n,toPort:r}}function B(t,e){
return t.portsReversed?"inlet"===e?"outlet":"inlet":e}var D=.12,j=150,G=5,_=300;
function W(t){
return(t%360+540)%360-180}function J(t,e,n){
for(var r=[],o=new Set,a=n.module,i=n.port,u=function(){
  o.add(a.id),r.push({
    module:a,entry:i});
    var n="inlet"===i?"outlet":"inlet",u=e.find((function(t){
    return t.from===a.id&&(t.fromPort||"outlet")===n||t.to===a.id&&(t.toPort||"inlet")===n}));
    if(!u)return 1;
    var l=u.from===a.id?u.to:u.from;
    i=u.from===a.id?u.toPort||"inlet":u.fromPort||"outlet",a=t.modules.find((function(t){
    return t.id===l}))};
  a&&!o.has(a.id)&&!u();
  );
  var l=r.map((function(t){
  return Math.max(function(t){
    for(var e=0,n=1;
      n<t.length;
      n++)e+=Math.hypot(t[n].x-t[n-1].x,t[n].y-t[n-1].y);
      return e}(t.module.centerline||[]),1e-6)}));
  return{
  chain:r,lengths:l,total:l.reduce((function(t,e){
    return t+e}),0)}}function K(t,e,o,a,i,u){
var l=new Set,c=e.module[e.port],d=o.module[o.port],s=W(d.heading+(e.port===o.port?180:0)-c.heading);
  if(Math.abs(s)>1e-9){
  var m={
    x:c.x,y:c.y},h=function(t,n){
    if(t&&!l.has(t)){
      l.add(t);
        var r=s*function(t){
        return"inlet"===e.port?1-t:t}(n)*Math.PI/180,o=Math.cos(r),a=Math.sin(r),i=t.x-m.x,u=t.y-m.y;
        t.x=m.x+i*o-u*a,t.y=m.y+i*a+u*o}},f=function(t){
    Array.isArray(t)&&t.forEach((function(e,n){
      return h(e,t.length>1?n/(t.length-1):0)}))};
    f(e.module.centerline);
    var p,g=n(e.module.boundaries||[]);
    try{
    for(g.s();
      !(p=g.n()).done;
      ){
      f(p.value)}}catch(t){
    g.e(t)}finally{
    g.f()}var v,y=n(t.meshes);
    try{
    for(y.s();
      !(v=y.n()).done;
      ){
      var x=v.value;
        x.moduleId===e.module.id&&(f(x.left),f(x.right),f(x.points))}}catch(t){
    y.e(t)}finally{
    y.f()}c.heading+=s,l.clear()}var b=d.x-c.x,I=d.y-c.y,P=0;
  a.forEach((function(e,o){
  var a=e.module,c=i[o],d=function(t){
    return 1-(P+("inlet"===e.entry?t:1-t)*c)/u},s=function(t,e){
    if(t&&!l.has(t)){
      l.add(t);
        var n=d(e);
        t.x+=b*n,t.y+=I*n}},m=function(t){
    Array.isArray(t)&&t.forEach((function(e,n){
      return s(e,t.length>1?n/(t.length-1):0)}))};
    m(a.centerline);
    var h,f=n(a.boundaries||[]);
    try{
    for(f.s();
      !(h=f.n()).done;
      ){
      m(h.value)}}catch(t){
    f.e(t)}finally{
    f.f()}var p,g=n(t.meshes);
    try{
    for(g.s();
      !(p=g.n()).done;
      ){
      var v=p.value;
        v.moduleId===a.id&&(m(v.left),m(v.right),m(v.points))}}catch(t){
    g.e(t)}finally{
    g.f()}if(s(a.inlet,0),s(a.outlet,1),a.pose){
    var y=d(.5);
      a.pose=r(r({},a.pose),{},{
  x:a.pose.x+b*y,y:a.pose.y+I*y})}delete a.aabb,a.aabb=M(a),P+=c})),c.x=d.x,c.y=d.y}function U(o,a){
var c,d=Number(o.laneCount),s={
  status:"open",modules:[],connections:[],lanes:Array.from({
    length:d},(function(t,e){
    return{
      index:e,points:[],segments:[]}})),meshes:[],unmodeledElevation:[],totalLengthMm:null,totalTrackLengthMm:null,dimensionsStatus:"pending-verification",issues:[]},h=0,g=!1,v=0,y=!1,x=n(o.modules);
  try{
  var b,I=function(){
    var t=c.value,n=t&&a[t.catalogId];
      if(!i(n)||!n.laneCounts.includes(d)||!Number.isFinite(t.x)||!Number.isFinite(t.y)||void 0!==t.z&&!Number.isFinite(t.z)||void 0!==t.rotation&&!Number.isFinite(t.rotation))return s.issues.push({
      code:"unsupported-module",moduleIds:[null==t?void 0:t.id].filter(Boolean)}),s.status="broken",{
      v:s};
      t.mirrored&&(n=r(r({},n),{},{
  localPath:n.localPath.map((function(t){
    return{
      x:t.x,y:-t.y}})),inlet:r(r({},n.inlet),{},{
y:-n.inlet.y,heading:-n.inlet.heading}),outlet:r(r({},n.outlet),{},{
y:-n.outlet.y,heading:-n.outlet.heading})}));
var o=((Number(t.rotation)||0)%360+360)%360,l={
x:t.x,y:t.y,angle:o},m=function(t){
return f(t,l,o)};
("unmodeled"===n.elevationStatus||!n.elevationStatus&&["ramp","changer"].includes(n.family))&&s.unmodeledElevation.push(t.id);
var x=X(n),b=Number(t.z)||0,I=x.heights.map((function(t){
return t-x.heights[0]+b})),P=x.path.map((function(t,e){
return r(r({},m(t)),{},{
z:I[e]})})),z=m(n.inlet),k=m(n.outlet),w=r(r({},z),{},{
z:I[0],pitch:n.inlet.pitch||0,heading:o+n.inlet.heading,connector:n.inlet.connector,acceptsConnectors:n.inlet.acceptsConnectors,laneMap:Y(n.inlet,d)}),C=r(r({},k),{},{
z:I.at(-1),pitch:n.outlet.pitch||0,heading:o+n.outlet.heading,connector:n.outlet.connector,acceptsConnectors:n.outlet.acceptsConnectors,laneMap:Y(n.outlet,d)}),A=Array.from({
length:d+1},(function(t,e){
return p(P,(e-d/2)*u,w.heading,C.heading)}));
s.modules.push({
id:t.id,catalogId:t.catalogId,family:n.family,mirrored:Boolean(t.mirrored),portsReversed:Boolean(t.portsReversed),detachedFromModuleId:t.detachedFromModuleId||"",pose:l,centerline:P,boundaries:A,inlet:w,outlet:C,lengthMm:n.lengthMm,trackLengthMm:n.trackLengthMm});
for(var S=0;
S<d;
S++){
var L,F,N,q=p(P,(S-(d-1)/2)*u,w.heading,C.heading);
  s.lanes[S].segments.push(q),(L=s.lanes[S].points).push.apply(L,e(q));
  var H=(null===(F=n.physical)||void 0===F?void 0:F.wallHeightMm)*(null===(N=n.physical)||void 0===N?void 0:N.unitsPerMm);
  s.meshes.push({
  moduleId:t.id,laneIndex:S,wallHeight:Number.isFinite(H)&&H>0?H:9,points:q,left:A[S].map((function(t,e){
    return r(r({},t),{},{
  z:I[e]})})),right:A[S+1].map((function(t,e){
return r(r({},t),{},{
z:I[e]})}))})}if(n.databaseShape){
var T,E=n.databaseShape,O=function(e){
  return r(r({},m(t.mirrored?{
  x:e.x,y:-e.y}:e)),{},{
z:e.z+b})},R=E.lanes.map((function(t){
return{
  left:t.left.map(O),right:t.right.map(O)}})),B=s.modules.at(-1);
B.databaseShape=E,"single-side-jump"!==E.kind&&(B.boundaries=[R[0].left].concat(e(R.map((function(t){
return t.right}))))),(T=s.meshes).splice.apply(T,[s.meshes.length-d,d].concat(e(R.map((function(e,o){
return r({
  moduleId:t.id,laneIndex:o,wallHeight:50*n.physical.unitsPerMm,points:e.left.map((function(t,n){
    return{
      x:(t.x+e.right[n].x)/2,y:(t.y+e.right[n].y)/2,z:(t.z+e.right[n].z)/2}}))},e)})))))}s.modules.at(-1).aabb=M(s.modules.at(-1)),["verified","approved-estimate"].includes(n.dimensionsStatus)&&Number.isFinite(n.lengthMm)&&n.lengthMm>0?h+=n.lengthMm:g=!0,Number.isFinite(n.trackLengthMm)&&n.trackLengthMm>0?v+=n.trackLengthMm:y=!0,t.needsCalibration&&s.issues.push({
code:"legacy-calibration-required",moduleIds:[t.id]})};
for(x.s();
!(c=x.n()).done;
)if(b=I())return b.v}catch(t){
x.e(t)}finally{
x.f()}if(!s.modules.length)return s;
for(var P,z=s.issues.slice(),w=function(){
s.issues=z.slice(),s.connections=[],s.dropConnections=[];
  for(var e=[],i=["inlet","outlet"],u=0;
  u<s.modules.length;
  u++)for(var c=u+1;
  c<s.modules.length;
  c++){
  var h=s.modules[u],f=s.modules[c];
    if(h.detachedFromModuleId!==f.id&&f.detachedFromModuleId!==h.id){
    var p,g=n(i);
      try{
      for(g.s();
        !(p=g.n()).done;
        ){
        var v,y=p.value,M=n(i);
          try{
          for(M.s();
            !(v=M.n()).done;
            ){
            var x=v.value,b=h[y],I=f[x],w=m(b,I);
              if(!(w>l)&&!(y===x&&Math.abs(b.z-I.z)>=1e-6)){
              var A=T(b,y,I,x)?H(b,I)?q(b,I)&&b.laneMap.length===d?O(h,y,f,x)?E(b,y,I,x)?null:"pitch-mismatch":"height-mismatch":"lane-map-mismatch":"connector-mismatch":"direction-mismatch";
                e.push(r(r({},R(h,y,f,x)),{},{
            separation:w,reason:A}))}}}catch(t){
      M.e(t)}finally{
      M.f()}}}catch(t){
  g.e(t)}finally{
  g.f()}}else if(5===d&&[h,f].some((function(t){
var e;
  return"cliff"===(null===(e=t.databaseShape)||void 0===e?void 0:e.kind)}))){
var S,N=f.detachedFromModuleId===h.id?[h,f]:[f,h],X=t(N,2),Y=X[0],U=X[1],V=n(i);
  try{
  for(V.s();
    !(S=V.n()).done;
    ){
    var Q,Z=S.value,$=n(i);
      try{
      for($.s();
        !(Q=$.n()).done;
        ){
        var tt=Q.value;
          m(Y[Z],U[tt])<.001&&T(Y[Z],Z,U[tt],tt)&&s.dropConnections.push({
          from:Y.id,to:U.id,fromPort:Z,toPort:tt,fromRole:B(Y,Z),toRole:B(U,tt)})}}catch(t){
      $.e(t)}finally{
      $.f()}}}catch(t){
  V.e(t)}finally{
  V.f()}}}e.sort((function(t,e){
return t.separation-e.separation}));
for(var et=new Set(s.dropConnections.flatMap((function(t){
return["".concat(t.from,":").concat(t.fromPort),"".concat(t.to,":").concat(t.toPort)]}))),nt=0,rt=e;
nt<rt.length;
nt++){
var ot=rt[nt],at=ot.from,it=ot.fromPort,ut=ot.to,lt=ot.toPort,ct=ot.reason,dt="".concat(at.id,":").concat(it),st="".concat(ut.id,":").concat(lt),mt=et.has(dt)||et.has(st),ht=ct||(mt?"port-occupied":null),ft=B(at,it),pt=B(ut,lt);
  s.connections.push(r(r(r({
  from:at.id,to:ut.id,fromPort:it,toPort:lt},ft!==it?{
  fromRole:ft}:{}),pt!==lt?{
toRole:pt}:{}),{},{
connected:!ht,connectionIndex:s.connections.length,outlet:{
  x:at[it].x,y:at[it].y},inlet:{
  x:ut[lt].x,y:ut[lt].y}})),ht?s.issues.push({
code:ht,moduleIds:[at.id,ut.id],connectionIndex:s.connections.length-1}):(et.add(dt),et.add(st))}for(var gt=s.connections.filter((function(t){
return t.connected})),vt=0;
vt<s.modules.length;
vt++)for(var yt=function(){
var t=s.modules[vt],e=s.modules[Mt];
  if(gt.some((function(n){
  return n.from===t.id&&n.to===e.id||n.from===e.id&&n.to===t.id})))return 1;
  L(o,t.id,e.id)||!k(t,e)||F(t,e,d,a)||s.issues.push({
  code:"collision",moduleIds:[t.id,e.id]})},Mt=vt+1;
Mt<s.modules.length;
Mt++)yt();
var xt=s.connections.some((function(t){
return!t.connected})),bt=gt.length===s.modules.length&&s.modules.every((function(t){
return et.has("".concat(t.id,":inlet"))&&et.has("".concat(t.id,":outlet"))}));
if(P=xt||s.issues.some((function(t){
return"legacy-calibration-required"===t.code}))?"broken":bt?"closed":"open",s.status=s.issues.some((function(t){
return"collision"===t.code}))?"collision":P,C>0||!1===o.autoJoinGaps||!function(t,e){
for(var n=new Set(t.connections.filter((function(t){
  return t.connected})).flatMap((function(t){
  return["".concat(t.from,":").concat(t.fromPort||"outlet"),"".concat(t.to,":").concat(t.toPort||"inlet")]}))),r=new Map((e.modules||[]).map((function(t,e){
  return[t.id,e]}))),o=t.modules.flatMap((function(t){
  return["inlet","outlet"].filter((function(e){
    return!n.has("".concat(t.id,":").concat(e))})).map((function(e){
    return{
      module:t,port:e}}))})),a=[],i=[],u=0;
  u<o.length;
  u++)for(var l=u+1;
  l<o.length;
  l++){
  var c=o[u],d=o[l];
    if(c.module!==d.module&&c.module.detachedFromModuleId!==d.module.id&&d.module.detachedFromModuleId!==c.module.id){
    var s=c.module[c.port],h=d.module[d.port],f=m(s,h);
      if(!(f>_*D)){
      var p=T(s,c.port,h,d.port)?H(s,h)?q(s,h)?O(c.module,c.port,d.module,d.port)?E(s,c.port,h,d.port)?null:"pitch-mismatch":"height-mismatch":"lane-map-mismatch":"connector-mismatch":"direction-mismatch";
        if(p)i.push({
        moduleIds:[c.module.id,d.module.id],ports:[c.port,d.port],reason:p,gapMm:Math.round(f/D*10)/10,headingDelta:Math.round(100*W(h.heading+(c.port===d.port?180:0)-s.heading))/100,dzMm:Math.round((h.z-s.z)/D*1e3)/1e3});
        else{
        var g=h.heading+(c.port===d.port?180:0);
          f<1e-9&&Math.abs(W(g-s.heading))<1e-9||a.push({
          a:c,b:d,separation:f})}}}}a.sort((function(t,e){
  return t.separation-e.separation}));
  for(var v=new Set,y=[],M=!1,x=t.connections.filter((function(t){
  return t.connected})),b=0,I=a;
  b<I.length;
  b++){
  var P,z,k=I[b],w=k.a,C=k.b,A=k.separation,S="".concat(w.module.id,":").concat(w.port),L="".concat(C.module.id,":").concat(C.port);
    if(!v.has(S)&&!v.has(L)){
    var F=(null!==(P=r.get(w.module.id))&&void 0!==P?P:0)>=(null!==(z=r.get(C.module.id))&&void 0!==z?z:0),N=function(t){
      return Math.min(j,G*t/D/1e3)},X=F?w:C,Y=F?C:w,R=J(t,x,X),B=R.chain,U=R.lengths,V=R.total,Q=J(t,x,Y);
      if(N(Q.total)>N(V)+1e-9){
      var Z=[Y,X];
        X=Z[0],Y=Z[1],B=Q.chain,U=Q.lengths,V=Q.total}var $=N(V),tt=A/D,et=Y.module[Y.port].heading*Math.PI/180,nt=(Y.module[Y.port].x-X.module[X.port].x)/D,rt=(Y.module[Y.port].y-X.module[X.port].y)/D,ot=Math.abs(nt*Math.cos(et)+rt*Math.sin(et)),at=Math.abs(-nt*Math.sin(et)+rt*Math.cos(et));
      ot>$+1e-9||at>$+1e-9?y.push({
      moduleIds:[w.module.id,C.module.id],ports:[w.port,C.port],gapMm:Math.round(10*tt)/10,alongMm:Math.round(10*ot)/10,lateralMm:Math.round(10*at)/10,allowedMm:Math.round(10*$)/10,at:{
        x:(w.module[w.port].x+C.module[C.port].x)/2,y:(w.module[w.port].y+C.module[C.port].y)/2}}):(v.add(S),v.add(L),K(t,X,Y,B,U,V),M=!0)}}return t.nearGaps=[].concat(y,i),M}(s,o))return 1},C=0;
C<2&&!w();
C++);
var A=__req_1().isAngleBankCatalogId,S=new Set(s.modules.filter((function(t){
return A(t.catalogId)})).map((function(t){
return t.id}))),N=function(t){
return"collision"===t.code&&t.moduleIds.some((function(t){
  return S.has(t)}))};
if(s.issues.some(N)){
var U,V=__req_2().bankedCurveVisuals,Q=new Map,Z=n(V(s).meshes);
  try{
  for(Z.s();
    !(U=Z.n()).done;
    ){
    for(var $=U.value,tt=Q.get($.moduleId)||{
      min:1/0,max:-1/0,wall:$.wallHeight},et=0,nt=[$.left,$.right];
      et<nt.length;
      et++){
      var rt,ot=n(nt[et]);
        try{
        for(ot.s();
          !(rt=ot.n()).done;
          ){
          var at=rt.value;
            tt.min=Math.min(tt.min,at.z),tt.max=Math.max(tt.max,at.z)}}catch(t){
        ot.e(t)}finally{
        ot.f()}}Q.set($.moduleId,tt)}}catch(t){
  Z.e(t)}finally{
  Z.f()}s.issues=s.issues.filter((function(e){
  if(!N(e))return!0;
    var n=e.moduleIds.map((function(t){
    return Q.get(t)})),r=t(n,2),o=r[0],a=r[1];
    return!(o&&a&&[o.min,o.max,a.min,a.max,o.wall,a.wall].every(Number.isFinite))||Math.max(o.min-a.max,a.min-o.max)<(o.wall+a.wall)/2})),s.issues.some((function(t){
  return"collision"===t.code}))||(s.status=P)}return s.dimensionsStatus=g?"pending-verification":"verified",s.totalLengthMm=g?null:h,s.totalTrackLengthMm=y?null:v,s}function V(t){
var o=arguments.length>1&&void 0!==arguments[1]?arguments[1]:a;
  o=__req_1().resolveCatalog(o,t&&t.laneCount),o=r(r({},o),t&&t.customDefinitions||{});
var d=[],g={
status:"open",modules:[],connections:[],lanes:[],meshes:[],unmodeledElevation:[],totalLengthMm:null,totalTrackLengthMm:null,dimensionsStatus:"pending-verification",issues:d};
if(!t||![3,5].includes(Number(t.laneCount))||!Array.isArray(t.modules))return d.push({
code:"invalid-draft",moduleIds:[]}),g.status="broken",g;
if("spatial"===t.layoutMode)return U(t,o);
var v=Number(t.laneCount);
g.lanes=Array.from({
length:v},(function(t,e){
return{
  index:e,points:[]}}));
var y,M={
x:0,y:0},x=0,b=0,I=0,P=!1,z=0,w=!1,C=n(t.modules);
try{
var A,S=function(){
  var t=y.value,n=t&&o[t.catalogId];
    if(!i(n)||!n.laneCounts.includes(v)||void 0!==t.rotation&&!Number.isFinite(t.rotation))return d.push({
    code:"unsupported-module",moduleIds:[null==t?void 0:t.id].filter(Boolean)}),g.status="broken",{
    v:g};
    t.mirrored&&(n=r(r({},n),{},{
localPath:n.localPath.map((function(t){
  return{
    x:t.x,y:-t.y}})),inlet:r(r({},n.inlet),{},{
y:-n.inlet.y,heading:-n.inlet.heading}),outlet:r(r({},n.outlet),{},{
y:-n.outlet.y,heading:-n.outlet.heading})}));
var a=((Number(t.rotation)||0)%360+360)%360;
("unmodeled"===n.elevationStatus||!n.elevationStatus&&["ramp","changer"].includes(n.family))&&g.unmodeledElevation.push(t.id);
var l=x-n.inlet.heading,c=s(n.inlet,l),m={
x:M.x-c.x,y:M.y-c.y},h=f(n.outlet,m,l),k=l+a,C=n.localPath.map((function(t){
return t.x})),A=n.localPath.map((function(t){
return t.y})),S={
x:(Math.min.apply(Math,e(C))+Math.max.apply(Math,e(C)))/2,y:(Math.min.apply(Math,e(A))+Math.max.apply(Math,e(A)))/2},L=f(S,m,l),F=s(S,k),N=0===a?r(r({},m),{},{
angle:k}):{
x:L.x-F.x,y:L.y-F.y,angle:k},q=function(t){
return f(t,N,k)},H=X(n),T=H.heights.map((function(t){
return t-H.heights[0]+b})),E=H.path.map(q),O=r(r({},q(n.inlet)),{},{
z:T[0],pitch:n.inlet.pitch||0,heading:k+n.inlet.heading,connector:n.inlet.connector,acceptsConnectors:n.inlet.acceptsConnectors,laneMap:Y(n.inlet,v)}),R=r(r({},q(n.outlet)),{},{
z:T.at(-1),pitch:n.outlet.pitch||0,heading:k+n.outlet.heading,connector:n.outlet.connector,acceptsConnectors:n.outlet.acceptsConnectors,laneMap:Y(n.outlet,v)}),B=Array.from({
length:v+1},(function(t,e){
return p(E,(e-v/2)*u,O.heading,R.heading)})),D={
id:t.id,catalogId:t.catalogId,family:n.family,mirrored:Boolean(t.mirrored),pose:N,centerline:E,boundaries:B,inlet:O,outlet:R,lengthMm:n.lengthMm,trackLengthMm:n.trackLengthMm};
g.modules.push(D);
for(var j=0;
j<v;
j++){
var G,_,W,J=p(E,(j-(v-1)/2)*u,O.heading,R.heading);
  (G=g.lanes[j].points).push.apply(G,e(g.lanes[j].points.length?J.slice(1):J));
  var K=(null===(_=n.physical)||void 0===_?void 0:_.wallHeightMm)*(null===(W=n.physical)||void 0===W?void 0:W.unitsPerMm);
  g.meshes.push({
  moduleId:t.id,laneIndex:j,wallHeight:Number.isFinite(K)&&K>0?K:9,points:J.map((function(t,e){
    return r(r({},t),{},{
  z:T[e]})})),left:B[j].map((function(t,e){
return r(r({},t),{},{
z:T[e]})})),right:B[j+1].map((function(t,e){
return r(r({},t),{},{
z:T[e]})}))})}"verified"===n.dimensionsStatus&&Number.isFinite(n.lengthMm)&&n.lengthMm>0?I+=n.lengthMm:P=!0,Number.isFinite(n.trackLengthMm)&&n.trackLengthMm>0?z+=n.trackLengthMm:w=!0,M=h,x=l+n.outlet.heading,b=R.z,t.needsCalibration&&d.push({
code:"legacy-calibration-required",moduleIds:[t.id]})};
for(C.s();
!(y=C.n()).done;
)if(A=S())return A.v}catch(t){
C.e(t)}finally{
C.f()}g.totalLengthMm=P||!g.modules.length?null:I,g.totalTrackLengthMm=w||!g.modules.length?null:z,g.dimensionsStatus=P?"pending-verification":"verified";
for(var F=!1,N=1;
N<g.modules.length;
N++){
var T=g.modules[N-1],E=g.modules[N],O=m(T.outlet,E.inlet)<=l,R=h(T.outlet.heading,E.inlet.heading)<=c,B=H(T.outlet,E.inlet),D=q(T.outlet,E.inlet)&&T.outlet.laneMap.length===v,j=Math.abs(T.outlet.z-E.inlet.z)<1e-6,G=Math.abs(T.outlet.pitch-E.inlet.pitch)<1e-6,_=O&&R&&B&&D&&j&&G;
  g.connections.push({
  from:T.id,to:E.id,connected:_,connectionIndex:N-1}),_||(F=!0,d.push({
  code:R?B?D?j?G?"position-gap":"pitch-mismatch":"height-mismatch":"lane-map-mismatch":"connector-mismatch":"direction-mismatch",moduleIds:[T.id,E.id],connectionIndex:N-1}))}if(g.modules.length){
var W=g.modules[0],J=g.modules.at(-1),K=m(J.outlet,W.inlet)<=l,V=h(J.outlet.heading,W.inlet.heading)<=c,Q=H(J.outlet,W.inlet),Z=q(J.outlet,W.inlet)&&J.outlet.laneMap.length===v,$=Math.abs(J.outlet.z-W.inlet.z)<1e-6,tt=Math.abs(J.outlet.pitch-W.inlet.pitch)<1e-6,et=g.modules.length>1&&K&&V&&Q&&Z&&$&&tt;
  g.connections.push({
  from:J.id,to:W.id,connected:et,connectionIndex:g.modules.length-1,closure:!0}),et||d.push({
  code:K&&!V?"direction-mismatch":Q?Z?$?tt?"closure-gap":"pitch-mismatch":"height-mismatch":"lane-map-mismatch":"connector-mismatch",moduleIds:[J.id,W.id],connectionIndex:g.modules.length-1}),g.status=F?"broken":et?"closed":"open";
  for(var nt=0;
  nt<g.modules.length;
  nt++)for(var rt=nt+1;
  rt<g.modules.length;
  rt++)rt===nt+1&&g.connections[nt].connected||0===nt&&rt===g.modules.length-1&&et||!L(t,g.modules[nt].id,g.modules[rt].id)&&k(g.modules[nt],g.modules[rt])&&d.push({
  code:"collision",moduleIds:[g.modules[nt].id,g.modules[rt].id]});
  d.some((function(t){
  return"collision"===t.code}))&&(g.status="collision")}return d.some((function(t){
return"legacy-calibration-required"===t.code}))&&(g.status="broken"),g}var Q={
"bank-straight-20":"straight-full","bank-straight-30":"straight-half","bank-straight-45":"straight-half","bank-curve-20":"curve-45","bank-curve-30":"curve-90","bank-curve-45":"curve-90","bank-straight-60":"straight-half","bank-curve-60":"curve-90"},Z={
"bank-straight-20":"straight-half","bank-curve-20":"curve-90"};
module.exports={
chainFromPort:J,solveTrackLayout:V,buildTrack2DLayout:function(t,e){
  var o;
    if(!t||!e||null===(o=e.modules)||void 0===o||!o.some((function(t){
    return Q[t.catalogId]})))return t;
    var a,i=new Map(t.modules.map((function(t){
    return[t.id,t]}))),u=new Map(t.modules.map((function(e){
    return[e.id,t.meshes.filter((function(t){
      return t.moduleId===e.id}))]}))),l=function(t,e){
    return r(r({},t),{},{
  x:e.x,y:e.y})},c=n(e.modules);
try{
var d=function(){
  var t=a.value,n=5===Number(e.laneCount)&&Z[t.catalogId]||Q[t.catalogId];
    if(!n||!i.has(t.id))return 1;
    var o=V({
    laneCount:e.laneCount,layoutMode:"spatial",modules:[r(r({},t),{},{
  catalogId:n})]}),c=i.get(t.id),d=o.modules[0],s=u.get(t.id);
i.set(t.id,r(r({},c),{},{
inlet:l(c.inlet,d.inlet),outlet:l(c.outlet,d.outlet),centerline:c.centerline.map((function(t,e){
  return l(t,d.centerline[e])})),boundaries:c.boundaries.map((function(t,e){
  return t.map((function(t,n){
    return l(t,d.boundaries[e][n])}))})),aabb:d.aabb})),u.set(t.id,s.map((function(t,e){
return r(r({},t),{},{
left:t.left.map((function(t,n){
  return l(t,o.meshes[e].left[n])})),right:t.right.map((function(t,n){
  return l(t,o.meshes[e].right[n])})),points:t.points.map((function(t,n){
  return l(t,o.meshes[e].points[n])}))})})))};
for(c.s();
!(a=c.n()).done;
)d()}catch(t){
c.e(t)}finally{
c.f()}var s,h=new Map(t.modules.map((function(t){
return[t.id,[]]}))),f=n(t.connections.filter((function(t){
return t.connected})));
try{
for(f.s();
  !(s=f.n()).done;
  ){
  var p,g,v=s.value,y=v.fromPort||"outlet",M=v.toPort||"inlet";
    null===(p=h.get(v.from))||void 0===p||p.push({
    id:v.to,ownPort:y,otherPort:M}),null===(g=h.get(v.to))||void 0===g||g.push({
    id:v.from,ownPort:M,otherPort:y})}}catch(t){
f.e(t)}finally{
f.f()}var x,b=n(t.modules.filter((function(t){
var e;
  return"cliff"===(null===(e=t.databaseShape)||void 0===e?void 0:e.kind)})));
try{
for(b.s();
  !(x=b.n()).done;
  )for(var I=x.value,P=function(){
  var e=k[z],r=I[e];
    if(!r)return 1;
    var o,a=n(t.modules);
    try{
    var i=function(){
      var t=o.value;
        if(t.id===I.id)return 1;
        for(var n=0,a=["inlet","outlet"];
        n<a.length;
        n++){
        var i=a[n],u=t[i];
          !u||Math.hypot(r.x-u.x,r.y-u.y)>.001||(h.get(I.id).some((function(n){
          return n.id===t.id&&n.ownPort===e}))||(h.get(I.id).push({
          id:t.id,ownPort:e,otherPort:i}),h.get(t.id).push({
          id:I.id,ownPort:i,otherPort:e})))}};
      for(a.s();
      !(o=a.n()).done;
      )i()}catch(t){
    a.e(t)}finally{
    a.f()}},z=0,k=["inlet","outlet"];
  z<k.length;
  z++)P()}catch(t){
b.e(t)}finally{
b.f()}var w,C=new Set,A=function(t,e,n){
return r(r({},t),{},{
x:t.x+e,y:t.y+n})},S=n(t.modules);
try{
for(S.s();
  !(w=S.n()).done;
  ){
  var L=w.value;
    if(!C.has(L.id)){
    C.add(L.id);
      for(var F=[L.id],N=0;
      N<F.length;
      N++){
      var X,Y=i.get(F[N]),q=n(h.get(Y.id)||[]);
        try{
        var H=function(){
          var t=X.value;
            if(C.has(t.id))return 0;
            C.add(t.id),F.push(t.id);
            var e=i.get(t.id),n=Y[t.ownPort].x-e[t.otherPort].x,o=Y[t.ownPort].y-e[t.otherPort].y;
            if(Math.abs(n)+Math.abs(o)<1e-9)return 0;
            i.set(t.id,r(r({},e),{},{
        pose:A(e.pose,n,o),inlet:A(e.inlet,n,o),outlet:A(e.outlet,n,o),centerline:e.centerline.map((function(t){
          return A(t,n,o)})),boundaries:e.boundaries.map((function(t){
          return t.map((function(t){
            return A(t,n,o)}))})),aabb:{
          minX:e.aabb.minX+n,maxX:e.aabb.maxX+n,minY:e.aabb.minY+o,maxY:e.aabb.maxY+o}})),u.set(t.id,u.get(t.id).map((function(t){
        return r(r({},t),{},{
      left:t.left.map((function(t){
        return A(t,n,o)})),right:t.right.map((function(t){
        return A(t,n,o)})),points:t.points.map((function(t){
        return A(t,n,o)}))})})))};
  for(q.s();
  !(X=q.n()).done;
  )H()}catch(t){
q.e(t)}finally{
q.f()}}}}}catch(t){
S.e(t)}finally{
S.f()}var T,E=function(t){
return r({},t)},O=r(r({},t),{},{
modules:t.modules.map((function(t){
  var e=i.get(t.id);
    return r(r({},e),{},{
inlet:r({},e.inlet),outlet:r({},e.outlet),centerline:e.centerline.map(E),boundaries:e.boundaries.map((function(t){
return t.map(E)})),aabb:e.aabb?r({},e.aabb):e.aabb})})),meshes:t.modules.flatMap((function(t){
return u.get(t.id).map((function(t){
  return r(r({},t),{},{
left:t.left.map(E),right:t.right.map(E),points:t.points.map(E)})}))}))}),R=new Map((e.modules||[]).map((function(t,e){
return[t.id,e]}))),B=new Map(O.modules.map((function(t){
return[t.id,t]}))),D=t.connections.filter((function(t){
return t.connected})),j=n(D);
try{
var G=function(){
  var t,e,n=T.value,r={
    module:B.get(n.from),port:n.fromPort||"outlet"},o={
    module:B.get(n.to),port:n.toPort||"inlet"};
    if(!r.module||!o.module)return 0;
    var a=W(o.module[o.port].heading+(r.port===o.port?180:0)-r.module[r.port].heading);
    if(m(r.module[r.port],o.module[o.port])<1e-9&&Math.abs(a)<1e-9)return 0;
    var i=(null!==(t=R.get(r.module.id))&&void 0!==t?t:0)>=(null!==(e=R.get(o.module.id))&&void 0!==e?e:0),u=i?r:o,l=i?o:r,c=D.filter((function(t){
    return t!==n})),d=J(O,c,u),s=d.chain,h=d.lengths,f=d.total;
    K(O,u,l,s,h,f)};
  for(j.s();
  !(T=j.n()).done;
  )G()}catch(t){
j.e(t)}finally{
j.f()}return O},findTrackSnapCandidates:function(t,e,n){
var r=arguments.length>3&&void 0!==arguments[3]?arguments[3]:20,o=t.modules.find((function(t){
  return t.id===e}));
  return o&&n?t.modules.filter((function(t){
  return t.id!==e&&H(t.outlet,o.inlet)&&q(t.outlet,o.inlet)&&h(n.heading,t.outlet.heading)<=c&&Math.abs(t.outlet.z-o.inlet.z)<1e-6&&Math.abs(t.outlet.pitch-o.inlet.pitch)<1e-6})).map((function(t){
  return{
    id:t.id,distance:m(n,t.outlet)}})).filter((function(t){
  return t.distance<=r})).sort((function(t,e){
  return t.distance-e.distance})):[]},moduleOverlapArea:function(t,e){
if(!x(M(t),M(e)))return 0;
  var r,o=0,a=n(S(t));
  try{
  for(a.s();
    !(r=a.n()).done;
    ){
    var i,u=r.value,l=n(S(e));
      try{
      for(l.s();
        !(i=l.n()).done;
        ){
        var c=A(u,i.value);
          c.length>=3&&(o+=Math.abs(w(c)))}}catch(t){
      l.e(t)}finally{
      l.f()}}}catch(t){
  a.e(t)}finally{
  a.f()}return o<1e-6?0:o},moduleAabb:M,aabbsOverlap:x,angleDifference:h,distance:m,connectorsMatch:H,LANE_GAP:u};

export default module.exports;
