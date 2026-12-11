/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：track-crossover-visual.js，机械翻译
import * as _babel from "./babel-helpers";
const crossoverModule = { exports: {} as Record<string, unknown> };

"use strict";
  var r=_babel.toConsumableArray;
  function e(r,e,n){
  return Array.from({
    length:41},(function(t,u){
    var o=u/40;
      return{
      x:n*o,y:r+(e-r)*(o*o*(3-2*o))}}))}function n(r){
  var n=arguments.length>1&&void 0!==arguments[1]?arguments[1]:160,t=arguments.length>2&&void 0!==arguments[2]?arguments[2]:14;
    return[3,5].includes(r)?Array.from({
    length:r},(function(u,o){
    var a=(o-(r-1)/2)*t;
      return e(a,o===r-1?-(r-1)/2*t:a+t,n)})):[]}_babel.Arrayincludes,crossoverModule.exports={
  crossoverLanePaths:n,crossoverSurfaces:function(t){
    var u=arguments.length>1&&void 0!==arguments[1]?arguments[1]:160,o=arguments.length>2&&void 0!==arguments[2]?arguments[2]:14,a=n(t,u,o);
      return a.length?[Array.from({
      length:t},(function(r,n){
      var a=-t*o/2+n*o;
        return e(a,a+o,u)})),[-o/2,o/2].map((function(r){
      return a.at(-1).map((function(e){
        return{
          x:e.x,y:e.y+r}}))}))].map((function(e){
      return{
        boundaries:e,outline:[].concat(r(e[0]),r(e.at(-1).slice().reverse()))}})):[]}};

export default crossoverModule.exports;
