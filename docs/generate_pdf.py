"""A rövid dokumentáció PDF-változatának előállítása: pip install reportlab."""

from html import escape
from pathlib import Path
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image


ROOT = Path(__file__).resolve().parents[1]
FONT = next((font for font in (
    Path('C:/Windows/Fonts/arial.ttf'),
    Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),
) if font.exists()), None)
if FONT is None:
    raise SystemExit('Unicode TTF nem található. Állítsd be a FONT útvonalát.')
pdfmetrics.registerFont(TTFont('ArialUnicode', str(FONT)))

styles = {
    'title': ParagraphStyle('title', fontName='ArialUnicode', fontSize=20, leading=24, textColor=colors.HexColor('#14263a'), spaceAfter=12),
    'heading': ParagraphStyle('heading', fontName='ArialUnicode', fontSize=12, leading=16, textColor=colors.HexColor('#24516c'), spaceBefore=14, spaceAfter=7),
    'body': ParagraphStyle('body', fontName='ArialUnicode', fontSize=9, leading=14, textColor=colors.HexColor('#26394d'), spaceAfter=8),
    'bullet': ParagraphStyle('bullet', fontName='ArialUnicode', fontSize=9, leading=14, textColor=colors.HexColor('#26394d'), leftIndent=12, firstLineIndent=-9, spaceAfter=5),
    'footer': ParagraphStyle('footer', fontName='ArialUnicode', fontSize=8, leading=10, alignment=TA_CENTER),
}


def inline(text):
    return re.sub(r'`([^`]+)`', lambda match: f'<font color="#24516c">{escape(match.group(1))}</font>', escape(text))


source = (ROOT / 'docs' / 'dokumentacio.md').read_text(encoding='utf-8')
story = []
for line in source.splitlines():
    if not line.strip():
        continue
    image_match = re.fullmatch(r'!\[[^]]*\]\(([^)]+)\)', line)
    if image_match:
        illustration = Image(str(ROOT / 'docs' / image_match.group(1)))
        scale = min(172 * mm / illustration.imageWidth,
                    105 * mm / illustration.imageHeight, 1)
        illustration.drawWidth = illustration.imageWidth * scale
        illustration.drawHeight = illustration.imageHeight * scale
        story.extend((illustration, Spacer(1, 5 * mm)))
    elif line.startswith('# '):
        story.append(Paragraph(inline(line[2:]), styles['title']))
    elif line.startswith('## '):
        story.append(Paragraph(inline(line[3:]), styles['heading']))
    elif line.startswith('- '):
        story.append(Paragraph('• ' + inline(line[2:]), styles['bullet']))
    else:
        story.append(Paragraph(inline(line), styles['body']))


def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor('#dce5ed'))
    canvas.line(19 * mm, 17 * mm, 191 * mm, 17 * mm)
    canvas.setFont('ArialUnicode', 8)
    canvas.setFillColor(colors.HexColor('#8493a3'))
    canvas.drawRightString(191 * mm, 11 * mm, f'RallyPoint  •  {doc.page}')
    canvas.restoreState()


document = SimpleDocTemplate(str(ROOT / 'dokumentacio.pdf'), pagesize=A4,
                             leftMargin=19 * mm, rightMargin=19 * mm,
                             topMargin=18 * mm, bottomMargin=23 * mm)
document.build(story, onFirstPage=footer, onLaterPages=footer)
print(ROOT / 'dokumentacio.pdf')
