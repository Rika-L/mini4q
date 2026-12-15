import { describe, expect, it } from "vitest";
import { drawFixedView, plateFaces, type Viewport } from "./fixed-view";
import { buildTrackFaces, type Face, type TrackFaces } from "./geometry";
import { buildLayout } from "@/core/geom";
import { createTrack, createPiece } from "@/core/model/factory";

function recordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "measureText") return (text: string) => {
        calls.push(["measureText", text]);
        return { width: text.length * 6 };
      };
      return (...args: unknown[]) => {
        calls.push([prop, ...args]);
      };
    },
    set(_target, prop, value) {
      calls.push(["set:" + String(prop), value]);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const viewport: Viewport = { width: 320, height: 240, dpr: 1 };

function sampleTrack(): TrackFaces {
  const track = {
    ...createTrack(),
    pieces: ["start", "straight-full", "corner-90", "bank-30", "cliff-15"].map((id, index) =>
      createPiece(id, { uid: `piece-${index}` }),
    ),
  };
  return buildTrackFaces(buildLayout(track), "height");
}

describe("drawFixedView 缓存", () => {
  it("重复绘制与首次绘制产生完全一致的结果，切换选中也只改变高亮", () => {
    const track = sampleTrack();
    expect(track.faces.length).toBeGreaterThan(100);

    const first = recordingContext();
    drawFixedView(first.ctx, track, viewport, { selectedUid: null, showLabels: false });
    const second = recordingContext();
    drawFixedView(second.ctx, track, viewport, { selectedUid: null, showLabels: false });
    expect(second.calls).toEqual(first.calls);

    const selected = recordingContext();
    drawFixedView(selected.ctx, track, viewport, { selectedUid: "piece-2", showLabels: false });
    expect(selected.calls).not.toEqual(first.calls);
    const selectedAgain = recordingContext();
    drawFixedView(selectedAgain.ctx, track, viewport, { selectedUid: "piece-2", showLabels: false });
    expect(selectedAgain.calls).toEqual(selected.calls);
  });

  it("尺寸变化只影响 fit，投影与面顺序保持缓存", () => {
    const track = sampleTrack();
    const wide = recordingContext();
    drawFixedView(wide.ctx, track, { ...viewport, width: 480 }, { selectedUid: null, showLabels: false });
    const tall = recordingContext();
    drawFixedView(tall.ctx, track, { ...viewport, height: 360 }, { selectedUid: null, showLabels: false });
    expect(wide.calls.length).toBe(tall.calls.length);
    expect(wide.calls).not.toEqual(tall.calls);
  });

  it("非法画布尺寸与 dpr 不会产生 NaN 变换或坐标", () => {
    const track = sampleTrack();
    for (const badViewport of [
      { ...viewport, width: Number.NaN },
      { ...viewport, height: Number.POSITIVE_INFINITY },
      { ...viewport, width: -100, dpr: Number.NaN },
      { ...viewport, dpr: 0 },
    ]) {
      const result = recordingContext();
      drawFixedView(result.ctx, track, badViewport, { selectedUid: null, showLabels: false });
      expect(result.calls.length).toBeGreaterThan(0);
      const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
      expect(numbers.every(Number.isFinite)).toBe(true);
    }
  });

  it("非有限面顶点会被跳过，不会把 NaN 坐标写进画布", () => {
    const track = sampleTrack();
    const validFace = track.faces[0]!;
    const invalidFace: Face = {
      ...validFace,
      pieceUid: "invalid",
      points: [[Number.NaN, 0, 0], ...validFace.points.slice(1)] as Face["points"],
    };
    const withInvalid: TrackFaces = {
      ...track,
      faces: [validFace, invalidFace, ...track.faces.slice(1)],
    };

    const result = recordingContext();
    drawFixedView(result.ctx, withInvalid, viewport, { selectedUid: null, showLabels: false });

    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(result.calls.filter(([name]) => name === "moveTo").length).toBeGreaterThan(0);
  });

  it("跳过非有限面不会丢掉它前面同色面已经累积的批量 path", () => {
    const track = sampleTrack();
    const validFace = track.faces[0]!;
    const validColor = validFace.color;
    const sameColorValid: Face = { ...validFace, pieceUid: "before", points: validFace.points.map(([x, y, z]) => [x + 0.01, y, z]) as Face["points"] };
    const invalidFace: Face = {
      ...validFace,
      pieceUid: "invalid",
      color: "#123456",
      points: [[Number.NaN, 0, 0], ...validFace.points.slice(1)] as Face["points"],
    };
    const withInvalid: TrackFaces = { ...track, faces: [sameColorValid, invalidFace] };

    const broken = recordingContext();
    drawFixedView(broken.ctx, withInvalid, viewport, { selectedUid: null, showLabels: false });
    const fills = broken.calls.filter(([name]) => name === "fill");
    expect(fills.length).toBeGreaterThan(0);
    expect(broken.calls.some(([name, value]) => name === "set:fillStyle" && value === validColor)).toBe(true);
    const numbers = broken.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it("非有限标注锚点会被跳过且不影响正常标注", () => {
    const track = sampleTrack();
    const withLabels: TrackFaces = {
      ...track,
      labels: [
        { pieceUid: "bad", text: "坏标注", anchor: [Number.NaN, 0, 0] },
        { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] },
      ],
    };
    const result = recordingContext();
    drawFixedView(result.ctx, withLabels, viewport, { selectedUid: null, showLabels: true });
    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "好标注")).toBe(true);
  });

  it("缺失标注锚点会被跳过且不影响正常标注", () => {
    const track = sampleTrack();
    const withLabels: TrackFaces = {
      ...track,
      labels: [
        { pieceUid: "bad", text: "缺锚点" } as TrackFaces["labels"][number],
        { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] },
      ],
    };
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, withLabels, viewport, { selectedUid: null, showLabels: true })).not.toThrow();
    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "好标注")).toBe(true);
  });

  it("非字符串标注文本会被规范化且不影响正常标注", () => {
    const track = sampleTrack();
    const withLabels: TrackFaces = {
      ...track,
      labels: [
        { pieceUid: "bad", text: 42, anchor: [0, 0, 0] } as unknown as TrackFaces["labels"][number],
        { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] },
      ],
    };
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, withLabels, viewport, { selectedUid: null, showLabels: true })).not.toThrow();
    const measured = result.calls.find((call) => call[0] === "measureText");
    expect(measured?.[1]).toBe("42");
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "好标注")).toBe(true);
  });
});

describe("损坏标注锚点", () => {
  it("非数组锚点会被跳过且不影响正常标注", () => {
    const track = sampleTrack();
    const withLabels: TrackFaces = {
      ...track,
      labels: [
        { pieceUid: "bad", text: "坏锚点", anchor: "origin" } as unknown as TrackFaces["labels"][number],
        { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] },
      ],
    };
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, withLabels, viewport, { selectedUid: null, showLabels: true })).not.toThrow();
    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "好标注")).toBe(true);
  });
});

describe("损坏面集合的固定视角绘制", () => {
  const validFace: Face = {
    type: "road",
    color: "#ffffff",
    pieceUid: "good",
    points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  };

  function trackWithFaces(faces: Face[]): TrackFaces {
    return { faces, labels: [], archUids: new Set(), bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 } };
  }

  it("null 面与缺失点数组会被跳过，正常面仍绘制且坐标有限", () => {
    const brokenFaces = [
      null as unknown as Face,
      { type: "road", color: "#ff0000", pieceUid: "no-points" } as unknown as Face,
      validFace,
    ];
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, trackWithFaces(brokenFaces), viewport, { selectedUid: null, showLabels: false })).not.toThrow();
    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(result.calls.some(([name]) => name === "fill")).toBe(true);
  });

  it("面中的 null 点与非有限顶点会被跳过，不污染画布坐标", () => {
    const brokenFace: Face = {
      ...validFace,
      pieceUid: "bad-point",
      points: [null as never, [Number.NaN, 0, 0], [1, 0, 1], [0, 0, 1]] as Face["points"],
    };
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, trackWithFaces([brokenFace, validFace]), viewport, { selectedUid: null, showLabels: false })).not.toThrow();
    const numbers = result.calls.flatMap((call) => call.filter((arg): arg is number => typeof arg === "number"));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it("损坏的包围盒不会让地台产生非有限顶点", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const faces = plateFaces({ minX: bad, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 });
      const numbers = faces.flatMap((face) => face.points.flat());
      expect(numbers.every(Number.isFinite)).toBe(true);
    }
  });

  it("null 标注会被跳过且不影响正常标注", () => {
    const track: TrackFaces = {
      ...trackWithFaces([validFace]),
      labels: [null as unknown as TrackFaces["labels"][number], { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] }],
    };
    const result = recordingContext();
    expect(() => drawFixedView(result.ctx, track, viewport, { selectedUid: null, showLabels: true })).not.toThrow();
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "好标注")).toBe(true);
  });
});
