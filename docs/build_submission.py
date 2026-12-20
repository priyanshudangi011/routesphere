"""Build the RouteSphere submission PDF from verified evidence and captured screenshots."""
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

root = Path(__file__).resolve().parent
destination = root / "RouteSphere_Submission_Priyanshu_Dangi.pdf"
navy = colors.HexColor("#101A31")
blue = colors.HexColor("#144FE6")
muted = colors.HexColor("#586980")
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverTitle", fontName="Helvetica-Bold", fontSize=39, leading=44, textColor=navy))
styles.add(ParagraphStyle(name="Tag", fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=blue))
styles.add(ParagraphStyle(name="Copy", fontSize=10, leading=15, textColor=navy, spaceAfter=10))
styles.add(ParagraphStyle(name="Cell", fontSize=8.2, leading=11, textColor=navy))
styles.add(ParagraphStyle(name="Caption", fontSize=9, leading=12, textColor=muted, spaceAfter=12))

doc = SimpleDocTemplate(str(destination), pagesize=A4, topMargin=20*mm, bottomMargin=18*mm,
                        leftMargin=19*mm, rightMargin=19*mm, title="RouteSphere | Project 10",
                        author="Priyanshu Dangi")
story = []


def para(value, style="Copy"):
    return Paragraph(escape(value), styles[style])


def image(name, max_height=95*mm):
    screenshot = root / "screenshots" / (name + ".png")
    if not screenshot.is_file():
        return
    picture = Image(str(screenshot))
    factor = min(doc.width / picture.imageWidth, max_height / picture.imageHeight)
    picture.drawWidth, picture.drawHeight = picture.imageWidth * factor, picture.imageHeight * factor
    picture.hAlign = "LEFT"
    story.append(picture)


story.extend([Spacer(1, 18*mm), para("ORION LMS  /  PROJECT 10", "Tag"), Spacer(1, 4*mm),
              para("RouteSphere", "CoverTitle"), Spacer(1, 3*mm),
              para("Fleet, shipment, dispatch and delivery tracking"), para("Priyanshu Dangi"),
              Spacer(1, 6*mm)])
image("public-landing")
story.extend([Spacer(1, 5*mm), para("Chromium capture of the public landing page.", "Caption"),
              Paragraph('<link href="https://github.com/priyanshudangi011/routesphere" color="#144FE6">GitHub repository</link> &nbsp; | &nbsp; <link href="http://localhost:3311/sign-in#demo" color="#144FE6">Local role picker</link> &nbsp; | &nbsp; <link href="https://spiritual-compute-filed-silence.trycloudflare.com/" color="#144FE6">Temporary HTTPS demo</link>', styles["Copy"]),
              para("Permanent HTTPS and the full published assessment rubric remain pending."), PageBreak()])
story.extend([para("Implementation and verification", "Heading1"),
              para("The Next.js workspace uses a same-origin Express API. PostgreSQL stores warehouse checkpoints, shipment state, scoped assistant history and an outbox. FastAPI checks telemetry and estimates routes. BullMQ acknowledges durable outbox records."),
              para("Observed verification", "Heading2")])
for line in (root / "TEST_RESULTS.md").read_text(encoding="utf-8").splitlines():
    if line.startswith("| ") and not line.startswith(("| ---", "| Check")):
        check, result = [column.strip() for column in line.strip("|").split("|")]
        story.append(para(check + " - " + result))
story.extend([para("Technical viva", "Heading2"),
              para("Why use a vehicle row lock? Serializing writes preserves one latest-position decision for a vehicle and keeps each update atomic with its outbox record."),
              para("How is role access scoped? The API resolves session identity and applies tenant, customer, warehouse or active-assignment predicates before returning data."),
              para("How does route planning work? The optimizer ranks feasible candidates by estimated distance and checks prerequisites, load and service windows after each stop."),
              para("What does the assistant do? It retrieves and cites shipments visible to the caller. A proposed warehouse loading action requires explicit human approval and a new authorization check."),
              PageBreak(), para("Assessment evidence", "Heading1"),
              para("The uploaded project brief lists 15 mandatory assessments in 20 requirements sections. These 15 evidence areas are a working crosswalk. The official LMS rubric is pending.")])
table = [[para("Area", "Cell"), para("Status", "Cell"), para("Evidence and remaining requirement", "Cell")]]
for line in (root / "ASSESSMENT_TRACEABILITY_REPORT.md").read_text(encoding="utf-8").splitlines():
    if not line.startswith("| ") or not line[2:4].isdigit():
        continue
    no, name, status, evidence = [column.strip() for column in line.strip("|").split("|")]
    table.append([para(no + " " + name, "Cell"), para(status, "Cell"), para(evidence, "Cell")])
grid = Table(table, colWidths=[43*mm, 20*mm, doc.width-63*mm], repeatRows=1)
grid.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#DCE8FF")),
                          ("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,colors.HexColor("#F2F6FC")]),
                          ("VALIGN",(0,0),(-1,-1),"TOP"),("BOTTOMPADDING",(0,0),(-1,-1),6)]))
story.append(grid)

for first, second in [
    (("public-evaluator","Public evaluator sign-in"),("public-dispatcher","Dispatcher overview on temporary HTTPS")),
    (("workspace-after/tracking","Fleet GPS tracking"),("workspace-after/receiving","Warehouse receiving queue")),
    (("shipments","Shipment records"),("workspace-after/approved-loading","Approved loading action in saved assistant history")),
]:
    story.extend([PageBreak(), para("Chromium evidence", "Heading1")])
    for name, caption in (first, second):
        image(name, 96*mm)
        story.extend([para(caption + "  /  synthetic evaluator data", "Caption"), Spacer(1, 3*mm)])

for key, role in [
    ("dispatch", "Dispatcher"),
    ("warehouse", "Warehouse operator"),
    ("driver", "Driver"),
    ("customer", "Customer"),
    ("fleet", "Fleet administrator"),
]:
    story.extend([PageBreak(), para(role + " workspace", "Heading1")])
    for phase in ("before", "after"):
        image("workspace-" + phase + "/" + key, 98*mm)
        story.append(para(phase.capitalize() + " redesign  /  Chromium capture", "Caption"))

def footer(canvas, document):
    width, _ = A4
    canvas.setStrokeColor(colors.HexColor("#DBE4EF"))
    canvas.line(19*mm, 14*mm, width-19*mm, 14*mm)
    canvas.setFillColor(muted)
    canvas.setFont("Helvetica", 8)
    canvas.drawString(19*mm, 9*mm, "RouteSphere     |     Priyanshu Dangi")
    canvas.drawRightString(width-19*mm, 9*mm, str(document.page))


doc.build(story, onFirstPage=footer, onLaterPages=footer)
print(destination)
