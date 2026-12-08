/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-database-runtime.js
import * as _babel from "./babel-helpers";
import * as _ns_track_database from "./track-database.js";
const __req_0 = () => _ns_track_database.default;
import * as _ns_track_database_geometry from "./track-database-geometry.js";
const __req_1 = () => _ns_track_database_geometry.default;
const module = { exports: {} };
const exports = module.exports;

"use strict";
  _babel.Arrayincludes;
  var e=_babel.toConsumableArray;
  _babel.Objectentries;
  var t=_babel.objectSpread2,r=_babel.slicedToArray,n=_babel.createForOfIteratorHelper,a=__req_0(),i=__req_1(),l=.12,u={},o="角度坡道高端仅可连接同角度直道或弯道；同角度直道、弯道可连续连接；跨角度或普通平面模块均不可连接。";
function c(e){
var t;
  return"jcjc-bank-approach"===e||"ramp-half"===e?20:Number(null===(t=String(e||"").match(/(?:slope|bank-(?:straight|curve))-(20|30|45|60)$/))||void 0===t?void 0:t[1])||null}function s(e){
return"jcjc-bank-approach"===e||"ramp-half"===e||/^slope-(30|45|60)$/.test(String(e||""))}var m,g=n(a.records);
try{
var f=function(){
  var n=m.value,a=i[n.id],g=a.key,f=n.lanes,h=a.lanes.map((function(e){
    return Object.fromEntries(["left","right"].map((function(t){
      return[t,e[t].map((function(e){
        var t=r(e,5),n=t[0],a=t[1],i=t[2],l=t[3],u=void 0===l?0:l,o=t[4];
          return{
          x:n,y:a,z:i,nx:u,nz:void 0===o?1:o}}))]})))})),p=function(t){
    var r=h.flatMap((function(e){
      return[e.left[t],e.right[t]]}));
      return{
      x:r.reduce((function(e,t){
        return e+t.x}),0)/r.length,y:r.reduce((function(e,t){
        return e+t.y}),0)/r.length,z:Math.min.apply(Math,e(r.map((function(e){
        return e.z}))))}},d=p(0),b=function(e){
    return"single-side-jump"===a.kind?{
      x:h[0].left[e].x,y:d.y,z:d.z}:p(e)},v=b(h[0].left.length-1),y=function(e){
    var t;
      return{
      x:(e.x-d.x)*l,y:(e.y-d.y)*l,z:(e.z-d.z)*l,nx:e.nx||0,nz:null!==(t=e.nz)&&void 0!==t?t:1}},k=h.map((function(e){
    return{
      left:e.left.map(y),right:e.right.map(y)}})).map((function(e){
    return e.left[0].y<=e.right[0].y?e:{
      left:e.right,right:e.left}})).sort((function(e,t){
    return e.left[0].y+e.right[0].y-t.left[0].y-t.right[0].y})),M=h[0].left.map((function(e,t){
    var r=y(b(t));
      return{
      x:r.x,y:r.y}})),x=M.map((function(e,t){
    return{
      t:t/(M.length-1),z:y(b(t)).z}})),j=y(v),z=c(a.key),C=z?"angle-".concat(z):"universal",S=s(a.key),I=t(t({
    catalogId:g,databaseId:n.id,label:n.name,category:n.category,laneCounts:[f],assets:n.assets,dimensions:{
      lengthMm:n.lengthMm,widthMm:n.widthMm,roadWidthMm:n.roadWidthMm,heightMm:n.heightMm}},"cliff"===a.kind&&5===f?{
    cliffDeckZ:n.peakMm*l}:{}),{},{
family:["crossover","rainbow","loop"].includes(a.kind)?"changer":a.angle?"curve":a.peak?"ramp":"straight",localPath:M,elevation:x,inlet:t(t({
  x:0,y:0,heading:0,connector:S?"universal":C},S?{
  acceptsConnectors:["universal",C]}:{}),"cliff"===a.kind?{
acceptsConnectors:["universal","angle-20","angle-30","angle-45","angle-60"]}:{}),outlet:{
x:j.x,y:j.y,heading:a.angle,connector:C},allowedRotations:[0,90,180,270],lengthMm:n.lengthMm,trackLengthMm:n.trackLengthMm,dimensionsStatus:"approved-estimate",elevationStatus:"approved-estimate",physical:{
wallHeightMm:50,unitsPerMm:l},databaseShape:t(t({},a),{},{
originZ:d.z,lanes:k}),source:"赛道数据库正式版.xlsx",sourceLabel:"正式数据库 · 建模尺寸",angleFamily:z},z?{
usageRule:o}:{});
u[g]||(u[g]={}),u[g][f]=I};
for(g.s();
!(m=g.n()).done;
)f()}catch(e){
g.e(e)}finally{
g.f()}var h=Object.fromEntries(Object.entries(u).map((function(e){
var n=r(e,2),a=n[0],i=n[1],l=i[3]||i[5];
  return[a,t(t({},l),{},{
laneCounts:Object.keys(i).map(Number),variants:i})]})));
module.exports={
catalog:h,resolveCatalog:function(e,t){
  return Object.fromEntries(Object.entries(e).flatMap((function(e){
    var n=r(e,2),a=n[0],i=n[1],l=i.variants?i.variants[t]:i;
      return l?[[a,l]]:[]})))},database:a,UNITS_PER_MM:l,ANGLE_USAGE_RULE:o,angleFamilyFromCatalogId:c,angleSlopeCatalogId:function(e){
  var t=arguments.length>1&&void 0!==arguments[1]?arguments[1]:3;
    return 20===Number(e)?5===Number(t)?"ramp-half":"jcjc-bank-approach":[30,45,60].includes(Number(e))?"slope-".concat(Number(e)):null},isAngleSlopeCatalogId:s,isAngleBankCatalogId:function(e){
  return/^bank-(?:straight|curve)-(20|30|45|60)$/.test(String(e||""))},isAngleCurveCatalogId:function(e){
  return/^bank-curve-(20|30|45|60)$/.test(String(e||""))}};

export default module.exports;
