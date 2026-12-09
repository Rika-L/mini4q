"use strict";

const fs = require("node:fs");
const path = require("node:path");

/** 极简 JSON 持久化，只用于窗口位置，不引入额外依赖 */
function createStore(filePath) {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    data = {};
  }

  return {
    get(key, fallback) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback;
    },
    set(key, value) {
      data[key] = value;
    },
    save() {
      try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
      } catch {
        // 窗口状态写不进去不影响主流程
      }
    },
  };
}

module.exports = { createStore };
