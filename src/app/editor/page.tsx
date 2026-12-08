import type { Metadata } from "next";
import { EditorShell } from "@/components/editor/editor-shell";

export const metadata: Metadata = {
  title: "赛道编辑器",
};

export default function EditorPage() {
  return <EditorShell />;
}
