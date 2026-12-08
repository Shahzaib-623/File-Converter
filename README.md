# DocuFlow Studio — File Converter & Interactive PDF Editor

**DocuFlow Studio** is a 100% client-side web application for converting documents and images between popular formats and editing PDFs directly in the browser—with zero server uploads.

## Key Features

- **Office ↔ PDF Conversions**
  - **Word to PDF** (`.docx` → `.pdf`) & **PDF to Word** (`.pdf` → `.docx`)
  - **Excel to PDF** (`.xlsx`, `.xls`, `.csv` → `.pdf`) & **PDF to Excel** (`.pdf` → `.xlsx`, `.csv`)
  - **PowerPoint to PDF** (`.pptx` → `.pdf`) & **PDF to PowerPoint** (`.pdf` → `.pptx`)
- **Image Conversions**
  - **JPG to PNG**, **PNG / WebP to JPG**, **Images to PDF**, and **PDF to JPG / PNG** (with batch ZIP export)
- **Interactive PDF Studio**
  - Add & edit text, freehand draw, highlight, draw shapes (rectangle, ellipse, line), whiteout/redact, insert images, create drawn or typed e-signatures, rotate/reorder/add/delete pages, undo/redo, and export edited PDFs.
- **PDF Organization Tools**
  - **Merge PDF**, **Split / Extract PDF** (custom ranges or all pages as ZIP), and **Watermark & Number PDF**.
- **HCI & Standard Verification**
  - Light/Dark themes, guided 3-step workflow stepper, recent tools history, keyboard shortcuts (`Ctrl+K`, `?`, `V/T/D/H/R/C/L/W`, `Ctrl+Z`/`Ctrl+Y`, `Ctrl+S`), clipboard image paste (`Ctrl+V`), magic-byte input file verification, and post-conversion PDF output verification.

## Technology Stack

- **Frontend:** HTML5, CSS3 (Custom Properties, Grid/Flexbox, Responsive Light/Dark Themes), Vanilla JavaScript (ES6 Modules)
- **PDF Processing & Rendering:** `pdf-lib`, `PDF.js` (`pdfjs-dist`), `jsPDF`, `jsPDF-AutoTable`
- **Office & Archive Parsing:** `Mammoth.js` (`.docx`), `SheetJS` / `xlsx` (`.xlsx`/`.xls`/`.csv`), `PptxGenJS` (`.pptx`), `JSZip`, `html2canvas`
- **Local Development Server:** PowerShell `HttpListener` (`server.ps1` & `start.bat`) — zero Node.js or Python runtime required

## Running Locally

1. Double-click `start.bat` (or run `powershell -NoProfile -ExecutionPolicy Bypass -File server.ps1 -Port 8585`).
2. Open `http://localhost:8585/` in your browser.
