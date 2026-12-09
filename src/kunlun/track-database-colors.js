/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-database-colors.js
import * as _babel from "./babel-helpers";
const module = { exports: {} };
const exports = module.exports;

"use strict";
  var e=[[0,"#F6F5F0"],[75,"#65A5EF"],[150,"#E4D85B"],[300,"#EEA154"],[450,"#CBB3ED"]],t=function(e){
  return Math.max(0,Math.min(1,e))};
  function r(e,t,r){
  return"#"+[1,3,5].map((function(a){
    return Math.round(parseInt(e.slice(a,a+2),16)*(1-r)+parseInt(t.slice(a,a+2),16)*r).toString(16).padStart(2,"0")})).join("")}module.exports={
  projectHeightColor:null,
  surfaceColor:function(a,n,F){
    if(!1===a.heightColor&&a.color)return a.color;
      if("start"===a.key){
      var i=["#E97075","#F1AB59","#E9D965","#69B890","#60A7DE","#8D7AC3"],o=5*t(F),l=Math.min(4,Math.floor(o));
        return r(i[l],i[l+1],o-l)}return"cliff"===a.kind?"#E65459":"light-green"===a.heightPalette?r("#F6F5F0","#9FDDB8",a.peak>0?t(n/a.peak):0):"blue"===a.heightPalette?r("#F6F5F0","#65A5EF",a.peak>0?t(n/a.peak):0):"yellow"===a.heightPalette?r("#F6F5F0","#E4D85B",a.peak>0?t(n/a.peak):0):"orange"===a.heightPalette?r("#F6F5F0","#EEA154",a.peak>0?t(n/a.peak):0):"purple"===a.heightPalette?r("#F6F5F0","#CBB3ED",a.peak>0?t(n/a.peak):0):a.peak>0?r("#F6F5F0",function(a){
      for(var n=1;
        n<e.length;
        n++)if(a<=e[n][0])return r(e[n-1][1],e[n][1],t((a-e[n-1][0])/(e[n][0]-e[n-1][0])));
        return e.at(-1)[1]}(a.peak),t(n/a.peak)):"#E8E5DF"},mix:r};

export default module.exports;
