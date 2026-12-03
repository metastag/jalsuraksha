"""
Regenerate G315_final_evaluation.docx in the prescribed school format:
Cover Page, Certificate/Declaration, Abstract, TOC, List of Figures/Tables,
Chapters 1-8 and References.

Formatting: Times New Roman throughout, A4, 1.5 line spacing, justified body,
12 pt normal, 16 pt bold uppercase centred chapter headings, 14 pt bold main
headings, 12 pt bold subheadings, 12 pt bold italic sub-subheadings,
11 pt captions, 10.5 pt table text.
"""
import os
import shutil

from docx import Document
from docx.enum.section import WD_SECTION_START
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import (WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT,
                            WD_TAB_LEADER)
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
DIAGRAMS = os.path.join(HERE, "diagrams")
SHOTS = os.path.join(HERE, "screenshots")
OUT_DOCS = os.path.join(HERE, "G315_final_evaluation.docx")
OUT_ROOT = os.path.join(ROOT, "G315_final_evaluation.docx")

TITLE = ("Community Water Contamination Reporting and Risk-Mapping Portal "
         "(JalSuraksha)")
TEAM = ("Shivam Upmanyu (E23CSEU0403)")

FIG_LIST = []
TAB_LIST = []
BOOKMARK_ID = 1000


# ---------------------------------------------------------------------------
# Low-level XML helpers
# ---------------------------------------------------------------------------
def set_run_font(run, size=12, bold=False, italic=False, color=None,
                 name="Times New Roman"):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)
    rpr = run._r.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("ascii", "hAnsi", "eastAsia", "cs"):
        rfonts.set(qn("w:" + attr), name)
    return run


def set_style_font(style, size=12, bold=False, italic=False, color=None):
    style.font.name = "Times New Roman"
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.italic = italic
    if color:
        style.font.color.rgb = RGBColor(*color)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("ascii", "hAnsi", "eastAsia", "cs"):
        rfonts.set(qn("w:" + attr), "Times New Roman")
    return style


def set_outline_level(style, level):
    ppr = style.element.get_or_add_pPr()
    for old in ppr.findall(qn("w:outlineLvl")):
        ppr.remove(old)
    ol = OxmlElement("w:outlineLvl")
    ol.set(qn("w:val"), str(level))
    ppr.append(ol)


def add_field(paragraph, instruction, placeholder="1"):
    """Insert a Word field (TOC, PAGEREF, PAGE, ...) into a paragraph."""
    begin_run = paragraph.add_run()
    b = OxmlElement("w:fldChar")
    b.set(qn("w:fldCharType"), "begin")
    begin_run._r.append(b)

    instr_run = paragraph.add_run()
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = instruction
    instr_run._r.append(it)

    sep_run = paragraph.add_run()
    s = OxmlElement("w:fldChar")
    s.set(qn("w:fldCharType"), "separate")
    sep_run._r.append(s)

    text_run = paragraph.add_run(placeholder)
    end_run = paragraph.add_run()
    e = OxmlElement("w:fldChar")
    e.set(qn("w:fldCharType"), "end")
    end_run._r.append(e)
    return text_run


def add_bookmark(paragraph, name):
    global BOOKMARK_ID
    BOOKMARK_ID += 1
    start = OxmlElement("w:bookmarkStart")
    start.set(qn("w:id"), str(BOOKMARK_ID))
    start.set(qn("w:name"), name)
    end = OxmlElement("w:bookmarkEnd")
    end.set(qn("w:id"), str(BOOKMARK_ID))
    p = paragraph._p
    p.insert(1 if p.pPr is not None else 0, start)
    p.append(end)
    return name


def shade_cell(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcpr.append(shd)


def repeat_header(row):
    trpr = row._tr.get_or_add_trPr()
    th = OxmlElement("w:tblHeader")
    th.set(qn("w:val"), "true")
    trpr.append(th)


def keep_row_together(row):
    trpr = row._tr.get_or_add_trPr()
    cant = OxmlElement("w:cantSplit")
    trpr.append(cant)


# ---------------------------------------------------------------------------
# Document setup
# ---------------------------------------------------------------------------
def setup_document():
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)

    styles = doc.styles
    normal = set_style_font(styles["Normal"], 12)
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    def custom(name, size, bold=False, italic=False, align=None,
               before=0, after=6, outline=None, keep=False):
        if name in [s.name for s in styles]:
            st = styles[name]
        else:
            st = styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        st.base_style = styles["Normal"]
        set_style_font(st, size, bold, italic)
        pf = st.paragraph_format
        pf.line_spacing = 1.5
        pf.space_before = Pt(before)
        pf.space_after = Pt(after)
        pf.alignment = align if align is not None else WD_ALIGN_PARAGRAPH.JUSTIFY
        pf.keep_with_next = keep
        if outline is not None:
            set_outline_level(st, outline)
        return st

    custom("ChapterHeading", 16, True, False, WD_ALIGN_PARAGRAPH.CENTER,
           18, 12, 0, True)
    custom("MainHeading", 14, True, False, WD_ALIGN_PARAGRAPH.LEFT,
           12, 6, 1, True)
    custom("SubHeading", 12, True, False, WD_ALIGN_PARAGRAPH.LEFT,
           10, 4, 2, True)
    custom("SubSubHeading", 12, True, True, WD_ALIGN_PARAGRAPH.LEFT,
           8, 4, 3, True)
    custom("ReportCaption", 11, True, False, WD_ALIGN_PARAGRAPH.CENTER, 6, 10)
    custom("FrontMatter", 12, False, False, WD_ALIGN_PARAGRAPH.CENTER, 0, 6)
    custom("TOCLine", 12, False, False, WD_ALIGN_PARAGRAPH.LEFT, 0, 3)
    custom("CodeLine", 10, False, False, WD_ALIGN_PARAGRAPH.LEFT, 0, 0)

    # Word should regenerate all fields (TOC/PAGEREF/PAGE) when opened.
    settings = doc.settings.element
    for old in settings.findall(qn("w:updateFields")):
        settings.remove(old)
    uf = OxmlElement("w:updateFields")
    uf.set(qn("w:val"), "true")
    settings.append(uf)

    # Header and footer.
    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(header.add_run(TITLE + "  |  Group G315  |  Milestone-2 Report"),
                 9, color=(90, 90, 90))
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(footer.add_run("Page "), 10)
    add_field(footer, " PAGE ", "1")
    for run in footer.runs:
        set_run_font(run, 10)

    return doc


# ---------------------------------------------------------------------------
# Content helpers
# ---------------------------------------------------------------------------
def para(doc, text, style=None, bold_lead=None, space_after=None):
    p = doc.add_paragraph(style=style or "Normal")
    if bold_lead:
        set_run_font(p.add_run(bold_lead), 12, True)
    set_run_font(p.add_run(text), 12)
    if space_after is not None:
        p.paragraph_format.space_after = Pt(space_after)
    return p


def chapter(doc, text):
    return doc.add_paragraph(text.upper(), style="ChapterHeading")


def h2(doc, text):
    return doc.add_paragraph(text, style="MainHeading")


def h3(doc, text):
    return doc.add_paragraph(text, style="SubHeading")


def h4(doc, text):
    return doc.add_paragraph(text, style="SubSubHeading")


def bullet(doc, lead, text=None):
    if text is None:
        lead, text = "", lead
    p = doc.add_paragraph(style="Normal")
    p.paragraph_format.left_indent = Inches(0.28)
    p.paragraph_format.first_line_indent = Inches(-0.18)
    set_run_font(p.add_run("• "), 12, True)
    if lead:
        set_run_font(p.add_run(lead + " "), 12, True)
    set_run_font(p.add_run(text), 12)
    return p


def numbered(doc, number, text):
    p = doc.add_paragraph(style="Normal")
    p.paragraph_format.left_indent = Inches(0.32)
    p.paragraph_format.first_line_indent = Inches(-0.22)
    set_run_font(p.add_run(f"{number}. "), 12, True)
    set_run_font(p.add_run(text), 12)
    return p


def caption(doc, text, kind=None):
    p = doc.add_paragraph(style="ReportCaption")
    set_run_font(p.add_run(text), 11, True, color=(0, 0, 0))
    if kind:
        bm = add_bookmark(p, f"_{kind}_{len(FIG_LIST) + len(TAB_LIST) + 1}")
        (FIG_LIST if kind == "fig" else TAB_LIST).append((text, bm))
    return p


def figure(doc, filename, text, width=6.05):
    path = os.path.join(DIAGRAMS, filename) if filename.startswith(
        ("architecture", "use_case", "dfd", "er_")) else os.path.join(SHOTS, filename)
    if not os.path.exists(path):
        para(doc, f"[Missing image: {filename}]")
        return
    p = doc.add_paragraph(style="ReportCaption")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Inches(width))
    caption(doc, text, "fig")


def table(doc, headers, rows, title=None, widths=None, font_size=10.5):
    if title:
        caption(doc, title, "tab")
    tbl = doc.add_table(rows=1, cols=len(headers))
    tbl.style = "Table Grid"
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    hdr = tbl.rows[0]
    repeat_header(hdr)
    keep_row_together(hdr)
    for i, head in enumerate(headers):
        cell = hdr.cells[i]
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        shade_cell(cell, "1F4E79")
        p = cell.paragraphs[0]
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_after = Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        set_run_font(p.add_run(str(head)), font_size, True,
                     color=(255, 255, 255))
        if widths:
            cell.width = Inches(widths[i])
    for r_idx, values in enumerate(rows):
        row = tbl.add_row()
        keep_row_together(row)
        for i, value in enumerate(values):
            cell = row.cells[i]
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if r_idx % 2 == 1:
                shade_cell(cell, "F2F6FA")
            p = cell.paragraphs[0]
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_after = Pt(0)
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            set_run_font(p.add_run(str(value)), font_size, i == 0)
            if widths:
                cell.width = Inches(widths[i])
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return tbl


def code(doc, lines):
    for line in lines:
        p = doc.add_paragraph(style="CodeLine")
        set_run_font(p.add_run(line), 10)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


# ---------------------------------------------------------------------------
# Front matter
# ---------------------------------------------------------------------------
def build_front(doc):
    # ---- Cover page -------------------------------------------------------
    for _ in range(3):
        doc.add_paragraph()
    p = doc.add_paragraph(style="FrontMatter")
    set_run_font(p.add_run("A PROJECT REPORT SUBMITTED IN PARTIAL FULFILMENT OF THE "
                           "REQUIREMENTS FOR THE MAJOR PROJECT"), 12, True)
    doc.add_paragraph()
    p = doc.add_paragraph(style="FrontMatter")
    set_run_font(p.add_run(TITLE), 20, True, color=(31, 78, 121))
    p = doc.add_paragraph(style="FrontMatter")
    set_run_font(p.add_run("Milestone-2: System Design, Working Prototype and "
                           "Initial Validation"), 14, True)
    for _ in range(2):
        doc.add_paragraph()
    for line in [
        "Group: G315",
        "Team Members: " + TEAM,
        "Project Domain: Full-Stack Web and Geospatial Application",
        "Pilot Area: Greater Noida, Gautam Buddha Nagar (Uttar Pradesh, India)",
        "Aligning Sustainable Development Goals: SDG 6 and SDG 3",
    ]:
        p = doc.add_paragraph(style="FrontMatter")
        set_run_font(p.add_run(line), 12)
    for _ in range(3):
        doc.add_paragraph()
    for line in [
        "Guide: Dr Nitin Shukla",
        "Department of Computer Science and Engineering",
        "November 2026",
    ]:
        p = doc.add_paragraph(style="FrontMatter")
        set_run_font(p.add_run(line), 12)
    doc.add_page_break()

    # ---- Certificate ------------------------------------------------------
    chapter(doc, "Certificate")
    para(doc, "This is to certify that the project report entitled “" + TITLE +
         "” is a bona fide record of the work carried out by Group G315 "
         "(" + TEAM + ") under the guidance of Dr Nitin Shukla, Project Guide, in "
         "partial fulfilment of the requirements for the Major Project "
         "(Milestone-2) of the undergraduate programme in Computer Science "
         "and Engineering. The work reported in this document has not been "
         "submitted elsewhere for the award of any degree or diploma.")
    para(doc, "The candidate(s) have acknowledged all sources of information "
         "and have complied with the prescribed academic integrity and "
         "formatting requirements of the institution.")
    doc.add_page_break()

    # ---- Declaration ------------------------------------------------------
    chapter(doc, "Declaration")
    para(doc, "We, the undersigned members of Group G315, hereby declare that "
         "the project report entitled “" + TITLE + "” has been prepared by "
         "us under the supervision of Dr Nitin Shukla, our project guide. The "
         "content of this report is original, except for the references and "
         "standard specifications that have been duly cited in the References "
         "section.")
    para(doc, "We further declare that the software implementation, database "
         "design, risk-scoring logic, role-based access control, geotagged "
         "evidence handling and validation results described in this report "
         "were carried out by us for the Milestone-2 evaluation. No part of "
         "this report has been copied from another project report or "
         "submitted previously for any other academic award.")
    doc.add_page_break()

    # ---- Abstract ---------------------------------------------------------
    chapter(doc, "Abstract")
    para(doc,
         "Access to safe drinking water remains a public-health concern in "
         "peri-urban India, where handpumps, open wells and community tanks "
         "are frequently used without timely laboratory confirmation. "
         "Official water-quality datasets are typically published at district "
         "or state level and at coarse time intervals, while day-to-day "
         "observations of turbidity, odour, colour and illness clusters remain "
         "unstructured and inaccessible to the Public Health Engineering "
         "Department (PHED). This report presents JalSuraksha, a community "
         "water contamination reporting and risk-mapping portal developed by "
         "Group G315 for the Milestone-2 evaluation. The system combines a "
         "reactive React 18 frontend, an Express.js REST API, PostgreSQL 18 "
         "with JSONB payloads and spatial Haversine queries, and a keyless "
         "MapLibre/OpenFreeMap risk map. Citizens, field testers and NGO "
         "partners submit reports with mandatory photo evidence; the upload "
         "pipeline extracts EXIF GPS where available, falls back to browser "
         "geolocation, and otherwise records the source coordinates with an "
         "explicit source_fallback label. A BIS IS 10500:2012-calibrated risk "
         "engine computes a 0–100 score and a separate confidence level for "
         "each source. Authentication is phone-first and India-only (+91): "
         "Firebase Phone Auth performs the SMS challenge and invisible "
         "reCAPTCHA in the browser, while the backend verifies the Firebase "
         "ID token against Google's published certificates, maps the verified "
         "number to a role in the local database and issues an application "
         "JWT. A no-cost Firebase test-number mode and a mock OTP mode keep "
         "the demonstration free of billing and autopay. Role-based access "
         "control is enforced in both UI and API so that only authority and "
         "admin accounts can open the officer dashboard, which lists all "
         "user, tester and NGO test files, displays their geotags and map "
         "links, and supports per-file download and CSV export to the local "
         "machine. The seeded demonstration dataset contains 16 water sources "
         "(nine high-risk, two medium-risk and five low-risk), 20 reports, "
         "four geotagged evidence files and 11 automated alerts. An automated "
         "validation suite of nine test cases passes 9/9, covering risk "
         "scoring, map feed retrieval, spatial duplicate detection, phone OTP "
         "authentication, alert escalation, officer workflow and RBAC. The "
         "project advances SDG 6 and SDG 3 by converting scattered community "
         "observations into auditable, georeferenced evidence for timely "
         "public-health action. Future work is centred on incorporating "
         "quarterly and yearly government laboratory reports as an official "
         "baseline, along with regional-language support and offline "
         "reporting; no IoT hardware is proposed.")
    p = doc.add_paragraph(style="Normal")
    set_run_font(p.add_run("Keywords: "), 12, True)
    set_run_font(p.add_run("water quality; BIS IS 10500; risk mapping; "
                           "geotagged evidence; Firebase Phone Auth; role-based "
                           "access control; SDG 6; PostgreSQL 18"), 12)
    doc.add_page_break()

    # ---- Table of Contents ------------------------------------------------
    chapter(doc, "Table of Contents")
    p = doc.add_paragraph(style="TOCLine")
    add_field(p, ' TOC \\o "1-3" \\h \\z \\u ',
              "Right-click and choose Update Field to display the contents.")
    doc.add_page_break()

    # ---- List of Figures and Tables ---------------------------------------
    chapter(doc, "List of Figures and Tables")
    para(doc, "The figures and tables below are numbered by chapter. Page "
              "numbers are generated from cross-reference fields and update "
              "automatically when the document is opened in Microsoft Word.",
         space_after=10)

    h2(doc, "List of Figures")
    for text, bm in FIG_LIST:
        p = doc.add_paragraph(style="TOCLine")
        p.paragraph_format.tab_stops.add_tab_stop(
            Inches(6.25), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        set_run_font(p.add_run(text), 12)
        p.add_run("\t")
        add_field(p, f" PAGEREF {bm} \\h ", "1")
        for r in p.runs:
            set_run_font(r, 12)

    h2(doc, "List of Tables")
    for text, bm in TAB_LIST:
        p = doc.add_paragraph(style="TOCLine")
        p.paragraph_format.tab_stops.add_tab_stop(
            Inches(6.25), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        set_run_font(p.add_run(text), 12)
        p.add_run("\t")
        add_field(p, f" PAGEREF {bm} \\h ", "1")
        for r in p.runs:
            set_run_font(r, 12)
    doc.add_page_break()


# ---------------------------------------------------------------------------
# Chapters
# ---------------------------------------------------------------------------
def chapter_1(doc):
    chapter(doc, "Chapter 1 – Introduction and Problem Statement")
    h2(doc, "1.1 Introduction")
    para(doc,
         "Safe drinking water is a basic public-health requirement, yet many "
         "peri-urban and rural settlements in India depend on decentralised "
         "sources such as handpumps, open wells and community storage tanks. "
         "These sources are vulnerable to sewage infiltration, surface "
         "runoff, industrial discharge and naturally occurring contaminants "
         "such as fluoride and arsenic. The Bureau of Indian Standards "
         "specification IS 10500:2012 defines acceptable and permissible "
         "limits for the physical, chemical and microbiological parameters "
         "of drinking water, but routine confirmation requires laboratory "
         "sampling, which is slow, expensive and rarely available at the "
         "frequency needed by local communities.")
    para(doc,
         "In Gautam Buddha Nagar district (Uttar Pradesh), rapid urbanisation "
         "has produced a mixed landscape of planned colonies, villages, "
         "construction zones and transit camps. Residents frequently observe "
         "visible contamination - turbidity, colour change, foul smell or "
         "insects - and periodic illness clusters, yet these observations "
         "rarely reach the PHED in a structured, verifiable form. JalSuraksha "
         "was conceived as a bridge between such ground observations and the "
         "authorities responsible for testing, treatment and resolution. It "
         "turns a community report into a georeferenced, evidence-backed and "
         "risk-scored record that can be reviewed by an officer through a "
         "purpose-built dashboard.")
    h2(doc, "1.2 Problem Statement")
    para(doc,
         "The central problem addressed by this project is the absence of a "
         "low-cost, trustworthy and role-aware channel through which "
         "communities can report suspected water contamination and through "
         "which PHED officers can act on those reports. The problem can be "
         "decomposed into five sub-problems:")
    numbered(doc, 1, "Information asymmetry: official water-quality data are "
             "published infrequently and at an administrative level too "
             "coarse to guide a household's daily water use.")
    numbered(doc, 2, "Unstructured evidence: complaints made by phone, "
             "social media or word of mouth lack coordinates, timestamps and "
             "photographic proof, making verification difficult.")
    numbered(doc, 3, "Weak provenance: crowd reports are useful but "
             "unverified; without confidence indicators and authorisation "
             "controls they can mislead the public or be manipulated.")
    numbered(doc, 4, "No officer workflow: existing channels do not give "
             "officers a single place to inspect alerts, verify reports, "
             "change treatment status and download the underlying evidence "
             "files to their own machine.")
    numbered(doc, 5, "Access barriers: password-heavy registration and "
             "English-only interfaces exclude many of the users who most "
             "need a fast reporting path.")
    h2(doc, "1.3 Objectives")
    para(doc, "The Milestone-2 work was guided by the following objectives:")
    numbered(doc, 1, "To finalise functional and non-functional requirements "
             "for a community reporting and risk-mapping portal calibrated "
             "to BIS IS 10500:2012.")
    numbered(doc, 2, "To design and implement a three-tier architecture with "
             "a relational-spatial database, a REST API and an interactive "
             "web map.")
    numbered(doc, 3, "To implement India-only phone OTP authentication with "
             "server-side role mapping, and to demonstrate it without SMS "
             "billing or autopay.")
    numbered(doc, 4, "To capture and display geotagged photo evidence with a "
             "clearly labelled fallback hierarchy.")
    numbered(doc, 5, "To build an officer-only dashboard with alerts, "
             "verification, treatment workflow, file listing, download and "
             "CSV export, protected by API-level role checks.")
    numbered(doc, 6, "To validate the system with an automated test suite and "
             "end-to-end Firebase login checks, and to assess its "
             "contribution to the Sustainable Development Goals.")
    h2(doc, "1.4 Scope and Delimitations")
    para(doc,
         "The prototype is scoped to 16 representative water sources in "
         "Greater Noida and adjoining areas of Gautam Buddha Nagar. Five "
         "seeded accounts cover the citizen, field tester, NGO, PHED officer "
         "and administrator roles. The risk score is indicative and is "
         "derived from community observations, not from a certified "
         "laboratory result. The demonstration uses a mock SMS/email "
         "transport and Firebase test phone numbers, so no external paid "
         "provider is required. IoT sensor integration is explicitly outside "
         "the scope of this milestone and is not proposed as future work; "
         "instead, future work focuses on official laboratory reports as a "
         "periodically updated baseline.")
    h2(doc, "1.5 Organisation of the Report")
    para(doc,
         "Chapter 2 reviews the background, relevant standards and existing "
         "solutions. Chapter 3 presents the stakeholder and requirements "
         "analysis. Chapter 4 describes the proposed methodology and system "
         "design, including the database, risk model and authentication "
         "flow. Chapter 5 documents the implementation and working prototype. "
         "Chapter 6 reports testing, validation and performance results. "
         "Chapter 7 discusses SDG impact, limitations and future scope, and "
         "Chapter 8 concludes the report.")


def chapter_2(doc):
    chapter(doc, "Chapter 2 – Background, Literature and Existing Solutions")
    h2(doc, "2.1 Regulatory and Technical Background")
    para(doc,
         "BIS IS 10500:2012 is the primary Indian benchmark used in this "
         "project. It specifies acceptable limits, with permissible limits "
         "allowed in the absence of an alternate source. The risk engine "
         "treats every exceedance of an acceptable limit as a penalty and "
         "applies a larger penalty when a permissible limit is exceeded; "
         "the presence of coliform or E. coli is treated as an immediate "
         "high-risk condition. The table below summarises the limits used.")
    table(doc,
          ["Parameter", "Acceptable limit", "Permissible limit", "Interpretation in JalSuraksha"],
          [
              ["pH", "6.5 – 8.5", "No relaxation", "Acidity/alkalinity outside range is penalised"],
              ["TDS", "500 mg/L", "2000 mg/L", "High dissolved solids indicate salinity or contamination"],
              ["Turbidity", "1 NTU", "5 NTU", "Cloudiness reduces acceptability and disinfection efficiency"],
              ["Total coliform / E. coli", "Absent", "Absent", "Presence triggers immediate high-risk escalation"],
              ["Fluoride", "1.0 mg/L", "1.5 mg/L", "Excess causes dental/skeletal fluorosis risk"],
              ["Arsenic", "0.01 mg/L", "0.05 mg/L", "Chronic toxicity concern; heavily weighted"],
              ["Nitrate", "45 mg/L", "45 mg/L", "Associated with infant methemoglobinemia risk"],
              ["Iron", "0.3 mg/L", "1.0 mg/L", "Affects taste, colour and staining"],
          ],
          "Table 2.1: BIS IS 10500:2012 limits implemented in the risk engine",
          widths=[1.5, 1.25, 1.25, 2.25])
    h2(doc, "2.2 Existing Solutions and Approaches")
    table(doc,
          ["Approach", "Strength", "Limitation", "Relevance to this project"],
          [
              ["Government helplines and grievance portals",
               "Official channel with administrative reach",
               "Complaints are text-heavy, rarely geotagged, and feedback is slow",
               "Motivates a structured, coordinate-based intake form"],
              ["National/state water-data portals (for example India-WRIS)",
               "Authoritative datasets and historical records",
               "Coarse spatial and temporal resolution; not designed for daily local observations",
               "Used as a conceptual reference for future official baseline ingestion"],
              ["General GIS complaint applications",
               "Map-based pinning and public visibility",
               "Usually lack water-specific parameters, confidence labels and officer-only workflows",
               "Inspires the map-first interface, extended with BIS parameters and RBAC"],
              ["Academic community-sensing prototypes",
               "Demonstrate that citizen observations can support environmental monitoring",
               "Often stop at data collection without an operational verification workflow",
               "Provides the rationale for evidence provenance and role separation"],
          ],
          "Table 2.2: Comparison of existing reporting and data approaches",
          widths=[1.5, 1.5, 1.65, 1.6])
    h2(doc, "2.3 Gap Analysis")
    bullet(doc, "Timeliness:", "official datasets and lab reports lag behind "
           "the appearance of local contamination symptoms.")
    bullet(doc, "Verifiability:", "community reports need a provenance trail "
           "consisting of coordinates, capture time, uploader role and a "
           "retained evidence file.")
    bullet(doc, "Interpretability:", "a raw parameter value is less useful "
           "to a resident than a calibrated risk band with an explicit "
           "confidence indicator and safety disclaimer.")
    bullet(doc, "Actionability:", "officers need dashboard-level access to "
           "alerts, reports and downloadable files rather than scattered "
           "notifications.")
    bullet(doc, "Cost and inclusion:", "a demonstration system should avoid "
           "paid SMS, paid map keys and password-heavy onboarding.")
    h2(doc, "2.4 Technology Background")
    para(doc,
         "The prototype uses React 18 with Vite and Tailwind CSS for a "
         "responsive single-page interface, MapLibre GL JS with keyless "
         "OpenFreeMap vector tiles for the risk map, Node.js 24 with "
         "Express 4 for the REST layer, and PostgreSQL 18 for persistence. "
         "PostgreSQL was selected over a document-only store because it "
         "combines ACID transactions and foreign keys with JSONB columns for "
         "flexible test parameters and built-in mathematical functions for "
         "Haversine distance queries. Multer handles multipart photo uploads, "
         "exifr extracts EXIF GPS metadata, bcryptjs hashes one-time "
         "passwords, and jsonwebtoken issues role-bearing application tokens. "
         "Firebase Authentication supplies the phone challenge and "
         "reCAPTCHA, and Docker Compose packages the frontend, backend and "
         "database into a reproducible runtime.")
    h2(doc, "2.5 Rationale for Phone-First Authentication")
    para(doc,
         "An Indian community reporting tool is used primarily on mobile "
         "phones. A ten-digit Indian mobile number is a practical identity "
         "anchor and removes password-reset friction. The system therefore "
         "normalises all inputs to +91 and rejects other country codes. "
         "Firebase Phone Auth validates ownership of the number in the "
         "browser; the backend independently verifies the resulting ID token "
         "against Google's published X.509 certificates using the project ID "
         "as audience and the securetoken issuer as issuer. Roles are read "
         "from the local users table, never from the Firebase token, so "
         "privilege escalation by editing client data is impossible. For the "
         "evaluation, Firebase test phone numbers bypass SMS entirely and "
         "cost nothing; a mock OTP mode is also retained as a fallback.")


def chapter_3(doc):
    chapter(doc, "Chapter 3 – Requirements and Stakeholder Analysis")
    h2(doc, "3.1 Stakeholders")
    table(doc,
          ["Stakeholder", "Primary need", "Interaction with the system"],
          [
              ["Citizen / water user", "Quickly see whether a nearby source is safe and report visible problems",
               "Views the public risk map; submits symptom and visual reports with photo evidence"],
              ["Community field tester", "Record structured field-kit readings against BIS limits",
               "Submits pH, TDS, turbidity, coliform, fluoride, arsenic, nitrate and iron values"],
              ["NGO field partner", "Document water issues across multiple communities",
               "Submits reports with geotagged evidence; appears as an NGO role in officer file listings"],
              ["PHED authority officer", "Prioritise unsafe sources and act on verified evidence",
               "Uses the officer-only dashboard for alerts, verification, status changes, downloads and CSV export"],
              ["Platform administrator", "Maintain data quality and role assignments",
               "Moderates reports and can access officer functions"],
              ["Public-health system", "Timely signals of waterborne illness clusters",
               "Benefits from aggregated symptom signals and district-level risk summaries"],
          ],
          "Table 3.1: Stakeholders and their interaction with JalSuraksha",
          widths=[1.45, 2.3, 2.5])
    h2(doc, "3.2 Functional Requirements")
    table(doc,
          ["ID", "Requirement", "Milestone-2 status"],
          [
              ["FR1", "India-only (+91) phone OTP login with Firebase Phone Auth, server-side token verification and role mapping", "Implemented"],
              ["FR2", "Register or select a water source by map pin or device GPS with 250 m Haversine duplicate detection", "Implemented"],
              ["FR3", "Structured BIS IS 10500 test reading submission by testers and NGOs with mandatory photo evidence", "Implemented"],
              ["FR4", "Citizen symptom-cluster and visual-issue reporting with affected count and severity", "Implemented"],
              ["FR5", "Automated PHED alerts when a source crosses medium or high risk thresholds", "Implemented"],
              ["FR6", "Officer-only dashboard with KPI cards, alert centre, verification and treatment-status workflow", "Implemented"],
              ["FR7", "Colour-coded live risk map with filters and a detailed source drawer", "Implemented"],
              ["FR8", "Composite BIS-calibrated 0–100 risk score and separate confidence level", "Implemented"],
              ["FR9", "Geotagged evidence using EXIF GPS, browser GPS or labelled source fallback", "Implemented"],
              ["FR10", "Officer listing, per-file download and CSV export of all user/tester/NGO evidence", "Implemented"],
              ["FR11", "Role-based protection of officer APIs, not only the UI", "Implemented"],
              ["FR12", "Regional-language interface and source-update subscriptions", "Deferred to final phase"],
          ],
          "Table 3.2: Functional requirements traceability",
          widths=[0.55, 4.4, 1.3])
    h2(doc, "3.3 Non-Functional Requirements")
    table(doc,
          ["ID", "Category", "Requirement and acceptance criterion"],
          [
              ["NFR1", "Usability", "Mobile-responsive layout; high-contrast risk badges; one-click GPS capture"],
              ["NFR2", "Performance", "Map feed and spatial queries complete in tens of milliseconds on the local stack"],
              ["NFR3", "Security", "OTP hashed with bcrypt, single-use, five-minute expiry, attempt and rate limits"],
              ["NFR4", "Authorisation", "Officer endpoints return 401 for anonymous and 403 for non-officer roles"],
              ["NFR5", "Privacy", "Reporter phone numbers masked in public responses; no phone number in client-side logs"],
              ["NFR6", "Cost", "No paid SMS, no paid map key, no billing account or autopay for demonstration"],
              ["NFR7", "Portability", "Single Docker Compose command starts frontend, API and PostgreSQL 18"],
              ["NFR8", "Data integrity", "Parameterised SQL, foreign keys, audit history preserved after resolution"],
          ],
          "Table 3.3: Non-functional requirements",
          widths=[0.65, 1.2, 4.4])
    h2(doc, "3.4 Use-Case View")
    para(doc,
         "The use-case model has five actors. Citizens view the map and "
         "submit symptom or visual reports; field testers and NGO partners "
         "submit structured test readings with evidence; PHED officers "
         "acknowledge alerts, verify reports, update source status and "
         "download evidence; and administrators moderate data. The "
         "authentication use case is shared by all registered actors and is "
         "preceded by an OTP challenge.")
    figure(doc, "use_case.png",
           "Figure 3.1: Use-case diagram for citizen, tester, NGO, officer and administrator actors")
    h2(doc, "3.5 Security and Privacy Requirements")
    para(doc,
         "The following controls are treated as mandatory rather than "
         "optional in the implementation:")
    bullet(doc, "OTP hardening:", "codes are bcrypt-hashed, expire after five "
           "minutes, allow at most five attempts, are limited to five requests "
           "per phone in ten minutes, are single-use, and create an account "
           "only after successful verification.")
    bullet(doc, "Token verification:", "a Firebase ID token is accepted only "
           "when its RS256 signature, audience, issuer and expiry validate "
           "against Google's published certificates.")
    bullet(doc, "Role mapping:", "roles come from the local database keyed by "
           "verified phone number; the Firebase client cannot assert a role.")
    bullet(doc, "API protection:", "every officer route passes through "
           "requireAuth and requireRole('authority', 'admin').")
    bullet(doc, "Financial safety:", "test numbers and mock transports ensure "
           "no SMS charges, billing account or autopay are needed. Real SMS "
           "without billing returns BILLING_NOT_ENABLED and is not used.")
    h2(doc, "3.6 Assumptions and Constraints")
    bullet(doc, "Assumption:", "users have access to a smartphone capable of "
           "browser geolocation and camera or gallery upload.")
    bullet(doc, "Assumption:", "the evaluation is performed on localhost with "
           "Docker Desktop available and port 5000 free.")
    bullet(doc, "Constraint:", "risk scores are indicative and must not be "
           "presented as certified laboratory results.")
    bullet(doc, "Constraint:", "the pilot dataset is representative rather "
           "than a complete census of district water sources.")


def chapter_4(doc):
    chapter(doc, "Chapter 4 – Proposed Methodology and System Design")
    h2(doc, "4.1 Development Methodology")
    para(doc,
         "The project followed an iterative, validation-driven methodology. "
         " Milestone-1 established the problem, stakeholder set and initial "
         "technology choice. During Milestone-2 the requirements were "
         "finalised, the three-tier architecture was designed, the database "
         "schema and risk model were implemented, and the working prototype "
         "was exercised against an automated validation suite. Feedback from "
         "walkthroughs was fed back into the interface - for example, inline "
         "BIS hints and confidence badges were added after testers and "
         "evaluators requested more context. The same iteration produced the "
         "phone-first authentication redesign and the officer file-download "
         "workflow described below.")
    h2(doc, "4.2 Three-Tier Architecture")
    para(doc,
         "The presentation tier is a React single-page application served by "
         "the application container. The application tier is an Express REST "
         "API that owns authentication, validation, risk computation, file "
         "handling and alert dispatch. The data tier is PostgreSQL 18 with "
         "normalised tables, JSONB payload columns and coordinate indexes. "
         "The tiers communicate over JSON/HTTPS-style REST calls, and "
         "uploaded files are stored on a mounted volume so that they survive "
         "container recreation.")
    figure(doc, "architecture.png",
           "Figure 4.1: Three-tier architecture of the JalSuraksha portal")
    h2(doc, "4.3 Data Flow")
    para(doc,
         "A report begins at the client as a form submission with an optional "
         "image. The API validates the payload, extracts geotag metadata, "
         "checks for a nearby existing source, persists the report, recalcu"
         "lates the source aggregate risk and, when thresholds are crossed, "
         "inserts an alert and dispatches a mock email notification. The "
         "updated risk band is then reflected in the map feed and in the "
         "officer dashboard.")
    figure(doc, "dfd_diagram.png",
           "Figure 4.2: Level-1 data flow diagram for reporting, risk scoring and alerting")
    h2(doc, "4.4 Database Design")
    para(doc,
         "The logical schema centres on water_sources, with reports, users "
         "and alerts connected by foreign keys. JSONB columns "
         "(test_parameters, symptom_data, visual_issues and "
         "latest_parameters) preserve the flexible shape of field readings, "
         "while indexes on risk level, status and coordinates support the "
         "map feed and duplicate checks. A composite index on (latitude, "
         "longitude) accelerates the Haversine query used by /api/sources/nearby.")
    figure(doc, "er_diagram.png",
           "Figure 4.3: Entity-relationship diagram of the PostgreSQL 18 schema")
    table(doc,
          ["Table", "Key fields", "Purpose"],
          [
              ["users", "id, name, phone (unique), role, jurisdiction, password_hash",
               "Stores phone-first accounts and role assignments"],
              ["water_sources", "id, code (unique), latitude, longitude, risk_score, risk_level, confidence_level, status",
               "Stores monitored sources and their current risk state"],
              ["reports", "id, source_id, user_id, report_type, test_parameters (JSONB), symptom_data (JSONB), photo_url, photo_geotag_*",
               "Stores evidence-backed submissions and provenance"],
              ["alerts", "id, source_id, report_id, severity, status, created_at",
               "Stores generated PHED alerts and their lifecycle"],
          ],
          "Table 4.1: Core database tables",
          widths=[1.15, 2.55, 2.55])
    h2(doc, "4.5 Risk-Scoring Methodology")
    para(doc,
         "Each report is evaluated independently against the BIS limits and "
         "against symptom and visual weights. The per-report score is capped "
         "at 100. For a source, active non-rejected reports are weighted by "
         "reporter role (field tester readings receive a 1.25 multiplier) "
         "and authority verification (1.35 multiplier). The aggregate score "
         "combines the peak weighted severity (72 per cent), the weighted "
         "mean score (28 per cent) and a corroboration bonus of up to twelve "
         "points for independent supporting reports. Sources scoring 65 or "
         "above are high risk, 35 to 64 are medium risk and below 35 are low "
         "risk. Confidence is computed separately from report count, "
         "verification state and the presence of structured test data, so a "
         "single unverified report can raise the risk band without claiming "
         "high confidence.")
    table(doc,
          ["Parameter / signal", "Penalty applied when violated", "Notes"],
          [
              ["Coliform / E. coli present", "+65 points", "Immediate high-risk escalation"],
              ["Arsenic above 0.05 mg/L", "+60 points", "+42 points above acceptable limit"],
              ["Fluoride above 1.5 mg/L", "+45 points", "+22 points above acceptable limit"],
              ["Nitrate above 45 mg/L", "+38 points", "No permissible relaxation"],
              ["pH outside 6.5 – 8.5", "+18 to +35 points", "Higher penalty below 5.5 or above 9.5"],
              ["TDS above 2000 mg/L", "+32 points", "+14 points above acceptable limit"],
              ["Turbidity above 5 NTU", "+28 points", "+12 points above acceptable limit"],
              ["Iron above 1.0 mg/L", "+24 points", "+10 points above acceptable limit"],
              ["Symptom cluster", "Up to +75 points", "Weighted by severity and affected count"],
              ["Visual issues", "Up to +55 points", "Weighted by issue type"],
          ],
          "Table 4.2: Principal risk penalties in the scoring engine",
          widths=[1.8, 1.85, 2.6])
    h2(doc, "4.6 Authentication and Authorisation Design")
    numbered(doc, 1, "The user enters a ten-digit Indian mobile number in the login modal.")
    numbered(doc, 2, "Firebase runs invisible reCAPTCHA and, for a real number, "
             "sends an SMS; for a configured test number, it issues a session "
             "without any SMS or charge.")
    numbered(doc, 3, "The user submits the six-digit code and Firebase returns an ID token.")
    numbered(doc, 4, "The browser sends that ID token to /api/auth/firebase-verify.")
    numbered(doc, 5, "The backend verifies signature, audience, issuer and expiry against Google certificates.")
    numbered(doc, 6, "The verified phone is normalised to +91 and mapped to an existing user row; unknown numbers are created as citizens.")
    numbered(doc, 7, "The backend issues an application JWT carrying the database role.")
    numbered(doc, 8, "Subsequent requests use the JWT; officer routes require authority or admin.")
    para(doc,
         "A demo OTP path remains available for offline evaluation: OTPs are "
         "shown in the modal and printed in logs, and a demo-account list "
         "fills the seeded numbers. This path uses the same JWT and role "
         "checks, so it does not weaken authorisation. In production both "
         "OTP_DEBUG and SMS_MOCK would be disabled and the Firebase path used.")
    h2(doc, "4.7 Geotagged Evidence Design")
    para(doc,
         "Every report may carry one uploaded image. The backend attempts to "
         "read EXIF GPS from the file first; if absent, it uses coordinates "
         "captured by the browser's Geolocation API at submission time; if "
         "neither is available, it stores the selected source coordinates and "
         "labels the geotag source_fallback. Latitude, longitude and the "
         "geotag origin are persisted alongside the report so the officer "
         "dashboard can show both a value and its provenance.")
    table(doc,
          ["Priority", "Source of coordinates", "Stored label", "Interpretation"],
          [
              ["1", "EXIF GPS embedded in the uploaded image", "exif", "Camera-based evidence with location at capture time"],
              ["2", "Browser geolocation captured when reporting", "client", "Location at submission time"],
              ["3", "Coordinates of the selected water source", "source_fallback", "No independent location evidence available"],
          ],
          "Table 4.3: Geotag precedence for uploaded evidence",
          widths=[0.7, 2.2, 1.35, 2.0])
    h2(doc, "4.8 Officer File and Evidence Workflow")
    para(doc,
         "The officer dashboard contains four tabs: overview and KPIs, alert "
         "centre, report verification and test files with evidence. The file "
         "tab queries all reports with a photo URL, including citizen, tester "
         "and NGO submissions, and exposes three protected endpoints. "
         "Download streams the stored file to the local machine with a safe "
         "filename; export returns a UTF-8 CSV index containing source code, "
         "reporter, role, geotag coordinates, geotag origin and file path.")
    table(doc,
          ["Endpoint", "Method", "Purpose", "Access"],
          [
              ["/api/authority/files", "GET", "List all evidence records with geotags", "authority, admin"],
              ["/api/authority/files/export", "GET", "Export the file index as CSV", "authority, admin"],
              ["/api/authority/files/:id/download", "GET", "Stream the selected file to the browser", "authority, admin"],
          ],
          "Table 4.4: Officer evidence endpoints",
          widths=[2.15, 0.8, 2.4, 0.9])
    h2(doc, "4.9 Deployment Model")
    para(doc,
         "Docker Compose defines two services: a PostgreSQL 18 container "
         "with a persistent data volume mounted at /var/lib/postgresql, and "
         "an application container that builds the React frontend, serves "
         "the static bundle and runs the Express API on port 5000. On first "
         "startup the schema and seed dataset are created automatically; "
         "later restarts preserve user data and uploads. An alternative "
         "local Node.js and PostgreSQL installation is documented in the "
         "project README.")


def chapter_5(doc):
    chapter(doc, "Chapter 5 – Implementation")
    h2(doc, "5.1 Technology Stack")
    table(doc,
          ["Layer", "Technology", "Role in the prototype"],
          [
              ["Presentation", "React 18, Vite 5, Tailwind CSS 3, MapLibre GL JS 4",
               "Responsive interface, reporting wizards and interactive risk map"],
              ["Map tiles", "OpenFreeMap Liberty vector tiles", "Keyless base map with no usage billing"],
              ["API", "Node.js 24, Express 4, jsonwebtoken, bcryptjs, Multer, exifr, Nodemailer",
               "REST endpoints, security, uploads, geotag extraction and alerts"],
              ["Database", "PostgreSQL 18, node-postgres", "Relational storage, JSONB payloads and spatial queries"],
              ["Authentication", "Firebase Authentication (Phone), Google X.509 certificates",
               "SMS/reCAPTCHA challenge and verifiable ID tokens"],
              ["Runtime", "Docker Desktop and Docker Compose", "Reproducible two-container deployment"],
          ],
          "Table 5.1: Implementation stack",
          widths=[1.15, 2.25, 2.85])
    h2(doc, "5.2 Module Map")
    table(doc,
          ["Module / file", "Responsibility"],
          [
              ["frontend/src/components/RiskMap.jsx", "Colour-coded source markers, filters and map interactions"],
              ["frontend/src/components/SourceDetailDrawer.jsx", "BIS parameter comparison, confidence badge, history and geotag links"],
              ["frontend/src/components/ReportModal.jsx", "Citizen, tester and NGO reporting with browser geolocation capture"],
              ["frontend/src/components/LoginModal.jsx", "Firebase phone OTP flow and demo OTP fallback"],
              ["frontend/src/components/AuthorityDashboard.jsx", "Officer-only tabs, alerts, verification, files and CSV export"],
              ["frontend/src/context/AuthContext.jsx", "Session state and Firebase token exchange"],
              ["backend/src/routes/auth.routes.js", "OTP endpoints, Firebase verification and auth config"],
              ["backend/src/routes/sources.routes.js", "Source feed, nearby duplicate check and registration"],
              ["backend/src/routes/reports.routes.js", "Report ingestion, upload and geotag extraction"],
              ["backend/src/routes/authority.routes.js", "RBAC-protected officer operations and file endpoints"],
              ["backend/src/services/riskEngine.js", "BIS scoring, source aggregation and confidence"],
              ["backend/src/db/seed.js", "Reproducible demonstration dataset"],
          ],
          "Table 5.2: Major implementation modules",
          widths=[2.75, 3.5])
    h2(doc, "5.3 Phone OTP Implementation")
    para(doc,
         "The login modal requests the authentication mode from "
         "/api/auth/config. When Firebase values are present the SDK is "
         "dynamically imported and used for the phone challenge; otherwise "
         "the modal falls back to locally generated demo OTPs. The backend "
         "verifies Firebase ID tokens without a service-account key by "
         "fetching and caching Google's published certificates. Four public "
         "web-config values are supplied through environment variables: "
         "project ID, web API key, auth domain and app ID. The Firebase "
         "project used for the demonstration is login-a402e, and localhost "
         "is an authorised domain so reCAPTCHA can run during evaluation.")
    table(doc,
          ["Role", "Name", "Phone (+91)", "Firebase test code"],
          [
              ["Citizen", "Ramesh Kumar", "98104 52101", "123456"],
              ["Field tester", "Demo Field Tester", "98182 30416", "Demo OTP / test number optional"],
              ["NGO partner", "Jal Biradari NGO", "98110 00316", "Demo OTP / test number optional"],
              ["PHED officer", "Er. Shivam Upmanyu", "99104 03000", "123456"],
              ["Administrator", "G315 Platform Admin", "98110 00315", "Demo OTP / test number optional"],
          ],
          "Table 5.3: Seeded demonstration accounts",
          widths=[1.1, 1.75, 1.35, 2.05])
    h2(doc, "5.4 Reporting and Evidence Implementation")
    para(doc,
         "The report form supports three report types. Citizens choose "
         "symptoms, affected count, severity and visual issues; testers and "
         "NGO users enter numeric BIS parameters with inline hints. A map "
         "click or one-click GPS pin supplies coordinates, and the nearby "
         "endpoint warns when a source already exists within 250 metres. "
         "Uploads are limited to eight megabytes. On receipt, the API uses "
         "exifr to inspect the image for GPS metadata, otherwise applies the "
         "client-captured coordinates, otherwise records the source location "
         "with the source_fallback label. The chosen origin is stored in the "
         "report row and displayed in the officer file table with a map link.")
    h2(doc, "5.5 Risk Engine and Alerting")
    para(doc,
         "The risk engine is a pure function of report content, which makes "
         "it directly testable. Violations are accumulated as human-readable "
         "strings that appear in the source drawer, while symptom and visual "
         "weights escalate risk for health-relevant reports. The source "
         "aggregate is recomputed after each accepted report and after every "
         "status change. When a source moves into medium or high risk, an "
         "alert row is inserted for PHED attention. Email delivery uses a "
         "mock transport in the demonstration, with a SMTP-ready adapter for "
         "deployment.")
    h2(doc, "5.6 Officer Dashboard and File Downloads")
    para(doc,
         "The dashboard button is rendered only for authority and admin "
         "sessions, but visibility is not the security boundary: every "
         "officer API route independently checks the JWT role. The first tab "
         "shows KPI cards including total sources, high-risk sources, pending "
         "reports and active alerts. The alert centre supports "
         "acknowledgement, and the verification tab allows reports to be "
         "accepted or rejected. The test-files tab lists every evidence file "
         "with reporter, role, source code, geotag origin, coordinates, map "
         "link and a download button; a separate button exports the same "
         "index as CSV. Downloaded files and the CSV are written by the "
         "browser to the user's local machine.")
    h2(doc, "5.7 Seed Dataset")
    table(doc,
          ["Entity", "Count", "Details"],
          [
              ["Users", "5", "Citizen, tester, NGO, authority and admin, all phone-verified"],
              ["Water sources", "16", "Handpumps, open wells and community tanks across Greater Noida"],
              ["Risk distribution", "9 / 2 / 5", "High, medium and low risk sources respectively"],
              ["Reports", "20", "Structured tests, symptom clusters and visual complaints"],
              ["Evidence files", "4", "Seeded SVG evidence with exif, client and source_fallback geotags"],
              ["Alerts", "11", "Automated warning and critical alerts for PHED review"],
          ],
          "Table 5.4: Reproducible demonstration dataset",
          widths=[1.5, 1.1, 3.65])
    h2(doc, "5.8 Working Prototype Screenshots")
    para(doc,
         "The following images were captured from the running prototype at "
         "http://localhost:5000 against the seeded PostgreSQL database.")
    figure(doc, "1_live_risk_map.png",
           "Figure 5.1: Live contamination risk map with colour-coded markers and source filters")
    figure(doc, "2_source_detail_drawer.png",
           "Figure 5.2: Source detail drawer showing BIS parameter comparison, confidence and report history")
    figure(doc, "3_citizen_symptom_modal.png",
           "Figure 5.3: Citizen symptom-cluster and visual contamination reporting modal")
    figure(doc, "4_tester_bis_modal.png",
           "Figure 5.4: Field-tester BIS IS 10500 reading and photo evidence upload modal")
    figure(doc, "5_authority_dashboard_alerts.png",
           "Figure 5.5: Officer dashboard overview and automated PHED alert centre")
    figure(doc, "6_authority_status_workflow.png",
           "Figure 5.6: Officer treatment-status workflow from reported to resolved")
    h2(doc, "5.9 Running the Prototype")
    para(doc, "The recommended evaluation procedure is:")
    code(doc, [
        "cd jalsuraksha",
        "docker compose up --build",
        "# open http://localhost:5000 in a browser",
        "# login with phone 9910403000 and OTP 123456 (officer)",
        "# or phone 9810452101 and OTP 123456 (citizen)",
        "npm --prefix backend run test   # run the validation suite",
    ])
    para(doc,
         "The dashboard can be reset to the clean seeded state with "
         "docker compose down -v followed by docker compose up --build.")


def chapter_6(doc):
    chapter(doc, "Chapter 6 – Testing, Results and Validation")
    h2(doc, "6.1 Test Strategy")
    para(doc,
         "Validation combines three complementary layers. Unit-level checks "
         "exercise the risk engine with compliant and contaminated samples. "
         "Integration checks call the live Express API against PostgreSQL "
         "and verify HTTP status codes, payloads and generated alerts. "
         "End-to-end authentication checks exercise the complete Firebase "
         "test-number flow through to the application JWT and officer "
         "endpoints. All checks are reproducible from a clean seed state.")
    h2(doc, "6.2 Automated Validation Results")
    para(doc,
         "The suite in backend/src/tests/validate.js was executed against "
         "the live server and database. All nine cases passed. Latencies "
         "below are the measured values from the final run on the local "
         "development machine.")
    table(doc,
          ["Test", "Description", "Expected", "Actual", "Latency", "Result"],
          [
              ["TC-01", "BIS compliant sample (pH 7.2, TDS 310, no coliform)",
               "Score 0, 0 violations", "Score 0, 0 violations", "0.01 ms", "PASS"],
              ["TC-02", "Coliform and high fluoride sample",
               "Score >= 75", "Score 100, 6 violations", "0.01 ms", "PASS"],
              ["TC-03", "GET /api/sources live map feed",
               "HTTP 200, 16 sources", "HTTP 200, 16 sources", "10.52 ms", "PASS"],
              ["TC-04", "Haversine duplicate check within 250 m",
               "Finds GN-WS-101", "GN-WS-101 at 14.8 m", "3.97 ms", "PASS"],
              ["TC-05", "Phone OTP authentication and JWT issuance",
               "200 with correct roles", "citizen and authority roles", "56.67 ms", "PASS"],
              ["TC-06", "Symptom cluster escalates risk and creates alert",
               "201, high risk, alert", "201, score 100, alert true", "9.26 ms", "PASS"],
              ["TC-07", "Citizen blocked from authority status change",
               "HTTP 403", "HTTP 403 access denied", "1.45 ms", "PASS"],
              ["TC-08", "Officer resolution resets risk",
               "200, resolved, low", "200, resolved, score 12", "6.60 ms", "PASS"],
              ["TC-09", "Officer stats blocked for anonymous and citizen",
               "401 and 403", "401 and 403", "0.65 ms", "PASS"],
          ],
          "Table 6.1: Final validation suite results (9/9 passed)",
          widths=[0.55, 1.75, 1.1, 1.35, 0.65, 0.55],
          font_size=9.5)
    h2(doc, "6.3 Firebase End-to-End Verification")
    para(doc,
         "The Firebase test numbers configured in the project were used to "
         "verify the browser-to-backend chain without sending SMS. The "
         "citizen number +919810452101 returned the seeded citizen account. "
         "The officer number +919910403000 returned the PHED officer account "
         "with role authority. With the officer JWT, the statistics endpoint "
         "returned 16 sources and nine high-risk sources, the evidence file "
         "endpoint returned four files, and the CSV export endpoint returned "
         "HTTP 200 with content type text/csv. A deliberately malformed ID "
         "token was rejected with HTTP 401, confirming that the backend does "
         "not trust unverified client input.")
    table(doc,
          ["Check", "Input", "Observed result", "Status"],
          [
              ["Firebase session creation", "Officer test number", "Session issued; no SMS sent", "PASS"],
              ["ID token exchange", "Officer ID token", "HTTP 200, role authority, JWT issued", "PASS"],
              ["Officer statistics", "Officer JWT", "HTTP 200, 16 sources, 9 high risk", "PASS"],
              ["Evidence listing", "Officer JWT", "HTTP 200, 4 files with geotags", "PASS"],
              ["CSV export", "Officer JWT", "HTTP 200, text/csv", "PASS"],
              ["Invalid token rejection", "Fake ID token", "HTTP 401 invalid session", "PASS"],
          ],
          "Table 6.2: Firebase and officer endpoint verification",
          widths=[1.65, 1.35, 2.55, 0.7])
    h2(doc, "6.4 Security Validation")
    bullet(doc, "RBAC:", "TC-07 and TC-09 confirm that anonymous access is "
           "401 and non-officer access is 403 on officer endpoints.")
    bullet(doc, "OTP handling:", "codes are hashed, short-lived, single-use "
           "and rate-limited; production flags can hide the demo OTP and "
           "disable mock delivery.")
    bullet(doc, "Firebase tokens:", "wrong audience, malformed tokens and "
           "fake tokens are rejected before any application session is issued.")
    bullet(doc, "Financial safety:", "a real SMS request without billing "
           "returned BILLING_NOT_ENABLED; the project was left on the free "
           "Spark plan and test numbers were used instead.")
    bullet(doc, "Injection and traversal:", "SQL statements are parameterised "
           "and downloads resolve filenames against the upload directory.")
    h2(doc, "6.5 Performance Observations")
    table(doc,
          ["Operation", "Measured latency", "Comment"],
          [
              ["Risk evaluation of a single sample", "0.01 ms", "Pure in-memory calculation"],
              ["Map source feed with aggregation", "10.52 ms", "16 sources with latest parameters"],
              ["Spatial duplicate check (250 m)", "3.97 ms", "Composite coordinate index"],
              ["Report submission and risk recalculation", "9.26 ms", "Includes alert insertion"],
              ["Phone OTP request and verification", "56.67 ms", "Includes bcrypt hashing and database writes"],
              ["Authority status update", "6.60 ms", "Includes aggregate recomputation"],
              ["RBAC rejection", "0.65 – 1.45 ms", "Fails before business logic"],
          ],
          "Table 6.3: Representative latency measurements",
          widths=[2.35, 1.35, 2.55])
    h2(doc, "6.6 Stakeholder Feedback and Refinements")
    table(doc,
          ["Group", "Observation", "Refinement implemented"],
          [
              ["Citizens", "Long registration forms discourage quick reporting",
               "Phone OTP with one-click demo accounts and minimal report fields"],
              ["Field testers", "BIS limits should be visible while entering readings",
               "Inline threshold hints in the tester modal and source drawer"],
              ["Officers", "Unverified crowd reports need provenance context",
               "Confidence badges, geotag origins, safety disclaimer and role-protected file downloads"],
              ["Evaluators", "Authentication must be demonstrable without cost",
               "Firebase test numbers and mock OTP fallback with no billing account"],
          ],
          "Table 6.4: Feedback incorporated during Milestone-2",
          widths=[1.2, 2.55, 2.5])
    h2(doc, "6.7 Risk Register and Mitigations")
    table(doc,
          ["Risk", "Severity", "Mitigation"],
          [
              ["Duplicate pins for one handpump", "Medium", "250 m Haversine check prompts users to attach to an existing source"],
              ["Public panic from unverified scores", "High", "Separate confidence level, source disclaimer and officer verification"],
              ["Unauthorised status manipulation", "High", "JWT role checks in API; verified by TC-07 and TC-09"],
              ["Map-provider billing", "Medium", "Keyless OpenFreeMap tiles instead of a paid map API"],
              ["SMS billing or autopay", "High", "Firebase test numbers and mock transport; real SMS not enabled"],
              ["Weak evidence provenance", "Medium", "EXIF/client/fallback labels stored and displayed with coordinates"],
          ],
          "Table 6.5: Identified risks and implemented mitigations",
          widths=[1.8, 0.85, 3.6])
    h2(doc, "6.8 Validation Summary")
    para(doc,
         "The automated suite reported 9/9 Test Cases Passed. Together with "
         "the Firebase end-to-end checks, these results demonstrate that the "
         "Milestone-2 prototype is functional, role-safe, geospatially aware "
         "and ready for a controlled demonstration.")


def chapter_7(doc):
    chapter(doc, "Chapter 7 – SDG Impact, Discussion, Limitations and Future Scope")
    h2(doc, "7.1 Contribution to the Sustainable Development Goals")
    para(doc,
         "The project is aligned primarily with SDG 6 (Clean Water and "
         "Sanitation) and SDG 3 (Good Health and Well-being), with secondary "
         "links to SDG 9, SDG 11 and SDG 17. The table maps concrete system "
         "features to the corresponding targets.")
    table(doc,
          ["SDG target", "Project contribution", "Observable indicator"],
          [
              ["SDG 6.1 - safe and affordable drinking water",
               "Community reporting of unsafe sources with a public colour-coded risk map",
               "Number of sources mapped and risk band visible per source"],
              ["SDG 6.3 - water quality and reduced pollution",
               "BIS IS 10500 parameter capture and PHED treatment workflow",
               "Count of verified reports and sources moved to resolved"],
              ["SDG 3.9 - reduce waterborne disease burden",
               "Symptom-cluster reporting with affected count and severity",
               "Early alert records for diarrhoea, typhoid and related clusters"],
              ["SDG 9.5 - innovation and research",
               "Open-source stack, rule-based risk engine and reproducible validation suite",
               "Nine automated test cases passing from a clean seed state"],
              ["SDG 11.5 - resilient settlements",
               "Geo-referenced evidence for faster municipal response in peri-urban areas",
               "Geotagged evidence files linked to specific water sources"],
              ["SDG 17.17 - partnerships",
               "Shared workflow for citizens, testers, NGOs and PHED officers",
               "Role-specific participation visible in report and file listings"],
          ],
          "Table 7.1: Mapping of system features to SDG targets",
          widths=[1.75, 2.65, 1.85])
    h2(doc, "7.2 Discussion")
    para(doc,
         "The principal design decision was to treat community observations "
         "as signals rather than as certified measurements. By separating "
         "risk score from confidence and by attaching a geotag origin to "
         "every evidence file, the system can be useful to residents while "
         "remaining honest about uncertainty. The officer dashboard closes "
         "the loop: an alert can be traced to the originating report, the "
         "report to an evidence file, and the file to a coordinate and a "
         "capture provenance. The migration from password accounts to "
         "phone-first Firebase authentication strengthened both inclusion "
         "and security, because the verified phone number becomes the stable "
         "identity key while roles remain controlled in the application "
         "database. Keeping the Firebase configuration public and avoiding a "
         "service-account key reduced deployment complexity; using test "
         "numbers removed billing risk for the demonstration.")
    h2(doc, "7.3 Limitations")
    bullet(doc, "Indicative risk:", "the score is derived from community "
           "inputs and rule-based penalties, not from accredited laboratory analysis.")
    bullet(doc, "Device dependence:", "patients without a smartphone or "
           "camera cannot easily provide geotagged photo evidence.")
    bullet(doc, "Coverage:", "the seed dataset represents 16 sources in one "
           "district and is not a complete inventory.")
    bullet(doc, "Connectivity:", "offline or low-bandwidth reporting is not "
           "yet supported; uploads require a network connection.")
    bullet(doc, "Language:", "the interface is English-only in this milestone, "
           "which limits reach among non-English-speaking residents.")
    bullet(doc, "Notification scope:", "email and SMS transports are mocked "
           "for demonstration; production delivery would require approved "
           "templates and an operational provider.")
    bullet(doc, "Data volume:", "the architecture has not been load-tested "
           "beyond the seeded dataset and a small number of concurrent users.")
    h2(doc, "7.4 Future Scope")
    para(doc,
         "The next phase will focus on making the indicative community layer "
         "more authoritative by periodically ingesting official government "
         "laboratory reports. Quarterly or yearly lab results for each water "
         "source would be entered as a verified baseline; community reports "
         "would then be compared against that baseline instead of standing "
         "alone. This approach raises data quality without introducing "
         "hardware costs. Additional planned work includes Hindi localisation, "
         "an offline report queue with later synchronisation, optional "
         "source-update subscriptions, and an adapter for published "
         "government water-quality datasets. Internet-of-Things sensor "
         "integration is not part of the proposed roadmap.")
    h2(doc, "7.5 Ethical Considerations")
    bullet(doc, "Reporter identity is masked in public responses, and phone "
           "numbers are used only for authentication and authorised contact.")
    bullet(doc, "Public displays carry a disclaimer that risk bands are "
           "indicative and that official confirmation is required.")
    bullet(doc, "Evidence files are accessible only to authorised officers "
           "through protected endpoints.")
    bullet(doc, "Demo data are clearly fictional seeded records and must not "
           "be presented as real emergency information.")


def chapter_8(doc):
    chapter(doc, "Chapter 8 – Conclusion")
    h2(doc, "8.1 Summary of Work")
    para(doc,
         "This report presented the design, implementation and validation of "
         "JalSuraksha, a community water contamination reporting and "
         "risk-mapping portal developed by Group G315 for Milestone-2. The "
         "system finalised its requirements against BIS IS 10500:2012, "
         "implemented a three-tier architecture with PostgreSQL 18 and a "
         "keyless interactive map, and replaced password-based accounts with "
         "India-only phone OTP authentication. Firebase Phone Auth handles "
         "the browser challenge while the backend independently verifies ID "
         "tokens and issues role-bearing application JWTs. Reports carry "
         "mandatory photo evidence with an explicit geotag provenance "
         "hierarchy, and an officer-only dashboard provides alerts, "
         "verification, treatment status, file downloads and CSV export. "
         "The reproducible seed dataset contains 16 sources, 20 reports, "
         "four evidence files and 11 alerts, and the validation suite passes "
         "all nine test cases.")
    h2(doc, "8.2 Achievement Against Objectives")
    table(doc,
          ["Objective", "Outcome"],
          [
              ["Finalise BIS-calibrated requirements", "Functional and non-functional requirement sets documented with traceability"],
              ["Design and implement three-tier system", "React, Express and PostgreSQL 18 components implemented and containerised"],
              ["Implement cost-free phone authentication", "Firebase test numbers plus demo OTP fallback; no billing or autopay"],
              ["Capture geotagged evidence", "EXIF, browser GPS and labelled source fallback implemented and displayed"],
              ["Protect and equip officer workflow", "API-level RBAC, alert centre, verification, downloads and CSV export"],
              ["Validate and assess impact", "9/9 automated tests pass; SDG 6 and SDG 3 contributions documented"],
          ],
          "Table 8.1: Objectives and outcomes",
          widths=[2.4, 3.85])
    h2(doc, "8.3 Demonstration Readiness")
    para(doc,
         "The prototype is ready for a controlled demonstration using the "
         "documented seeded accounts. Opening the application, entering the "
         "officer test number and OTP, and navigating to the test-files tab "
         "shows the complete chain from geotagged citizen, tester and NGO "
         "evidence to local download and CSV export. The citizen flow shows "
         "the public risk map and report submission. Because the Firebase "
         "test numbers bypass SMS and the map tiles are keyless, the entire "
         "demonstration can be performed without enabling billing or adding "
         "a payment method.")
    h2(doc, "8.4 Concluding Remarks")
    para(doc,
         "JalSuraksha demonstrates that a modest, open-source web stack can "
         "convert informal community observations into structured, "
         "evidence-backed and action-oriented water-safety information. The "
         "most important outcome is not only the risk map but the auditable "
         "path from a resident's observation to an officer's decision. With "
         "the proposed addition of periodic government laboratory reports as "
         "an official baseline, the same architecture can evolve into a "
         "durable local water-safety record that complements formal monitoring "
         "while remaining accessible to the communities it serves.")


def references(doc):
    chapter(doc, "References")
    refs = [
        "Bureau of Indian Standards. (2012). IS 10500:2012 - Drinking water - Specification (second revision). BIS, New Delhi.",
        "Google. (2026). Firebase Authentication: Phone number sign-in and phone numbers for testing. Firebase Documentation. https://firebase.google.com/docs/auth/web/phone-auth",
        "Google. (2026). Verify Firebase ID tokens. Firebase Admin SDK Documentation. https://firebase.google.com/docs/auth/admin/verify-id-tokens",
        "OpenTelecom/Javascript Community. (2026). jsonwebtoken: JSON Web Token implementation for Node.js. https://github.com/auth0/node-jsonwebtoken",
        "Node.js Foundation. (2026). Node.js v24 documentation and Express 4 guide. https://nodejs.org/docs and https://expressjs.com/",
        "PostgreSQL Global Development Group. (2026). PostgreSQL 18 documentation: JSONB types, indexes and mathematical functions. https://www.postgresql.org/docs/18/",
        "React Team. (2026). React 18 documentation and Vite build guide. https://react.dev/ and https://vitejs.dev/",
        "MapLibre GL JS Contributors. (2026). MapLibre GL JS documentation. https://maplibre.org/maplibre-gl-js/docs/",
        "OpenFreeMap. (2026). Keyless vector map tiles for open applications. https://openfreemap.org/",
        "Tailwind Labs. (2026). Tailwind CSS 3 documentation. https://tailwindcss.com/docs",
        "Multer and exifr maintainers. (2026). Multipart upload and EXIF metadata parsing packages for Node.js. https://www.npmjs.com/package/multer and https://www.npmjs.com/package/exifr",
        "United Nations. (2015). Transforming our world: The 2030 Agenda for Sustainable Development (SDG 3, SDG 6, SDG 9, SDG 11 and SDG 17). https://sdgs.un.org/2030agenda",
        "World Health Organization. (2022). Guidelines for drinking-water quality: Fourth edition incorporating the first addendum. WHO, Geneva.",
        "Ministry of Jal Shakti, Government of India. (2026). India-WRIS and national water-quality information resources. https://indiawris.gov.in/",
    ]
    for i, ref in enumerate(refs, 1):
        p = doc.add_paragraph(style="Normal")
        p.paragraph_format.left_indent = Inches(0.3)
        p.paragraph_format.first_line_indent = Inches(-0.3)
        set_run_font(p.add_run(f"[{i}] "), 12, True)
        set_run_font(p.add_run(ref), 12)


def main():
    # Build the body first so that all figure/table captions are known before
    # the List of Figures and Tables is assembled in the front matter.
    doc = setup_document()
    chapter_1(doc)
    chapter_2(doc)
    chapter_3(doc)
    chapter_4(doc)
    chapter_5(doc)
    chapter_6(doc)
    chapter_7(doc)
    chapter_8(doc)
    references(doc)

    front = setup_document()
    build_front(front)
    body = doc.element.body
    for index, element in enumerate(list(front.element.body)):
        if element.tag == qn("w:sectPr"):
            continue
        body.insert(index, element)

    # Back up the previous versions once, then write the reformatted report.
    for target in (OUT_DOCS, OUT_ROOT):
        if os.path.exists(target):
            backup = target.replace(".docx", "_before_reformat.docx")
            if not os.path.exists(backup):
                shutil.copy2(target, backup)
        doc.save(target)
        print("Written:", target)
    print("Figures:", len(FIG_LIST), "Tables:", len(TAB_LIST))


if __name__ == "__main__":
    main()
