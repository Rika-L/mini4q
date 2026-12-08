/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-road-print.js
import * as _babel from "./babel-helpers";
import * as _ns_track_road_print_glyphs from "./track-road-print-glyphs.js";
const __req_0 = () => _ns_track_road_print_glyphs.default;
const module = { exports: {} };
const exports = module.exports;

"use strict";
  var t=_babel.toConsumableArray,a=_babel.slicedToArray,r=_babel.createForOfIteratorHelper,n=__req_0(),e={
  "local-longji":[["缓",.18],["陡",.82]],"local-small-ba":[["A",.203125],["B",.828125]],"local-ab":[["A",.203125],["B",.828125]],"ab-3":[["B",.15625],["A",.65625]]};
  function l(t,a,r,n){
  for(var e=[],l=0;
    l<t.length;
    l++){
    var h=t[l],i=t[(l+1)%t.length],o=function(t){
      return n?t[a]>=r:t[a]<=r};
      if(o(h)&&e.push(h),o(h)!==o(i)){
      var u=(r-h[a])/(i[a]-h[a]);
        e.push({
        t:h.t+(i.t-h.t)*u,v:h.v+(i.v-h.v)*u})}}return e}module.exports={
  roadPrintFaces:function(h,i){
    var o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:"2d";
      if(!e[h]||null==i||!i.length)return[];
      var u=i[0].left.length-1;
      if(u<1)return[];
      var y=i[0].left[0],x=i[0].left[u],f=Math.hypot(x.x-y.x,x.y-y.y),m=i.at(-1).right[0],M=Math.hypot(m.x-y.x,m.y-y.y);
      if(!f||!M)return[];
      var c,p=(x.x-y.x)/f,v=(x.y-y.y)/f,g=(m.x-y.x)/M,s=(m.y-y.y)/M,b=.46*M,d=function(t,a){
      t=Math.max(0,Math.min(1,t)),a=Math.max(0,Math.min(1,a));
        var r=Math.min(u-1,Math.floor(t*u)),n=t*u-r,e=Math.min(i.length-1,Math.floor(a*i.length)),l=a*i.length-e,h=function(t){
        var a=i[e][t][r],l=i[e][t][r+1];
          return{
          x:a.x+(l.x-a.x)*n,y:a.y+(l.y-a.y)*n,z:(a.z||0)+((l.z||0)-(a.z||0))*n}},o=h("left"),y=h("right");
        return{
        x:o.x+(y.x-o.x)*l,y:o.y+(y.y-o.y)*l,z:o.z+(y.z-o.z)*l}},z=[],A=r(e[h]);
      try{
      var B=function(){
        var e,y=a(c.value,2),x=y[0],m=y[1],A="3d"!==o||"local-ab"!==h&&"local-small-ba"!==h||"B"!==x?m:51/96,B=n[x].reduce((function(t,a){
          return{
            x0:Math.min(t.x0,a[0]),y0:Math.min(t.y0,a[1]),x1:Math.max(t.x1,a[2]),y1:Math.max(t.y1,a[3])}}),{
          x0:1,y0:1,x1:0,y1:0}),q=[[B.x0,B.y0],[B.x1,B.y0],[B.x1,B.y1],[B.x0,B.y1]].map((function(t){
          var r=a(t,2),n=r[0],e=r[1];
            return((n-.5)*p+(e-.5)*v)*b/f})),I=Math.max(-Math.min.apply(Math,t(q)),Math.min(1-Math.max.apply(Math,t(q)),A)),F=r(n[x]);
          try{
          for(F.s();
            !(e=F.n()).done;
            )for(var L=e.value,O=[[L[0],L[1]],[L[2],L[1]],[L[2],L[3]],[L[0],L[3]]].map((function(t){
            var r=a(t,2),n=r[0],e=r[1];
              return{
              t:I+((n-.5)*p+(e-.5)*v)*b/f,v:.5+((n-.5)*g+(e-.5)*s)*b/M}})),P=Math.max(0,Math.floor(Math.min.apply(Math,t(O.map((function(t){
            return t.t}))))*u)),R=Math.min(u,Math.ceil(Math.max.apply(Math,t(O.map((function(t){
            return t.t}))))*u)),T=Math.max(0,Math.floor(Math.min.apply(Math,t(O.map((function(t){
            return t.v}))))*i.length)),_=Math.min(i.length,Math.ceil(Math.max.apply(Math,t(O.map((function(t){
            return t.v}))))*i.length)),j=P;
            j<R;
            j++)for(var k=l(l(O,"t",j/u,!0),"t",(j+1)/u,!1),C=T;
            C<_;
            C++){
            var D=l(l(k,"v",C/i.length,!0),"v",(C+1)/i.length,!1);
              D.length>2&&z.push({
              text:x,laneIndex:C,color:"rgba(255,255,255,0.5)",points:D.map((function(t){
                return d(t.t,t.v)}))})}}catch(t){
          F.e(t)}finally{
          F.f()}};
        for(A.s();
        !(c=A.n()).done;
        )B()}catch(t){
      A.e(t)}finally{
      A.f()}return z},ROAD_PRINT_LABELS:e};

export default module.exports;
