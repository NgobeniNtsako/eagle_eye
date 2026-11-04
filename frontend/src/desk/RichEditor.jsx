import { useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Youtube from "@tiptap/extension-youtube";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Heading2, Heading3, Image as ImageIcon, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2, Video, Minus, Pilcrow } from "lucide-react";
import { mediaUrl } from "@/lib/api";
import MediaPicker from "./MediaPicker";

const Btn = ({ on, active, title, children, testid, disabled }) => (
  <button type="button" onClick={on} title={title} aria-label={title} data-testid={testid} disabled={disabled}
    className={`flex h-9 w-9 items-center justify-center rounded-sm transition-colors disabled:opacity-30 ${active ? "bg-[#121417] text-[#F2B705]" : "text-[#3a3731] hover:bg-[#EEE8DC]"}`}>{children}</button>
);

const Toolbar = ({ editor, online }) => {
  const [pick, setPick] = useState(false);
  if (!editor) return null;
  const c = () => editor.chain().focus();
  const link = () => {
    const prev = editor.getAttributes("link").href || "";
    const url = window.prompt("Link URL (leave empty to remove)", prev);
    if (url === null) return;
    url ? c().extendMarkRange("link").setLink({ href: url }).run() : c().unsetLink().run();
  };
  const video = () => {
    const url = window.prompt("YouTube or Vimeo video URL");
    if (url) c().setYoutubeVideo({ src: url }).run();
  };
  const insertImage = (m) => {
    setPick(false);
    const caption = window.prompt("Image caption (optional)", "") || "";
    c().setImage({ src: mediaUrl(m.url), alt: m.alt || caption || m.filename }).run();
    if (caption) c().insertContent(`<p><em>${caption.replace(/</g, "&lt;")}</em></p>`).run();
  };
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-[#DDD6C9] bg-white/95 px-2 py-1.5 backdrop-blur" data-testid="editor-toolbar">
      <Btn on={() => c().setParagraph().run()} active={editor.isActive("paragraph")} title="Paragraph" testid="tb-paragraph"><Pilcrow className="h-4 w-4" /></Btn>
      <Btn on={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} title="Heading" testid="tb-h2"><Heading2 className="h-4 w-4" /></Btn>
      <Btn on={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} title="Subheading" testid="tb-h3"><Heading3 className="h-4 w-4" /></Btn>
      <span className="mx-1 h-6 w-px bg-[#DDD6C9]" />
      <Btn on={() => c().toggleBold().run()} active={editor.isActive("bold")} title="Bold" testid="tb-bold"><Bold className="h-4 w-4" /></Btn>
      <Btn on={() => c().toggleItalic().run()} active={editor.isActive("italic")} title="Italic" testid="tb-italic"><Italic className="h-4 w-4" /></Btn>
      <Btn on={link} active={editor.isActive("link")} title="Hyperlink" testid="tb-link"><Link2 className="h-4 w-4" /></Btn>
      <span className="mx-1 h-6 w-px bg-[#DDD6C9]" />
      <Btn on={() => c().toggleBulletList().run()} active={editor.isActive("bulletList")} title="Bullet list" testid="tb-bullets"><List className="h-4 w-4" /></Btn>
      <Btn on={() => c().toggleOrderedList().run()} active={editor.isActive("orderedList")} title="Numbered list" testid="tb-numbers"><ListOrdered className="h-4 w-4" /></Btn>
      <Btn on={() => c().toggleBlockquote().run()} active={editor.isActive("blockquote")} title="Blockquote" testid="tb-quote"><Quote className="h-4 w-4" /></Btn>
      <Btn on={() => c().setHorizontalRule().run()} title="Divider" testid="tb-hr"><Minus className="h-4 w-4" /></Btn>
      <span className="mx-1 h-6 w-px bg-[#DDD6C9]" />
      <Btn on={() => setPick(true)} title={online ? "Insert image" : "Images need a connection"} testid="tb-image" disabled={!online}><ImageIcon className="h-4 w-4" /></Btn>
      <Btn on={video} title="Embed video" testid="tb-video"><Video className="h-4 w-4" /></Btn>
      <span className="ml-auto" />
      <Btn on={() => c().undo().run()} title="Undo" testid="tb-undo"><Undo2 className="h-4 w-4" /></Btn>
      <Btn on={() => c().redo().run()} title="Redo" testid="tb-redo"><Redo2 className="h-4 w-4" /></Btn>
      <MediaPicker open={pick} onClose={() => setPick(false)} onPick={insertImage} />
    </div>
  );
};

export default function RichEditor({ initial, onChange, online }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Image.configure({ inline: false }),
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } }),
      Youtube.configure({ nocookie: true, width: 640, height: 360 }),
      Placeholder.configure({ placeholder: "Write your story… Use the toolbar for headings, quotes, images and video." }),
    ],
    content: initial,
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });
  return (
    <div className="ee-editor border border-[#DDD6C9] bg-white" data-testid="rich-editor">
      <Toolbar editor={editor} online={online} />
      <EditorContent editor={editor} className="ee-prose px-6 py-6 sm:px-10" data-testid="rich-editor-content" />
    </div>
  );
}
