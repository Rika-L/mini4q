/* eslint-disable */
// @ts-nocheck
/** 昆仑代码用到的 Babel 运行时助手（按 @babel/runtime 语义实现） */

export const slicedToArray = (arr, n) => {
  const out = Array.from(arr ?? []);
  if (Number.isFinite(n)) while (out.length < n) out.push(undefined);
  return out;
};

export const toConsumableArray = (arr) => Array.from(arr ?? []);

export const objectSpread2 = Object.assign;

export const defineProperty = (obj, key, value) => {
  Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
  return obj;
};

export const typeofHelper = (value) => typeof value;
export { typeofHelper as typeof };

/** 昆仑里允许传入 undefined 的 for-of；这里做容错处理，其余与 Babel 语义一致 */
export const createForOfIteratorHelper = (iterable) => {
  const list = iterable == null ? [] : Array.from(iterable);
  let index = 0;
  return {
    s() { index = 0; },
    n() { return { value: list[index], done: ++index > list.length }; },
    e(error) { throw error; },
    f() {},
  };
};

// 以下两个助手在昆仑代码里只用来加载 polyfill，语义由现代运行时原生提供
export const Objectentries = Object.entries;
export const Objectvalues = Object.values;
export const Arrayincludes = (arr, value) => arr.includes(value);
