import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import DOMPurify from "dompurify";
import {
  ArrowLeft,
  Save,
  Eye,
  Pencil,
  Upload,
  Image,
  Trash2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Quote,
  Link,
  Unlink,
  Minus,
  Undo,
  Redo,
  Eraser,
  Calendar,
  Clock,
} from "lucide-react";
import "./KelolaKonten.css";

const categories = [
  "Kegiatan PSN",
  "Informasi Wilayah",
  "Edukasi Kesehatan",
  "Pengumuman Kelurahan",
  "Lainnya",
];
const types = ["Berita", "Edukasi", "Pengumuman"];
const escapeHTML = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const cleanArticle = (html) =>
  DOMPurify.sanitize(html || "", {
    ALLOWED_TAGS: [
      "p",
      "br",
      "h1",
      "h2",
      "h3",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "ul",
      "ol",
      "li",
      "blockquote",
      "hr",
      "a",
      "span",
      "mark",
      "div",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "style", "class", "start"],
  });
function initial(mode, data, user) {
  const old = mode !== "add" && data ? data : {};
  const body = String(old.body || "");
  return {
    type: old.type || "Berita",
    title: old.title || "",
    category: old.category || "Kegiatan PSN",
    image: old.image || "",
    summary: old.summary || "",
    body: cleanArticle(
      /<\/?[a-z][^>]*>/i.test(body)
        ? body
        : body
            .split(/\n\s*\n/)
            .map((p) => `<p>${escapeHTML(p).replace(/\n/g, "<br>")}</p>`)
            .join(""),
    ),
    author:
      old.author || user?.nama_lengkap || user?.nama || user?.username || "",
    status: old.status || "Terbit",
  };
}
function Tool({ icon: Icon, label, active, onClick, disabled }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={active ? "kf-active" : ""}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={17} />
    </button>
  );
}
function Toolbar({ editor }) {
  if (!editor) return null;
  const run = (fn) => () => fn(editor.chain().focus()).run();
  const tools = [
    [Bold, "Bold", "bold", (c) => c.toggleBold()],
    [Italic, "Italic", "italic", (c) => c.toggleItalic()],
    [Underline, "Underline", "underline", (c) => c.toggleUnderline()],
    [Strikethrough, "Coret", "strike", (c) => c.toggleStrike()],
    [
      AlignLeft,
      "Rata kiri",
      { textAlign: "left" },
      (c) => c.setTextAlign("left"),
    ],
    [
      AlignCenter,
      "Rata tengah",
      { textAlign: "center" },
      (c) => c.setTextAlign("center"),
    ],
    [
      AlignRight,
      "Rata kanan",
      { textAlign: "right" },
      (c) => c.setTextAlign("right"),
    ],
    [
      AlignJustify,
      "Rata kanan kiri",
      { textAlign: "justify" },
      (c) => c.setTextAlign("justify"),
    ],
    [List, "Bullet", "bulletList", (c) => c.toggleBulletList()],
    [ListOrdered, "Nomor", "orderedList", (c) => c.toggleOrderedList()],
    [
      Quote,
      "Kutipan / poin penting",
      "blockquote",
      (c) => c.toggleBlockquote(),
    ],
    [Minus, "Garis", null, (c) => c.setHorizontalRule()],
    [Undo, "Undo", null, (c) => c.undo()],
    [Redo, "Redo", null, (c) => c.redo()],
    [Eraser, "Hapus format", null, (c) => c.unsetAllMarks().clearNodes()],
  ];
  const link = () => {
    const url = window.prompt(
      "Masukkan URL HTTPS",
      editor.getAttributes("link").href || "https://",
    );
    if (url === null) return;
    if (!url.trim()) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    try {
      const parsed = new URL(url);
      if (!["http:", "https:", "mailto:"].includes(parsed.protocol))
        throw Error();
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: url })
        .run();
    } catch {
      window.alert("URL tidak valid.");
    }
  };
  return (
    <div className="kf-toolbar" role="toolbar" aria-label="Format artikel">
      <select
        aria-label="Jenis paragraf"
        value={
          [1, 2, 3].find((level) => editor.isActive("heading", { level })) || 0
        }
        onChange={(e) => {
          const level = Number(e.target.value);
          level
            ? editor.chain().focus().setHeading({ level }).run()
            : editor.chain().focus().setParagraph().run();
        }}
      >
        <option value="0">Paragraf</option>
        {[1, 2, 3].map((n) => (
          <option key={n} value={n}>
            Heading {n}
          </option>
        ))}
      </select>
      <select
        aria-label="Ukuran tulisan"
        value={editor.getAttributes("textStyle").fontSize || ""}
        onChange={(e) =>
          e.target.value
            ? editor.chain().focus().setFontSize(e.target.value).run()
            : editor.chain().focus().unsetFontSize().run()
        }
      >
        <option value="">Ukuran</option>
        {[12, 14, 16, 18, 20, 24, 28, 32].map((n) => (
          <option key={n} value={`${n}px`}>
            {n}px
          </option>
        ))}
      </select>
      {tools.map(([icon, label, mark, fn]) => (
        <Tool
          key={label}
          icon={icon}
          label={label}
          active={mark ? editor.isActive(mark) : undefined}
          onClick={run(fn)}
        />
      ))}
      <Tool
        icon={Link}
        label="Tambah tautan"
        active={editor.isActive("link")}
        onClick={link}
      />
      <Tool
        icon={Unlink}
        label="Hapus tautan"
        onClick={run((c) => c.unsetLink())}
      />
      <label className="kf-color">
        Warna
        <input
          type="color"
          aria-label="Warna teks"
          value={editor.getAttributes("textStyle").color || "#182a22"}
          onChange={(e) =>
            editor.chain().focus().setColor(e.target.value).run()
          }
        />
      </label>
      <label className="kf-color">
        Highlight
        <input
          type="color"
          aria-label="Warna highlight"
          value={editor.getAttributes("highlight").color || "#fff0a6"}
          onChange={(e) =>
            editor.chain().focus().setHighlight({ color: e.target.value }).run()
          }
        />
      </label>
      <button type="button" onClick={run((c) => c.unsetHighlight())}>
        Hapus highlight
      </button>
    </div>
  );
}
export function ArticlePreview({ form, date }) {
  const text =
    new DOMParser().parseFromString(cleanArticle(form.body), "text/html").body
      .textContent || "";
  const minutes = Math.max(
    1,
    Math.ceil(text.trim().split(/\s+/).filter(Boolean).length / 200),
  );
  return (
    <article className="kf-article">
      <div className="kf-cover">
        {form.image ? (
          <img src={form.image} alt={form.title || "Sampul artikel"} />
        ) : (
          <Image size={48} />
        )}
        <span>{form.type}</span>
      </div>
      <div className="kf-byline">
        <strong>{form.author || "Penulis"}</strong>
        <span>
          <Calendar size={14} />
          {new Date(date || Date.now()).toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
        <span>
          <Clock size={14} />
          {minutes} Menit Baca
        </span>
      </div>
      <div className="kf-article-copy">
        <h1>{form.title || "Judul artikel"}</h1>
        <div className="kf-lead">{form.summary || "Ringkasan artikel"}</div>
        <div
          className="kf-rich"
          dangerouslySetInnerHTML={{ __html: cleanArticle(form.body) }}
        />
      </div>
    </article>
  );
}
export default function KontenForm({
  mode = "add",
  data = null,
  user = null,
  saving = false,
  error = "",
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(() => initial(mode, data, user));
  const [preview, setPreview] = useState(mode === "detail");
  const [formError, setFormError] = useState("");
  const [imageName, setImageName] = useState("");
  const [revision, setRevision] = useState(0);
  const fileRef = useRef(null);
  const isDetail = mode === "detail",
    isEdit = mode === "edit";
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
        },
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: "Tuliskan isi artikel di sini..." }),
    ],
    content: form.body,
    editable: !isDetail,
    onUpdate: ({ editor }) =>
      setForm((f) => ({ ...f, body: editor.getHTML() })),
    onTransaction: () => setRevision((n) => n + 1),
  });
  useEffect(() => {
    editor?.setEditable(!isDetail && !saving);
  }, [editor, isDetail, saving]);
  // Parent should mount a new form with a key when switching records.
  const update = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setFormError("");
  };
  const upload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setFormError("Gunakan PNG, JPG atau WEBP maksimal 2 MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, image: reader.result }));
      setImageName(file.name);
      setFormError("");
    };
    reader.onerror = () => setFormError("Gagal membaca gambar.");
    reader.readAsDataURL(file);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (saving || isDetail) return;
    const body = cleanArticle(editor?.getHTML() || form.body);
    const text = new DOMParser()
      .parseFromString(body, "text/html")
      .body.textContent.trim();
    if (
      !form.title.trim() ||
      !form.summary.trim() ||
      !form.author.trim() ||
      !text
    ) {
      setFormError("Judul, ringkasan, penulis dan isi artikel wajib diisi.");
      return;
    }
    setFormError("");
    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
        author: form.author.trim(),
        body,
      });
    } catch (err) {
      setFormError(err?.message || "Gagal menyimpan konten.");
    }
  };
  return (
    <main className="kf-page">
      <div className="kf-shell">
        <button
          type="button"
          className="kf-back"
          onClick={onClose}
          disabled={saving}
        >
          <ArrowLeft size={17} /> Kembali ke Kelola Konten
        </button>
        <header className="kf-header">
          <div>
            <h1>
              {isDetail
                ? "Detail Konten"
                : isEdit
                  ? "Edit Konten"
                  : "Tambah Konten"}
            </h1>
            <p>
              Kelola informasi dan publikasi untuk warga Kelurahan Srengseng
              Sawah.
            </p>
          </div>
          {!isDetail && (
            <button
              type="button"
              className="kf-secondary"
              onClick={() => setPreview((p) => !p)}
            >
              {preview ? <Pencil size={17} /> : <Eye size={17} />}{" "}
              {preview ? "Kembali ke Editor" : "Pratinjau"}
            </button>
          )}
        </header>
        {(preview || isDetail) && (
          <div className="kf-preview">
            <ArticlePreview form={form} date={data?.date} />
          </div>
        )}
        {!isDetail && (
          <form onSubmit={submit} className="kf-layout" hidden={preview}>
            <div className="kf-main">
              <section className="kf-card">
                <h2>Informasi Konten</h2>
                <label>
                  Judul konten *
                  <input
                    name="title"
                    value={form.title}
                    onChange={update}
                    required
                    disabled={saving}
                    placeholder="Masukkan judul artikel"
                  />
                </label>
                <label>
                  Ringkasan konten *
                  <textarea
                    name="summary"
                    value={form.summary}
                    onChange={update}
                    required
                    disabled={saving}
                    rows={3}
                    placeholder="Ringkasan yang ditampilkan di awal artikel"
                  />
                </label>
              </section>
              <section className="kf-card">
                <h2>Isi Konten Lengkap *</h2>
                <p className="kf-help">
                  Gunakan toolbar untuk mengatur format artikel. Kutipan dapat
                  digunakan sebagai kotak poin penting.
                </p>
                <div className="kf-editor">
                  <fieldset disabled={saving}>
                    <Toolbar editor={editor} revision={revision} />
                  </fieldset>
                  <EditorContent editor={editor} className="kf-rich" />
                </div>
              </section>
            </div>
            <aside className="kf-side">
              <section className="kf-card">
                <h2>Pengaturan Publikasi</h2>
                <label>
                  Jenis konten
                  <select
                    name="type"
                    value={form.type}
                    onChange={update}
                    disabled={saving}
                  >
                    {types.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Kategori
                  <select
                    name="category"
                    value={form.category}
                    onChange={update}
                    disabled={saving}
                  >
                    {categories.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Penulis *
                  <input
                    name="author"
                    value={form.author}
                    onChange={update}
                    required
                    disabled={saving}
                  />
                </label>
                <label>
                  Status
                  <select
                    name="status"
                    value={form.status}
                    onChange={update}
                    disabled={saving}
                  >
                    <option>Terbit</option>
                    <option>Draf</option>
                  </select>
                </label>
              </section>
              <section className="kf-card">
                <h2>Gambar Sampul</h2>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={upload}
                />
                <button
                  type="button"
                  className="kf-upload"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                >
                  {form.image ? (
                    <img src={form.image} alt="Pratinjau sampul" />
                  ) : (
                    <>
                      <Upload size={28} />
                      <strong>Pilih gambar sampul</strong>
                      <small>PNG, JPG, WEBP · Maks. 2 MB</small>
                    </>
                  )}
                </button>
                {imageName && <small>{imageName}</small>}
                {form.image && (
                  <button
                    type="button"
                    className="kf-secondary"
                    disabled={saving}
                    onClick={() => {
                      setForm((f) => ({ ...f, image: "" }));
                      setImageName("");
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    <Trash2 size={16} /> Hapus gambar
                  </button>
                )}
              </section>
              {(formError || error) && (
                <div className="kf-error" role="alert">
                  {formError || error}
                </div>
              )}
              <button className="kf-primary" disabled={saving} type="submit">
                <Save size={18} />
                {saving
                  ? "Menyimpan..."
                  : isEdit
                    ? "Simpan Perubahan"
                    : "Simpan Konten"}
              </button>
              <button
                className="kf-secondary"
                type="button"
                onClick={onClose}
                disabled={saving}
              >
                Batal
              </button>
            </aside>
          </form>
        )}
      </div>
    </main>
  );
}
