import { z } from "zod";

const pathSpecSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("line"), length: z.number().positive() }),
  z.object({ kind: z.literal("arc"), radius: z.number().positive(), angle: z.number().positive() }),
  z.object({ kind: z.literal("s"), length: z.number().positive(), shift: z.number() }),
  z.object({ kind: z.literal("bezier"), out: z.object({ x: z.number(), y: z.number() }), turn: z.number() }),
]);

const heightSpecSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("flat") }),
  z.object({ kind: z.literal("slope"), rise: z.number() }),
  z.object({ kind: z.literal("hump"), height: z.number().positive(), peaks: z.union([z.literal(1), z.literal(2)]) }),
  z.object({ kind: z.literal("wave"), amplitude: z.number().positive(), cycles: z.number().positive() }),
  z.object({ kind: z.literal("drop"), height: z.number().nonnegative() }),
  z.object({ kind: z.literal("profile"), samples: z.array(z.number()).min(2) }),
]);

const pieceDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(["straight", "corner", "challenge"]),
  size: z.object({ w: z.number().positive(), h: z.number().positive() }),
  length: z.number().positive(),
  lapLength: z.number().positive(),
  source: z.enum(["spec", "estimate"]),
  path: pathSpecSchema,
  height: heightSpecSchema,
  roll: z.union([z.number(), z.object({ from: z.number(), to: z.number() })]).optional(),
  tone: z.enum(["base", "slope", "bank", "wave", "twist", "changer", "cliff"]),
  quick: z.boolean().optional(),
  challenge: z.boolean().optional(),
  note: z.string().optional(),
  special: z.enum(["rainbow", "musasabi"]).optional(),
  kunlunId: z.string().optional(),
});

/** 控制字符（换行/制表/零宽）与孤立代理项会破坏单行显示、文件名和图片说明；合法 emoji 是成对码点不受影响 */
const SAFE_TEXT = /^[^\p{Cc}\p{Cf}\p{Cs}]+$/u;

/**
 * 原型图/来源字段会进入 <img src> 与 <a href>。
 * 内置赛道用站点相对路径（/builtin-tracks/...），导入的赛道也允许相对路径与 http(s)，
 * 但要拒绝 javascript:/data:/vbscript: 等可执行协议，避免导入恶意 JSON 后触发脚本。
 */
const safeResourceRef = (value: string): boolean => !/^\s*(?:javascript|data|vbscript|file)\s*:/i.test(value);

const pieceSchema = z.object({
  uid: z.string().min(1).regex(SAFE_TEXT, "标识不能包含控制字符"),
  defId: z.string().min(1),
  turn: z.number().int().finite(),
  flip: z.boolean(),
  reverse: z.boolean().optional(),
  autoTurn: z.boolean().optional(),
  free: z.object({ x: z.number().finite(), y: z.number().finite(), heading: z.number().finite() }).optional(),
});

const trackSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(40).regex(SAFE_TEXT, "名称不能包含控制字符"),
  competition: z.string().min(1).max(80).regex(SAFE_TEXT, "赛事名不能包含控制字符").optional(),
  officialLength: z.string().min(1).max(40).regex(SAFE_TEXT, "官方圈长不能包含控制字符").optional(),
  prototypeImage: z.string().min(1).max(200).regex(SAFE_TEXT, "原型图地址不能包含控制字符").refine(safeResourceRef, "原型图地址协议不安全").optional(),
  prototypeSource: z.string().min(1).max(300).regex(SAFE_TEXT, "原型来源不能包含控制字符").refine(safeResourceRef, "原型来源协议不安全").optional(),
  rails: z.union([z.literal(3), z.literal(5)]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  // 允许空画布：打开编辑器时不预置起点，用户从零件库添加第一块模块
  pieces: z.array(pieceSchema),
}).superRefine((track, ctx) => {
  // uid 是选择、拖动、删除的唯一标识；重复会让一次操作影响多个模块，导入时必须拒绝
  const seen = new Set<string>();
  for (let index = 0; index < track.pieces.length; index++) {
    const piece = track.pieces[index]!;
    if (seen.has(piece.uid)) {
      ctx.addIssue({ code: "custom", message: "模块标识重复", path: ["pieces", index, "uid"] });
    }
    seen.add(piece.uid);
  }
});

export { pieceDefSchema, pieceSchema, trackSchema };
