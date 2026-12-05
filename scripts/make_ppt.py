#!/usr/bin/env python3
"""Generate the Figmatic project presentation (.pptx)."""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

# ---- palette ----
DARK = RGBColor(0x1A, 0x1A, 0x2E)
ACCENT = RGBColor(0x6C, 0x63, 0xFF)
ACCENT2 = RGBColor(0x00, 0xC9, 0xA7)
LIGHT_TEXT = RGBColor(0xF0, 0xF0, 0xF5)
MUTED = RGBColor(0xB8, 0xB5, 0xD8)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]


def add_slide(title=None, subtitle=None):
    slide = prs.slides.add_slide(BLANK)
    bg = slide.shapes.add_shape(1, 0, 0, prs.slide_width, prs.slide_height)
    bg.fill.solid()
    bg.fill.fore_color.rgb = DARK
    bg.line.fill.background()
    bg.shadow.inherit = False
    if title:
        bar = slide.shapes.add_shape(1, 0, Inches(6.9), prs.slide_width, Inches(0.35))
        bar.fill.solid()
        bar.fill.fore_color.rgb = ACCENT
        bar.line.fill.background()
        bar.shadow.inherit = False
    return slide


def add_text(slide, left, top, width, height, text, size=18, color=LIGHT_TEXT,
             bold=False, align=PP_ALIGN.LEFT, font="Segoe UI"):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = font
    return box


def add_bullets(slide, left, top, width, height, items, size=17, gap=8):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        level, text = (item if isinstance(item, tuple) else (0, item))
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.level = level
        p.space_after = Pt(gap)
        run = p.add_run()
        run.text = ("• " if level == 0 else "– ") + text
        run.font.size = Pt(size - (3 if level else 0))
        run.font.color.rgb = MUTED if level else LIGHT_TEXT
        run.font.name = "Segoe UI"
    return box


def add_card(slide, left, top, width, height, title, body, accent=ACCENT2):
    card = slide.shapes.add_shape(5, Inches(left), Inches(top), Inches(width), Inches(height))
    card.fill.solid()
    card.fill.fore_color.rgb = RGBColor(0x24, 0x24, 0x44)
    card.line.color.rgb = accent
    card.line.width = Pt(1.2)
    card.shadow.inherit = False
    tf = card.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.18)
    tf.margin_top = Inches(0.12)
    p = tf.paragraphs[0]
    r = p.add_run(); r.text = title
    r.font.size = Pt(16); r.font.bold = True; r.font.color.rgb = accent; r.font.name = "Segoe UI"
    p2 = tf.add_paragraph()
    r2 = p2.add_run(); r2.text = body
    r2.font.size = Pt(12.5); r2.font.color.rgb = MUTED; r2.font.name = "Segoe UI"


# ============ 1. TITLE ============
s = add_slide()
add_text(s, 0.8, 2.0, 11.7, 1.4, "FIGMATIC", 60, ACCENT, True)
add_text(s, 0.8, 3.4, 11.7, 0.8, "AI-Powered Diagram Generator", 30, WHITE, True)
add_text(s, 0.8, 4.3, 11.7, 0.6,
         "From plain-language prompts to living diagrams — generate, edit, summarize, export",
         16, MUTED)
add_text(s, 0.8, 6.2, 11.7, 0.5, "Built with Next.js  ·  Genkit + Gemini  ·  MongoDB  ·  Mermaid.js",
         14, ACCENT2, True)

# ============ 2. THE PROBLEM & SOLUTION ============
s = add_slide("x")
add_text(s, 0.8, 0.5, 11.7, 0.8, "The Problem & Our Solution", 34, WHITE, True)
add_card(s, 0.8, 1.8, 5.6, 2.4, "The Problem",
         "Creating diagrams (flowcharts, ER models, sequence charts) is slow and manual. "
         "General AI chatbots produce code that doesn't render, in the wrong diagram type.")
add_card(s, 6.9, 1.8, 5.6, 2.4, "Our Solution — Figmatic",
         "A web app that turns plain-language prompts into correct, renderable Mermaid "
         "diagrams — with AI type suggestions, iterative editing, summaries and exports.")
for i, (t, b) in enumerate([
    ("Generates", "Flowchart · Class · Sequence · State · ER · Gantt · Mind Map · Timeline · Network"),
    ("Iterates", "Chat-style refinement: \u201cadd a decision node\u201d edits the existing diagram"),
    ("Summarizes", "AI explains any diagram in plain language"),
    ("Exports", "PNG / SVG / JSON download and one-click code copy"),
]):
    add_card(s, 0.8 + (i % 2) * 6.1, 4.6 + (i // 2) * 1.35, 5.6, 1.15, t, b)

# ============ 3. TECH STACK ============
s = add_slide("x")
add_text(s, 0.8, 0.5, 11.7, 0.8, "Technology Stack", 34, WHITE, True)
stack = [
    ("Frontend", "Next.js 15 (App Router), React 18, TypeScript, Tailwind CSS, shadcn/ui, React Hook Form + Zod", ACCENT),
    ("AI Layer", "Genkit 1.8 (Google's AI framework) + Gemini API — gemini-3.8-flash primary, gemini-2.5-flash fallback", ACCENT2),
    ("Rendering", "Mermaid.js 10.9 — AI code → live SVG; Canvg for high-DPI PNG export", ACCENT),
    ("Backend", "Next.js API routes ('use server' actions + REST endpoints) — TypeScript 5.9, Turbopack dev server", ACCENT2),
    ("Database", "MongoDB via Mongoose ODM — User, Chat, Diagram models; cached singleton connection", ACCENT),
    ("Auth", "Custom email + password, bcryptjs hashing (cost 10), client-side session context", ACCENT2),
]
for i, (t, b, c) in enumerate(stack):
    add_card(s, 0.8 if i % 2 == 0 else 6.9, 1.7 + (i // 2) * 1.75, 5.6, 1.5, t, b, c)

# ============ 4. ARCHITECTURE ============
s = add_slide("x")
add_text(s, 0.8, 0.5, 11.7, 0.8, "Architecture & Data Flow", 34, WHITE, True)
add_card(s, 0.8, 1.7, 3.6, 1.7, "1 · Browser (Frontend)",
         "React UI — prompts, editor, SVG canvas, auth state in context + localStorage", ACCENT2)
add_card(s, 4.86, 1.7, 3.6, 1.7, "2 · Next.js Server",
         "Server actions (Genkit flows) for AI; REST routes for auth / chats / diagrams", ACCENT)
add_card(s, 8.92, 1.7, 3.6, 1.7, "3 · Services",
         "MongoDB (users, chats, diagrams) and Gemini API (all secrets stay server-side)", ACCENT2)
flows = [
    ("Generation flow", "Prompt → Genkit renders template (type + previous code + optional file) → Gemini "
                        "returns validated JSON {diagramCode} → sanitizer normalizes → Mermaid renders SVG"),
    ("Resilience", "withRetry: exponential backoff on 429/503 → automatic failover to gemini-2.5-flash"),
    ("Persistence flow", "Save diagram + chat per userId via /api/diagrams/save; reload from /api/diagrams/user/[userId]"),
]
add_bullets(s, 0.8, 3.9, 11.7, 2.6, [f"{t}: {b}" for t, b in flows], 16, 12)

# ============ 5. KEY FEATURES ============
s = add_slide("x")
add_text(s, 0.8, 0.5, 11.7, 0.8, "Key Features", 34, WHITE, True)
feats = [
    ("9 diagram types", "AI generates correct syntax for each; suggests a better type with a one-click switch"),
    ("Iterative chat editing", "Every follow-up includes the previous code, so diagrams evolve conversationally"),
    ("Document-aware generation", "Upload PDF/TXT/image — its content seeds the diagram"),
    ("AI summarization", "Instant plain-language summary of any diagram"),
    ("Robust rendering", "Output sanitizer fixes common AI syntax slips before parsing"),
    ("Export & share", "PNG, SVG, JSON download + clipboard copy (with insecure-origin fallback)"),
]
for i, (t, b) in enumerate(feats):
    add_card(s, 0.8 + (i % 2) * 6.1, 1.7 + (i // 2) * 1.75, 5.6, 1.5, t, b)

# ============ 6. ENGINEERING HIGHLIGHTS ============
s = add_slide("x")
add_text(s, 0.8, 0.5, 11.7, 0.8, "Engineering Highlights", 34, WHITE, True)
hl = [
    "Type-safe AI: Zod schemas validate every Gemini response — no brittle text parsing",
    "Secrets stay server-side: Gemini key and bcrypt hashing never touch the browser",
    "Self-healing AI calls: retry with backoff + model failover for provider outages",
    "Cached DB singleton: one Mongoose connection reused across requests (db.ts)",
    "Graceful degradation: clipboard fallback for insecure LAN origins; hydration-safe layout",
    "Developer experience: Genkit dev UI traces every prompt, Turbopack instant reloads",
]
add_bullets(s, 0.9, 1.9, 11.5, 4.5, hl, 19, 16)

# ============ 7. Thank you / Q&A ============
s = add_slide()
add_text(s, 0.8, 2.6, 11.7, 1.2, "Thank You", 54, ACCENT, True, PP_ALIGN.CENTER)
add_text(s, 0.8, 4.0, 11.7, 0.7, "Questions & Answers", 24, MUTED, False, PP_ALIGN.CENTER)
add_text(s, 0.8, 5.4, 11.7, 0.5, "Figmatic — AI Diagram Generator", 14, ACCENT2, True, PP_ALIGN.CENTER)

out = "Figmatic_Presentation.pptx"
prs.save(out)
print("Saved:", out)
