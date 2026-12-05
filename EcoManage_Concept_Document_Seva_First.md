# EcoManage: IoT & Cloud-Integrated Smart Municipal Waste Monitoring and Dynamic Logistics Platform
**Theme:** Swachh & Sustainable Bharat | **Track 1:** Product / Technology Solution  
**Applicant:** Ankur Yadav (`ankur.yadav2024@vitstudent.ac.in`) | **Institution:** Vellore Institute of Technology (VIT)  
**Project Stage:** Functional Prototype (Software & Cloud Verification)

---

## 1. Executive Summary
Municipal solid waste management in Indian towns and institutional campuses remains largely reactive and uncoordinated. Standard collection routines operate on rigid, static timetables regardless of actual container fullness, resulting in unnecessary transit to empty receptacles while critical overflow points remain neglected. Concurrently, citizens lack a transparent mechanism to flag localized waste accumulation with photographic proof and track resolution in real time. 

**EcoManage** introduces a unified, low-cost smart waste monitoring prototype integrating IoT-based bin telemetry, on-demand logistics routing, and a civic grievance portal. Built with an event-driven cloud architecture, the platform enables municipal supervisors to prioritize collection routes based on live fill thresholds and crowd-sourced citizen evidence.

---

## 2. Problem Statement & Context
In rapidly expanding urban settlements, gated communities, and educational campuses, municipal solid waste management (MSWM) faces three chronic bottlenecks:
1. **Static, Blind Routing:** Traditional sanitation vehicles traverse predetermined paths daily, consuming diesel and labor to inspect bins that may only be partially full, while unexpectedly overflowing bins in busy zones remain unserviced.
2. **Public Health & Sanitation Hazards:** Organic and commercial waste overflowing onto pedestrian pathways produces leachate runoff, attracts stray animals, breeds vector pathogens, and emits toxic odors.
3. **Lack of Verifiable Civic Feedback:** Existing complaint helplines often operate as one-way communication silos where citizens cannot verify whether an issue has been assigned, investigated, or physically resolved.

---

## 3. Proposed Solution & Core Innovation
EcoManage addresses these challenges through a closed-loop system connecting three key stakeholders: residents, sanitation field crews, and municipal supervisors.

* **Edge Sensing Node:** Low-cost ultrasonic distance sensors mounted inside bin lids measure fill percentages and report capacity levels to the central server via lightweight telemetry.
* **On-Demand Logistics Prioritization:** Rather than running every scheduled stop, the system clusters bins exceeding predefined fill thresholds (e.g., ≥ 75%) and generates prioritized routing paths for vehicle dispatch.
* **Civic Redressal with Visual Proof:** A mobile-responsive web portal where citizens can submit geotagged complaints accompanied by image attachments. Photos are stored securely in decoupled cloud object storage, and complaints follow an auditable lifecycle (`Pending` → `Accepted/Assigned` → `Fixed`).
* **Serverless Event Triage:** Uses serverless cloud functions to parse complaint narratives, flag potential biological or chemical hazards, calculate urgency indices, and recommend appropriate collection vehicle types.

---

## 4. Technical Architecture & System Design

| Tier | Technologies Used | Key Responsibilities |
| :--- | :--- | :--- |
| **Hardware / Sensing** | ESP32 MCU, JSN-SR04T Waterproof Ultrasonic Sensor, 18650 Li-ion battery | Measures container clearance distance, converts to fill percentage, and transmits telemetry. |
| **Frontend Client** | React 18, Leaflet / Maps API, Material-UI, Socket.IO Client | Citizen reporting interface, real-time vehicle map tracking, and supervisor dispatch control panel. |
| **Backend Server** | Node.js (Express), RESTful API, Socket.IO, PM2 Process Supervisor | Authenticates requests, executes routing logic, synchronizes state, and maintains database relations. |
| **Cloud Infrastructure** | Amazon EC2 (Compute), Amazon S3 (Evidence Storage), AWS Lambda, MongoDB Atlas | Scalable cloud hosting, decoupled durable media storage, and serverless urgency scoring. |

---

## 5. Current Prototype Status & Validation
The project has progressed from conceptual modeling to an operational, tested software prototype with integrated cloud components:
* **User Interface & Control Panel:** Developed responsive interfaces for citizens (submitting complaints, tracking resolution) and administrators (monitoring bin fill states, fleet positions, and resolving grievances).
* **Cloud Storage Pipeline:** Integrated AWS S3 in the `ap-south-1` (Mumbai) region to handle citizen photographic uploads. Evidence images are automatically uploaded to dedicated cloud buckets rather than local disks, preventing server storage overload.
* **Serverless Triage Engine:** Built and deployed a serverless Node.js triage microservice on AWS Lambda that processes incident descriptions and outputs priority scores based on predefined risk keywords.
* **System Verification:** Validated end-to-end workflows in an on-demand staging environment on Amazon EC2, verifying live API responses and database consistency on MongoDB Atlas.

---

## 6. Estimated Bill of Materials (BOM) & Pilot Budget
To evaluate the system under physical operating conditions, a small-scale pilot is proposed. Below is the itemized cost estimate per sensor unit and the aggregate budget required to manufacture 15 field units for testing.

| Component | Specification | Est. Unit Cost (INR) | Cost for 15 Units (INR) |
| :--- | :--- | :--- | :--- |
| **Microcontroller** | ESP32-WROOM-32 (Wi-Fi + BLE module) | ₹500 | ₹7,500 |
| **Ultrasonic Sensor** | JSN-SR04T (Waterproof Industrial Sensor Probe) | ₹420 | ₹6,300 |
| **Power Subsystem** | 2x 18650 Li-ion Cells + TP4056 BMS Circuit | ₹350 | ₹5,250 |
| **Protective Enclosure** | IP65 Weatherproof ABS Plastic Casing & Mounting | ₹180 | ₹2,700 |
| **Hardware Subtotal** | **Complete hardware kit per container** | **₹1,450** | **₹21,750** |

* **Total Pilot Budget Requested:** **₹25,000 – ₹30,000** (covers 15 prototype sensing nodes, mounting hardware, and cloud testing allowances).

---

## 7. Phased Implementation Roadmap
* **Phase 1: Sensor Calibration & Enclosure Prototyping (Months 1–2):**  
  Assemble 3 bench test sensor modules; calibrate JSN-SR04T readings against variable container geometries; stress-test sleep cycles and battery consumption; finalize IP65 enclosure sealing against moisture and dust.
* **Phase 2: Campus / Community Pilot Trial (Months 3–5):**  
  Install 10–15 sensing units on waste bins across a selected zone within the university campus or a partner residential community; deploy the citizen portal to local residents; evaluate driver route adherence and real-world sensor durability.
* **Phase 3: Performance Review & Ward Demonstration (Months 6–8):**  
  Compile empirical data on response times and pickup consistency; refine routing heuristics based on driver feedback; present findings to local municipal sanitation ward engineers for trial feedback.

---

## 8. Risk Analysis & Mitigation Strategies
1. **Sensor Degradation from Fumes & Humidity:** Mitigated by selecting sealed JSN-SR04T industrial transducers separated from electronics and utilizing IP65-rated ABS junction boxes mounted under reinforced lid corners.
2. **Intermittent Network Connectivity:** The edge firmware caches readings locally in non-volatile flash storage and transmits batched telemetry when connection reconnects, ensuring zero data loss during temporary network drops.
3. **Operational Usability for Sanitation Staff:** Field interfaces are kept lightweight with clear visual indicators (color-coded status cards, simple one-touch buttons) requiring minimal digital literacy for collection staff.

---

## 9. Support Required from Seva First / Host Institution
* **Pilot Testing Permission:** Authorization to install 10–15 non-invasive sensor enclosures on waste bins within designated campus or hostel zones.
* **Seed Grant Support:** Modest funding (~₹25,000 – ₹30,000) dedicated to component procurement, circuit prototyping, and battery testing.
* **Operational Guidance:** Occasional consultations with campus estate managers or municipal sanitation officers to refine field workflows.
