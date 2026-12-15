import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildLayout } from "@/core/geom";
import { buildTrackFaces, buildTrackMesh } from "./geometry";

describe("3D 面集合缓存", () => {
  it("同 layout+mode 返回同一对象，不同 mode 不同", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const a = buildTrackFaces(layout, "height");
    expect(buildTrackFaces(layout, "height")).toBe(a);
    expect(buildTrackFaces(layout, "family")).not.toBe(a);
  });

  it("选中高亮不污染缓存的面集合", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const uid = layout.pieces[3]!.piece.uid;
    const mesh1 = buildTrackMesh(faces, uid);
    const mesh2 = buildTrackMesh(faces, null);
    expect(mesh1.selected).not.toBeNull();
    expect(mesh2.selected).toBeNull();
    expect(buildTrackFaces(layout, "height")).toBe(faces);
  });

  it("同一 faces 上重复选中同一模块会复用网格", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const uid = layout.pieces[5]!.piece.uid;
    expect(buildTrackMesh(faces, uid)).toBe(buildTrackMesh(faces, uid));
    expect(buildTrackMesh(faces, null)).toBe(buildTrackMesh(faces, null));
  });

  it("含分隔符的 uid 组合不会与拆分后的 uid 串用缓存", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const joined = buildTrackMesh(faces, null, ["a,b"]);
    const split = buildTrackMesh(faces, null, ["a", "b"]);
    expect(joined).not.toBe(split);
  });

  it("空字符串 uid 与未选中不串用缓存", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const uid = layout.pieces[0]!.piece.uid;
    // Copy the face collection: buildTrackFaces caches by layout and the
    // original object must stay intact for other tests.
    const renamed: typeof faces = {
      ...faces,
      faces: faces.faces.map((face) => face.pieceUid === uid ? { ...face, pieceUid: "" } : face),
    };

    const none = buildTrackMesh(renamed, null);
    const empty = buildTrackMesh(renamed, "");
    expect(none.selected).toBeNull();
    expect(empty.selected).not.toBeNull();
    expect(empty.selected!.positions.length).toBeGreaterThan(0);
  });
});

describe("3D 多选高亮", () => {
  it("传入额外的选中 uid 时网格包含高亮部分", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const uid1 = layout.pieces[3]!.piece.uid;
    const uid2 = layout.pieces[4]!.piece.uid;

    const single = buildTrackMesh(faces, uid1);
    const multi = buildTrackMesh(faces, uid1, [uid2]);
    expect(single.selected).not.toBeNull();
    expect(multi.selected).not.toBeNull();
    // 多选的高亮缓冲应更大（包含两个模块的路面）
    expect(multi.selected!.positions.length).toBeGreaterThan(single.selected!.positions.length);
  });

  it("同时选中拱形与普通模块时普通模块保留自己的高亮色", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const faces = buildTrackFaces(layout, "height");
    const archUid = [...faces.archUids][0]!;
    const normalUid = layout.pieces.find((piece) => !faces.archUids.has(piece.piece.uid))!.piece.uid;

    const colorSet = (buffer: { colors: Float32Array }): Set<string> => {
      const colors = new Set<string>();
      for (let index = 0; index < buffer.colors.length; index += 3) {
        colors.add(`${buffer.colors[index]!.toFixed(4)},${buffer.colors[index + 1]!.toFixed(4)},${buffer.colors[index + 2]!.toFixed(4)}`);
      }
      return colors;
    };

    const normalOnly = colorSet(buildTrackMesh(faces, null, [normalUid]).selected!);
    const mixed = colorSet(buildTrackMesh(faces, null, [archUid, normalUid]).selected!);
    for (const color of normalOnly) expect(mixed.has(color), `mixed selection lost ${color}`).toBe(true);
  });
});
