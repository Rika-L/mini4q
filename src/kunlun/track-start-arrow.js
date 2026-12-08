/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-start-arrow.js
import * as _babel from "./babel-helpers";
const module = { exports: {} };
const exports = module.exports;

"use strict";
  var r=_babel.slicedToArray,n=[[0,.34],[.46,.34],[.46,.05],[1,.5],[.46,.95],[.46,.66],[0,.66]],e=[[[0,.34],[.46,.34],[.46,.66],[0,.66]],[[.46,.05],[1,.5],[.46,.95]]];
  module.exports={
  startArrow:function(t){
    var u=t.boundaries[0],a=t.boundaries.at(-1),o=u[0],i=u.at(-1),x=a[0],y=function(n){
      var e=r(n,2),t=e[0],u=e[1];
        return{
        x:o.x+t*(i.x-o.x)+u*(x.x-o.x),y:o.y+t*(i.y-o.y)+u*(x.y-o.y),z:o.z+t*(i.z-o.z)+u*(x.z-o.z)}};
      return{
      outline:n.map(y),pieces:e.map((function(r){
        return r.map(y)}))}},clipRoadToArrow:function(r,n){
    for(var e=r,t=n.reduce((function(r,e,t){
      var u=n[(t+1)%n.length];
        return r+e.x*u.y-u.x*e.y}),0),u=t>=0?1:-1,a=function(){
      var r=n[o],t=n[(o+1)%n.length],a=e,i=function(n){
        return u*((t.x-r.x)*(n.y-r.y)-(t.y-r.y)*(n.x-r.x))};
        e=[];
        for(var x=0;
        x<a.length;
        x++){
        var y=a[x],l=a[(x+a.length-1)%a.length],c=i(y),h=i(l);
          if(c>=0!=h>=0){
          var s=h/(h-c);
            e.push({
            x:l.x+s*(y.x-l.x),y:l.y+s*(y.y-l.y),z:l.z+s*(y.z-l.z)})}c>=0&&e.push(y)}},o=0;
      o<n.length&&e.length;
      o++)a();
      return e.length>=3?e:[]}};

export default module.exports;
