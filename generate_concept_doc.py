import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

def set_cell_background(cell, hex_color):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def set_cell_margins(cell, top=120, bottom=120, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for margin_name, val in [('w:top', top), ('w:bottom', bottom), ('w:left', left), ('w:right', right)]:
        node = OxmlElement(margin_name)
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def create_concept_document():
    doc = docx.Document()

    # Set page margins (1 inch all around)
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(1.0)
        section.bottom_margin = Inches(1.0)
        section.left_margin = Inches(1.0)
        section.right_margin = Inches(1.0)

    # Styles & Colors
    PRIMARY = RGBColor(15, 76, 129)     # Deep Classic Blue
    SECONDARY = RGBColor(16, 149, 106)  # Deep Emerald Green
    DARK_TEXT = RGBColor(33, 37, 41)    # Charcoal
    MUTED_TEXT = RGBColor(108, 117, 125)# Grey

    # Document Header / Banner Info
    p_meta = doc.add_paragraph()
    p_meta.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run_meta = p_meta.add_run("SEVA FIRST GRANT INITIATIVE | CONCEPT NOTE\nTheme: Swachh & Sustainable Bharat | Track 1: Product / Technology Solution")
    run_meta.font.name = "Arial"
    run_meta.font.size = Pt(8.5)
    run_meta.font.color.rgb = MUTED_TEXT

    # Title
    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(6)
    p_title.paragraph_format.space_after = Pt(4)
    run_title = p_title.add_run("EcoManage: IoT & Cloud-Integrated Smart Municipal Waste Monitoring and Dynamic Logistics Platform")
    run_title.font.name = "Arial"
    run_title.font.size = Pt(20)
    run_title.font.bold = True
    run_title.font.color.rgb = PRIMARY

    # Subtitle
    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(14)
    run_sub = p_sub.add_run("A Decentralized Civic Grievance and Sensor-Driven Waste Collection Management Framework")
    run_sub.font.name = "Arial"
    run_sub.font.size = Pt(12)
    run_sub.font.italic = True
    run_sub.font.color.rgb = SECONDARY

    # Meta Table (Key Application Details)
    meta_table = doc.add_table(rows=4, cols=2)
    meta_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta_table.autofit = False

    meta_data = [
        ("Project Title", "EcoManage (Smart Municipal Solid Waste Management Platform)"),
        ("Applicant / Lead", "Ankur Yadav (ankur.yadav2024@vitstudent.ac.in)"),
        ("Institution", "Vellore Institute of Technology (VIT)"),
        ("Project Status", "Functional Prototype (Hardware Simulation & Full-Stack Cloud Testing)"),
    ]

    for idx, (label, val) in enumerate(meta_data):
        row = meta_table.rows[idx]
        cell_lbl, cell_val = row.cells[0], row.cells[1]
        cell_lbl.width = Inches(2.0)
        cell_val.width = Inches(4.5)
        
        p_l = cell_lbl.paragraphs[0]
        r_l = p_l.add_run(label)
        r_l.font.bold = True
        r_l.font.size = Pt(9.5)
        r_l.font.name = "Arial"
        r_l.font.color.rgb = PRIMARY

        p_v = cell_val.paragraphs[0]
        r_v = p_v.add_run(val)
        r_v.font.size = Pt(9.5)
        r_v.font.name = "Arial"

        set_cell_background(cell_lbl, "F1F5F9")
        set_cell_background(cell_val, "F8FAFC")
        set_cell_margins(cell_lbl, top=80, bottom=80, left=100, right=100)
        set_cell_margins(cell_val, top=80, bottom=80, left=100, right=100)

    doc.add_paragraph().paragraph_format.space_after = Pt(8)

    def add_heading_1(text):
        h = doc.add_paragraph()
        h.paragraph_format.space_before = Pt(16)
        h.paragraph_format.space_after = Pt(4)
        h.paragraph_format.keep_with_next = True
        r = h.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = PRIMARY
        return h

    def add_heading_2(text):
        h = doc.add_paragraph()
        h.paragraph_format.space_before = Pt(10)
        h.paragraph_format.space_after = Pt(3)
        h.paragraph_format.keep_with_next = True
        r = h.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = SECONDARY
        return h

    def add_body_p(text, bold_prefix=None):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.line_spacing = 1.15
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            r_pre.font.name = "Arial"
            r_pre.font.size = Pt(10)
            r_pre.font.bold = True
            r_pre.font.color.rgb = DARK_TEXT
        r = p.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(10)
        r.font.color.rgb = DARK_TEXT
        return p

    def add_bullet(text, bold_prefix=None):
        p = doc.add_paragraph(style='List Bullet')
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.15
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            r_pre.font.name = "Arial"
            r_pre.font.size = Pt(10)
            r_pre.font.bold = True
            r_pre.font.color.rgb = DARK_TEXT
        r = p.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(10)
        r.font.color.rgb = DARK_TEXT
        return p

    # --- 1. Executive Summary ---
    add_heading_1("1. Executive Summary")
    add_body_p(
        "Municipal solid waste management in Indian towns and institutional campuses remains largely reactive and uncoordinated. "
        "Standard collection routines operate on rigid, static timetables regardless of actual container fullness, resulting in "
        "unnecessary transit to empty receptacles while critical overflow points remain neglected. Concurrently, citizens lack a "
        "transparent mechanism to flag localized waste accumulation with photographic proof and track resolution in real time. "
        "EcoManage introduces a unified, low-cost smart waste monitoring prototype integrating IoT-based bin telemetry, on-demand "
        "logistics routing, and a civic grievance portal. Built with an event-driven cloud architecture, the platform enables municipal "
        "supervisors to prioritize collection routes based on live fill thresholds and crowd-sourced citizen evidence."
    )

    # --- 2. Problem Statement & Context ---
    add_heading_1("2. Problem Statement & Context")
    add_body_p(
        "In rapidly expanding urban settlements, gated communities, and educational campuses, municipal solid waste management (MSWM) "
        "faces three chronic bottlenecks:"
    )
    add_bullet(
        " Traditional sanitation vehicles traverse predetermined paths daily, consuming diesel and labor to inspect bins that may only be partially full, while unexpectedly overflowing bins in busy zones remain unserviced.",
        bold_prefix="Static, Blind Routing: "
    )
    add_bullet(
        " Organic and commercial waste overflowing onto pedestrian pathways produces leachate runoff, attracts stray animals, breeds vector pathogens, and emits toxic odors.",
        bold_prefix="Public Health & Sanitation Hazards: "
    )
    add_bullet(
        " Existing complaint helplines often operate as one-way communication silos where citizens cannot verify whether an issue has been assigned, investigated, or physically resolved.",
        bold_prefix="Lack of Verifiable Civic Feedback: "
    )

    # --- 3. Proposed Solution & Core Innovation ---
    add_heading_1("3. Proposed Solution & Core Innovation")
    add_body_p(
        "EcoManage addresses these challenges through a closed-loop system connecting three key stakeholders: residents, sanitation field crews, and municipal supervisors."
    )
    add_bullet(
        " Low-cost ultrasonic distance sensors mounted inside bin lids measure fill percentages and report capacity levels to the central server via lightweight telemetry.",
        bold_prefix="1. Edge Sensing Node: "
    )
    add_bullet(
        " Rather than running every scheduled stop, the system clusters bins exceeding predefined fill thresholds (e.g., ≥ 75%) and generates prioritized routing paths for vehicle dispatch.",
        bold_prefix="2. On-Demand Logistics Prioritization: "
    )
    add_bullet(
        " A mobile-responsive web portal where citizens can submit geotagged complaints accompanied by image attachments. Photos are stored securely in decoupled cloud object storage, and complaints follow an auditable lifecycle (Pending → Accepted/Assigned → Fixed).",
        bold_prefix="3. Civic Redressal with Visual Proof: "
    )
    add_bullet(
        " Uses serverless cloud functions to parse complaint narratives, flag potential biological or chemical hazards, calculate urgency indices, and recommend appropriate collection vehicle types.",
        bold_prefix="4. Serverless Event Triage: "
    )

    # --- 4. Technical Architecture ---
    add_heading_1("4. Technical Architecture & System Design")
    add_body_p("The prototype employs a modular, decoupled full-stack architecture:")

    # Table for Tech Stack
    t_stack = doc.add_table(rows=5, cols=3)
    t_stack.alignment = WD_TABLE_ALIGNMENT.CENTER
    t_stack.autofit = False

    headers = ["Tier", "Technologies Used", "Key Responsibilities"]
    for i, h_text in enumerate(headers):
        cell = t_stack.rows[0].cells[i]
        p = cell.paragraphs[0]
        r = p.add_run(h_text)
        r.font.name = "Arial"
        r.font.bold = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(255, 255, 255)
        set_cell_background(cell, "0F4C81")
        set_cell_margins(cell, top=100, bottom=100, left=120, right=120)

    t_stack.rows[0].cells[0].width = Inches(1.5)
    t_stack.rows[0].cells[1].width = Inches(2.2)
    t_stack.rows[0].cells[2].width = Inches(2.8)

    stack_rows = [
        ("Hardware / Sensing", "ESP32 MCU, JSN-SR04T Waterproof Ultrasonic Sensor, 18650 Li-ion battery", "Measures container clearance distance, converts to fill percentage, and transmits telemetry."),
        ("Frontend Client", "React 18, Leaflet / Maps API, Material-UI, Socket.IO Client", "Citizen reporting interface, real-time vehicle map tracking, and supervisor dispatch control panel."),
        ("Backend Server", "Node.js (Express), RESTful API, Socket.IO, PM2 Process Supervisor", "Authenticates requests, executes routing logic, synchronizes state, and maintains database relations."),
        ("Cloud Infrastructure", "Amazon EC2 (Compute), Amazon S3 (Evidence Storage), AWS Lambda, MongoDB Atlas", "Scalable cloud hosting, decoupled durable media storage, and serverless urgency scoring."),
    ]

    for idx, (tier, tech, resp) in enumerate(stack_rows, start=1):
        row = t_stack.rows[idx]
        for col_idx, text in enumerate([tier, tech, resp]):
            cell = row.cells[col_idx]
            cell.width = t_stack.rows[0].cells[col_idx].width
            p = cell.paragraphs[0]
            r = p.add_run(text)
            r.font.name = "Arial"
            r.font.size = Pt(9.0)
            if col_idx == 0:
                r.font.bold = True
            bg = "F8FAFC" if idx % 2 == 1 else "FFFFFF"
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=80, bottom=80, left=100, right=100)

    doc.add_paragraph().paragraph_format.space_after = Pt(6)

    # --- 5. Current Prototype Status ---
    add_heading_1("5. Current Prototype Status & Validation")
    add_body_p(
        "The project has progressed from conceptual modeling to an operational, tested software prototype with integrated cloud components:"
    )
    add_bullet(
        " Developed responsive interfaces for citizens (submitting complaints, tracking resolution) and administrators (monitoring bin fill states, fleet positions, and resolving grievances).",
        bold_prefix="User Interface & Control Panel: "
    )
    add_bullet(
        " Integrated AWS S3 in the ap-south-1 (Mumbai) region to handle citizen photographic uploads. Evidence images are automatically uploaded to dedicated cloud buckets rather than local disks, preventing server storage overload.",
        bold_prefix="Cloud Storage Pipeline: "
    )
    add_bullet(
        " Built and deployed a serverless Node.js triage microservice on AWS Lambda that processes incident descriptions and outputs priority scores based on predefined risk keywords.",
        bold_prefix="Serverless Triage Engine: "
    )
    add_bullet(
        " Validated end-to-end workflows in an on-demand staging environment on Amazon EC2, verifying live API responses and database consistency on MongoDB Atlas.",
        bold_prefix="System Verification: "
    )

    # --- 6. Estimated Bill of Materials (BOM) & Pilot Budget ---
    add_heading_1("6. Estimated Bill of Materials (BOM) & Pilot Budget")
    add_body_p(
        "To evaluate the system under physical operating conditions, a small-scale pilot is proposed. Below is the itemized "
        "cost estimate per sensor unit and the aggregate budget required to manufacture 15 field units for testing."
    )

    bom_table = doc.add_table(rows=6, cols=4)
    bom_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    bom_table.autofit = False

    bom_headers = ["Component", "Specification", "Est. Unit Cost (INR)", "Cost for 15 Units (INR)"]
    for i, h_text in enumerate(bom_headers):
        cell = bom_table.rows[0].cells[i]
        p = cell.paragraphs[0]
        r = p.add_run(h_text)
        r.font.name = "Arial"
        r.font.bold = True
        r.font.size = Pt(9.0)
        r.font.color.rgb = RGBColor(255, 255, 255)
        set_cell_background(cell, "10956A")
        set_cell_margins(cell, top=90, bottom=90, left=100, right=100)

    bom_table.rows[0].cells[0].width = Inches(1.8)
    bom_table.rows[0].cells[1].width = Inches(2.3)
    bom_table.rows[0].cells[2].width = Inches(1.2)
    bom_table.rows[0].cells[3].width = Inches(1.2)

    bom_items = [
        ("Microcontroller", "ESP32-WROOM-32 (Wi-Fi + BLE module)", "₹500", "₹7,500"),
        ("Ultrasonic Sensor", "JSN-SR04T (Waterproof Industrial Sensor Probe)", "₹420", "₹6,300"),
        ("Power Subsystem", "2x 18650 Li-ion Cells + TP4056 BMS Circuit", "₹350", "₹5,250"),
        ("Protective Enclosure", "IP65 Weatherproof ABS Plastic Casing & Mounting", "₹180", "₹2,700"),
        ("Hardware Subtotal", "Complete hardware kit per container", "₹1,450", "₹21,750"),
    ]

    for idx, (comp, spec, unit_cost, total_cost) in enumerate(bom_items, start=1):
        row = bom_table.rows[idx]
        for col_idx, text in enumerate([comp, spec, unit_cost, total_cost]):
            cell = row.cells[col_idx]
            cell.width = bom_table.rows[0].cells[col_idx].width
            p = cell.paragraphs[0]
            r = p.add_run(text)
            r.font.name = "Arial"
            r.font.size = Pt(9.0)
            if idx == len(bom_items) or col_idx == 0:
                r.font.bold = True
            bg = "EDFDF5" if idx == len(bom_items) else ("F8FAFC" if idx % 2 == 1 else "FFFFFF")
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=70, bottom=70, left=90, right=90)

    doc.add_paragraph().paragraph_format.space_after = Pt(4)
    add_body_p(
        "Total Pilot Budget Requested: ₹25,000 – ₹30,000 (includes 15 prototype sensing nodes, mounting hardware, and cloud testing allowances)."
    )

    # --- 7. Phased Implementation Plan ---
    add_heading_1("7. Phased Implementation Roadmap")
    add_body_p("The project will follow a structured, three-stage developmental plan over an 8-month period:")

    add_bullet(
        " Assemble 3 bench test sensor modules; calibrate JSN-SR04T readings against variable container geometries; stress-test sleep cycles and battery consumption; finalize IP65 enclosure sealing against moisture and dust.",
        bold_prefix="Phase 1: Sensor Calibration & Enclosure Prototyping (Months 1–2): "
    )
    add_bullet(
        " Install 10–15 sensing units on waste bins across a selected zone within the university campus or a partner residential community; deploy the citizen portal to local residents; evaluate driver route adherence and real-world sensor durability.",
        bold_prefix="Phase 2: Campus / Community Pilot Trial (Months 3–5): "
    )
    add_bullet(
        " Compile empirical data on response times and pickup consistency; refine routing heuristics based on driver feedback; present findings to local municipal sanitation ward engineers for trial feedback.",
        bold_prefix="Phase 3: Performance Review & Ward Demonstration (Months 6–8): "
    )

    # --- 8. Risk Analysis & Mitigation ---
    add_heading_1("8. Risk Analysis & Mitigation Strategies")

    add_bullet(
        " Mitigated by selecting sealed JSN-SR04T transducers separated from electronics and utilizing IP65-rated ABS junction boxes mounted under reinforced lid corners.",
        bold_prefix="Sensor Degradation from Fumes & Humidity: "
    )
    add_bullet(
        " The edge firmware caches readings locally in non-volatile flash storage and transmits batched telemetry when connection reconnects, ensuring zero data loss during temporary network drops.",
        bold_prefix="Intermittent Network Connectivity: "
    )
    add_bullet(
        " Field interfaces are kept lightweight with clear visual indicators (color-coded status cards, simple one-touch buttons) requiring minimal digital literacy for collection staff.",
        bold_prefix="Operational Usability for Sanitation Staff: "
    )

    # --- 9. Support Required ---
    add_heading_1("9. Support Required from Seva First / Host Institution")
    add_bullet(" Pilot Testing Permission: Authorization to install 10–15 non-invasive sensor enclosures on waste bins within designated campus or hostel zones.")
    add_bullet(" Seed Grant Support: Seed funding (~₹25,000 – ₹30,000) dedicated to component procurement, circuit prototyping, and battery testing.")
    add_bullet(" Operational Guidance: Occasional consultations with campus estate managers or municipal sanitation officers to refine field workflows.")

    # Save document
    output_docx = "EcoManage_Concept_Document_Seva_First.docx"
    doc.save(output_docx)
    print(f"Successfully generated DOCX: {output_docx}")

if __name__ == "__main__":
    create_concept_document()
