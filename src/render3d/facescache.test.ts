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
});
