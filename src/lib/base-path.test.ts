import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("withBasePath", () => {
  const original = process.env.NEXT_PUBLIC_BASE_PATH;

  beforeEach(() => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_BASE_PATH = "/mini4q";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_BASE_PATH = original;
    vi.resetModules();
  });

  async function loadWithBasePath() {
    const basePathModule = await import("./base-path");
    return basePathModule.withBasePath;
  }

  it("adds the base path and .html to page links", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/simulator")).toBe("/mini4q/simulator.html");
    expect(withBasePath("/models/straight-full")).toBe("/mini4q/models/straight-full.html");
    expect(withBasePath("/")).toBe("/mini4q/");
  });

  it("does not append .html to asset paths", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/images/structure-1.jpg")).toBe("/mini4q/images/structure-1.jpg");
    expect(withBasePath("/_next/static/chunk.js")).toBe("/mini4q/_next/static/chunk.js");
  });

  it("appends .html before query strings and hashes", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/simulator?rate=2")).toBe("/mini4q/simulator.html?rate=2");
    expect(withBasePath("/models/straight-full#geometry")).toBe("/mini4q/models/straight-full.html#geometry");
    expect(withBasePath("/images/structure-1.jpg?v=2")).toBe("/mini4q/images/structure-1.jpg?v=2");
  });

  it("is idempotent for already prefixed links", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/mini4q/simulator.html")).toBe("/mini4q/simulator.html");
    expect(withBasePath("/mini4q/simulator")).toBe("/mini4q/simulator.html");
    expect(withBasePath("/mini4q/simulator?rate=2")).toBe("/mini4q/simulator.html?rate=2");
    expect(withBasePath("/mini4q/simulator.html?rate=2")).toBe("/mini4q/simulator.html?rate=2");
    expect(withBasePath("/mini4q/#top")).toBe("/mini4q/#top");
  });

  it("leaves links untouched without a base path", async () => {
    delete process.env.NEXT_PUBLIC_BASE_PATH;
    vi.resetModules();
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/simulator")).toBe("/simulator");
    expect(withBasePath("https://example.com/simulator")).toBe("https://example.com/simulator");
  });

  it("leaves protocol-relative URLs untouched", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("//cdn.example.com/image.png")).toBe("//cdn.example.com/image.png");
    expect(withBasePath("//cdn.example.com/page")).toBe("//cdn.example.com/page");
  });

  it("corrupt path values degrade to an empty path", async () => {
    const withBasePath = await loadWithBasePath();
    for (const bad of [null, undefined, 42, {}] as unknown as string[]) {
      expect(withBasePath(bad)).toBe("");
    }
  });

  it("normalizes multiple trailing slashes", async () => {
    process.env.NEXT_PUBLIC_BASE_PATH = "/mini4q///";
    const withSlashes = await loadWithBasePath();
    expect(withSlashes("/editor")).toBe("/mini4q/editor.html");
  });

  it("normalizes a bare slash base to no base path", async () => {
    process.env.NEXT_PUBLIC_BASE_PATH = "/";
    const bare = await loadWithBasePath();
    expect(bare("/editor")).toBe("/editor");
  });

  it("normalizes a bare base path to the site root", async () => {
    const withBasePath = await loadWithBasePath();
    expect(withBasePath("/mini4q")).toBe("/mini4q/");
    // 带查询串/锚点的裸 base 也要归一，否则同一入口会有两种路径写法
    expect(withBasePath("/mini4q?x=1")).toBe("/mini4q/?x=1");
    expect(withBasePath("/mini4q#top")).toBe("/mini4q/#top");
  });
});
