/* eslint-disable */
// @ts-nocheck
// 由 tools/import-kunlun.cjs 从昆仑四驱小程序代码机械转换，请勿手工编辑。源模块：packages__track__data__track-module-catalog.js
import * as _babel from "./babel-helpers";
import * as _ns_track_database_runtime from "./track-database-runtime.js";
const __req_0 = () => _ns_track_database_runtime.default;
const module = { exports: {} };
const exports = module.exports;

"use strict";
  var e=_babel.slicedToArray;
  _babel.Objectentries;
  var t=_babel.typeof;
  _babel.Arrayincludes;
  var n=__req_0(),r=n.catalog,a=n.resolveCatalog,i=Object.freeze({
  database:{
    name:"赛道数据库正式版.xlsx"}});
  function l(e){
  var t=function(e){
    return e&&Number.isFinite(e.x)&&Number.isFinite(e.y)},n=function(e){
    return t(e)&&Number.isFinite(e.heading)&&"string"==typeof e.connector&&e.connector.length>0&&(void 0===e.pitch||Number.isFinite(e.pitch))&&(void 0===e.laneMap||Array.isArray(e.laneMap)&&[3,5].includes(e.laneMap.length)&&new Set(e.laneMap).size===e.laneMap.length&&e.laneMap.every((function(t){
      return Number.isInteger(t)&&t>=0&&t<e.laneMap.length})))};
    return Boolean(e&&"string"==typeof e.catalogId&&e.catalogId.length&&Array.isArray(e.laneCounts)&&e.laneCounts.length&&e.laneCounts.every((function(e){
    return[3,5].includes(e)}))&&Array.isArray(e.localPath)&&e.localPath.length>=2&&e.localPath.every(t)&&n(e.inlet)&&n(e.outlet)&&Math.hypot(e.localPath[0].x-e.inlet.x,e.localPath[0].y-e.inlet.y)<1e-6&&Math.hypot(e.localPath.at(-1).x-e.outlet.x,e.localPath.at(-1).y-e.outlet.y)<1e-6&&(null==e.lengthMm||Number.isFinite(e.lengthMm)&&e.lengthMm>0)&&Array.isArray(e.elevation)&&e.elevation.length>=2&&0===e.elevation[0].t&&1===e.elevation.at(-1).t&&e.elevation.every((function(t,n){
    return t&&Number.isFinite(t.t)&&Number.isFinite(t.z)&&t.t>=0&&t.t<=1&&(!n||t.t>e.elevation[n-1].t)})))}module.exports={
  TRACK_MODULE_CATALOG:r,TRACK_MODULE_REFERENCES:i,getTrackModuleDefinition:function(e,t){
    var n=a(r,t)[e];
      return n&&n.laneCounts.includes(Number(t))?n:null},isTrackModuleDefinition:l,validCustomDefinitions:function(n){
    return void 0===n||Boolean(n&&"object"===t(n)&&!Array.isArray(n)&&Object.entries(n).every((function(t){
      var n=e(t,2),a=n[0],i=n[1];
        return!Object.hasOwn(r,a)&&l(i)&&a===i.catalogId})))}};

export default module.exports;
