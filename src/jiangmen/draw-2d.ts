/* eslint-disable */
// @ts-nocheck
/**
 * 江门四驱联盟 2D 绘制器：从 src/kunlun/canvas-renderer.js 机械翻译。
 * 仅调整 import 来源与导出；函数体、参数、控制流、常量与绘制顺序保持原样。
 */
import * as _babel from "./babel-helpers";
import * as _ns_track_crossover_visual from "./crossover-visual";
import * as _ns_track_start_arrow from "./start-arrow";
import * as _ns_track_road_print from "./road-print";
import * as _ns_track_scene from "./scene";
import { difficultyLabelText, findVisuallyJoinedCliffPorts } from "./visual-layout";
import { isAngleSlopeCatalogId } from "./runtime";
import { surfaceColors } from "./surface-colors";

const __req_0 = () => _ns_track_crossover_visual.default;
const __req_1 = () => ({ startArrow: _ns_track_start_arrow.startArrow });
const __req_2 = () => ({
  roadPrintFaces: _ns_track_road_print.roadPrintFaces,
  ROAD_PRINT_LABELS: _ns_track_road_print.ROAD_PRINT_LABELS,
});
const __req_3 = () => ({
  difficultyLabelModules: _ns_track_scene.difficultyLabelModules,
  difficultyLabelText,
  findVisuallyJoinedCliffPorts,
});
const __req_4 = () => ({ isAngleSlopeCatalogId });
const __req_5 = () => surfaceColors;

"use strict";
_babel.Arrayincludes;
var e = _babel.objectSpread2, t = _babel.toConsumableArray, n = _babel.createForOfIteratorHelper, a = _babel.slicedToArray, r = __req_0().crossoverSurfaces, i = __req_1().startArrow, l = __req_2(), o = l.roadPrintFaces, f = l.ROAD_PRINT_LABELS, c = __req_3(), s = c.difficultyLabelModules, h = c.difficultyLabelText, u = c.findVisuallyJoinedCliffPorts, d = __req_4().isAngleSlopeCatalogId, y = .25, x = 1;
function v(e, t) {
    var n = arguments.length > 2 && void 0 !== arguments[2] ? arguments[2] : 1, a = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : {
        x: 0, y: 0
    }, r = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : 1, i = Number.isFinite(r) && r > 0 ? r : 1, l = Math.max(.05, Math.min(e / 520, t / 460) * Math.max(y, Math.min(x, n || 1)) * i), o = e / 2 + (a.x || 0), f = t / 2 + (a.y || 0);
    return {
        scale: l, toScreen: function (e) {
            return {
                x: o + e.x * l, y: f + e.y * l
            };
        }, toWorld: function (e) {
            return {
                x: (e.x - o) / l, y: (e.y - f) / l
            };
        }
    };
}
var m = .02;
function g(e, t, n) {
    var r = t.map((function (e) {
        return n.toScreen(e);
    })), i = r.length - 1;
    e.moveTo(r[0].x, r[0].y);
    for (var l = new Set([0, i]), o = [[0, i]]; o.length;) {
        for (var f = o.pop(), c = a(f, 2), s = c[0], h = c[1], u = r[s], d = r[h], y = d.x - u.x, x = d.y - u.y, v = y * y + x * x, g = -1, p = m * m, b = s + 1; b < h; b++) {
            var S = r[b], M = v ? Math.max(0, Math.min(1, ((S.x - u.x) * y + (S.y - u.y) * x) / v)) : 0, k = Math.pow(S.x - u.x - M * y, 2) + Math.pow(S.y - u.y - M * x, 2);
            k >= p && (p = k, g = b);
        }
        g >= 0 && (l.add(g), o.push([s, g], [g, h]));
    }
    for (var w = 1; w <= i; w++)
        l.has(w) && e.lineTo(r[w].x, r[w].y);
}
function p(e, t, n) {
    var a = arguments.length > 3 && void 0 !== arguments[3] && arguments[3];
    t && t.length && (e.beginPath(), g(e, t, n), a && e.closePath());
}
function b(e) {
    var t, a = 0, r = n(e.left || []);
    try {
        for (r.s(); !(t = r.n()).done;) {
            var i = t.value;
            a = Math.max(a, i.z || 0);
        }
    }
    catch (e) {
        r.e(e);
    }
    finally {
        r.f();
    }
    var l, o = n(e.right || []);
    try {
        for (o.s(); !(l = o.n()).done;) {
            var f = l.value;
            a = Math.max(a, f.z || 0);
        }
    }
    catch (e) {
        o.e(e);
    }
    finally {
        o.f();
    }
    return a;
}
function S(e, t) {
    var n;
    return null !== (n = t.databaseShape) && void 0 !== n && n.fourUp ? e.slice().sort((function (e, t) {
        return b(e) - b(t) || e.laneIndex - t.laneIndex;
    })) : e;
}
function M(e, t) {
    return S((e.meshes || []).filter((function (e) {
        return e.moduleId === t.id;
    })), t);
}
function k(e) {
    var t;
    if ("rainbow-changer" !== (null === (t = e.databaseShape) || void 0 === t ? void 0 : t.key) || 3 !== e.databaseShape.lanes.length)
        return null;
    var n = e.pose.angle * Math.PI / 180, a = Math.cos(n), r = Math.sin(n), i = function (t, n) {
        var i = .12 * (1257 - t), l = .12 * (n - 172.5);
        return {
            x: e.pose.x + i * a - l * r, y: e.pose.y + i * r + l * a, z: 0
        };
    }, l = function (e, t, n) {
        for (var a = [], r = 0; r <= 12; r++)
            a.push(i(1257 - (1257 - e) * r / 12, t - n));
        for (var l = 1; l <= 96; l++) {
            var o = Math.PI * l / 96;
            a.push(i(e - n * Math.sin(o), t - n * Math.cos(o)));
        }
        for (var f = 1; f <= 12; f++)
            a.push(i(e + (1257 - e) * f / 12, t + n));
        return a;
    }, o = function (t, n, a, r, i) {
        return {
            moduleId: e.id, laneIndex: t, left: l(n, a, r), right: l(n, a, i)
        };
    };
    return [o(0, 717, 774.5, 659.5, 544.5), o(1, 717, 774.5, 544.5, 429.5), o(2, 602, 602, 602, 487)];
}
function w(e, t) {
    return k(t) || M(e, t);
}
var I = new WeakMap;
function T(e, a) {
    var r, i = new Map, l = n(e.meshes || []);
    try {
        for (l.s(); !(r = l.n()).done;) {
            var o = r.value;
            i.has(o.moduleId) || i.set(o.moduleId, []), i.get(o.moduleId).push(o);
        }
    }
    catch (e) {
        l.e(e);
    }
    finally {
        l.f();
    }
    var f, c = function (e) {
        var t, a = -1 / 0, r = n(i.get(e.id) || []);
        try {
            for (r.s(); !(t = r.n()).done;)
                for (var l = t.value, o = 0, f = [l.left || [], l.right || []]; o < f.length; o++) {
                    var c, s = n(f[o]);
                    try {
                        for (s.s(); !(c = s.n()).done;) {
                            var h = c.value;
                            Number.isFinite(h.z) && h.z > a && (a = h.z);
                        }
                    }
                    catch (e) {
                        s.e(e);
                    }
                    finally {
                        s.f();
                    }
                }
        }
        catch (e) {
            r.e(e);
        }
        finally {
            r.f();
        }
        return Number.isFinite(a) ? a : 0;
    }, s = (e.modules || []).map((function (e, t) {
        return {
            module: e, index: t, top: c(e)
        };
    })).sort((function (e, t) {
        return e.top - t.top || t.index - e.index;
    })), h = [], u = n(s);
    try {
        for (u.s(); !(f = u.n()).done;) {
            var d = f.value.module;
            a.has(d.id) && h.push.apply(h, t(k(d) || S(i.get(d.id) || [], d)));
        }
    }
    catch (e) {
        u.e(e);
    }
    finally {
        u.f();
    }
    return h;
}
function P(e) {
    var t;
    return "rainbow" === (null === (t = e.databaseShape) || void 0 === t ? void 0 : t.kind);
}
function F(e, n) {
    var a, r = w(e, n);
    if ("rainbow-changer" === (null === (a = n.databaseShape) || void 0 === a ? void 0 : a.key) && 3 === n.databaseShape.lanes.length)
        return r.map((function (e) {
            return [].concat(t(e.left), t(e.right.slice().reverse()));
        }));
    var i = r.filter((function (e) {
        return 0 === b(e);
    })), l = r.filter((function (e) {
        return b(e) > 0;
    })), o = i.map((function (e) {
        return [].concat(t(e.left), t(e.right.slice().reverse()));
    }));
    return l.length && o.push([].concat(t(l[0].left), t(l.at(-1).right.slice().reverse()))), o;
}
function W(e, a, r, i) {
    var l = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : {}, o = P(r) ? F(a, r) : [[].concat(t(r.boundaries[0]), t(r.boundaries.at(-1).slice().reverse()))];
    l.lineDash && e.setLineDash(l.lineDash);
    var f, c = n(o);
    try {
        for (c.s(); !(f = c.n()).done;) {
            p(e, f.value, i, !0), l.fillStyle && (e.fillStyle = l.fillStyle, e.fill()), !1 !== l.stroke && (e.strokeStyle = l.strokeStyle || "#185aac", e.lineWidth = l.lineWidth || 2.5, e.stroke());
        }
    }
    catch (e) {
        c.e(e);
    }
    finally {
        c.f();
    }
    l.lineDash && e.setLineDash([]);
}
function C(e, t, n, a, r, i) {
    var l = Math.min(i, a / 2, r / 2);
    e.beginPath(), e.moveTo(t + l, n), e.lineTo(t + a - l, n), e.quadraticCurveTo(t + a, n, t + a, n + l), e.lineTo(t + a, n + r - l), e.quadraticCurveTo(t + a, n + r, t + a - l, n + r), e.lineTo(t + l, n + r), e.quadraticCurveTo(t, n + r, t, n + r - l), e.lineTo(t, n + l), e.quadraticCurveTo(t, n, t + l, n), e.closePath();
}
function B(e, t) {
    var n = e / 375;
    return {
        x: e - 137.2 * n, y: t - ((arguments.length > 2 && void 0 !== arguments[2] ? arguments[2] : 17) + 36) * n, width: 123.2 * n, height: 36 * n, unit: n
    };
}
function z(e, t, n, a) {
    var r = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : {}, i = B(t, n, r.bottom), l = i.x, o = i.y, f = i.width, c = i.height, s = i.unit, h = null == r.minZoom ? y : r.minZoom, u = null == r.maxZoom ? x : r.maxZoom, d = .8 * s;
    C(e, l, o, f, c, 11 * d), e.fillStyle = "#ffffff", e.fill(), e.strokeStyle = "#d9e3ef", e.lineWidth = 1, e.stroke(), e.beginPath(), e.moveTo(l + 46 * d, o + 10 * d), e.lineTo(l + 46 * d, o + 35 * d), e.moveTo(l + 108 * d, o + 10 * d), e.lineTo(l + 108 * d, o + 35 * d), e.strokeStyle = "#e9edf3", e.stroke(), e.textBaseline = "middle", e.textAlign = "center", e.font = "600 ".concat(22 * d, "px sans-serif"), e.fillStyle = a <= h ? "#c5cfda" : "#185aac", e.fillText("−", l + 23 * d, o + 22 * d), e.fillStyle = "#243b5e", e.font = "700 ".concat(12 * d, "px sans-serif"), e.fillText("".concat(Math.round(100 * a), "%"), l + 77 * d, o + 23 * d), e.fillStyle = a >= u ? "#c5cfda" : "#185aac", e.font = "600 ".concat(22 * d, "px sans-serif"), e.fillText("＋", l + 131 * d, o + 22 * d);
}
function L(e) {
    var t = e / 375;
    return {
        x: 12 * t, y: (arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : 12) * t, width: 76 * t, height: 28 * t, unit: t
    };
}
var Y = 45, D = 12;
function X(e) {
    return L(e, Y);
}
function A(e, t, n) {
    var a = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : {}, r = "2d" === a.variant, i = L(t, a.top), l = i.x, o = i.y, f = i.width, c = i.height, s = i.unit;
    C(e, l, o, f, c, c / 2), e.fillStyle = r ? n ? "#e9f5ffed" : "#ffffffed" : n ? "#123a55eb" : "#101b2bcc", e.fill(), e.strokeStyle = r ? n ? "#185aacc7" : "#8190a075" : n ? "#65d8ffc7" : "#8190a075", e.lineWidth = 1, e.stroke(), e.fillStyle = r ? n ? "#185aac" : "#53647bd1" : n ? "#8fe3fff0" : "#c6d0dad1", e.font = "700 ".concat(10 * s, "px sans-serif"), e.textAlign = "center", e.textBaseline = "middle", e.fillText("难点说明", l + f / 2, o + c / 2 + .5 * s);
}
function E(e, t, n, a) {
    var r = function (e, t, n) {
        return (t.x - e.x) * (n.y - e.y) - (t.y - e.y) * (n.x - e.x);
    }, i = r(e, t, n), l = r(e, t, a), o = r(n, a, e), f = r(n, a, t);
    return (i > 0 && l < 0 || i < 0 && l > 0) && (o > 0 && f < 0 || o < 0 && f > 0);
}
function N(e, t) {
    if (!t || t.length < 3)
        return !1;
    var n = [{
            x: e.x, y: e.y
        }, {
            x: e.x + e.width, y: e.y
        }, {
            x: e.x + e.width, y: e.y + e.height
        }, {
            x: e.x, y: e.y + e.height
        }];
    if (n.some((function (e) {
        return function (e, t) {
            for (var n = !1, a = 0, r = t.length - 1; a < t.length; r = a++) {
                var i = t[a], l = t[r];
                i.y > e.y != l.y > e.y && e.x < (l.x - i.x) * (e.y - i.y) / (l.y - i.y || 1e-9) + i.x && (n = !n);
            }
            return n;
        }(e, t);
    })))
        return !0;
    if (t.some((function (t) {
        return t.x >= e.x && t.x <= e.x + e.width && t.y >= e.y && t.y <= e.y + e.height;
    })))
        return !0;
    for (var a = 0; a < n.length; a++)
        for (var r = n[a], i = n[(a + 1) % n.length], l = 0; l < t.length; l++)
            if (E(r, i, t[l], t[(l + 1) % t.length]))
                return !0;
    return !1;
}
function q(e, t) {
    return {
        x: e.x - t, y: e.y - t, width: e.width + 2 * t, height: e.height + 2 * t
    };
}
function R(e, t) {
    return e.x < t.maxX && e.x + e.width > t.minX && e.y < t.maxY && e.y + e.height > t.minY;
}
function Z(e, t, n) {
    var a = "function" == typeof e ? e(t) : null;
    return a && Number.isFinite(a.width) ? a.width : String(t).length * n * .92;
}
function O(e) {
    var t = e.labels || [], a = (e.roadPolygons || []).filter((function (e) {
        return e && e.length >= 3;
    })), r = e.width, i = e.height, l = e.unit || 1, o = e.fontSize || 10 * l, f = e.reserved || [], c = e.measureText, s = [], h = [], u = [], d = 5 * l, y = 2 * l, x = 3 * l, v = [{
            x: 0, y: -1
        }, {
            x: 0, y: 1
        }, {
            x: -1, y: 0
        }, {
            x: 1, y: 0
        }, {
            x: -.7071, y: -.7071
        }, {
            x: .7071, y: -.7071
        }, {
            x: -.7071, y: .7071
        }, {
            x: .7071, y: .7071
        }], m = [20, 30, 42, 56, 72, 90, 112, 136].map((function (e) {
        return e * l;
    })), g = a.flat(), p = a.map((function (e) {
        var t, a = 1 / 0, r = 1 / 0, i = -1 / 0, l = -1 / 0, o = n(e);
        try {
            for (o.s(); !(t = o.n()).done;) {
                var f = t.value;
                f.x < a && (a = f.x), f.x > i && (i = f.x), f.y < r && (r = f.y), f.y > l && (l = f.y);
            }
        }
        catch (e) {
            o.e(e);
        }
        finally {
            o.f();
        }
        return {
            minX: a, minY: r, maxX: i, maxY: l
        };
    })), b = g.length ? {
        x: g.reduce((function (e, t) {
            return e + t.x;
        }), 0) / g.length, y: g.reduce((function (e, t) {
            return e + t.y;
        }), 0) / g.length
    } : {
        x: r / 2, y: i / 2
    }, S = t.map((function (e, t) {
        return {
            label: e, index: t, width: Z(c, e.text, o) + 8 * l, height: o + 8 * l
        };
    })), M = function (e) {
        return e.x >= d && e.y >= d && e.x + e.width <= r - d && e.y + e.height <= i - d;
    }, k = function (e, t) {
        var n = arguments.length > 2 && void 0 !== arguments[2] ? arguments[2] : 0;
        return !t.some((function (t) {
            return a = e, r = q(t, n), a.x < r.x + r.width && a.x + a.width > r.x && a.y < r.y + r.height && a.y + a.height > r.y;
            var a, r;
        }));
    };
    function w(e, t) {
        var r, i = e.label.point, o = Math.atan2(i.y - b.y, i.x - b.x), c = [], s = n(v);
        try {
            for (s.s(); !(r = s.n()).done;) {
                var h, u = r.value, d = n(m);
                try {
                    var g = function () {
                        var n = h.value, r = i.x + u.x * n, s = i.y + u.y * n, d = {
                            x: r - e.width / 2, y: s - e.height / 2, width: e.width, height: e.height
                        };
                        if (!M(d))
                            return 0;
                        if (!k(d, f, x) || !k(d, t, x))
                            return 0;
                        var v = q(d, y);
                        if (a.some((function (e, t) {
                            return R(v, p[t]) && N(v, e);
                        })))
                            return 0;
                        var m = Math.max(d.x, Math.min(i.x, d.x + d.width)), g = Math.max(d.y, Math.min(i.y, d.y + d.height)), b = Math.hypot(m - i.x, g - i.y), S = Math.atan2(u.y, u.x), w = Math.abs(Math.atan2(Math.sin(S - o), Math.cos(S - o)));
                        c.push({
                            text: e.label.text, index: e.index, anchor: {
                                x: i.x, y: i.y
                            }, box: d, line: {
                                x1: i.x, y1: i.y, x2: m, y2: g
                            }, cost: n + .35 * b + 8 * w * l
                        });
                    };
                    for (d.s(); !(h = d.n()).done;)
                        g();
                }
                catch (e) {
                    d.e(e);
                }
                finally {
                    d.f();
                }
            }
        }
        catch (e) {
            s.e(e);
        }
        finally {
            s.f();
        }
        return c.sort((function (e, t) {
            return e.cost - t.cost;
        }));
    }
    var I, T = S.map((function (e) {
        return {
            entry: e, count: w(e, []).length
        };
    })).sort((function (e, t) {
        return e.count - t.count || t.entry.width - e.entry.width || e.entry.index - t.entry.index;
    })), P = n(T);
    try {
        for (P.s(); !(I = P.n()).done;) {
            var F = I.value.entry, W = w(F, s)[0];
            W ? (s.push(W.box), h.push(W)) : u.push({
                text: F.label.text, index: F.index, number: u.length + 1, point: F.label.point
            });
        }
    }
    catch (e) {
        P.e(e);
    }
    finally {
        P.f();
    }
    return h.sort((function (e, t) {
        return e.index - t.index;
    })), {
        labels: h, fallback: u
    };
}
function _(a, r, i, l, o) {
    var f = arguments.length > 5 && void 0 !== arguments[5] ? arguments[5] : {}, c = l.difficultyLabels || [];
    if (c.length) {
        var s = r / 375, h = 10 * s, u = "2d" === f.variant, d = f.reserved ? f.reserved.slice() : [L(r, f.toggleTop), B(r, i, 52)].concat(t(f.extraReserved || []));
        f.disclaimer && d.push({
            x: 10 * s, y: i - 49 * s, width: r - 20 * s, height: 39 * s
        }), f.startBox && d.push(f.startBox);
        var y, x = (l.faces || []).filter((function (e) {
            return "road" === e.type;
        })).map((function (e) {
            return e.points.map(o);
        })), v = O({
            labels: c.map((function (t) {
                return e(e({}, t), {}, {
                    point: o(t.point)
                });
            })), roadPolygons: x, width: r, height: i, reserved: d, fontSize: h, unit: s, measureText: function (e) {
                return "function" == typeof a.measureText ? a.measureText(e) : null;
            }
        }), m = u ? "#185aacb8" : "#66d4fa80", g = u ? "#fffffff2" : "#101b2be8", p = u ? "#b9d3ef" : "#8fe3ff55", b = u ? "#123a55" : "#83dfff", S = n(v.labels);
        try {
            for (S.s(); !(y = S.n()).done;) {
                var M = y.value;
                a.beginPath(), a.moveTo(M.line.x1, M.line.y1), a.lineTo(M.line.x2, M.line.y2), a.strokeStyle = m, a.lineWidth = Math.max(.65, .75 * s), a.stroke(), C(a, M.box.x, M.box.y, M.box.width, M.box.height, 3 * s), a.fillStyle = g, a.fill(), a.strokeStyle = p, a.lineWidth = Math.max(.5, .6 * s), a.stroke(), a.fillStyle = b, a.font = "600 ".concat(h, "px sans-serif"), a.textAlign = "center", a.textBaseline = "middle", a.fillText(M.text, M.box.x + M.box.width / 2, M.box.y + M.box.height / 2), a.beginPath(), a.arc(M.anchor.x, M.anchor.y, 1.6 * s, 0, 2 * Math.PI), a.fillStyle = m, a.fill();
            }
        }
        catch (e) {
            S.e(e);
        }
        finally {
            S.f();
        }
        if (v.fallback.length) {
            var k, w = 5.4 * s, I = n(v.fallback);
            try {
                for (I.s(); !(k = I.n()).done;) {
                    var T = k.value, P = T.point;
                    a.beginPath(), a.arc(P.x, P.y, w, 0, 2 * Math.PI), a.fillStyle = u ? "#fffffff2" : "#101b2be8", a.fill(), a.strokeStyle = u ? "#185aac" : "#8fe3ff", a.lineWidth = Math.max(.6, .65 * s), a.stroke(), a.fillStyle = u ? "#185aac" : "#8fe3ff", a.font = "700 ".concat(6.5 * s, "px sans-serif"), a.textAlign = "center", a.textBaseline = "middle", a.fillText(String(T.number), P.x, P.y + .3 * s);
                }
            }
            catch (e) {
                I.e(e);
            }
            finally {
                I.f();
            }
            var F = 8 * s, W = 12 * s, z = Math.max.apply(Math, t(v.fallback.map((function (e) {
                return Z(a.measureText ? function (e) {
                    return a.measureText(e);
                } : null, "".concat(e.number, ". ").concat(e.text), F) + 14 * s;
            })))), Y = v.fallback.length * W + 7 * s, D = 8 * s, X = i - Y - (f.disclaimer ? 46 * s : 8 * s);
            C(a, D, X, z, Y, 5 * s), a.fillStyle = g, a.fill(), a.strokeStyle = p, a.lineWidth = Math.max(.5, .6 * s), a.stroke(), a.fillStyle = b, a.font = "600 ".concat(F, "px sans-serif"), a.textAlign = "left", a.textBaseline = "middle", v.fallback.forEach((function (e, t) {
                a.fillText("".concat(e.number, ". ").concat(e.text), D + 6 * s, X + 5 * s + t * W);
            }));
        }
    }
}
function V(e) {
    var t, a = 1 / 0, r = -1 / 0, i = 1 / 0, l = -1 / 0, o = function (e) {
        e && Number.isFinite(e.x) && Number.isFinite(e.y) && (a = Math.min(a, e.x), r = Math.max(r, e.x), i = Math.min(i, e.y), l = Math.max(l, e.y));
    }, f = n(e.modules || []);
    try {
        for (f.s(); !(t = f.n()).done;) {
            var c, s = t.value, h = n(s.boundaries || []);
            try {
                for (h.s(); !(c = h.n()).done;) {
                    var u, d = c.value, y = n(d);
                    try {
                        for (y.s(); !(u = y.n()).done;) {
                            o(u.value);
                        }
                    }
                    catch (e) {
                        y.e(e);
                    }
                    finally {
                        y.f();
                    }
                }
            }
            catch (e) {
                h.e(e);
            }
            finally {
                h.f();
            }
            var x, v = n(s.centerline || []);
            try {
                for (v.s(); !(x = v.n()).done;) {
                    o(x.value);
                }
            }
            catch (e) {
                v.e(e);
            }
            finally {
                v.f();
            }
            o(s.inlet), o(s.outlet);
        }
    }
    catch (e) {
        f.e(e);
    }
    finally {
        f.f();
    }
    return Number.isFinite(a) ? {
        minX: a, maxX: r, minY: i, maxY: l
    } : {
        minX: -1, maxX: 1, minY: -1, maxY: 1
    };
}
function j(e, t, n) {
    var a = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : .06, r = e * a, i = t * a, l = Math.max(1, n.maxX - n.minX), o = Math.max(1, n.maxY - n.minY), f = Math.max(.01, Math.min((e - 2 * r) / l, (t - 2 * i) / o)), c = (n.minX + n.maxX) / 2, s = (n.minY + n.maxY) / 2, h = e / 2 - c * f, u = t / 2 - s * f;
    return {
        scale: f, toScreen: function (e) {
            return {
                x: h + e.x * f, y: u + e.y * f
            };
        }, toWorld: function (e) {
            return {
                x: (e.x - h) / f, y: (e.y - u) / f
            };
        }
    };
}
function G(e, t, n, a) {
    var r = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : {};
    e.strokeStyle = r.strokeStyle || "#8F8C86", e.lineWidth = r.lineWidth || 1, p(e, t, a), e.stroke(), p(e, n, a), e.stroke(), r.hideStart || (p(e, [t[0], n[0]], a), e.stroke()), r.hideEnd || (p(e, [t.at(-1), n.at(-1)], a), e.stroke());
}
var J = new WeakMap;
function H(a, l, c, y, x, m) {
    var b, S, M = arguments.length > 6 && void 0 !== arguments[6] ? arguments[6] : {}, k = M.transform || v(l, c, M.zoom, M.viewport, M.displayScale);
    a.clearRect(0, 0, l, c), a.fillStyle = "#ffffff", a.fillRect(0, 0, l, c), a.strokeStyle = "#e8edf3", a.lineWidth = .7;
    if (!1 !== M.showGrid) {
        var F = 48 * Math.max(.05, Math.min(l / 520, c / 460)), B = ((l / 2 + ((null === (b = M.viewport) || void 0 === b ? void 0 : b.x) || 0)) % F + F) % F, L = ((c / 2 + ((null === (S = M.viewport) || void 0 === S ? void 0 : S.y) || 0)) % F + F) % F;
        a.beginPath();
        for (var Y = B; Y < l; Y += F)
            a.moveTo(Y, 0), a.lineTo(Y, c);
        for (var E = L; E < c; E += F)
            a.moveTo(0, E), a.lineTo(l, E);
        a.stroke();
    }
    var N, q = new Set((y.connections || []).filter((function (e) {
        return e.connected;
    })).flatMap((function (e) {
        return ["".concat(e.from, ":").concat(e.fromPort || "outlet"), "".concat(e.to, ":").concat(e.toPort || "inlet")];
    }))), R = u(y.modules, y.meshes), Z = new Map((y.modules || []).map((function (e) {
        return [e.id, e];
    }))), O = new Map, V = M.excludeModuleId, j = Number(M.zoom || 1) <= .5, H = n(y.modules || []);
    try {
        for (H.s(); !(N = H.n()).done;) {
            var U = N.value;
            if (U.id !== V && P(U)) {
                var K = U.id === M.selectedModuleId, Q = (M.replacementTargetIds || []).includes(U.id);
                (K || Q) && W(a, y, U, k, {
                    lineDash: Q ? [6, 4] : null, lineWidth: K ? 5 : 4.5
                });
            }
        }
    }
    catch (e) {
        H.e(e);
    }
    finally {
        H.f();
    }
    var $, ee = new Map, te = n(T(y, Z));
    try {
        var ne = function () {
            var r, l = $.value;
            if (l.moduleId === V)
                return 0;
            var c = Z.get(l.moduleId), s = c && m[c.catalogId];
            if ("rainbow-changer" === (null == c || null === (r = c.databaseShape) || void 0 === r ? void 0 : r.key) && 3 === c.databaseShape.lanes.length)
                return p(a, [].concat(t(l.left), t(l.right.slice().reverse())), k, !0), a.fillStyle = 2 === l.laneIndex ? "#FFBF00" : "#F7F6F2", a.fill(), G(a, l.left, l.right, k, {
                    strokeStyle: "#898C8E", hideStart: q.has("".concat(l.moduleId, ":inlet")), hideEnd: q.has("".concat(l.moduleId, ":outlet"))
                }), 0;
            if (null != c && c.databaseShape) {
                var h = c.databaseShape, u = h.lanes[l.laneIndex], x = __req_5().surfaceColor;
                if ("cliff" === h.kind) {
                    var v, b;
                    if (0 !== l.laneIndex)
                        return 0;
                    var S = w(y, c).slice().sort((function (e, t) {
                        return e.laneIndex - t.laneIndex;
                    })), M = (null === (v = S[0]) || void 0 === v ? void 0 : v.left) || c.boundaries[0], T = (null === (b = S.at(-1)) || void 0 === b ? void 0 : b.right) || c.boundaries.at(-1);
                    return p(a, [].concat(t(M), t(T.slice().reverse())), k, !0), a.fillStyle = "#E65459", a.fill(), G(a, M, T, k, {
                        strokeStyle: "#9B494B", hideStart: q.has("".concat(c.id, ":inlet")) || R.has("".concat(c.id, ":inlet")), hideEnd: q.has("".concat(c.id, ":outlet")) || R.has("".concat(c.id, ":outlet"))
                    }), 0;
                }
                var P = l.left.length - 1, F = J.get(u);
                F || (F = Array.from({
                    length: P
                }, (function (t, n) {
                    var a = n + 1;
                    if ("local-small-ba" === h.key || "local-ab" === h.key) {
                        var r = "local-ab" === h.key ? 100 : 75, i = function (e) {
                            var t = e / P * 96, n = t <= 39 ? t / 39 : t <= 63 ? 1 - .6 * (t - 39) / 24 : .4 - .4 * (t - 63) / 33;
                            return Math.round(r * n * 1e3) / 1e3 * .12;
                        }, l = i(a - 1), o = i(a);
                        return x(e(e({}, h), {}, {
                            peak: r
                        }), (l + o + o + l) / 4 / .12, (a - .5) / P);
                    }
                    var f = (u.left[a - 1].z + u.left[a].z + u.right[a].z + u.right[a - 1].z) / 4 / .12 + h.originZ;
                    return x(h, f, (a - .5) / P);
                })), J.set(u, F));
                var W = function (e) {
                    return F[e - 1];
                };
                if (d(c.catalogId) && "function" == typeof a.createLinearGradient) {
                    if (!ee.has(c.id)) {
                        var C = k.toScreen(l.left[0]), B = k.toScreen(l.left.at(-1)), z = a.createLinearGradient(C.x, C.y, B.x, B.y);
                        if (z && "function" == typeof z.addColorStop) {
                            for (var L = B.x - C.x, Y = B.y - C.y, D = L * L + Y * Y, X = 1; X <= P; X++) {
                                var A = k.toScreen({
                                    x: (l.left[X - 1].x + l.left[X].x) / 2, y: (l.left[X - 1].y + l.left[X].y) / 2
                                }), E = D ? ((A.x - C.x) * L + (A.y - C.y) * Y) / D : 0;
                                z.addColorStop(Math.max(0, Math.min(1, E)), W(X));
                            }
                            ee.set(c.id, z);
                        }
                        else
                            ee.set(c.id, null);
                    }
                    var N = ee.get(c.id);
                    if (N)
                        return p(a, [].concat(t(l.left), t(l.right.slice().reverse())), k, !0), a.fillStyle = N, a.fill(), G(a, l.left, l.right, k, {
                            hideStart: q.has("".concat(c.id, ":inlet")), hideEnd: q.has("".concat(c.id, ":outlet"))
                        }), 0;
                }
                for (var _ = q.has("".concat(l.moduleId, ":inlet")), j = q.has("".concat(l.moduleId, ":outlet")), H = 1; H < l.left.length;) {
                    var U = W(H);
                    if ("start" !== h.key) {
                        for (var K = H; K + 1 < l.left.length && W(K + 1) === U;)
                            K++;
                        var Q = H - 1, te = [].concat(t(l.left.slice(Q, K + 1)), t(l.right.slice(Q, K + 1).reverse()));
                        p(a, te, k, !0), a.fillStyle = U, a.fill(), a.strokeStyle = U, a.lineWidth = .7;
                        var ne = _ && 0 === Q, ae = j && K === P;
                        if (ne || ae) {
                            a.beginPath();
                            var re = function (e) {
                                return g(a, e, k);
                            };
                            re(l.left.slice(Q, K + 1)), re(l.right.slice(Q, K + 1)), ae || re([l.left[K], l.right[K]]), ne || re([l.left[Q], l.right[Q]]), a.stroke();
                        }
                        else
                            a.stroke();
                        H = K + 1;
                    }
                    else {
                        var ie = [l.left[H - 1], l.left[H], l.right[H], l.right[H - 1]];
                        p(a, ie, k, !0), a.fillStyle = "#F7F6F2", a.fill(), O.has(c.id) || O.set(c.id, i(c).outline), a.save(), p(a, O.get(c.id), k, !0), a.clip(), p(a, ie, k, !0), a.fillStyle = U, a.fill(), a.strokeStyle = a.fillStyle, a.lineWidth = .7, a.stroke(), a.restore(), H++;
                    }
                }
                if (f[c.catalogId]) {
                    a.beginPath();
                    var le, oe = n(function (e, t) {
                        var n = I.get(e);
                        return n || (n = new Map, I.set(e, n)), n.has(t.id) || n.set(t.id, o(t.catalogId, w(e, t).slice().sort((function (e, t) {
                            return e.laneIndex - t.laneIndex;
                        })))), n.get(t.id);
                    }(y, c));
                    try {
                        for (oe.s(); !(le = oe.n()).done;) {
                            var fe = le.value;
                            fe.laneIndex === l.laneIndex && (fe.points.forEach((function (e, t) {
                                var n = k.toScreen(e);
                                t ? a.lineTo(n.x, n.y) : a.moveTo(n.x, n.y);
                            })), a.closePath());
                        }
                    }
                    catch (e) {
                        oe.e(e);
                    }
                    finally {
                        oe.f();
                    }
                    a.fillStyle = "rgba(255,255,255,0.5)", a.fill();
                }
                if (G(a, l.left, l.right, k, {
                    hideStart: q.has("".concat(l.moduleId, ":inlet")), hideEnd: q.has("".concat(l.moduleId, ":outlet"))
                }), "three-faces" === h.profileStyle)
                    for (var ce = 0, se = [1 / 3, 2 / 3]; ce < se.length; ce++) {
                        var he = se[ce], ue = Math.round(he * (l.left.length - 1));
                        p(a, [l.left[ue], l.right[ue]], k), a.strokeStyle = "#4F5F70", a.stroke();
                    }
                return 0;
            }
            if ("crossover" === (null == c ? void 0 : c.catalogId))
                return 0;
            p(a, [].concat(t(l.left), t(l.right.slice().reverse())), k, !0);
            var de = c && ["bank", "jcjc-bank-approach"].includes(c.catalogId), ye = s && "ramp" === s.family;
            if (ye && "function" == typeof a.createLinearGradient) {
                var xe = k.toScreen(c.inlet), ve = k.toScreen(c.outlet), me = a.createLinearGradient(xe.x, xe.y, ve.x, ve.y);
                me ? (me.addColorStop(0, de ? "#dfa35d" : "#e7d85f"), me.addColorStop(1, "#e9e5df"), a.fillStyle = me) : a.fillStyle = de ? "#e9c490" : "#eee39b";
            }
            else
                a.fillStyle = de ? "#e9c490" : ye ? "#eee39b" : "#e9e5df";
            a.fill(), G(a, l.left, l.right, k, {
                strokeStyle: "#a7a19b", hideStart: q.has("".concat(l.moduleId, ":inlet")), hideEnd: q.has("".concat(l.moduleId, ":outlet"))
            });
        };
        for (te.s(); !($ = te.n()).done;)
            ne();
    }
    catch (e) {
        te.e(e);
    }
    finally {
        te.f();
    }
    var ae, re = n(y.modules || []);
    try {
        for (re.s(); !(ae = re.n()).done;) {
            var ie, le = ae.value;
            le.id !== V && "single-side-jump" === (null === (ie = le.databaseShape) || void 0 === ie ? void 0 : ie.kind) && G(a, le.boundaries[0], le.boundaries.at(-1), k, {
                strokeStyle: "#898C8E", hideStart: q.has("".concat(le.id, ":inlet")), hideEnd: q.has("".concat(le.id, ":outlet"))
            });
        }
    }
    catch (e) {
        re.e(e);
    }
    finally {
        re.f();
    }
    !function (e, t, a, r, i, l) {
        var o, f = __req_5().surfaceColor, c = n(t.connections || []);
        try {
            for (c.s(); !(o = c.n()).done;) {
                var s = o.value;
                if (s.connected && s.from !== l && s.to !== l) {
                    var h = a.get(s.to);
                    if (h) {
                        var u = "inlet" === (s.toPort || "inlet"), d = h.centerline || [];
                        if (!(d.length < 2)) {
                            var y = r.toScreen(d.at(u ? 0 : -1)), x = r.toScreen(d.at(u ? 1 : -2)), v = u ? x.x - y.x : y.x - x.x, m = u ? x.y - y.y : y.y - x.y, g = Math.hypot(v, m);
                            if (g) {
                                var p, b = {
                                    x: v / g, y: m / g
                                }, S = .75, M = h.databaseShape, k = n(w(t, h));
                                try {
                                    for (k.s(); !(p = k.n()).done;) {
                                        var I = p.value, T = u ? 0 : -1, P = r.toScreen(I.left.at(T)), F = r.toScreen(I.right.at(T));
                                        if (e.beginPath(), e.moveTo(P.x - b.x * S, P.y - b.y * S), e.lineTo(P.x + b.x * S, P.y + b.y * S), e.lineTo(F.x + b.x * S, F.y + b.y * S), e.lineTo(F.x - b.x * S, F.y - b.y * S), e.closePath(), "rainbow-changer" === (null == M ? void 0 : M.key) && 3 === M.lanes.length)
                                            e.fillStyle = 2 === I.laneIndex ? "#FFBF00" : "#F7F6F2";
                                        else if (M) {
                                            var W = M.lanes[I.laneIndex], C = u ? 0 : W.left.length - 1, B = (W.left[C].z + W.right[C].z) / 2 / .12 + M.originZ;
                                            e.fillStyle = f(M, B, u ? 0 : 1);
                                        }
                                        else {
                                            var z = i[h.catalogId];
                                            e.fillStyle = "ramp" === (null == z ? void 0 : z.family) ? "#eee39b" : "#e9e5df";
                                        }
                                        e.fill();
                                    }
                                }
                                catch (e) {
                                    k.e(e);
                                }
                                finally {
                                    k.f();
                                }
                            }
                        }
                    }
                }
            }
        }
        catch (e) {
            c.e(e);
        }
        finally {
            c.f();
        }
    }(a, y, Z, k, m, V), function (e, t, a, r, i) {
        var l, o = n(t.connections || []);
        try {
            for (o.s(); !(l = o.n()).done;) {
                var f = l.value;
                if (f.connected && f.from !== i && f.to !== i) {
                    var c = a.get(f.to);
                    if (c) {
                        var s, h = "inlet" === (f.toPort || "inlet") ? 0 : -1, u = n(w(t, c));
                        try {
                            for (u.s(); !(s = u.n()).done;) {
                                var d = s.value, y = r.toScreen(d.left.at(h)), x = r.toScreen(d.right.at(h));
                                e.beginPath(), e.moveTo(y.x, y.y), e.lineTo(x.x, x.y), e.strokeStyle = "#8F8C86", e.lineWidth = 1, e.stroke();
                            }
                        }
                        catch (e) {
                            u.e(e);
                        }
                        finally {
                            u.f();
                        }
                    }
                }
            }
        }
        catch (e) {
            o.e(e);
        }
        finally {
            o.f();
        }
    }(a, y, Z, k, V);
    var oe, fe = null, ce = n(y.modules || []);
    try {
        var se = function () {
            var e, t = oe.value;
            if (t.id === V)
                return 1;
            if ("crossover" === t.catalogId && !t.databaseShape) {
                var i, l = t.pose.angle * Math.PI / 180, o = function (e) {
                    return e.map((function (e) {
                        return {
                            x: t.pose.x + e.x * Math.cos(l) - e.y * Math.sin(l), y: t.pose.y + e.x * Math.sin(l) + e.y * Math.cos(l)
                        };
                    }));
                }, f = n(r(x.laneCount));
                try {
                    for (f.s(); !(i = f.n()).done;) {
                        var c = i.value;
                        p(a, o(c.outline), k, !0), a.fillStyle = "#e9e5df", a.fill(), a.strokeStyle = "#9a948e", a.lineWidth = 1, a.stroke();
                        var s, h = n(c.boundaries.slice(1, -1));
                        try {
                            for (h.s(); !(s = h.n()).done;) {
                                var u = s.value;
                                p(a, o(u), k), a.stroke();
                            }
                        }
                        catch (e) {
                            h.e(e);
                        }
                        finally {
                            h.f();
                        }
                    }
                }
                catch (e) {
                    f.e(e);
                }
                finally {
                    f.f();
                }
            }
            var d = t.id === M.selectedModuleId;
            (M.replacementTargetIds || []).includes(t.id) && (P(t) || W(a, y, t, k, {
                lineDash: [6, 4]
            })), d && W(a, y, t, k, {
                fillStyle: "#185aac12", stroke: !P(t)
            });
            var v = x && x.startLine === t.id;
            if ("start" === (null === (e = t.databaseShape) || void 0 === e ? void 0 : e.key)) {
                var m = k.toScreen(t.centerline[Math.floor(t.centerline.length / 2)]);
                a.font = "bold 11px sans-serif", a.fillStyle = "#24405F", a.textAlign = "center", a.fillText("Start", m.x, m.y), fe = {
                    x: m.x - 20, y: m.y - 10, width: 40, height: 20
                };
            }
            if (v && !t.databaseShape) {
                for (var g = k.toScreen(t.inlet), b = t.inlet.heading * Math.PI / 180, S = Math.cos(b), w = Math.sin(b), I = -w, T = S, F = ["#e75d63", "#eca04f", "#ebd45d", "#5dbb86", "#529fd6", "#8c73c1"], B = 14 * x.laneCount * k.scale / 2, z = 0; z < F.length; z++) {
                    var L = z * B * 2 / F.length - B, Y = (z + 1) * B * 2 / F.length - B, D = {
                        x: g.x + I * L + 2 * S, y: g.y + T * L + 2 * w
                    }, X = {
                        x: g.x + I * Y + 2 * S, y: g.y + T * Y + 2 * w
                    };
                    a.beginPath(), a.moveTo(D.x, D.y), a.lineTo(X.x, X.y), a.lineTo(X.x + 11 * S, X.y + 11 * w), a.lineTo(D.x + 11 * S, D.y + 11 * w), a.closePath(), a.fillStyle = F[z], a.fill();
                }
                var A = {
                    x: g.x + S * Math.min(50, 46 * k.scale), y: g.y + w * Math.min(50, 46 * k.scale)
                };
                C(a, A.x - 22, A.y - 10, 44, 20, 3), a.fillStyle = "#fffffff0", a.fill(), a.fillStyle = "#101b2b", a.font = "bold 11px sans-serif", a.textAlign = "center", a.textBaseline = "middle", a.fillText("Start", A.x, A.y), fe = {
                    x: A.x - 22, y: A.y - 10, width: 44, height: 20
                };
            }
            if (!1 !== M.showConnections && !j) {
                var E = k.toScreen(t.inlet), N = k.toScreen(t.outlet), q = (y.connections || []).some((function (e) {
                    return e.connected && e.to === t.id;
                })), R = (y.connections || []).some((function (e) {
                    return e.connected && e.from === t.id;
                }));
                a.beginPath(), a.arc(E.x, E.y, 3.2, 0, 2 * Math.PI), a.fillStyle = q ? "#65758a" : "#185aac", a.fill(), a.beginPath(), a.arc(N.x, N.y, 3.2, 0, 2 * Math.PI), a.fillStyle = R ? "#65758a" : "#185aac", a.fill();
            }
        };
        for (ce.s(); !(oe = ce.n()).done;)
            se();
    }
    catch (e) {
        ce.e(e);
    }
    finally {
        ce.f();
    }
    if (M.showDifficultyLabels) {
        var he = s(y, m).flatMap((function (e) {
            var t = m[e.catalogId], n = e.centerline && e.centerline[Math.floor(e.centerline.length / 2)];
            return t.label && n ? [{
                    moduleId: e.id, text: h(y, e, m), point: n
                }] : [];
        })), ue = (y.meshes || []).map((function (e) {
            return {
                type: "road", points: [].concat(t(e.left), t(e.right.slice().reverse()))
            };
        }));
        _(a, l, c, {
            difficultyLabels: he, faces: ue
        }, (function (e) {
            return k.toScreen(e);
        }), {
            variant: "2d", toggleTop: D, startBox: fe, reserved: M.labelReserved, extraReserved: !1 === M.overlay || M.emptyState ? [] : [X(l)]
        });
    }
    return !1 !== M.overlay && (function (e, t, n) {
        var a = arguments.length > 3 && void 0 !== arguments[3] && arguments[3], r = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : 1, i = arguments.length > 5 && void 0 !== arguments[5] ? arguments[5] : null, l = t / 375;
        e.textAlign = "center", e.textBaseline = "middle";
        var o = {
            x: t - 14 * l, y: 24.5 * l, r: 13 * l
        };
        if (e.beginPath(), e.arc(o.x, o.y, o.r, 0, 2 * Math.PI), e.fillStyle = "#ffffff", e.fill(), e.strokeStyle = "#e1e8f0", e.stroke(), e.fillStyle = "#185aac", e.font = "800 ".concat(15 * l, "px sans-serif"), e.fillText("?", o.x, o.y + .5 * l), i) {
            var f = 170.5 * l / 2, c = 45.5 * l / 2;
            e.save(), e.globalAlpha = .3, e.drawImage(i, o.x - o.r - 8 * l - f, o.y - c / 2, f, c), e.restore();
        }
        if (a) {
            var s = 58 * l, h = (t - s) / 2, u = 180 * l, d = Math.max(48 * l, (n - u) / 2);
            C(e, h, d, s, s, 17 * l), e.fillStyle = "#f5f9ff", e.fill(), e.strokeStyle = "#d9e4f5", e.lineWidth = 1.2 * l, e.stroke(), e.beginPath(), e.arc(t / 2, d + s / 2, 12 * l, 0, 2 * Math.PI), e.setLineDash([2 * l, 2 * l]), e.strokeStyle = "#8bb2ed", e.lineWidth = 1 * l, e.stroke(), e.setLineDash([]), e.beginPath(), e.moveTo(t / 2 - 10 * l, d + s / 2), e.lineTo(t / 2 + 10 * l, d + s / 2), e.moveTo(t / 2, d + s / 2 - 10 * l), e.lineTo(t / 2, d + s / 2 + 10 * l), e.strokeStyle = "#185aac", e.lineWidth = 2.2 * l, e.stroke(), e.textAlign = "center", e.textBaseline = "alphabetic", e.fillStyle = "#101b2b", e.font = "800 ".concat(16 * l, "px sans-serif"), e.fillText("画布还是空的", t / 2, d + s + 29 * l), e.fillStyle = "#243b5e", e.font = "700 ".concat(13 * l, "px sans-serif"), e.fillText("编辑时请注意模块高度", t / 2, d + s + 55 * l), e.fillText("高度衔接会影响3D赛道质量", t / 2, d + s + 75 * l);
            var y = {
                x: t / 2 - 77 * l, y: d + s + 92 * l, w: 154 * l, h: 32 * l
            };
            C(e, y.x, y.y, y.w, y.h, 16 * l), e.setLineDash([4 * l, 3 * l]), e.strokeStyle = "#8bb2ed", e.lineWidth = 1 * l, e.stroke(), e.setLineDash([]), e.fillStyle = "#185aac", e.font = "700 ".concat(12 * l, "px sans-serif"), e.textBaseline = "middle", e.fillText("点选模块，自动接续赛道", t / 2, y.y + y.h / 2 + .5 * l), z(e, t, n, r);
        }
        else
            z(e, t, n, r);
    }(a, l, c, M.emptyState, M.zoom || 1, M.partnerMark || null), A(a, l, Boolean(M.showDifficultyLabels), {
        variant: "2d", top: D
    }), M.emptyState || function (e, t) {
        var n = X(t), a = n.x, r = n.y, i = n.width, l = n.height, o = n.unit;
        C(e, a, r, i, l, l / 2), e.fillStyle = "#ffffffed", e.fill(), e.strokeStyle = "#8190a075", e.lineWidth = 1, e.stroke(), e.fillStyle = "#53647bd1", e.font = "700 ".concat(10 * o, "px sans-serif"), e.textAlign = "center", e.textBaseline = "middle", e.fillText("保存图片", a + i / 2, r + l / 2 + .5 * o);
    }(a, l)), k;
}
function U(r, i, l, o, f, c, s) {
    var h = arguments.length > 7 && void 0 !== arguments[7] ? arguments[7] : {};
    if (!1 !== h.clear && r.clearRect(0, 0, i, l), !s)
        return v(i, l, h.zoom, h.viewport, h.displayScale);
    var u = v(i, l, h.zoom, h.viewport, h.displayScale), d = (o.modules || []).find((function (e) {
        return e.id === s.moduleId;
    }));
    if (!d)
        return u;
    var y = s.x - d.pose.x, x = s.y - d.pose.y, m = function (t) {
        return t.map((function (t) {
            return e(e({}, t), {}, {
                x: t.x + y, y: t.y + x
            });
        }));
    };
    if (r.globalAlpha = .62, P(d)) {
        var g, S = k(d), w = F(o, d).map(m), I = n(w);
        try {
            for (I.s(); !(g = I.n()).done;) {
                p(r, g.value, u, !0), r.strokeStyle = "#185aac", r.lineWidth = 4.4, r.stroke();
            }
        }
        catch (e) {
            I.e(e);
        }
        finally {
            I.f();
        }
        var T, W = n(w.entries());
        try {
            for (W.s(); !(T = W.n()).done;) {
                var C = a(T.value, 2), B = C[0];
                p(r, C[1], u, !0), r.fillStyle = S ? 2 === B ? "#FFBF00" : "#F7F6F2" : "#e9e5df", r.fill();
            }
        }
        catch (e) {
            W.e(e);
        }
        finally {
            W.f();
        }
        if (S) {
            var z, L = n(S);
            try {
                for (L.s(); !(z = L.n()).done;) {
                    var Y = z.value;
                    G(r, m(Y.left), m(Y.right), u, {
                        strokeStyle: "#777d84"
                    });
                }
            }
            catch (e) {
                L.e(e);
            }
            finally {
                L.f();
            }
        }
        var D, X = S ? [] : M(o, d).filter((function (e) {
            return b(e) > 0;
        })), A = n(X.slice(0, -1));
        try {
            for (A.s(); !(D = A.n()).done;) {
                p(r, m(D.value.right), u), r.strokeStyle = "#777d84", r.lineWidth = .9, r.stroke();
            }
        }
        catch (e) {
            A.e(e);
        }
        finally {
            A.f();
        }
    }
    else {
        var E, N, q = d.boundaries.map(m);
        p(r, [].concat(t(q[0]), t(q.at(-1).slice().reverse())), u, !0), r.fillStyle = null !== (E = d.databaseShape) && void 0 !== E && null !== (N = E.key) && void 0 !== N && N.startsWith("bank-") ? d.databaseShape.color : "#e9e5df", r.fill(), r.strokeStyle = "#185aac", r.lineWidth = 2.2, r.stroke();
        var R, Z = n(q.slice(1, -1));
        try {
            for (Z.s(); !(R = Z.n()).done;) {
                p(r, R.value, u), r.strokeStyle = "#777d84", r.lineWidth = .9, r.stroke();
            }
        }
        catch (e) {
            Z.e(e);
        }
        finally {
            Z.f();
        }
    }
    var O = u.toScreen(e(e({}, d.inlet), {}, {
        x: d.inlet.x + y, y: d.inlet.y + x
    })), _ = u.toScreen(e(e({}, d.outlet), {}, {
        x: d.outlet.x + y, y: d.outlet.y + x
    }));
    return Number(h.zoom || 1) > .5 && (r.beginPath(), r.arc(O.x, O.y, 3.2, 0, 2 * Math.PI), r.fillStyle = "#185aac", r.fill(), r.beginPath(), r.arc(_.x, _.y, 3.2, 0, 2 * Math.PI), r.fillStyle = "#185aac", r.fill()), r.globalAlpha = 1, u;
}
function K(e, t, n) {
    var a = e / 750, r = {
        x: e - 232 * a, y: 40 * a, width: 174 * a, height: 44 * a
    }, i = 45.5 * a, l = 5 === Number(n) ? {
        x: 24 * a, y: 40 * a, width: 682 * i / 182, height: i
    } : null, o = Math.max(r.y + r.height, l ? l.y + l.height : 0) + 28;
    return {
        logo: r, mark: l, area: {
            x: 44, y: o, width: e - 88, height: t - 30 - o
        }
    };
}
var Q = 1, $ = 2;
function ee(e, t, n) {
    var a = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : {
        x: 0, y: 0
    }, r = Math.max(Q, Math.min($, Number(n) || Q));
    if (r === Q)
        return {
            x: 0, y: 0
        };
    var i = e * (r - 1) / 2, l = t * (r - 1) / 2, o = Number(a.x) || 0, f = Number(a.y) || 0;
    return {
        x: Math.max(-i, Math.min(i, o)), y: Math.max(-l, Math.min(l, f))
    };
}
function te(e, a) {
    if (!a || !a.length)
        return e;
    var r, i = function (e, t) {
        var n = 2 === e.points.length ? 3 : 0;
        return e.points.some((function (e) {
            return e.x >= t.minX - n && e.x <= t.maxX + n && e.y >= t.minY - n && e.y <= t.maxY + n;
        }));
    }, l = e, o = n(a);
    try {
        for (o.s(); !(r = o.n()).done;) {
            for (var f = r.value, c = -1, s = -1, h = 0; h < l.length; h++) {
                var u = l[h];
                u.moduleId === f.lower && i(u, f) ? c = h : s < 0 && u.moduleId === f.upper && i(u, f) && (s = h);
            }
            if (!(s < 0 || c < s)) {
                for (var d = [], y = [], x = 0; x < l.length; x++) {
                    var v = l[x];
                    x < c && v.moduleId === f.upper && i(v, f) ? d.push(v) : y.push(v), x === c && y.push.apply(y, t(d.splice(0)));
                }
                l = y;
            }
        }
    }
    catch (e) {
        o.e(e);
    }
    finally {
        o.f();
    }
    return l;
}

/** 原 _() 使用 arguments[5] 作为可选参数，保留任意实参调用能力 */
export const drawDifficultyLabels = _ as (...args: unknown[]) => void;

/** 原 kunlun/index.ts 的公开 6 参签名 */
export const drawTrack2D = (ctx, width, height, layout, catalog, options = {}) =>
  H(ctx, width, height, layout, catalog, {}, options);

/** 原 kunlun/index.ts 的 drawTrack2DPreview 公开签名 */
export const drawTrack2DPreview = (ctx, width, height, layout, catalog, options = {}) => {
  const transform = j(width, height, V(layout), options.padding == null ? .06 : options.padding);
  return H(ctx, width, height, layout, catalog, {}, Object.assign({}, options, {
    transform,
    overlay: !1,
    showConnections: !1,
    selectedModuleId: "",
    replacementTargetIds: [],
    emptyState: !1,
  }));
};

export {
  v as createCanvasTransform,
  V as layoutBounds,
  j as createFitTransform,
  H as drawTrack2DBase,
  U as drawTrack2DDragPreview,
  K as track2DSaveImageLayout,
  te as orderCrossingFaces,
  ee as clampPreviewViewport,
  O as layoutDifficultyLabels,
  N as boxIntersectsPolygon,
};
