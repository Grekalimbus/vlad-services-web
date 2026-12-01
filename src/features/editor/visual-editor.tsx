"use client";

import { FormEvent, PointerEvent as ReactPointerEvent, useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getPath } from "@/lib/cms/read";
import type { CmsDocument } from "@/lib/cms/types";
import {
  adoptSaved,
  clearEditingTab,
  discardDraft,
  editingTabAllowed,
  isDirty,
  peekDraft,
  publishDocument,
  setAt,
  setEditing,
} from "@/lib/cms/edit-store";
import { useCms, useEditing } from "@/lib/cms/use-cms";
import { heroSlides } from "@/features/home/hero-slides";
import { projectReels, type ReelPhoto } from "@/features/home/project-photos";
import { assetPath } from "@/lib/site";
import { projectIconOptions } from "@/lib/project-cards";
import { peekReveal, revealSurface } from "@/lib/cms/reveal";
import { blogServiceDefault, blogServiceLabelDefault } from "@/lib/cms/blog-page";
import { removeBlogPost } from "./blog-actions";
import { removeDeal, removeDealOfferCard } from "./deal-actions";
import { DEAL_OFFER_ICONS, dealsPage } from "@/lib/cms/deals-page";
import { removeHomepageService } from "./service-actions";
import { removeWorksVideo } from "./works-actions";
import "./visual-editor.css";

type Chip = { element: HTMLElement; top: number; left: number; action: "edit" | "reveal" };
type Panel =
  | { kind: "text"; path: string; top: number; left: number }
  | { kind: "image"; path: string; top: number; left: number }
  | { kind: "card"; card: string; top: number; left: number }
  | { kind: "gallery"; gallery: string };

export function VisualEditor() {
  const pathname = usePathname();
  const editing = useEditing();
  const cms = useCms();
  const [chip, setChip] = useState<Chip | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const dirty = isDirty();
  void cms;

  const admin = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    if (admin) return;
    if (!editingTabAllowed()) {
      setEditing(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch("/api/admin/session", { cache: "no-store", credentials: "same-origin" })
        .then((response) => response.json())
        .then(async (body: { authenticated?: boolean }) => {
          if (cancelled) return;
          if (body.authenticated !== true) {
            clearEditingTab();
            setEditing(false);
            return;
          }
          try {
            const response = await fetch("/api/content", { cache: "no-store", credentials: "same-origin" });
            const document = response.ok ? await response.json() : null;
            if (!cancelled && document && document.version === 1 && Array.isArray(document.serviceCategories)) {
              publishDocument(document);
            }
          } catch {
            void 0;
          }
          if (!cancelled) setEditing(true);
        })
        .catch(() => {
          if (!cancelled) setEditing(false);
        });
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [admin]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-editing", editing);
    return () => document.documentElement.removeAttribute("data-editing");
  }, [editing]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  useEffect(() => {
    if (!editing) return;
    let hot: HTMLElement | null = null;
    let armed: HTMLElement | null = null;

    function paint(target: EventTarget | null) {
      const next = target instanceof Element ? highlightTarget(target) : null;
      if (hot === next) return;
      hot?.removeAttribute("data-edit-hot");
      next?.setAttribute("data-edit-hot", "");
      hot = next;
    }

    function placeChip(element: HTMLElement, action: Chip["action"]) {
      const rect = element.getBoundingClientRect();
      setChip((current) => {
        if (current?.element === element && current.action === action) return current;
        return { element, top: rect.top - 34, left: rect.left, action };
      });
    }

    function onOver(event: PointerEvent) {
      paint(event.target);
      if (!(event.target instanceof Element) || window.matchMedia("(hover: none)").matches) return;
      const control = controlText(event.target);
      if (control) {
        placeChip(control, "edit");
        return;
      }
      if (directTarget(event.target)) return;
      const reveal = event.target.closest<HTMLElement>("[data-cms-reveal]");
      if (reveal) placeChip(reveal, "reveal");
    }

    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("[data-editor-ui]")) return;
      const control = controlText(event.target);
      if (control) {
        if (control.closest("[data-cms-surface]")) {
          event.preventDefault();
          event.stopPropagation();
          setChip(null);
          setPanel(panelFor(control));
          return;
        }
        if (control.closest("[data-cms-reveal]")) {
          event.preventDefault();
          event.stopPropagation();
        }
        const coarse = window.matchMedia("(hover: none)").matches;
        if (coarse && armed !== control) {
          event.preventDefault();
          event.stopPropagation();
          armed = control;
          const rect = control.getBoundingClientRect();
          setChip({ element: control, top: Math.max(8, rect.top - 36), left: rect.left, action: "edit" });
        }
        return;
      }
      const editable = directTarget(event.target);
      if (editable) {
        event.preventDefault();
        event.stopPropagation();
        setChip(null);
        setPanel(panelFor(editable));
        return;
      }
      const reveal = event.target.closest<HTMLElement>("[data-cms-reveal]");
      const revealId = reveal?.getAttribute("data-cms-reveal");
      if (!reveal || !revealId) return;
      event.preventDefault();
      event.stopPropagation();
      setChip(null);
      setPanel(null);
      revealSurface(peekReveal() === revealId ? null : revealId);
    }

    document.addEventListener("pointerover", onOver);
    document.addEventListener("click", onClick, true);
    return () => {
      hot?.removeAttribute("data-edit-hot");
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("click", onClick, true);
    };
  }, [editing]);

  if (!editing || admin) return null;

  async function save() {
    const document = peekDraft();
    if (!document) return;
    setSaving(true);
    setFailed(false);
    setMessage("");
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(document),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save.");
      adoptSaved(payload);
      setMessage("Saved");
      setPanel(null);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    if (dirty && !window.confirm("You have unsaved changes. Log out without saving?")) return;
    clearEditingTab();
    await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
    setEditing(false);
    setPanel(null);
    setChip(null);
  }

  const status = saving ? "Saving…" : message || (dirty ? "Unsaved changes" : "Editing");

  return (
    <div data-editor-ui>
      <div className="editorBar">
        <p className="editorStatus" role="status" data-bad={failed ? "true" : undefined}>
          {status}
        </p>
        {dirty ? (
          <button
            type="button"
            className="editorQuiet"
            onClick={() => {
              discardDraft();
              setMessage("");
              setFailed(false);
              setPanel(null);
            }}
          >
            Discard
          </button>
        ) : null}
        <button type="button" className="editorSave" disabled={!dirty || saving} onClick={() => void save()}>
          Save changes
        </button>
        <button type="button" className="editorQuiet" onClick={() => void logout()}>
          Log out
        </button>
      </div>
      {chip ? (
        <button
          type="button"
          className="editorChip"
          style={{ top: Math.max(8, chip.top), left: Math.min(chip.left, window.innerWidth - (chip.action === "reveal" ? 128 : 72)) }}
          onClick={() => {
            const revealId = chip.action === "reveal" ? chip.element.getAttribute("data-cms-reveal") : null;
            if (revealId) {
              revealSurface(revealId);
              setChip(null);
              setPanel(null);
              return;
            }
            setPanel(panelFor(chip.element));
            setChip(null);
          }}
        >
          {chip.action === "reveal" ? "Edit popup" : "Edit"}
        </button>
      ) : null}
      {panel?.kind === "text" ? <TextPopover panel={panel} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === "image" ? <ImagePopover panel={panel} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === "card" ? <CardPopover card={panel.card} top={panel.top} left={panel.left} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === "gallery" ? <GalleryModal gallery={panel.gallery} onClose={() => setPanel(null)} /> : null}
    </div>
  );
}

function TextPopover({ panel, onClose }: { panel: Extract<Panel, { kind: "text" }>; onClose: () => void }) {
  const cms = useCms();
  const raw = getPath(cms, panel.path);
  const numeric = panel.path.endsWith(".amount") || typeof raw === "number";
  const value = numeric ? String(raw ?? "") : textAt(cms, panel.path);
  const multiline = !numeric && (value.length > 80 || value.includes("\n"));
  return (
    <form className="editorPopover" style={anchor(panel.top, panel.left)} data-editor-ui onSubmit={(event) => event.preventDefault()}>
      <label className="editorLabel">
        {numeric ? "Price" : "Text"}
        {multiline ? (
          <textarea autoFocus value={value} onChange={(event) => setAt(panel.path, event.target.value)} />
        ) : (
          <input
            autoFocus
            inputMode={numeric ? "numeric" : undefined}
            value={value}
            onChange={(event) =>
              setAt(
                panel.path,
                numeric ? Number(event.target.value.replace(/[^\d]/g, "")) || 0 : event.target.value,
              )
            }
          />
        )}
      </label>
      <button type="button" className="editorPrimary" onClick={onClose}>
        Done
      </button>
    </form>
  );
}

function ImagePopover({ panel, onClose }: { panel: Extract<Panel, { kind: "image" }>; onClose: () => void }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const cms = useCms();
  const src = textAt(cms, panel.path);
  const portrait = panel.path === "copy.home.hero.builder";
  const badge = panel.path.includes("copy.home.hero.badges");
  return (
    <div className="editorPopover" style={anchor(panel.top, panel.left)} data-editor-ui>
      {src ? (
        <img
          src={assetPath(src)}
          alt=""
          style={{
            width: "100%",
            height: portrait ? 220 : badge ? 88 : undefined,
            aspectRatio: portrait || badge ? undefined : "16 / 9",
            objectFit: portrait || badge ? "contain" : "cover",
            background: portrait || badge ? "#0c121c" : undefined,
            borderRadius: 8,
          }}
        />
      ) : null}
      <div className="editorRow" style={{ marginTop: "0.7rem" }}>
        <label className="editorPrimary">
          {pending ? "Uploading…" : "Replace image"}
          <input
            type="file"
            accept="image/*,.svg,image/svg+xml"
            hidden
            disabled={pending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setPending(true);
              setError("");
              void uploadImage(file)
                .then((next) => {
                  setAt(panel.path, next);
                  setPending(false);
                })
                .catch((reason: unknown) => {
                  setPending(false);
                  setError(reason instanceof Error ? reason.message : "Could not upload that image.");
                });
            }}
          />
        </label>
        <button type="button" className="editorQuiet" style={{ color: "#171717" }} onClick={onClose}>
          Done
        </button>
      </div>
      {error ? <p className="editorNote">{error}</p> : null}
    </div>
  );
}

function CardPopover({
  card,
  top,
  left,
  onClose,
}: {
  card: string;
  top: number;
  left: number;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const splitAt = card.indexOf(":");
  const kind = splitAt < 0 ? card : card.slice(0, splitAt);
  const id = splitAt < 0 ? "" : card.slice(splitAt + 1);
  const cms = useCms();
  const fields = cardFields(cms, kind, id);

  function replace(path: string, file: File | undefined) {
    if (!file) return;
    const isVideo = file.type.startsWith("video/") || /\.(mp4|webm)$/i.test(file.name);
    if (kind === "worksVideo" && !isVideo) {
      setError("Upload an MP4 or WebM video.");
      return;
    }
    setPending(true);
    setError("");
    void uploadImage(file)
      .then((src) => {
        setAt(path, src);
        if (kind === "service") {
          const cover = cms.copy.home.serviceCovers.findIndex((item) => item.id === id);
          const index = cms.serviceCategories.findIndex((item) => item.id === id);
          if (cover >= 0) setAt(`copy.home.serviceCovers.${cover}.src`, src);
          if (index >= 0) setAt(`serviceCategories.${index}.coverImage`, src);
        }
        if ((kind === "deal" || kind === "blog") && file) {
          const base = kind === "deal" ? "copy.dealsPage.items" : "copy.blogPage.items";
          setAt(`${base}.${id}.kind`, isVideo ? "video" : "image");
        }
        setPending(false);
      })
      .catch((reason: unknown) => {
        setPending(false);
        setError(reason instanceof Error ? reason.message : "Could not upload that image.");
      });
  }

  if (!fields) return null;

  return (
    <form
      className="editorPopover"
      style={anchor(top, left)}
      data-editor-ui
      onSubmit={(event: FormEvent) => event.preventDefault()}
    >
      {fields.image ? (
        <>
          {((kind === "deal" || kind === "blog") &&
            textAt(
              cms,
              kind === "deal" ? `copy.dealsPage.items.${id}.kind` : `copy.blogPage.items.${id}.kind`,
            ) === "video") ||
          kind === "worksVideo" ? (
            textAt(cms, fields.image) ? (
              <video
                src={assetPath(textAt(cms, fields.image))}
                controls
                style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, background: "#0c121c" }}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: 120,
                  borderRadius: 8,
                  background: "#0c121c",
                  display: "grid",
                  placeItems: "center",
                  color: "#9aa7b8",
                  fontSize: 13,
                }}
              >
                Not filled
              </div>
            )
          ) : (
            <img
              src={assetPath(textAt(cms, fields.image))}
              alt=""
              style={{
                width: "100%",
                height: kind === "serviceIcon" ? 88 : 120,
                objectFit: kind === "serviceIcon" ? "contain" : "cover",
                background: kind === "serviceIcon" ? "#f3f7fb" : undefined,
                borderRadius: 8,
              }}
            />
          )}
          <label className="editorPrimary" style={{ display: "inline-block", margin: "0.7rem 0" }}>
            {pending
              ? "Uploading…"
              : kind === "deal" || kind === "blog"
                ? "Replace photo or video"
                : kind === "worksVideo"
                  ? "Replace video"
                  : "Replace image"}
            <input
              type="file"
              accept={
                kind === "deal" || kind === "blog"
                  ? "image/*,.svg,image/svg+xml,video/mp4,video/webm,.mp4,.webm"
                  : kind === "worksVideo"
                    ? "video/mp4,video/webm,.mp4,.webm"
                    : "image/*,.svg,image/svg+xml"
              }
              hidden
              disabled={pending}
              onChange={(event) => replace(fields.image, event.target.files?.[0])}
            />
          </label>
        </>
      ) : null}
      {fields.texts.map((field) => (
        <label key={field.path} className="editorLabel">
          {field.label}
          {field.options ? (
            <select value={textAt(cms, field.path)} onChange={(event) => setAt(field.path, event.target.value)}>
              {field.options.some((option) => option.value === textAt(cms, field.path)) ? null : (
                <option value={textAt(cms, field.path)}>{textAt(cms, field.path) || "Select"}</option>
              )}
              {field.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : field.list ? (
            <textarea
              value={listAt(cms, field.path)}
              onChange={(event) => setAt(field.path, event.target.value.split("\n"))}
            />
          ) : field.long ? (
            <textarea value={textAt(cms, field.path)} onChange={(event) => setAt(field.path, event.target.value)} />
          ) : (
            <input
              value={getPath(cms, field.path) == null ? field.defaultValue ?? "" : textAt(cms, field.path)}
              inputMode={field.numeric ? "numeric" : undefined}
              onChange={(event) =>
                setAt(field.path, field.numeric ? Number(event.target.value.replace(/[^\d]/g, "")) || 0 : event.target.value)
              }
            />
          )}
        </label>
      ))}
      {fields.remove ? (
        confirming ? (
          <button
            type="button"
            className="editorDanger"
            onClick={() => {
              if (kind === "deal") removeDeal(Number(id));
              else if (kind === "dealOffer") {
                const [dealIndex, offerIndex] = id.split(":").map(Number);
                removeDealOfferCard(dealIndex, offerIndex);
              } else if (kind === "blog") removeBlogPost(Number(id));
              else if (kind === "worksVideo") removeWorksVideo(Number(id));
              else removeHomepageService(id);
              onClose();
            }}
          >
            Confirm remove
          </button>
        ) : (
          <button type="button" className="editorDanger" onClick={() => setConfirming(true)}>
            {kind === "deal"
              ? "Remove deal"
              : kind === "dealOffer"
                ? "Remove offer card"
                : kind === "blog"
                  ? "Remove post"
                  : kind === "worksVideo"
                    ? "Remove video"
                    : "Remove service"}
          </button>
        )
      ) : null}
      {error ? <p className="editorNote">{error}</p> : null}
      <button type="button" className="editorPrimary" onClick={onClose}>
        Done
      </button>
    </form>
  );
}

function GalleryModal({ gallery, onClose }: { gallery: string; onClose: () => void }) {
  const cms = useCms();
  const titleId = useId();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const frames = galleryFrames(cms, gallery);
  const photosOnly = gallery.startsWith("photos:") || gallery.startsWith("reels:");
  const title = gallery === "reels:top" ? "Top carousel" : gallery === "reels:bottom" ? "Bottom carousel" : "Photos";
  const dragStart = useRef<{ index: number; x: number; y: number } | null>(null);
  const dragMoved = useRef(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function thumbAt(x: number, y: number) {
    const thumb = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-thumb]");
    const index = thumb ? Number(thumb.dataset.thumb) : null;
    return index == null || Number.isNaN(index) ? null : index;
  }

  function dragImage(index: number) {
    return {
      onPointerDown: (event: ReactPointerEvent<HTMLImageElement>) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = { index, x: event.clientX, y: event.clientY };
        dragMoved.current = false;
      },
      onPointerMove: (event: ReactPointerEvent<HTMLImageElement>) => {
        const origin = dragStart.current;
        if (!origin) return;
        if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 4) dragMoved.current = true;
        if (!dragMoved.current) return;
        setDragIndex(origin.index);
        setOverIndex(thumbAt(event.clientX, event.clientY));
      },
      onPointerUp: (event: ReactPointerEvent<HTMLImageElement>) => {
        const origin = dragStart.current;
        const to = thumbAt(event.clientX, event.clientY);
        dragStart.current = null;
        if (origin && dragMoved.current && to != null) reorderFrames(cms, gallery, origin.index, to);
        dragMoved.current = false;
        setDragIndex(null);
        setOverIndex(null);
      },
      onPointerCancel: () => {
        dragStart.current = null;
        dragMoved.current = false;
        setDragIndex(null);
        setOverIndex(null);
      },
    };
  }

  function change(file: File | undefined, apply: (src: string) => void) {
    if (!file) return;
    setPending(true);
    setError("");
    void uploadImage(file)
      .then((src) => {
        apply(src);
        setPending(false);
      })
      .catch((reason: unknown) => {
        setPending(false);
        setError(reason instanceof Error ? reason.message : "Could not upload that image.");
      });
  }

  return (
    <div className="editorBackdrop" data-editor-ui onClick={onClose}>
      <div
        className="editorModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="editorModalHead">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="editorClose" onClick={onClose}>
            Close
          </button>
        </div>
        <ul className="editorThumbs">
          {frames.map((frame, index) => (
            <li
              key={frame.key}
              className="editorThumb"
              data-thumb={index}
              data-dragging={dragIndex === index ? "" : undefined}
              data-over={overIndex === index && dragIndex !== index ? "" : undefined}
            >
              <img src={assetPath(frame.src)} alt="" {...dragImage(index)} />
              {frame.secondary ? <img src={assetPath(frame.secondary)} alt="" {...dragImage(index)} /> : null}
              {photosOnly || !frame.captionPath ? null : (
                <label className="editorLabel">
                  Caption
                  <input value={textAt(cms, frame.captionPath)} onChange={(event) => setAt(frame.captionPath!, event.target.value)} />
                </label>
              )}
              <div className="editorThumbActions">
                <label>
                  {photosOnly ? "Change" : frame.secondary ? "Replace before" : "Replace"}
                  <input
                    type="file"
                    accept="image/*,.svg,image/svg+xml"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      change(file, (src) => replaceFrame(cms, gallery, index, src, false));
                    }}
                  />
                </label>
                {frame.secondary ? (
                  <label>
                    Replace after
                    <input
                      type="file"
                      accept="image/*,.svg,image/svg+xml"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        change(file, (src) => replaceFrame(cms, gallery, index, src, true));
                      }}
                    />
                  </label>
                ) : null}
                <button type="button" onClick={() => deleteFrame(cms, gallery, index)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
        <label className="editorAdd">
          {pending ? "Uploading…" : photosOnly ? "Add" : "Add photos"}
          <input
            type="file"
            accept="image/*,.svg,image/svg+xml"
            multiple
            hidden
            disabled={pending}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length === 0) return;
              setPending(true);
              setError("");
              void Promise.all(files.map((file) => uploadImage(file)))
                .then((sources) => {
                  sources.forEach((src) => addFrame(cms, gallery, src));
                  setPending(false);
                })
                .catch((reason: unknown) => {
                  setPending(false);
                  setError(reason instanceof Error ? reason.message : "Could not upload that image.");
                });
            }}
          />
        </label>
        {error ? <p className="editorNote">{error}</p> : null}
      </div>
    </div>
  );
}

function anchor(top: number, left: number) {
  const width = 340;
  return {
    top: Math.max(8, Math.min(top, window.innerHeight - 420)),
    left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
  };
}

function textAt(document: CmsDocument, path: string) {
  const value = getPath(document, path);
  return value == null ? "" : String(value);
}

function listAt(document: CmsDocument, path: string) {
  const value = getPath(document, path);
  if (Array.isArray(value)) return value.map((item) => (item == null ? "" : String(item))).join("\n");
  return value == null ? "" : String(value);
}

async function uploadImage(file: File) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/admin/media", { method: "POST", body });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Could not upload that image.");
  return String(payload.src || "");
}

function controlText(target: Element) {
  const text = target.closest<HTMLElement>("[data-cms]");
  if (!text) return null;
  const card = text.closest("[data-cms-card]");
  if (card && card !== text) return null;
  const host = text.closest("a, button, label");
  if (!host) return null;
  return text;
}

function directTarget(target: Element) {
  if (target.closest("input, textarea, select")) return null;
  const card = target.closest<HTMLElement>("[data-cms-card]");
  if (card) {
    const button = target.closest("button");
    if (button && button !== card && card.contains(button)) return null;
    return card;
  }
  const gallery = target.closest<HTMLElement>("[data-cms-gallery]");
  if (gallery) {
    const control = target.closest("button, a");
    if (control && control !== gallery) return null;
    return gallery;
  }
  if (controlText(target)) return null;
  const text = target.closest<HTMLElement>("[data-cms]");
  if (text && !text.closest("a, button, label")) return text;
  const image = target.closest<HTMLElement>("[data-cms-src], [data-cms-photo]");
  if (image && !target.closest("a, button, label")) return image;
  return null;
}

function highlightTarget(target: Element) {
  return controlText(target) ?? directTarget(target) ?? revealTarget(target);
}

function revealTarget(target: Element) {
  if (controlText(target) || directTarget(target)) return null;
  return target.closest<HTMLElement>("[data-cms-reveal]");
}

function panelFor(element: HTMLElement): Panel {
  const rect = element.getBoundingClientRect();
  const top = rect.bottom + 8;
  const left = rect.left;
  const card = element.getAttribute("data-cms-card");
  if (card) return { kind: "card", card, top, left };
  const gallery = element.getAttribute("data-cms-gallery");
  if (gallery) return { kind: "gallery", gallery };
  const path = element.getAttribute("data-cms") || element.getAttribute("data-cms-src") || element.getAttribute("data-cms-photo");
  if (element.hasAttribute("data-cms-src") || element.hasAttribute("data-cms-photo")) {
    return { kind: "image", path: path || "", top, left };
  }
  return { kind: "text", path: path || "", top, left };
}

type CardField = {
  defaultValue?: string;
  path: string;
  label: string;
  long?: boolean;
  list?: boolean;
  numeric?: boolean;
  options?: { value: string; label: string }[];
};

function cardFields(document: CmsDocument, kind: string, id: string): { image: string; remove: boolean; texts: CardField[] } | null {
  if (kind === "serviceIcon") {
    const separator = id.lastIndexOf(":");
    const categoryId = separator > 0 ? id.slice(0, separator) : "";
    const index = Number(separator > 0 ? id.slice(separator + 1) : "");
    if (!categoryId || !Number.isInteger(index) || index < 0) return null;
    return {
      image: `copy.serviceLanding.${categoryId}.icons.${index}.src`,
      remove: false,
      texts: [
        { path: `copy.serviceLanding.${categoryId}.icons.${index}.text`, label: "Description" },
        { path: `copy.serviceLanding.${categoryId}.icons.${index}.alt`, label: "Label" },
      ],
    };
  }
  if (kind === "featureRow") {
    const separator = id.lastIndexOf(":");
    const categoryId = separator > 0 ? id.slice(0, separator) : "";
    const index = Number(separator > 0 ? id.slice(separator + 1) : "");
    if (!categoryId || !Number.isInteger(index) || index < 0) return null;
    return {
      image: "",
      remove: false,
      texts: [
        { path: `copy.serviceLanding.${categoryId}.featureRows.${index}.title`, label: "Title" },
        { path: `copy.serviceLanding.${categoryId}.featureRows.${index}.body`, label: "Description", long: true },
      ],
    };
  }
  if (kind === "featurePhoto") {
    const parts = id.split(":");
    if (parts.length < 3) return null;
    const photoIndex = Number(parts.at(-1));
    const rowIndex = Number(parts.at(-2));
    const categoryId = parts.slice(0, -2).join(":");
    if (!categoryId || !Number.isInteger(rowIndex) || rowIndex < 0 || !Number.isInteger(photoIndex) || photoIndex < 0) {
      return null;
    }
    return {
      image: `copy.serviceLanding.${categoryId}.featureRows.${rowIndex}.photos.${photoIndex}.src`,
      remove: false,
      texts: [
        {
          path: `copy.serviceLanding.${categoryId}.featureRows.${rowIndex}.photos.${photoIndex}.alt`,
          label: "Image description",
        },
      ],
    };
  }
  if (kind === "offer") {
    const separator = id.lastIndexOf(":");
    const categoryId = separator > 0 ? id.slice(0, separator) : "";
    const index = Number(separator > 0 ? id.slice(separator + 1) : "");
    if (!categoryId || !Number.isInteger(index) || index < 0) return null;
    return {
      image: "",
      remove: false,
      texts: [
        { path: `copy.offers.${categoryId}.${index}.title`, label: "Title" },
        { path: `copy.offers.${categoryId}.${index}.description`, label: "Description", long: true },
      ],
    };
  }
  if (kind === "service") {
    const index = document.serviceCategories.findIndex((item) => item.id === id);
    if (index < 0) return null;
    const cover = document.copy.home.serviceCovers.findIndex((item) => item.id === id);
    return {
      image: cover >= 0 ? `copy.home.serviceCovers.${cover}.src` : `serviceCategories.${index}.coverImage`,
      remove: true,
      texts: [
        { path: `serviceCategories.${index}.name`, label: "Title" },
        { path: `serviceCategories.${index}.summary`, label: "Description", long: true },
      ],
    };
  }
  if (kind === "additional") {
    return {
      image: "",
      remove: false,
      texts: [
        { path: `copy.additionals.cards.${id}.title`, label: "Title" },
        { path: `copy.additionals.cards.${id}.text`, label: "Description", long: true },
      ],
    };
  }
  if (kind === "deal") {
    const index = Number(id);
    if (!Number.isInteger(index) || index < 0) return null;
    return {
      image: `copy.dealsPage.items.${index}.media`,
      remove: true,
      texts: [
        { path: `copy.dealsPage.items.${index}.title`, label: "Title" },
        { path: `copy.dealsPage.items.${index}.text`, label: "Description", long: true },
      ],
    };
  }
  if (kind === "dealOffer") {
    const [dealIndex, offerIndex] = id.split(":").map(Number);
    const items = dealsPage(document).items;
    if (
      !Number.isInteger(dealIndex) ||
      !Number.isInteger(offerIndex) ||
      dealIndex < 0 ||
      offerIndex < 0 ||
      dealIndex >= items.length ||
      offerIndex >= items[dealIndex].offerCards.length
    ) {
      return null;
    }
    const base = `copy.dealsPage.items.${dealIndex}.offerCards.${offerIndex}`;
    return {
      image: "",
      remove: true,
      texts: [
        { path: `${base}.icon`, label: "Icon", options: [...DEAL_OFFER_ICONS] },
        { path: `${base}.category`, label: "Category" },
        { path: `${base}.offer`, label: "Main offer" },
        { path: `${base}.subtitle`, label: "Subtitle" },
        { path: `${base}.description`, label: "Short description", long: true },
        { path: `${base}.disclaimerTitle`, label: "Disclaimer title" },
        { path: `${base}.disclaimerText`, label: "Disclaimer text", long: true },
        { path: `${base}.detail`, label: "Expanded detail", long: true },
        { path: `${base}.listTitle`, label: "List title" },
        { path: `${base}.listItems`, label: "Services (one per line)", list: true },
        { path: `${base}.extra`, label: "Extra info", long: true },
        { path: `${base}.buttonLabel`, label: "Button label" },
      ],
    };
  }
  if (kind === "blog") {
    const index = Number(id);
    if (!Number.isInteger(index) || index < 0) return null;
    const base = `copy.blogPage.items.${index}`;
    const postId = textAt(document, `${base}.id`);
    return {
      image: `${base}.media`,
      remove: true,
      texts: [
        { path: `${base}.title`, label: "Title" },
        { path: `${base}.text`, label: "Description", long: true },
        { path: `${base}.alt`, label: "Image description" },
        { path: `${base}.serviceHref`, label: "Service button URL (clear to hide)", defaultValue: blogServiceDefault(postId) },
        { path: `${base}.serviceLabel`, label: "Service button label", defaultValue: blogServiceLabelDefault(postId) },
        { path: `${base}.bookingLabel`, label: "Booking button label (clear to hide)", defaultValue: "Book Now" },
      ],
    };
  }
  if (kind === "price") {
    const separator = id.lastIndexOf(":");
    const categoryId = separator > 0 ? id.slice(0, separator) : "";
    const index = Number(separator > 0 ? id.slice(separator + 1) : "");
    if (!categoryId || !Number.isInteger(index) || index < 0) return null;
    return {
      image: "",
      remove: false,
      texts: [
        { path: `copy.serviceLanding.${categoryId}.prices.${index}.amount`, label: "Price", numeric: true },
        {
          path: `copy.serviceLanding.${categoryId}.prices.${index}.suffix`,
          label: "Suffix",
          options: [
            { value: "", label: "None" },
            { value: "+", label: "+" },
            { value: "/hr", label: "/hr" },
          ],
        },
        { path: `copy.serviceLanding.${categoryId}.prices.${index}.label`, label: "Title" },
        { path: `copy.serviceLanding.${categoryId}.prices.${index}.subtitle`, label: "Subtitle" },
      ],
    };
  }
  if (kind === "tvShowcase") {
    return {
      image: `copy.tvShowcase.cards.${id}.image`,
      remove: false,
      texts: [
        { path: `copy.tvShowcase.cards.${id}.title`, label: "Title" },
        { path: `copy.tvShowcase.cards.${id}.text`, label: "Description" },
        { path: `copy.tvShowcase.cards.${id}.alt`, label: "Image description" },
      ],
    };
  }
  if (kind === "works") {
    const index = Number(id);
    if (!Number.isInteger(index) || index < 0 || index >= document.copy.home.works.cards.length) return null;
    return {
      image: "",
      remove: false,
      texts: [
        { path: `copy.home.works.cards.${index}.title`, label: "Title" },
        { path: `copy.home.works.cards.${index}.icon`, label: "Icon", options: projectIconOptions },
        { path: `copy.home.works.cards.${index}.href`, label: "Link" },
      ],
    };
  }
  if (kind === "worksVideo") {
    const index = Number(id);
    const videos = (document.copy.home.works as { videos?: unknown[] }).videos;
    if (!Number.isInteger(index) || index < 0 || !Array.isArray(videos) || index >= videos.length) return null;
    return {
      image: `copy.home.works.videos.${index}.media`,
      remove: true,
      texts: [{ path: `copy.home.works.videos.${index}.alt`, label: "Description" }],
    };
  }
  if (kind === "trust") {
    const index = document.trustItems.findIndex((item) => item.id === id);
    if (index < 0) return null;
    return {
      image: "",
      remove: false,
      texts: [
        { path: `trustItems.${index}.value`, label: "Number", numeric: true },
        { path: `trustItems.${index}.suffix`, label: "Text after the number" },
        { path: `trustItems.${index}.label`, label: "Label" },
      ],
    };
  }
  return null;
}

type Frame = { key: string; src: string; secondary?: string; captionPath?: string };

function reelRow(gallery: string) {
  if (gallery === "reels:top" || gallery === "reels:bottom") return gallery.slice("reels:".length) as "top" | "bottom";
  return null;
}

function reelPhotos(document: CmsDocument, gallery: string) {
  const row = reelRow(gallery);
  if (!row) return null;
  return projectReels(document)[row].map((photo) => ({ ...photo }));
}

function commitReel(document: CmsDocument, gallery: string, photos: ReelPhoto[]) {
  const row = reelRow(gallery);
  if (!row) return;
  const current = projectReels(document);
  setAt("copy.home.works.reels", { ...current, [row]: photos });
}

function galleryFrames(document: CmsDocument, gallery: string): Frame[] {
  const reel = reelPhotos(document, gallery);
  if (reel) {
    return reel.map((photo, index) => ({
      key: `${index}-${photo.image}`,
      src: photo.image,
    }));
  }
  if (gallery.startsWith("slides:")) {
    return slideArray(document, gallery).slides.map((slide, index) => ({
      key: `${index}-${slide?.image ?? index}`,
      src: String(slide?.image ?? ""),
    }));
  }
  const categoryId = itemCategory(gallery);
  const photosOnly = gallery.startsWith("photos:");
  return document.galleryItems
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.categoryId === categoryId)
    .map(({ item, index }) => ({
      key: item.id,
      src: photosOnly ? item.src || "" : item.beforeSrc || item.src || "",
      secondary: photosOnly || !item.beforeSrc ? undefined : item.afterSrc || "",
      captionPath: photosOnly ? undefined : `galleryItems.${index}.title`,
    }));
}

function itemCategory(gallery: string) {
  return gallery.replace(/^(?:items|photos):/, "");
}

type SlideRecord = { image?: string; alt?: string; position?: string };

function slideArray(document: CmsDocument, gallery: string): { path: string; slides: SlideRecord[] } {
  const path = gallery.slice("slides:".length);
  const current = getPath(document, path);
  if (Array.isArray(current)) {
    return {
      path,
      slides: current.flatMap((slide) =>
        slide && typeof slide === "object" ? [{ ...(slide as SlideRecord) }] : [],
      ),
    };
  }
  if (path === "copy.home.hero.slides") {
    return { path, slides: heroSlides(document.copy.home.hero).map((slide) => ({ ...slide })) };
  }
  return { path, slides: [] };
}

function commitSlides(path: string, slides: SlideRecord[]) {
  setAt(path, slides);
  const cardPhotos = /^copy\.home\.works\.cards\.(\d+)\.photos$/.exec(path);
  if (cardPhotos) {
    setAt(`copy.home.works.cards.${cardPhotos[1]}.src`, slides[0]?.image ?? "");
    setAt(`copy.home.works.cards.${cardPhotos[1]}.alt`, slides[0]?.alt ?? "");
  }
  const additionalSlides = /^copy\.additionals\.cards\.(\d+)\.slides$/.exec(path);
  if (additionalSlides) {
    setAt(`copy.additionals.cards.${additionalSlides[1]}.image`, slides[0]?.image ?? "");
    setAt(`copy.additionals.cards.${additionalSlides[1]}.alt`, slides[0]?.alt ?? "");
    setAt(`copy.additionals.cards.${additionalSlides[1]}.position`, slides[0]?.position ?? "center");
  }
  if (path !== "copy.home.hero.slides") return;
  const first = slides[0];
  const second = slides[1];
  setAt("copy.home.hero.image", first?.image ?? "");
  setAt("copy.home.hero.imageAlt", first?.alt ?? "");
  setAt("copy.home.hero.imageNext", second?.image ?? "");
  setAt("copy.home.hero.imageNextAlt", second?.alt ?? "");
}

function categoryEntries(document: CmsDocument, gallery: string) {
  const categoryId = itemCategory(gallery);
  const items = [...document.galleryItems];
  const indexes = items.flatMap((item, index) => (item.categoryId === categoryId ? [index] : []));
  return { items, indexes, categoryId };
}

function reorderFrames(document: CmsDocument, gallery: string, from: number, to: number) {
  if (from === to) return;
  const reel = reelPhotos(document, gallery);
  if (reel) {
    if (from < 0 || to < 0 || from >= reel.length || to >= reel.length) return;
    const [item] = reel.splice(from, 1);
    reel.splice(to, 0, item);
    commitReel(document, gallery, reel);
    return;
  }
  if (gallery.startsWith("slides:")) {
    const { path, slides } = slideArray(document, gallery);
    if (from < 0 || to < 0 || from >= slides.length || to >= slides.length) return;
    const next = slides.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    commitSlides(path, next);
    return;
  }
  const { items, indexes } = categoryEntries(document, gallery);
  if (from < 0 || to < 0 || from >= indexes.length || to >= indexes.length) return;
  const subset = indexes.map((index) => items[index]);
  const [item] = subset.splice(from, 1);
  subset.splice(to, 0, item);
  const next = items.slice();
  indexes.forEach((index, position) => {
    next[index] = subset[position];
  });
  setAt("galleryItems", next);
}

function deleteFrame(document: CmsDocument, gallery: string, index: number) {
  const reel = reelPhotos(document, gallery);
  if (reel) {
    reel.splice(index, 1);
    commitReel(document, gallery, reel);
    return;
  }
  if (gallery.startsWith("slides:")) {
    const { path, slides } = slideArray(document, gallery);
    slides.splice(index, 1);
    commitSlides(path, slides);
    return;
  }
  const { items, indexes } = categoryEntries(document, gallery);
  items.splice(indexes[index], 1);
  setAt("galleryItems", items);
}

function replaceFrame(document: CmsDocument, gallery: string, index: number, src: string, secondary: boolean) {
  const reel = reelPhotos(document, gallery);
  if (reel) {
    if (!reel[index]) return;
    reel[index] = { ...reel[index], image: src };
    commitReel(document, gallery, reel);
    return;
  }
  if (gallery.startsWith("slides:")) {
    const { path, slides } = slideArray(document, gallery);
    slides[index] = { ...slides[index], image: src };
    commitSlides(path, slides);
    return;
  }
  const { items, indexes } = categoryEntries(document, gallery);
  const item = { ...items[indexes[index]] };
  if (item.beforeSrc || secondary) {
    if (secondary) item.afterSrc = src;
    else item.beforeSrc = src;
    if (!secondary && item.src) item.src = src;
  } else {
    item.src = src;
  }
  items[indexes[index]] = item;
  setAt("galleryItems", items);
}

function addFrame(document: CmsDocument, gallery: string, src: string) {
  const reel = reelPhotos(document, gallery);
  if (reel) {
    reel.push({ image: src, alt: "Project photo" });
    commitReel(document, gallery, reel);
    return;
  }
  if (gallery.startsWith("slides:")) {
    const { path, slides } = slideArray(document, gallery);
    slides.push({ image: src, alt: "Photo", position: "center" });
    commitSlides(path, slides);
    return;
  }
  const { items, categoryId } = categoryEntries(document, gallery);
  const subs = document.gallerySubcategories.filter((item) => item.categoryId === categoryId);
  const beforeAfter = categoryId === "before-after";
  items.push({
    id: `photo-${crypto.randomUUID().slice(0, 8)}`,
    categoryId,
    subcategoryId: subs[0]?.id ?? "",
    title: "Photo",
    summary: "",
    alt: "Project photo",
    kind: beforeAfter ? "before-after" : "project",
    src,
    ...(beforeAfter ? { beforeSrc: src, afterSrc: src } : {}),
  } as (typeof items)[number]);
  setAt("galleryItems", items);
}
