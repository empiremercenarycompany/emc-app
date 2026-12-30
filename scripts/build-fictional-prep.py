#!/usr/bin/env python3
"""Build the fictional dashboard-ready EMC prep fixture. Safe for the public repo."""

from __future__ import annotations

import struct
import zipfile
import zlib
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/fixtures/dm-dashboard/fictional-prep.docx"

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def png(width: int, height: int, rgb: tuple[int, int, int]) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + bytes(rgb) * width for _ in range(height))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


IMAGES = {
    "image1.png": png(96, 96, (196, 92, 38)),
    "image2.png": png(160, 90, (62, 92, 74)),
    "image3.png": png(160, 90, (48, 72, 112)),
    "image4.png": png(160, 90, (112, 72, 48)),
    "image5.png": png(180, 120, (90, 78, 52)),
}


class Doc:
    def __init__(self) -> None:
        self.parts: list[str] = []
        self.rels: list[tuple[str, str, str]] = []
        self.bookmark_id = 1
        self.rel_n = 30

    def rel(self, target: str, kind: str = "hyperlink") -> str:
        rid = f"rId{self.rel_n}"
        self.rel_n += 1
        self.rels.append((rid, kind, target))
        return rid

    def bookmark(self, name: str) -> str:
        bid = str(self.bookmark_id)
        self.bookmark_id += 1
        return (
            f'<w:bookmarkStart w:id="{bid}" w:name="{escape(name)}"/>'
            f'<w:bookmarkEnd w:id="{bid}"/>'
        )

    def run(
        self,
        text: str,
        *,
        bold: bool | None = None,
        italic: bool = False,
        underline: bool = False,
        color: str | None = "202124",
        highlight: str | None = None,
        font: str | None = None,
    ) -> str:
        props = ["<w:rPr>"]
        if font:
            props.append(f'<w:rFonts w:ascii="{escape(font)}" w:hAnsi="{escape(font)}"/>')
        if bold is True:
            props.append("<w:b/>")
        elif bold is False:
            props.append('<w:b w:val="0"/>')
        if italic:
            props.append("<w:i/>")
        if underline:
            props.append('<w:u w:val="single"/>')
        if color:
            props.append(f'<w:color w:val="{color}"/>')
        if highlight:
            props.append(f'<w:highlight w:val="{highlight}"/>')
        props.append("</w:rPr>")
        space = ' xml:space="preserve"' if text[:1].isspace() or text[-1:].isspace() else ""
        return f"<w:r>{''.join(props)}<w:t{space}>{escape(text)}</w:t></w:r>"

    def p(
        self,
        text: str = "",
        *,
        style: str | None = None,
        fill: str | None = None,
        border: str | None = None,
        left: int | None = None,
        hanging: int | None = None,
        ilvl: int | None = None,
        bookmark: str | None = None,
        runs: str | None = None,
        sect: bool = False,
        white: bool = False,
    ) -> None:
        ppr = ["<w:pPr>"]
        if style:
            ppr.append(f'<w:pStyle w:val="{style}"/>')
        if border:
            ppr.append(
                f'<w:pBdr><w:left w:val="single" w:color="{border}" w:space="7" w:sz="24"/></w:pBdr>'
            )
        if fill:
            ppr.append(f'<w:shd w:val="clear" w:fill="{fill}"/>')
        if ilvl is not None:
            ppr.append(f'<w:numPr><w:ilvl w:val="{ilvl}"/><w:numId w:val="90"/></w:numPr>')
        if left is not None or hanging is not None:
            attrs = []
            if left is not None:
                attrs.append(f'w:left="{left}"')
            if hanging is not None:
                attrs.append(f'w:hanging="{hanging}"')
            ppr.append(f"<w:ind {' '.join(attrs)}/>")
        if sect:
            ppr.append("<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/></w:sectPr>")
        ppr.append("</w:pPr>")
        body = ""
        if bookmark:
            body += self.bookmark(bookmark).split("<w:bookmarkEnd")[0]
        if runs is not None:
            body += runs
        elif text:
            body += self.run(text, bold=True if style else None, color="FFFFFF" if white else ("1F3864" if style else "202124"))
        if bookmark:
            bid = str(self.bookmark_id - 1)
            body += f'<w:bookmarkEnd w:id="{bid}"/>'
        self.parts.append(f"<w:p>{''.join(ppr)}{body}</w:p>")

    def link_p(self, prefix: str, label: str, target: str, *, fill: str | None = None, border: str | None = None, left: int | None = None, ilvl: int | None = None, suffix: str = "") -> None:
        rid = self.rel(target)
        runs = ""
        if prefix:
            runs += self.run(prefix, bold=True)
        runs += (
            f'<w:hyperlink r:id="{rid}">'
            + self.run(label, color="1155CC", underline=True)
            + "</w:hyperlink>"
        )
        if suffix:
            runs += self.run(suffix, bold=True)
        self.p(fill=fill, border=border, left=left, ilvl=ilvl, hanging=360 if ilvl is not None else None, runs=runs)

    def image(self, rid: str) -> None:
        self.parts.append(
            "<w:p><w:r><w:drawing>"
            '<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">'
            '<wp:extent cx="1143000" cy="1143000"/>'
            '<wp:docPr id="1" name="Picture"/>'
            "<wp:cNvGraphicFramePr/>"
            '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            "<pic:nvPicPr><pic:cNvPr id=\"0\" name=\"image.png\"/><pic:cNvPicPr/></pic:nvPicPr>"
            f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            "<pic:spPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"1143000\" cy=\"1143000\"/></a:xfrm>"
            '<a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic>'
            "</wp:inline></w:drawing></w:r></w:p>"
        )


def build() -> None:
    d = Doc()
    img_mira = d.rel("media/image1.png", "image")
    img_s1 = d.rel("media/image2.png", "image")
    img_s2 = d.rel("media/image3.png", "image")
    img_s3 = d.rel("media/image4.png", "image")
    img_map = d.rel("media/image5.png", "image")

    # Tab 1
    d.p('EMC · Test Squad · "The Copper Workshop" · Sat Jan 3, 2032', style="Heading1", bookmark="_tab1")
    d.p(runs=d.run("Status:", bold=True) + d.run(" LOCKED", bold=False))
    d.p(runs=d.run("Format:", bold=True) + d.run(" EMC-PREP-1", bold=False))
    d.p(runs=d.run("Session date:", bold=True) + d.run(" 2032-01-03", bold=False))
    d.p(runs=d.run("Start time:", bold=True) + d.run(" 1:00 PM", bold=False))
    d.p(runs=d.run("End time:", bold=True) + d.run(" 4:00 PM", bold=False))
    d.p(runs=d.run("Time zone:", bold=True) + d.run(" MT", bold=False))
    d.p(runs=d.run("Duration:", bold=True) + d.run(" 180 minutes", bold=False))
    d.p(runs=d.run("Rules:", bold=True) + d.run(" 2024 rules", bold=False))
    d.p(runs=d.run("Squads:", bold=True) + d.run(" Test Squad", bold=False))
    d.p(runs=d.run("Characters:", bold=True) + d.run(" Piper Vale, Rowan Mox", bold=False))
    d.p("Session prep, DRAFT v1. DM-side only. Anything marked PROPOSED is not canon.")
    d.p(runs=d.run("Syrinscape Nova Soundboard:", bold=True) + d.run(" Copper Workshop", bold=False))
    d.p("3 MUST-HIT BEATS", fill="1F3864", border="1F3864", left=200, white=True)
    d.p("1. Meet the mechanic.", fill="1F3864", border="1F3864", left=200, white=True)
    d.p("2. Find the missing wheel.", fill="1F3864", border="1F3864", left=200, white=True)
    d.p("3. Restart the workshop crane.", fill="1F3864", border="1F3864", left=200, white=True)
    d.p("At a glance", fill="EEF2F8", left=200)
    d.p("Start: Scene 1 · The workshop gate.", fill="EEF2F8", left=200)
    d.p("Goal: restart the crane.", fill="EEF2F8", left=200)
    d.p("Must land: Mira asks for help, the wheel is found, the crane starts.", fill="EEF2F8", left=200)
    d.p("Remember: keep the mechanic's secret from the players.", fill="EEF2F8", left=200)
    d.p("Never cut: Scene 3 and the finish.", fill="EEF2F8", left=200)
    d.p("Landing Checkpoint: 3:20 PM MT: the crane repair must have started. Early check at 2:40 PM.", fill="EEF2F8", left=200)
    d.p("Minis: mechanic and clockwork guard.", fill="EEF2F8", left=200)
    d.p("Maps: Workshop floor.", fill="EEF2F8", left=200)
    d.p("Before play: print the one-page sheet.", fill="EEF2F8", left=200)
    d.p("How to use this doc: run one scene at a time. Stable labels are enough; colors are a second cue.")
    d.p("Color key: blue box = read aloud. Yellow box = contingency. Red box = DM-only secret. Orange box = flag or landing checkpoint.")
    d.link_p("Jump to: ", "Episode Flow", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.tab2")
    d.p("On this tab: flags, facts, loot, maps.")
    d.p("Read first: flags and unknowns", style="Heading2", bookmark="_flags")
    d.p("FLAG 1 · RESOLVED: crew size. Run for two PCs.", fill="FEF0DB", border="E8710A", left=200)
    d.p("FLAG 2 · Reward: offer a brass token or a public thank-you?", fill="FEF0DB", border="E8710A", left=200)
    d.p("Sign-off: FLAG 2 reward", fill="FEF0DB", border="E8710A", left=200)
    d.p("Suggestion: Offer a public thank-you at the gate.", left=200)
    d.p("Why: The brass token is still PROPOSED and is not needed to finish the crane.", left=200)
    d.p("Rebuttal: A token is easier to track as loot than a spoken thank-you.", left=200)
    d.p("Mitigation: Ask the table which reward they want, then record the holder.", left=200)
    d.p("Player plan integration", style="Heading2")
    d.p("The players plan to knock on the front gate.")
    d.p("Canon and table facts this prep stands on", style="Heading2")
    d.p("The workshop gate opens at noon.", ilvl=0, left=720, hanging=360)
    d.p("Conflicting sources: one note says the gate opens at noon; another says it opens at 1 PM.", ilvl=0, left=720, hanging=360)
    d.p("Loot Callout checklist (name the holder aloud)", style="Heading2", bookmark="_loot")
    d.p("Loot: Brass key", ilvl=0, left=720, hanging=360)
    d.p("Holder: Piper Vale", ilvl=1, left=1440, hanging=360)
    d.p("Maps, minis and print list", style="Heading2")
    d.p("Map: Workshop floor", ilvl=0, left=720, hanging=360)
    d.p("Image: map-workshop", ilvl=1, left=1440, hanging=360)
    d.image(img_map)
    d.p("Portrait: Mira Latch", ilvl=0, left=720, hanging=360)
    d.p("Image: portrait-mira", ilvl=1, left=1440, hanging=360)
    d.p(sect=True)

    # Tab 2
    d.p('Episode Flow · "The Copper Workshop"', style="Heading1", bookmark="_tab2")
    d.p("Run the three scenes in order. Keep the landing checkpoint between Scene 2 and Scene 3.", fill="EEF2F8", left=200)
    d.p("Scene index", fill="EEF2F8", left=200)
    d.link_p("", "1 · The workshop gate", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.s1", fill="EEF2F8", left=200)
    d.link_p("", "2 · The gear loft", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.s2", fill="EEF2F8", left=200)
    d.link_p("", "3 · The crane room", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.s3", fill="EEF2F8", left=200)
    d.p("Act I · Arrival", style="Heading2", fill="1F3864", left=200, white=True, bookmark="_act1")
    d.p("Scene 1 · The workshop gate (0:00-1:00) · 1:00 PM", style="Heading3", bookmark="_s1")
    d.p("Scene ID: S1", fill="F1F3F4", border="80868B", left=200)
    d.p("Planned minutes: 60", fill="F1F3F4", border="80868B", left=200)
    d.p("Priority: MUST-HIT", fill="F1F3F4", border="80868B", left=200)
    d.p("Trim: Skip the latch inspection if the table is slow.", fill="F1F3F4", border="80868B", left=200)
    d.p("Where: Front of the copper workshop", fill="F1F3F4", border="80868B", left=200)
    d.p("Who: Mira Latch", fill="F1F3F4", border="80868B", left=200)
    d.p("Encounter: none", fill="F1F3F4", border="80868B", left=200)
    d.p("From: start of play", fill="F1F3F4", border="80868B", left=200)
    d.p("Next: Scene 2 · The gear loft", fill="F1F3F4", border="80868B", left=200)
    d.p("Nova Board: Copper Workshop", fill="F1F3F4", border="80868B", left=200)
    d.p("Music: Steady gears", fill="F1F3F4", border="80868B", left=200)
    d.p("One-shots: Metal latch", fill="F1F3F4", border="80868B", left=200)
    d.link_p("NPCs: ", "Mira Latch", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.npc1", fill="F1F3F4", border="80868B", left=200)
    d.p("Stat blocks: none", fill="F1F3F4", border="80868B", left=200)
    d.p("Maps: Workshop floor", fill="F1F3F4", border="80868B", left=200)
    d.p("Handouts: none", fill="F1F3F4", border="80868B", left=200)
    d.p("Image: scene-gate", fill="F1F3F4", border="80868B", left=200)
    d.image(img_s1)
    d.p(runs=d.run("Environment (sight, sound, smell):", bold=True) + d.run(" Copper panels rattle in the wind. The air smells of warm machine oil.", bold=False), fill="F4F0FA", border="7E57C2", left=200)
    d.p(runs=d.run("People in the room:", bold=True) + d.run(" Mira Latch stands beside a tall orange door.", bold=False), fill="F4F0FA", border="7E57C2", left=200)
    d.p("Mira raises a gloved hand and points to the open gate.", fill="EAF1FB", border="4A86E8", left=200)
    d.p("Ask about the missing wheel", ilvl=0, left=720, hanging=360)
    d.p("Mira saw a small figure carrying it upstairs.", ilvl=1, left=1440, hanging=360)
    d.p("Check: Insight DC 12", ilvl=2, left=2160, hanging=360)
    d.p("Skill: Insight", ilvl=3, left=2880, hanging=360)
    d.p("DC: 12", ilvl=3, left=2880, hanging=360)
    d.p("Success: Mira admits she hid the spare key.", ilvl=3, left=2880, hanging=360)
    d.p("Fail: Mira changes the subject.", ilvl=3, left=2880, hanging=360)
    d.p("CONTINGENCY · IF the players climb the wall: they land beside the tool shed.", fill="FFF8E1", border="F6BF26", left=920)
    d.p("PROPOSED: Mira offers the party a brass token.", ilvl=0, left=720, hanging=360)
    d.p(runs=d.run("PC Choice", bold=True, highlight="yellow") + d.run(": ", bold=True))
    d.p("Enter through the front gate.", ilvl=1, left=1440, hanging=360)
    d.p("Use the side stairs.", ilvl=1, left=1440, hanging=360)
    d.p(runs=d.run("Table prompt", bold=True, highlight="green") + d.run(": ", bold=True))
    d.p('"Who goes through the gate first?"', ilvl=1, left=1440, hanging=360)
    d.p("Player-safe reveal: The missing wheel is in the gear loft.", ilvl=0, left=720, hanging=360)
    d.p("Recipients: attending", ilvl=1, left=1440, hanging=360)
    d.p("Kind: truth", ilvl=1, left=1440, hanging=360)
    d.p("This deliberately unrecognized paragraph must remain visible.")
    d.p(runs=d.run("NEXT SCENE → ", bold=True, color="137333") + f'<w:hyperlink r:id="{d.rel("https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.s2")}">' + d.run("Scene 2 · The gear loft", color="1155CC", underline=True) + "</w:hyperlink>")

    d.p("Act II · Search", style="Heading2", fill="1F3864", left=200, white=True, bookmark="_act2")
    d.p("Scene 2 · The gear loft (1:00-2:00 elapsed) · 2:00 PM", style="Heading3", bookmark="_s2")
    d.p("Scene ID: S2", fill="F1F3F4", border="80868B", left=200)
    d.p("Planned minutes: 60", fill="F1F3F4", border="80868B", left=200)
    d.p("Priority: MUST-HIT", fill="F1F3F4", border="80868B", left=200)
    d.p("Trim: Skip the shelves if the early check at 2:40 PM has passed.", fill="F1F3F4", border="80868B", left=200)
    d.p("Where: Gear loft", fill="F1F3F4", border="80868B", left=200)
    d.p("Who: Tavi Bell", fill="F1F3F4", border="80868B", left=200)
    d.p("Encounter: none", fill="F1F3F4", border="80868B", left=200)
    d.p("From: Scene 1", fill="F1F3F4", border="80868B", left=200)
    d.p("Next: Scene 3", fill="F1F3F4", border="80868B", left=200)
    d.p("Nova Board: Copper Workshop", fill="F1F3F4", border="80868B", left=200)
    d.link_p("NPCs: ", "Tavi Bell", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.npc2", fill="F1F3F4", border="80868B", left=200)
    d.p("Maps: Workshop floor", fill="F1F3F4", border="80868B", left=200)
    d.p("Image: scene-loft", fill="F1F3F4", border="80868B", left=200)
    d.image(img_s2)
    d.p(runs=d.run("Environment (sight, sound, smell):", bold=True) + d.run(" Dust floats between hanging gears.", bold=False), fill="F4F0FA", border="7E57C2", left=200)
    d.p("A narrow walkway crosses the loft.", fill="EAF1FB", border="4A86E8", left=200)
    d.p("Check: Investigation DC 13", ilvl=0, left=720, hanging=360)
    d.p("Skill: Investigation", ilvl=1, left=1440, hanging=360)
    d.p("DC: 13", ilvl=1, left=1440, hanging=360)
    d.p("Success: The wheel is under a canvas sheet.", ilvl=1, left=1440, hanging=360)
    d.p("Fail: The shelves stay a jumble of spare gears.", ilvl=1, left=1440, hanging=360)
    d.link_p("Alternate route: ", "Scene 8 · Missing cellar", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.missing", ilvl=0, left=720, suffix=".")
    d.p("Player-safe reveal: Someone said the wheel might be in the cellar.", ilvl=0, left=720, hanging=360)
    d.p("Recipients: Piper Vale", ilvl=1, left=1440, hanging=360)
    d.p("Kind: rumor", ilvl=1, left=1440, hanging=360)
    d.p(runs=d.run("NEXT SCENE → ", bold=True, color="137333") + f'<w:hyperlink r:id="{d.rel("https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.s3")}">' + d.run("Scene 3 · The crane room", color="1155CC", underline=True) + "</w:hyperlink>")
    d.p("Landing Checkpoint · 3:20 PM MT (protect the last 40 minutes)", style="Heading3", fill="FEF0DB", border="E8710A", left=200, bookmark="_cp")
    d.p("At 2:40 PM (early check): if still searching, reveal where the wheel is.", fill="FEF0DB", border="E8710A", left=200)
    d.p("At 3:20 PM: the crane repair must have started.", fill="FEF0DB", border="E8710A", left=200)
    d.p("Trim cues: skip the shelves in Scene 2.", fill="FEF0DB", border="E8710A", left=200)
    d.p("Protect 3:20-4:00 PM for the crane and the finish.", fill="FEF0DB", border="E8710A", left=200)

    d.p("Act III · Repair", style="Heading2", fill="1F3864", left=200, white=True, bookmark="_act3")
    d.p("Scene 3 · The crane room (2:00-3:00 elapsed) · about 3:00 PM", style="Heading3", bookmark="_s3")
    d.p("Scene ID: S3", fill="F1F3F4", border="80868B", left=200)
    d.p("Planned minutes: 60", fill="F1F3F4", border="80868B", left=200)
    d.p("Priority: MUST-HIT", fill="F1F3F4", border="80868B", left=200)
    d.p("Trim: Do not cut this scene.", fill="F1F3F4", border="80868B", left=200)
    d.p("Where: Crane room", fill="F1F3F4", border="80868B", left=200)
    d.p("Who: Mira Latch", fill="F1F3F4", border="80868B", left=200)
    d.p("Encounter: Clockwork guard", fill="F1F3F4", border="80868B", left=200)
    d.p("From: Scene 2", fill="F1F3F4", border="80868B", left=200)
    d.p("Next: End", fill="F1F3F4", border="80868B", left=200)
    d.link_p("NPCs: ", "Mira Latch", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.npc1", fill="F1F3F4", border="80868B", left=200)
    d.link_p("Stat blocks: ", "Clockwork guard", "https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.guard", fill="F1F3F4", border="80868B", left=200)
    d.p("Maps: Workshop floor", fill="F1F3F4", border="80868B", left=200)
    d.p("Image: scene-crane", fill="F1F3F4", border="80868B", left=200)
    d.image(img_s3)
    d.p(runs=d.run("Environment (sight, sound, smell):", bold=True) + d.run(" Chains clang above a square iron platform.", bold=False), fill="F4F0FA", border="7E57C2", left=200)
    d.p(runs=d.run("People in the room:", bold=True) + d.run(" Mira waits by the crane; a clockwork guard blocks the controls.", bold=False), fill="F4F0FA", border="7E57C2", left=200)
    d.p("The guard turns its round head and lowers a brass arm.", fill="EAF1FB", border="4A86E8", left=200)
    d.p("Start the fight. Full block: Clockwork guard.", ilvl=0, left=720, hanging=360)
    d.p("Player-safe reveal: Mira sold the spare wheel.", ilvl=0, left=720, hanging=360)
    d.p("Recipients: attending", ilvl=1, left=1440, hanging=360)
    d.p("Kind: false", ilvl=1, left=1440, hanging=360)
    d.p(runs=d.run("END · fill in ", bold=True, color="137333") + f'<w:hyperlink r:id="{d.rel("https://docs.google.com/document/d/FICTIONAL_FIXTURE/edit#heading=h.tab5")}">' + d.run("What Actually Happened", color="1155CC", underline=True) + "</w:hyperlink>")
    d.p(sect=True)

    # Tab 3
    d.p("Stat Blocks & NPCs", style="Heading1", bookmark="_tab3")
    d.p("Mira Latch (workshop mechanic)", style="Heading2", bookmark="_npc1")
    d.image(img_mira)
    d.p("Look, from sources: short grey hair, orange apron, heavy gloves.", ilvl=0, left=720, hanging=360)
    d.p("Manner: brisk and friendly.", ilvl=0, left=720, hanging=360)
    d.p("Voice anchor (permanent): a brisk, low-voiced train conductor.", ilvl=0, left=720, hanging=360)
    d.p("Backstory for the DM: Mira built the workshop crane.", ilvl=0, left=720, hanging=360)
    d.p("DM-ONLY SECRET · Mira sold the spare wheel to pay for repairs.", fill="FCE8E6", border="D93025", left=200)
    d.p('Lines: "Mind the chains."', ilvl=0, left=720, hanging=360)
    d.p("Tonight: asks the party to recover the wheel.", ilvl=0, left=720, hanging=360)
    d.p("Portrait: Mira Latch", ilvl=0, left=720, hanging=360)
    d.p("Image: portrait-mira", ilvl=1, left=1440, hanging=360)
    d.p("Clockwork guard (crane room, Scene 3)", style="Heading3", bookmark="_guard")
    d.p("AC 13, HP 18, Speed 30.", ilvl=0, left=720, hanging=360)
    d.p("Brass arm +4, 1d6+2 bludgeoning.", ilvl=1, left=1440, hanging=360)
    d.p("Tavi Bell (gear loft)", style="Heading2", bookmark="_npc2")
    d.p("Look: not described in any source.", ilvl=0, left=720, hanging=360)
    d.p("Role: sweeps the loft.", ilvl=0, left=720, hanging=360)
    d.p(sect=True)

    # Tab 4
    d.p("ONE-PAGE TABLE / CO-DM SHEET (printable, phone-friendly)", style="Heading1", bookmark="_tab4")
    d.p("3 MUST-HIT BEATS", fill="1F3864", left=200, white=True)
    d.p("Meet Mira, find the wheel, restart the crane.", fill="1F3864", left=200, white=True)
    d.p("Flow (elapsed)")
    d.p("0:00 Workshop gate.", ilvl=0, left=720, hanging=360)
    d.p("Never say: Mira sold the spare wheel.")
    d.p(sect=True)

    # Tab 5
    d.p("What Actually Happened · Test Squad · Sat Jan 3, 2032", style="Heading1", bookmark="_tab5")
    d.p("Play-by-play", style="Heading2")
    d.p("(fill in after the session)")
    d.p("Where things stand after the session", style="Heading2")
    d.p("(fill in after the session)")
    d.p("Prep vs. table", style="Heading2")
    d.p("(fill in after the session)")
    d.p("Rulings from this session", style="Heading2")
    d.p("(fill in after the session)")
    d.p("Loot and rewards given (name each holder)", style="Heading2")
    d.p("(fill in after the session)")

    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:document xmlns:w="{W}" xmlns:r="{R}">'
        "<w:body>"
        + "".join(d.parts)
        + "<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/></w:sectPr>"
        "</w:body></w:document>"
    )
    rels = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>',
    ]
    for rid, kind, target in d.rels:
        if kind == "image":
            rels.append(
                f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="{target}"/>'
            )
        else:
            rels.append(
                f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="{escape(target)}" TargetMode="External"/>'
            )
    rels.append("</Relationships>")

    styles = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{W}">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:color w:val="1F3864"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:color w:val="1F3864"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:color w:val="1F3864"/></w:rPr></w:style>
</w:styles>'''
    numbering = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="{W}">
  <w:abstractNum w:abstractNumId="90">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl>
    <w:lvl w:ilvl="2"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="2160" w:hanging="360"/></w:pPr></w:lvl>
    <w:lvl w:ilvl="3"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="2880" w:hanging="360"/></w:pPr></w:lvl>
  </w:abstractNum>
  <w:num w:numId="90"><w:abstractNumId w:val="90"/></w:num>
</w:numbering>'''
    content_types = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>'''
    root_rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>'''

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("word/document.xml", document)
        zf.writestr("word/_rels/document.xml.rels", "".join(rels))
        zf.writestr("word/styles.xml", styles)
        zf.writestr("word/numbering.xml", numbering)
        for name, data in IMAGES.items():
            zf.writestr(f"word/media/{name}", data)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    build()
