import { useEffect, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Youtube from "@tiptap/extension-youtube";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Heading2, Heading3, Image as ImageIcon, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2, Video, Minus, Pilcrow } from "lucide-react";
import { toast } from "sonner";
import { mediaUrl } from "@/lib/api";
import MediaPicker from "./MediaPicker";
import { usePrompt } from "./PromptDialog";

const Btn = ({ on, active, title, children, testid, disabled }) => (
  <button type="button" onClick={on} title={title} aria-label={title} data-testid={testid} disabled={disabled}
    className={`flex h-9 w-9 items-center justify-center rounded-sm transition-colors disabled:opacity-30 ${active ? "bg-[#121417] text-[#F2B705]" : "text-[#3a3731] hover:bg-[#EEE8DC]"}`}>{children}</button>
);

/** "www.example.com" -> "https://www.example.com"; leaves http(s):, mailto: and tel: links alone. */
const withScheme = (u) => { const s = u.trim(); return /^(https?:|mailto:|tel:)/i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`; };
const isYoutubeUrl = (u) => /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(u);

const Toolbar = ({ editor, online }) => {
  const [pick, setPick] = useState(false);
  const ask = usePrompt();
  if (!editor) return null;
  const c = () => editor.chain().focus();
  const link = async () => {
    const prev = editor.getAttributes("link").href || "";
    const { from, to, empty } = editor.state.selection; // the dialog takes focus, so remember what was selected
    const onLink = editor.isActive("link");
    const raw = await ask({ title: prev ? "Edit link" : "Add a link", message: empty && !onLink ? "Nothing is highlighted, so the address itself will be inserted as the link text. To link existing words, highlight them first." : undefined,
      label: "Link address (leave empty to remove the link)", defaultValue: prev, placeholder: "https://…" });
    if (raw === null) return;
    const ch = editor.chain().focus().setTextSelection({ from, to });
    if (!raw.trim()) return ch.extendMarkRange("link").unsetLink().run();
    const href = withScheme(raw);
    if (empty && !onLink) {
      // No words highlighted: insert the address itself as a clickable link.
      ch.insertContent({ type: "text", text: raw.trim(), marks: [{ type: "link", attrs: { href } }] }).unsetMark("link").insertContent(" ").run();
    } else {
      ch.extendMarkRange("link").setLink({ href }).run();
    }
    if (isYoutubeUrl(href)) toast("Link added. To show the video player in the article, use the video button instead.", { icon: <Video className="h-4 w-4" /> });
  };
  const video = async () => {
    const pos = editor.state.selection.from;
    const raw = await ask({ title: "Embed a YouTube video", label: "YouTube video link (normal, youtu.be or Shorts)", placeholder: "https://www.youtube.com/watch?v=…", confirmLabel: "Embed video" });
    if (!raw?.trim()) return;
    const src = withScheme(raw);
    if (!isYoutubeUrl(src) || !editor.chain().focus().setTextSelection(pos).setYoutubeVideo({ src }).run()) {
      toast.error("That doesn't look like a YouTube video link. Copy the link from the video's Share button and try again.");
    }
  };
  const insertImage = async (m) => {
    setPick(false);
    const pos = editor.state.selection.from;
    await new Promise((r) => setTimeout(r, 200)); // let the media picker finish closing before the caption dialog opens
    const caption = ((await ask({ title: "Image caption", label: "Caption or photo credit (optional)", placeholder: "e.g. Miners at the Stilfontein shaft. Photo: Eagle Mining Eye", confirmLabel: "Insert image" })) || "").trim();
    const ch = editor.chain().focus().setTextSelection(pos).setImage({ src: mediaUrl(m.url), alt: m.alt || caption || m.filename });
    (caption ? ch.insertContent(`<p><em>${caption.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</em></p>`) : ch).run();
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
      <Btn on={video} title="Embed YouTube video" testid="tb-video"><Video className="h-4 w-4" /></Btn>
      <span className="ml-auto" />
      <Btn on={() => c().undo().run()} title="Undo" testid="tb-undo"><Undo2 className="h-4 w-4" /></Btn>
      <Btn on={() => c().redo().run()} title="Redo" testid="tb-redo"><Redo2 className="h-4 w-4" /></Btn>
      <MediaPicker open={pick} onClose={() => setPick(false)} onPick={insertImage} />
    </div>
  );
};

export default function RichEditor({ initial, onChange, online, editable = true }) {
  const editor = useEditor({
    editable,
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
  useEffect(() => { if (editor && editor.isEditable !== editable) editor.setEditable(editable); }, [editor, editable]);
  return (
    <div className="ee-editor border border-[#DDD6C9] bg-white" data-testid="rich-editor">
      {editable && <Toolbar editor={editor} online={online} />}
      <EditorContent editor={editor} className="ee-prose px-6 py-6 sm:px-10" data-testid="rich-editor-content" />
    </div>
  );
}
